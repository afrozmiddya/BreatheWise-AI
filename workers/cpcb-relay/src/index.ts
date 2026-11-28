import { z } from 'zod';
import {
  CpcbUpstreamError,
  fetchCpcbDiscoveryWithKey,
  normalizeCpcbCityName,
} from '../../../api/lib/cpcb-core.ts';
import { isIndianCoordinates } from '../../../api/lib/geo.ts';
import type { GroundStationReading, StationDiscoveryResponse } from '../../../src/types/monitoring.ts';

export interface RelayEnv {
  CPCB_API_KEY?: string;
}

export interface RelayExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface RelayCache {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
}

const ALLOWED_ORIGINS = new Set<string>([
  'https://breathewiseaii.netlify.app',
  'http://localhost:5175',
]);

const MAX_URL_LENGTH = 512;
const STATIONS_CACHE_TTL_SEC = 300;
const OBSERVATIONS_CACHE_TTL_SEC = 180;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 60;

const requiredCoord = (min: number, max: number) =>
  z.preprocess(
    (val) =>
      val === null || val === undefined || (typeof val === 'string' && val.trim() === '')
        ? undefined
        : val,
    z.coerce.number().finite().min(min).max(max)
  );

const optionalCoord = (min: number, max: number) =>
  z.preprocess(
    (val) =>
      val === null || val === undefined || (typeof val === 'string' && val.trim() === '')
        ? undefined
        : val,
    z.coerce.number().finite().min(min).max(max).optional()
  );

const StationsQuerySchema = z.object({
  latitude: requiredCoord(-90, 90),
  longitude: requiredCoord(-180, 180),
  city: z.string().trim().max(100).optional(),
  radiusKm: z.coerce.number().min(1).max(200).default(70),
});

const ObservationsQuerySchema = z.object({
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  latitude: optionalCoord(-90, 90),
  longitude: optionalCoord(-180, 180),
  radiusKm: z.coerce.number().min(1).max(200).default(70),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    Vary: 'Origin',
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
  }
  return headers;
}

function jsonResponse(
  body: unknown,
  status: number,
  origin: string | null,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(origin),
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function buildCachedHitResponse(cached: Response, origin: string | null): Response {
  const headers = new Headers(cached.headers);
  headers.delete('Access-Control-Allow-Origin');
  headers.delete('Access-Control-Allow-Methods');
  headers.delete('Access-Control-Allow-Headers');
  for (const [k, v] of Object.entries(buildCorsHeaders(origin))) {
    headers.set(k, v);
  }
  headers.set('X-Relay-Cache', 'HIT');
  return new Response(cached.body, {
    status: cached.status,
    headers,
  });
}

function buildNormalizedCacheRequest(
  originUrl: URL,
  pathname: '/api/stations' | '/api/cpcb-air-quality',
  params: {
    city?: string;
    state?: string;
    latitude?: number;
    longitude?: number;
    radiusKm: number;
    limit?: number;
    offset?: number;
  }
): Request {
  const cacheUrl = new URL(originUrl.origin + pathname);
  const normCity = normalizeCpcbCityName(params.city);
  if (normCity) cacheUrl.searchParams.set('city', normCity.toLowerCase());
  if (params.state) cacheUrl.searchParams.set('state', params.state.trim().toLowerCase());
  if (params.latitude !== undefined) cacheUrl.searchParams.set('lat', params.latitude.toFixed(3));
  if (params.longitude !== undefined) cacheUrl.searchParams.set('lon', params.longitude.toFixed(3));
  cacheUrl.searchParams.set('radiusKm', String(params.radiusKm));
  if (params.limit !== undefined) cacheUrl.searchParams.set('limit', String(params.limit));
  if (params.offset !== undefined) cacheUrl.searchParams.set('offset', String(params.offset));
  return new Request(cacheUrl.toString(), { method: 'GET' });
}

function sanitizeLogError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unknown error';
  return raw
    .replace(/api-key=[^&\s]+/gi, 'api-key=[REDACTED]')
    .replace(/https?:\/\/[^\s]+/gi, '[URL_REDACTED]');
}

function resolveDefaultEdgeCache(): RelayCache | null {
  try {
    const cfCaches = caches as unknown as { default?: RelayCache };
    return cfCaches?.default ?? null;
  } catch {
    return null;
  }
}

