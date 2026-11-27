import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { parseQueryParams, sendError, sendJson } from './lib/cors.ts';
import { checkRateLimit } from './lib/rateLimiter.ts';

const GeocodeQuerySchema = z.object({
  name: z.string().trim().min(2, 'Search query must be at least 2 characters long').max(100),
  count: z.coerce.number().int().min(1).max(10).default(5),
  language: z.string().default('en'),
});

interface OpenMeteoGeocodingItem {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  elevation?: number | null;
  country?: string;
  country_code?: string;
  admin1?: string;
  timezone?: string;
  population?: number | null;
}

interface OpenMeteoGeocodingResponse {
  results?: OpenMeteoGeocodingItem[];
  generationtime_ms?: number;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed. Use GET.');
  }

  const rate = checkRateLimit(req, { maxRequests: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return sendError(
      res,
      429,
      'Rate limit exceeded. Please wait before making more geocoding requests.',
      { resetMs: rate.resetMs }
    );
  }

  const params = parseQueryParams(req);
  const parsed = GeocodeQuerySchema.safeParse({
    name: params.get('name'),
    count: params.get('count') ?? undefined,
    language: params.get('language') ?? undefined,
  });

  if (!parsed.success) {
    return sendError(res, 400, 'Invalid query parameters', parsed.error.format());
  }

  const { name, count, language } = parsed.data;
  const upstreamUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
  upstreamUrl.searchParams.set('name', name);
  upstreamUrl.searchParams.set('count', String(count));
  upstreamUrl.searchParams.set('language', language);
  upstreamUrl.searchParams.set('format', 'json');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const upstreamRes = await fetch(upstreamUrl.toString(), {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'BreatheWiseAI/1.0',
      },
    });

    clearTimeout(timeoutId);

    if (!upstreamRes.ok) {
      if (upstreamRes.status === 429) {
        return sendError(res, 429, 'Upstream geocoding service rate limit reached. Please retry shortly.');
      }
      return sendError(
        res,
        502,
        `Upstream geocoding service responded with status ${upstreamRes.status}`
      );
    }

    const data = (await upstreamRes.json()) as OpenMeteoGeocodingResponse;
    const rawResults = data.results || [];

    const mappedResults = rawResults.map((item) => ({
      id: item.id,
      name: item.name,
      latitude: item.latitude,
      longitude: item.longitude,
      elevation: item.elevation ?? null,
      country: item.country,
      countryCode: item.country_code,
      admin1: item.admin1,
      timezone: item.timezone,
      population: item.population ?? null,
    }));

    sendJson(res, 200, {
      results: mappedResults,
      fetchedAt: new Date().toISOString(),
      source: 'Open-Meteo Geocoding API',
    });
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === 'AbortError') {
      return sendError(res, 504, 'Upstream geocoding request timed out after 8 seconds');
    }
    return sendError(res, 500, 'Failed to fetch geocoding data', {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}
