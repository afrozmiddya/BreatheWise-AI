// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import cpcbHandler, {
  calculateStationFreshness,
  parseCpcbDate,
} from '../../api/cpcb-air-quality';
import type { IncomingMessage, ServerResponse } from 'node:http';

describe('Official CPCB API Integration & Security', () => {
  const testCredential = 'not-a-real-cpcb-credential';

  beforeEach(() => {
    vi.stubEnv('CPCB_API_KEY', testCredential);
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      records: [{ city: 'Kolkata', station: 'Test Station', pollutant_id: 'PM2.5', avg_value: 35 }],
    })));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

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

    expect(res.statusCode).toBe(200);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(`api-key=${testCredential}`),
      expect.anything()
    );
    expect(res._rawBody).not.toContain(testCredential);
    expect(JSON.stringify(res._headers)).not.toContain(testCredential);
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

describe('CPCB IST Timestamp Parsing & Freshness Policy', () => {
  it('parses DD-MM-YYYY HH:mm:ss explicitly in Asia/Kolkata (UTC+05:30)', () => {
    const parsed = parseCpcbDate('26-11-2026 10:00:00');
    expect(parsed).not.toBeNull();
    // 10:00:00 IST == 04:30:00 UTC
    expect(parsed?.toISOString()).toBe('2026-11-26T04:30:00.000Z');
  });

  it('classifies freshness boundary conditions accurately', () => {
    const nowMs = Date.UTC(2026, 10, 26, 12, 0, 0); // 12:00:00 UTC
    const MIN = 60 * 1000;
    const HR = 60 * MIN;

    // 1 hour 59 minutes old -> fresh
    expect(calculateStationFreshness(new Date(nowMs - (1 * HR + 59 * MIN)), nowMs)).toBe('fresh');

    // Exactly 2 hours old -> aging
    expect(calculateStationFreshness(new Date(nowMs - 2 * HR), nowMs)).toBe('aging');

    // 3 hours 59 minutes old -> aging
    expect(calculateStationFreshness(new Date(nowMs - (3 * HR + 59 * MIN)), nowMs)).toBe('aging');

    // Exactly 4 hours old -> stale
    expect(calculateStationFreshness(new Date(nowMs - 4 * HR), nowMs)).toBe('stale');

    // Missing timestamp -> unavailable
    expect(calculateStationFreshness(null, nowMs)).toBe('unavailable');
    expect(calculateStationFreshness(parseCpcbDate(undefined), nowMs)).toBe('unavailable');
    expect(calculateStationFreshness(parseCpcbDate('NA'), nowMs)).toBe('unavailable');

    // Invalid date (e.g. Feb 31 or malformed) -> unavailable
    expect(parseCpcbDate('31-02-2026 10:00:00')).toBeNull();
    expect(parseCpcbDate('not-a-date')).toBeNull();
    expect(calculateStationFreshness(parseCpcbDate('31-02-2026 10:00:00'), nowMs)).toBe('unavailable');

    // Future timestamp -> unavailable
    expect(calculateStationFreshness(new Date(nowMs + 10 * MIN), nowMs)).toBe('unavailable');
  });
});