export interface RelayHandlerOptions {
  getCache?: () => RelayCache | null;
}

export function createCpcbRelayHandler(options: RelayHandlerOptions = {}) {
  // Best-effort per-isolate guard; production edge protection must use Cloudflare WAF Rate Limiting Rules
  const ipWindows = new Map<string, { count: number; resetAt: number }>();

  function checkIsolateRateLimit(ip: string, now: number): boolean {
    const existing = ipWindows.get(ip);
    if (!existing || now >= existing.resetAt) {
      ipWindows.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
      return true;
    }
    if (existing.count >= RATE_MAX_REQUESTS) {
      return false;
    }
    existing.count += 1;
    return true;
  }

  return async function fetch(
    request: Request,
    env: RelayEnv,
    ctx?: RelayExecutionContext
  ): Promise<Response> {
    const origin = request.headers.get('Origin');

    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 403, headers: { Vary: 'Origin' } });
      }
      return jsonResponse({ ok: false, error: 'Origin not allowed' }, 403, null);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildCorsHeaders(origin) });
    }

    if (request.method !== 'GET') {
      return jsonResponse({ ok: false, error: 'Method not allowed. Use GET.' }, 405, origin);
    }

    if (request.url.length > MAX_URL_LENGTH) {
      return jsonResponse({ ok: false, error: 'Request URL too long' }, 414, origin);
    }

    const clientIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!checkIsolateRateLimit(clientIp, Date.now())) {
      return jsonResponse(
        { ok: false, error: 'Rate limit exceeded. Please retry shortly.' },
        429,
        origin
      );
    }

    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return jsonResponse(
        {
          ok: true,
          service: 'breathewise-cpcb-relay',
          endpoints: ['/api/stations', '/api/cpcb-air-quality'],
        },
        200,
        origin
      );
    }

    if (url.pathname !== '/api/stations' && url.pathname !== '/api/cpcb-air-quality') {
      return jsonResponse({ ok: false, error: 'Route not found' }, 404, origin);
    }

    const apiKey = env.CPCB_API_KEY?.trim();
    if (!apiKey || apiKey === 'your_cpcb_api_key_here') {
      return jsonResponse(
        { ok: false, error: 'CPCB_API_KEY secret is not configured on relay' },
        503,
        origin
      );
    }

    const cache = options.getCache ? options.getCache() : resolveDefaultEdgeCache();

    if (url.pathname === '/api/stations') {
      const parsed = StationsQuerySchema.safeParse({
        latitude: url.searchParams.get('latitude'),
        longitude: url.searchParams.get('longitude'),
        city: url.searchParams.get('city') ?? undefined,
        radiusKm: url.searchParams.get('radiusKm') ?? undefined,
      });

      if (!parsed.success) {
        return jsonResponse({ ok: false, error: 'Invalid query parameters' }, 400, origin);
      }

      const { latitude, longitude, city, radiusKm } = parsed.data;
      if (!isIndianCoordinates(latitude, longitude)) {
        return jsonResponse(
          {
            ok: false,
            error: 'CPCB relay handles Indian coordinates only. Use primary API for other regions.',
          },
          400,
          origin
        );
      }

      const cacheReq = buildNormalizedCacheRequest(url, '/api/stations', {
        city,
        latitude,
        longitude,
        radiusKm,
      });

      if (cache) {
        const cached = await cache.match(cacheReq);
        if (cached) {
          return buildCachedHitResponse(cached, origin);
        }
      }

      try {
        const cpcb = await fetchCpcbDiscoveryWithKey(
          apiKey,
          { city, latitude, longitude, radiusKm },
          { maxRetries: 1, retryBackoffMs: 350, userAgent: 'BreatheWiseAI-CF-Relay/1.0' }
        );

        const stations: GroundStationReading[] = cpcb.stations.map((st) => ({
          provider: 'cpcb',
          providerLabel: 'Central Pollution Control Board (CPCB)',
          sourceType: 'ground_station',
          stationId: st.stationId,
          stationName: st.stationName,
          city: st.city,
          region: st.state,
          country: st.country,
          latitude: st.latitude,
          longitude: st.longitude,
          distanceKm: st.distanceKm,
          observedAt: st.observedAt,
          lastUpdate: st.lastUpdate,
          freshness: st.freshness,
          pollutants: st.pollutants,
          officialAqi: st.officialAqi,
          officialAqiStatus: st.officialAqiStatus,
          officialAqiNote: st.officialAqiNote,
          indicativeHourlyAqi: st.indicativeHourlyAqi,
          dominantPollutant: st.dominantPollutant,
          dataCompleteness: cpcb.dataCompleteness,
          attribution: cpcb.provenance.attribution,
          license: 'Open Government Data Platform India',
        }));

        const payload: StationDiscoveryResponse = {
          ok: true,
          provider: 'cpcb',
          providerLabel: 'Central Pollution Control Board (CPCB)',
          providerStatus: cpcb.dataCompleteness === 'partial' ? 'partial' : 'ok',
          dataCompleteness: cpcb.dataCompleteness,
          searchRadiusKm: radiusKm,
          expandedRadiusKm: null,
          stationCount: stations.length,
          matchedCoordinates: { latitude, longitude },
          stations,
          message:
            stations.length === 0
              ? `No active CPCB ground stations found within ${radiusKm} km.`
              : null,
          attribution: cpcb.provenance.attribution,
          license: 'Open Government Data Platform India',
          provenance: cpcb.provenance,
        };

        const isCacheable = cpcb.dataCompleteness === 'complete';
        const res = jsonResponse(payload, 200, origin, {
          'Cache-Control': isCacheable ? `public, max-age=${STATIONS_CACHE_TTL_SEC}` : 'no-store',
          'X-Relay-Cache': 'MISS',
        });

        if (cache && isCacheable) {
          const putPromise = cache.put(cacheReq, res.clone());
          if (ctx) {
            ctx.waitUntil(putPromise);
          } else {
            await putPromise;
          }
        }

        return res;
      } catch (err: unknown) {
        if (err instanceof CpcbUpstreamError) {
          return jsonResponse({ ok: false, error: err.message }, err.statusCode, origin);
        }
        console.error('[Relay Stations Error]', sanitizeLogError(err));
        return jsonResponse({ ok: false, error: 'Failed to fetch CPCB station data' }, 502, origin);
      }
    }

    // /api/cpcb-air-quality
    const parsed = ObservationsQuerySchema.safeParse({
      city: url.searchParams.get('city') ?? undefined,
      state: url.searchParams.get('state') ?? undefined,
      latitude: url.searchParams.get('latitude'),
      longitude: url.searchParams.get('longitude'),
      radiusKm: url.searchParams.get('radiusKm') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
      offset: url.searchParams.get('offset') ?? undefined,
    });

    if (!parsed.success) {
      return jsonResponse({ ok: false, error: 'Invalid query parameters' }, 400, origin);
    }

    const cacheReq = buildNormalizedCacheRequest(url, '/api/cpcb-air-quality', parsed.data);
    if (cache) {
      const cached = await cache.match(cacheReq);
      if (cached) {
        return buildCachedHitResponse(cached, origin);
      }
    }

    try {
      const payload = await fetchCpcbDiscoveryWithKey(apiKey, parsed.data, {
        maxRetries: 1,
        retryBackoffMs: 350,
        userAgent: 'BreatheWiseAI-CF-Relay/1.0',
      });

      const isCacheable = payload.dataCompleteness === 'complete';
      const res = jsonResponse(payload, 200, origin, {
        'Cache-Control': isCacheable ? `public, max-age=${OBSERVATIONS_CACHE_TTL_SEC}` : 'no-store',
        'X-Relay-Cache': 'MISS',
      });

      if (cache && isCacheable) {
        const putPromise = cache.put(cacheReq, res.clone());
        if (ctx) {
          ctx.waitUntil(putPromise);
        } else {
          await putPromise;
        }
      }

      return res;
    } catch (err: unknown) {
      if (err instanceof CpcbUpstreamError) {
        return jsonResponse({ ok: false, error: err.message }, err.statusCode, origin);
      }
      console.error('[Relay CPCB Error]', sanitizeLogError(err));
      return jsonResponse({ ok: false, error: 'Failed to fetch CPCB air quality data' }, 502, origin);
    }
  };
}

export default {
  fetch: createCpcbRelayHandler(),
};
