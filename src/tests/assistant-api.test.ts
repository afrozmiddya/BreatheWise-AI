import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import assistantHandler, { buildDeterministicFallback } from '../../api/assistant.ts';
import { AssistantStructuredResponseSchema } from '@/types';

function createMockReq(method: string, bodyObj: unknown): IncomingMessage {
  const stream =
    bodyObj !== undefined
      ? Readable.from([Buffer.from(JSON.stringify(bodyObj), 'utf8')])
      : Readable.from([]);
  Object.assign(stream, {
    method,
    headers: { 'content-type': 'application/json' },
    socket: { remoteAddress: '127.0.0.1' },
  });
  return stream as unknown as IncomingMessage;
}

function createMockRes() {
  let statusCode = 200;
  let body = '';
  let headersSent = false;
  const headers = new Map<string, string>();
  const res = {
    get headersSent() {
      return headersSent;
    },
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
    },
    get statusCode() {
      return statusCode;
    },
    set statusCode(code: number) {
      statusCode = code;
    },
    end(chunk?: string) {
      if (chunk) body += chunk;
      headersSent = true;
    },
  } as unknown as ServerResponse;

  return {
    res,
    getStatus: () => statusCode,
    getJson: () => JSON.parse(body) as Record<string, unknown>,
  };
}

describe('api/assistant', () => {
  const originalKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    process.env.GEMINI_API_KEY = originalKey;
    vi.restoreAllMocks();
  });

  it('rejects non-POST methods with 405', async () => {
    const req = createMockReq('GET', undefined);
    const { res, getStatus } = createMockRes();
    await assistantHandler(req, res);
    expect(getStatus()).toBe(405);
  });

  it('rejects invalid payloads with 400', async () => {
    const req = createMockReq('POST', { question: 'a', locationName: '' });
    const { res, getStatus } = createMockRes();
    await assistantHandler(req, res);
    expect(getStatus()).toBe(400);
  });

  it('returns deterministic grounded fallback when GEMINI_API_KEY is missing', async () => {
    delete process.env.GEMINI_API_KEY;
    const req = createMockReq('POST', {
      question: 'Should we open windows right now?',
      locationName: 'Kolkata',
      aqiScale: 'indian_cpcb',
      airQualityContext: {
        currentAqi: 180,
        pm2_5: 85.4,
        pm10: 140,
        ozone: 32,
        nitrogen_dioxide: 45,
        dataTimestamp: '2026-11-29T08:00:00Z',
        source: 'Open-Meteo CAMS',
      },
    });
    const { res, getStatus, getJson } = createMockRes();
    await assistantHandler(req, res);
    expect(getStatus()).toBe(200);

    const parsed = AssistantStructuredResponseSchema.safeParse(getJson());
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.model).toBe('deterministic-fallback');
      expect(parsed.data.factualSummary).toContain('85.4');
      expect(parsed.data.recommendations[0]?.priority).toBe('high');
    }
  });

  it('preserves null readings in deterministic fallback without inventing values', () => {
    const fallback = buildDeterministicFallback(
      {
        question: 'Is it safe to jog?',
        locationName: 'London',
        aqiScale: 'european_aqi',
        airQualityContext: null,
      },
      'Test fallback'
    );
    expect(fallback.factualSummary).toContain('No live environmental readings');
    expect(fallback.recommendations[0]?.priority).toBe('high');
  });
});
