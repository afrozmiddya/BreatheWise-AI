// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleApiRequest } from '../../api/lib/routes';
import { config as netlifyConfig } from '../../netlify/server/index';

function createMockResponse() {
  const headers: Record<string, string> = {};
  let responseBody = '';

  const res = {
    statusCode: 200,
    headersSent: false,
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = v;
    },
    end(payload?: string) {
      if (payload) responseBody = payload;
      (res as { headersSent: boolean }).headersSent = true;
    },
    destroy: vi.fn(),
    get _body() {
      return responseBody ? JSON.parse(responseBody) : null;
    },
  } as unknown as ServerResponse & {
    _body: unknown;
    headersSent: boolean;
  };

  return res;
}

describe('Shared Node API Route Dispatch & Netlify Server Adapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('configures Netlify Server adapter for /api/*', () => {
    expect(netlifyConfig).toEqual({ path: '/api/*' });
  });

  it('returns sanitized JSON 404 for unknown API routes', async () => {
    const req = {
      method: 'GET',
      url: '/api/non-existent-endpoint?secret=123',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;

    const res = createMockResponse();
    await handleApiRequest(req, res);

    expect(res.statusCode).toBe(404);
    const body = res._body as { error: string; details: unknown };
    expect(body.error).toBe('API route not found');
    expect(body.details).toBeNull();
  });

  it('dispatches all four registered API routes cleanly', async () => {
    const routes = [
      '/api/air-quality?latitude=999',
      '/api/weather?latitude=999',
      '/api/geocode?name=a',
      '/api/cpcb-air-quality?latitude=999',
    ];

    for (const url of routes) {
      const req = {
        method: 'GET',
        url,
        headers: { host: 'localhost' },
        socket: { remoteAddress: '127.0.0.1' },
      } as unknown as IncomingMessage;
      const res = createMockResponse();
      await handleApiRequest(req, res);
      // Each route validates inputs with Zod and returns 400 (proving dispatch reached handler)
      expect(res.statusCode).toBe(400);
    }
  });
});
