// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCpcbRelayHandler,
  type RelayCache,
  type RelayEnv,
} from '../../workers/cpcb-relay/src/index';
import { StationDiscoveryResponseSchema } from '../types/monitoring';
import { CpcbResponseSchema } from '../services/cpcb/cpcb.service';
import { fetchStations } from '../services/stations/stations.service';

function makeCpcbRecord(overrides: Record<string, unknown> = {}) {
  return {
    country: 'India',
    state: 'Delhi',
    city: 'Delhi',
    station: 'Anand Vihar, Delhi - DPCC',
    last_update: '28-11-2026 12:00:00',
    latitude: '28.6476',
    longitude: '77.3158',
    pollutant_id: 'PM2.5',
    min_value: '90',
    max_value: '175',
    avg_value: '132',
    ...overrides,
  };
}

function createMockCache(): RelayCache & { store: Map<string, Response> } {
  const store = new Map<string, Response>();
  return {
    store,
    async match(req: Request | string) {
      const key = typeof req === 'string' ? req : req.url;
      const hit = store.get(key);
      return hit ? hit.clone() : undefined;
    },
    async put(req: Request | string, res: Response) {
      const key = typeof req === 'string' ? req : req.url;
      store.set(key, res.clone());
    },
  };
}

describe('Cloudflare CPCB Relay Worker', () => {
  const env: RelayEnv = { CPCB_API_KEY: 'secret-relay-key-never-leak' };
  let cache: ReturnType<typeof createMockCache>;

  beforeEach(() => {
    cache = createMockCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('validates methods, URL length, missing secret, coordinates, and non-India rejection', async () => {
    const handler = createCpcbRelayHandler({ getCache: () => cache });

    const postRes = await handler(
      new Request('https://relay.example/api/stations?latitude=28.6&longitude=77.2', {
        method: 'POST',
      }),
      env
    );
    expect(postRes.status).toBe(405);

    const notFoundRes = await handler(new Request('https://relay.example/open-proxy'), env);
    expect(notFoundRes.status).toBe(404);

    const longUrl = `https://relay.example/api/stations?latitude=28.6&longitude=77.2&city=${'a'.repeat(500)}`;
    const tooLongRes = await handler(new Request(longUrl), env);
    expect(tooLongRes.status).toBe(414);

    const noSecretRes = await handler(
      new Request('https://relay.example/api/stations?latitude=28.6&longitude=77.2'),
      {}
    );
    expect(noSecretRes.status).toBe(503);

    const badCoordsRes = await handler(
      new Request('https://relay.example/api/stations?latitude=999&longitude=77.2'),
      env
    );
    expect(badCoordsRes.status).toBe(400);

    const ukCoordsRes = await handler(
      new Request('https://relay.example/api/stations?latitude=51.5074&longitude=-0.1278&city=London'),
      env
    );
    expect(ukCoordsRes.status).toBe(400);
  });

  it('enforces strict CORS allowlist and rejects unauthorized origins', async () => {
    const handler = createCpcbRelayHandler({ getCache: () => cache });

    const allowedPreflight = await handler(
      new Request('https://relay.example/api/stations', {
        method: 'OPTIONS',
        headers: { Origin: 'https://breathewiseaii.netlify.app' },
      }),
      env
    );
    expect(allowedPreflight.status).toBe(204);
    expect(allowedPreflight.headers.get('access-control-allow-origin')).toBe(
      'https://breathewiseaii.netlify.app'
    );

    const localPreflight = await handler(
      new Request('https://relay.example/api/stations', {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:5175' },
      }),
      env
    );
    expect(localPreflight.status).toBe(204);
    expect(localPreflight.headers.get('access-control-allow-origin')).toBe('http://localhost:5175');

    const deniedRes = await handler(
      new Request('https://relay.example/api/stations?latitude=28.6&longitude=77.2', {
        headers: { Origin: 'https://evil.example' },
      }),
      env
    );
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('returns schema-valid StationDiscoveryResponse & CpcbResponse with separate TTL edge caching', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(
        JSON.stringify({
          total: 1,
          count: 1,
          records: [makeCpcbRecord()],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const handler = createCpcbRelayHandler({ getCache: () => cache });

    // 1. /api/stations MISS (300s TTL)
    const stMiss = await handler(
      new Request(
        'https://relay.example/api/stations?latitude=28.6139&longitude=77.2090&city=New%20Delhi',
        { headers: { Origin: 'https://breathewiseaii.netlify.app' } }
      ),
      env
    );
    expect(stMiss.status).toBe(200);
    expect(stMiss.headers.get('x-relay-cache')).toBe('MISS');
    expect(stMiss.headers.get('cache-control')).toBe('public, max-age=300');
    const stBody = await stMiss.json();
    expect(StationDiscoveryResponseSchema.parse(stBody)).toBeTruthy();
    expect(stBody.stations[0].officialAqi).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 2. /api/stations HIT using canonicalized alias ('Delhi' matches 'New Delhi')
    const stHit = await handler(
      new Request('https://relay.example/api/stations?latitude=28.6139&longitude=77.2090&city=Delhi'),
      env
    );
    expect(stHit.status).toBe(200);
    expect(stHit.headers.get('x-relay-cache')).toBe('HIT');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 3. /api/cpcb-air-quality MISS (180s TTL)
    const obsMiss = await handler(
      new Request('https://relay.example/api/cpcb-air-quality?city=Delhi&limit=100'),
      env
    );
    expect(obsMiss.status).toBe(200);
    expect(obsMiss.headers.get('x-relay-cache')).toBe('MISS');
    expect(obsMiss.headers.get('cache-control')).toBe('public, max-age=180');
    const obsBody = await obsMiss.json();
    expect(CpcbResponseSchema.parse(obsBody)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries once on transient 521 or network failure and never leaks secrets', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Origin down', { status: 521 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ total: 1, count: 1, records: [makeCpcbRecord()] }), {
          status: 200,
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const handler = createCpcbRelayHandler({ getCache: () => cache });
    const res = await handler(
      new Request('https://relay.example/api/stations?latitude=28.6139&longitude=77.2090&city=Delhi'),
      env
    );
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Persistent 521 stops after 1 retry (2 total calls) and never caches
    const always521 = vi.fn().mockResolvedValue(new Response('Down', { status: 521 }));
    vi.stubGlobal('fetch', always521);
    const errRes = await handler(
      new Request('https://relay.example/api/cpcb-air-quality?city=Mumbai'),
      env
    );
    expect(errRes.status).toBe(502);
    expect(always521).toHaveBeenCalledTimes(2);
    const errText = await errRes.text();
    expect(errText).not.toContain('secret-relay-key-never-leak');
  });

  it('does NOT retry 429 or 401, and never caches malformed or partial responses', async () => {
    const handler = createCpcbRelayHandler({ getCache: () => cache });

    // 429 must not retry
    const rateMock = vi.fn().mockResolvedValue(new Response('Too many requests', { status: 429 }));
    vi.stubGlobal('fetch', rateMock);
    const rateRes = await handler(
      new Request('https://relay.example/api/cpcb-air-quality?city=Delhi'),
      env
    );
    expect(rateRes.status).toBe(429);
    expect(rateMock).toHaveBeenCalledTimes(1);
    expect(cache.store.size).toBe(0);

    // 401 must not retry
    const authMock = vi.fn().mockResolvedValue(new Response('Unauthorized', { status: 401 }));
    vi.stubGlobal('fetch', authMock);
    const authRes = await handler(
      new Request('https://relay.example/api/cpcb-air-quality?city=Kolkata'),
      env
    );
    expect(authRes.status).toBe(502);
    expect(authMock).toHaveBeenCalledTimes(1);

    // Malformed upstream JSON must return 502 and not cache
    const badJsonMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ total: 1, records: 'corrupt' }), { status: 200 }));
    vi.stubGlobal('fetch', badJsonMock);
    const badRes = await handler(
      new Request('https://relay.example/api/cpcb-air-quality?city=Chennai'),
      env
    );
    expect(badRes.status).toBe(502);
    expect(badJsonMock).toHaveBeenCalledTimes(1);
    expect(cache.store.size).toBe(0);

    // Partial pagination must return 200 with no-store and NOT cache
    const partialMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            total: 200,
            count: 100,
            records: Array.from({ length: 100 }, () => makeCpcbRecord()),
          }),
          { status: 200 }
        )
      )
      .mockResolvedValue(new Response('Error', { status: 500 }));
    vi.stubGlobal('fetch', partialMock);
    const partialRes = await handler(
      new Request('https://relay.example/api/cpcb-air-quality?city=Bengaluru'),
      env
    );
    expect(partialRes.status).toBe(200);
    expect(partialRes.headers.get('cache-control')).toBe('no-store');
    expect(cache.store.size).toBe(0);
  });

  it('routes Indian coordinates to VITE_CPCB_RELAY_URL with fallback to /api/stations, while keeping UK on /api/stations', async () => {
    vi.stubEnv('VITE_CPCB_RELAY_URL', 'https://breathewise-cpcb-relay.example.workers.dev');

    const validResp: Record<string, unknown> = {
      ok: true,
      provider: 'cpcb',
      providerLabel: 'Central Pollution Control Board (CPCB)',
      providerStatus: 'ok',
      dataCompleteness: 'complete',
      searchRadiusKm: 70,
      expandedRadiusKm: null,
      stationCount: 0,
      matchedCoordinates: { latitude: 28.6139, longitude: 77.209 },
      stations: [],
      message: null,
      attribution: 'CPCB',
      license: 'OGD India',
      provenance: {
        source: 'CPCB',
        attribution: 'CPCB',
        kind: 'live',
        fetchedAt: '2026-11-28T12:00:00.000Z',
        dataTimestamp: null,
        freshness: 'unavailable',
        limitations: [],
      },
    };

    const fetchMock = vi
      .fn()
      // 1. India relay fails -> falls back to /api/stations
      .mockRejectedValueOnce(new Error('Relay unreachable'))
      .mockResolvedValueOnce(new Response(JSON.stringify(validResp), { status: 200 }))
      // 2. London goes straight to /api/stations (never relay)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...validResp, provider: 'uk_air_defra', providerLabel: 'UK-AIR' }),
          { status: 200 }
        )
      );

    vi.stubGlobal('fetch', fetchMock);

    const india = await fetchStations({ latitude: 28.6139, longitude: 77.209, city: 'Delhi' });
    expect(india.provider).toBe('cpcb');
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      'https://breathewise-cpcb-relay.example.workers.dev/api/stations'
    );
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/^\/api\/stations\?/);

    const uk = await fetchStations({ latitude: 51.5074, longitude: -0.1278, city: 'London' });
    expect(uk.provider).toBe('uk_air_defra');
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/^\/api\/stations\?/);
  });
});
