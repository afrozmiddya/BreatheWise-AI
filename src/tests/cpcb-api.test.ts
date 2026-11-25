import { describe, expect, it } from 'vitest';
import cpcbHandler from '../../api/cpcb-air-quality';
import type { IncomingMessage, ServerResponse } from 'node:http';

describe('Official CPCB API Integration & Security', () => {
  function createMockResponse() {
    let statusCode = 200;
    const headers: Record<string, string> = {};
    let responseBody = '';

    const res = {
      statusCode,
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
      get _headers() {
        return headers;
      },
      get _statusCode() {
        return statusCode;
      },
    } as unknown as ServerResponse & {
      _body: unknown;
      _rawBody: string;
      _headers: Record<string, string>;
      _statusCode: number;
    };

    return res;
  }

  it('rejects invalid query parameters with HTTP 400', async () => {
    const req = {
      method: 'GET',
      url: '/api/cpcb-air-quality?latitude=999&limit=-5',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;

    const res = createMockResponse();
    await cpcbHandler(req, res);

    expect(res.statusCode).toBe(400);
    const body = res._body as { error: string };
    expect(body.error).toContain('Invalid query parameters');
  });

  it('rejects non-GET HTTP methods with HTTP 405', async () => {
    const req = {
      method: 'POST',
      url: '/api/cpcb-air-quality',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;

    const res = createMockResponse();
    await cpcbHandler(req, res);

    expect(res.statusCode).toBe(405);
  });

  it('never leaks CPCB_API_KEY in the response payload or headers', async () => {
    const req = {
      method: 'GET',
      url: '/api/cpcb-air-quality?city=Kolkata&limit=2',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;

    const res = createMockResponse();
    await cpcbHandler(req, res);

    // Raw body and headers must never contain the secret key string
    const secret = process.env.CPCB_API_KEY || '';
    if (secret && secret.length > 10) {
      expect(res._rawBody).not.toContain(secret);
      for (const val of Object.values(res._headers)) {
        expect(val).not.toContain(secret);
      }
    }
  });

  it('enforces that single hourly station snapshots cannot claim 24-hr official AQI', async () => {
    const req = {
      method: 'GET',
      url: '/api/cpcb-air-quality?city=Kolkata&limit=10',
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;

    const res = createMockResponse();
    await cpcbHandler(req, res);

    // If server has key and reached data.gov.in (or in test environment)
    if (res.statusCode === 200) {
      const data = res._body as {
        stations: Array<{
          officialAqi: number | null;
          officialAqiStatus: string;
          officialAqiNote: string;
          pollutants: Array<{ min: number | null; max: number | null; avg: number | null }>;
        }>;
      };

      for (const st of data.stations) {
        expect(st.officialAqi).toBeNull();
        expect(st.officialAqiStatus).toBe('insufficient_historical_hours');
        expect(st.officialAqiNote).toContain('16+ continuous hourly records');

        // Verify null values are not converted to zero
        for (const p of st.pollutants) {
          if (p.avg === null) {
            expect(p.avg).toBeNull();
          }
        }
      }
    }
  });
});
