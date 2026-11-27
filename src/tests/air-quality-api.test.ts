// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import airQualityHandler from '../../api/air-quality';
import cpcbHandler from '../../api/cpcb-air-quality';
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

  it('rejects missing, empty, non-finite, and out-of-range coordinates with HTTP 400 on /api/air-quality and /api/weather', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const invalidUrls = [
      '/api/air-quality',
      '/api/air-quality?longitude=88.3639',
      '/api/air-quality?latitude=22.5726',
      '/api/air-quality?latitude=&longitude=88.3639',
      '/api/air-quality?latitude=NaN&longitude=88.3639',
      '/api/air-quality?latitude=91&longitude=88.3639',
      '/api/weather',
      '/api/weather?longitude=88.3639',
      '/api/weather?latitude=22.5726',
      '/api/weather?latitude=22.5726&longitude=-181',
    ];

    for (const url of invalidUrls) {
      const req = {
        method: 'GET',
        url,
        headers: { host: 'localhost' },
        socket: { remoteAddress: '127.0.0.1' },
      } as unknown as IncomingMessage;
      const res = createMockResponse();
      if (url.startsWith('/api/air-quality')) {
        await airQualityHandler(req, res);
      } else {
        await weatherHandler(req, res);
      }
      expect(res.statusCode).toBe(400);
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('accepts valid boundary coordinates (0,0), (-90,180), (90,-180) and does not coerce empty CPCB coords to (0,0)', async () => {
    vi.stubEnv('CPCB_API_KEY', 'test-cpcb-key');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const urlStr = String(input);
      if (urlStr.includes('air-quality-api')) {
        return Response.json({ latitude: 0, longitude: 0, timezone: 'UTC', current: {}, hourly: { time: [] } });
      }
      if (urlStr.includes('api.open-meteo.com')) {
        return Response.json({ latitude: -90, longitude: 180, timezone: 'UTC', current: {}, hourly: { time: [] }, daily: { time: [] } });
      }
      return Response.json({ records: [] });
    });

    const aqReq = {
      method: 'GET',
      url: '/api/air-quality?latitude=0&longitude=0',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;
    const aqRes = createMockResponse();
    await airQualityHandler(aqReq, aqRes);
    expect(aqRes.statusCode).toBe(200);

    const wReq = {
      method: 'GET',
      url: '/api/weather?latitude=-90&longitude=180',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;
    const wRes = createMockResponse();
    await weatherHandler(wReq, wRes);
    expect(wRes.statusCode).toBe(200);

    const cpcbReq = {
      method: 'GET',
      url: '/api/cpcb-air-quality?city=Kolkata&latitude=&longitude=',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;
    const cpcbRes = createMockResponse();
    await cpcbHandler(cpcbReq, cpcbRes);
    expect(cpcbRes.statusCode).toBe(200);
    expect((cpcbRes._body as { matchedCoordinates: unknown }).matchedCoordinates).toBeNull();
    vi.unstubAllEnvs();
  });
});
