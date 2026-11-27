// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import airQualityHandler from '../../api/air-quality';
import weatherHandler from '../../api/weather';

function createMockResponse() {
  const headers: Record<string, string> = {};
  let responseBody = '';

  const res = {
    statusCode: 200,
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = v;
    },
    end(payload?: string) {
      if (payload) responseBody = payload;
    },
    get _body() {
      return responseBody ? JSON.parse(responseBody) : null;
    },
    get _rawBody() {
      return responseBody;
    },
  } as unknown as ServerResponse & {
    _body: unknown;
    _rawBody: string;
  };

  return res;
}

describe('Air Quality API Error Sanitization', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('never leaks API keys, sensitive query params, internal paths, or raw upstream errors on HTTP 500', async () => {
    const fakeKey = 'SECRET_API_KEY_99887766';
    const sensitiveUrl = `https://internal-upstream.example.com/v1/aq?api-key=${fakeKey}&token=PRIVATE_TOKEN_123`;
    const internalPath = 'C:\\Users\\dev\\breathewise-ai\\api\\air-quality.ts';

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new Error(`Upstream failure at ${internalPath} calling ${sensitiveUrl}`)
    );
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const req = {
      method: 'GET',
      url: '/api/air-quality?latitude=22.5726&longitude=88.3639',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;

    const res = createMockResponse();
    await airQualityHandler(req, res);

    expect(res.statusCode).toBe(500);
    const body = res._body as { error: string; details: unknown };
    expect(body.error).toBe('Failed to fetch air quality data');
    expect(body.details).toBeNull();
    expect(res._rawBody).not.toContain(fakeKey);
    expect(res._rawBody).not.toContain('PRIVATE_TOKEN_123');
    expect(res._rawBody).not.toContain('internal-upstream.example.com');
    expect(res._rawBody).not.toContain(internalPath);

    // Server log must also redact sensitive values
    expect(consoleSpy).toHaveBeenCalled();
    const loggedText = consoleSpy.mock.calls.flat().join(' ');
    expect(loggedText).not.toContain(fakeKey);
    expect(loggedText).not.toContain('PRIVATE_TOKEN_123');
    expect(loggedText).not.toContain(internalPath);
  });

  it('sanitizes weather API HTTP 500 errors without leaking upstream URLs or paths', async () => {
    const sensitiveUrl = 'https://api.open-meteo.com/v1/forecast?token=WEATHER_SECRET_42';
    const internalPath = 'C:\\Users\\dev\\breathewise-ai\\api\\weather.ts';

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new Error(`Weather upstream error at ${internalPath} calling ${sensitiveUrl}`)
    );
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const req = {
      method: 'GET',
      url: '/api/weather?latitude=22.5726&longitude=88.3639&forecastDays=3',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;

    const res = createMockResponse();
    await weatherHandler(req, res);

    expect(res.statusCode).toBe(500);
    const body = res._body as { error: string; details: unknown };
    expect(body.error).toBe('Failed to fetch weather forecast');
    expect(body.details).toBeNull();
    expect(res._rawBody).not.toContain('WEATHER_SECRET_42');
    expect(res._rawBody).not.toContain(internalPath);

    const loggedText = consoleSpy.mock.calls.flat().join(' ');
    expect(loggedText).not.toContain('WEATHER_SECRET_42');
    expect(loggedText).not.toContain(internalPath);
  });
});
