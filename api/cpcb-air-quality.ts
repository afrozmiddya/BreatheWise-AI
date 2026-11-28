import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { parseQueryParams, sendError, sendJson } from './lib/cors.ts';
import { checkRateLimit } from './lib/rateLimiter.ts';
import {
  calculateStationFreshness,
  CpcbUpstreamError,
  fetchCpcbDiscoveryWithKey,
  normalizeCpcbCityName,
  parseCpcbDate,
  type CpcbDiscoveryParams,
  type CpcbDiscoveryResult,
  type NormalizedStation,
  type NormalizedStationPollutant,
} from './lib/cpcb-core.ts';

export {
  calculateStationFreshness,
  CpcbUpstreamError,
  normalizeCpcbCityName,
  parseCpcbDate,
  type CpcbDiscoveryParams,
  type CpcbDiscoveryResult,
  type NormalizedStation,
  type NormalizedStationPollutant,
};

const optionalCoord = (min: number, max: number) =>
  z.preprocess(
    (val) =>
      val === null || val === undefined || (typeof val === 'string' && val.trim() === '')
        ? undefined
        : val,
    z.coerce.number().finite().min(min).max(max).optional()
  );

const CpcbQuerySchema = z.object({
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  latitude: optionalCoord(-90, 90),
  longitude: optionalCoord(-180, 180),
  radiusKm: z.coerce.number().min(1).max(200).default(70),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

const CPCB_CACHE_TTL_MS = 5 * 60 * 1000;
const cpcbCache = new Map<string, { expiresAt: number; payload: CpcbDiscoveryResult }>();

export function clearCpcbCache(): void {
  cpcbCache.clear();
}

function resolveCpcbApiKey(): string | null {
  if (process.env.CPCB_API_KEY && process.env.CPCB_API_KEY !== 'your_cpcb_api_key_here') {
    return process.env.CPCB_API_KEY.trim();
  }

  try {
    const envLocalPath = path.resolve(process.cwd(), '.env.local');
    if (fs.existsSync(envLocalPath)) {
      const content = fs.readFileSync(envLocalPath, 'utf8');
      const match = content.match(/CPCB_API_KEY=([^\r\n#]+)/);
      if (match && match[1].trim() && match[1].trim() !== 'your_cpcb_api_key_here') {
        return match[1].trim();
      }
    }
  } catch {
    // Ignore file read error in sandboxed or serverless environments
  }

  return null;
}

export async function fetchCpcbDiscovery(
  params: CpcbDiscoveryParams
): Promise<CpcbDiscoveryResult> {
  const apiKey = resolveCpcbApiKey();
  if (!apiKey) {
    throw new CpcbUpstreamError(
      503,
      'CPCB API key is not configured on the server. Set CPCB_API_KEY in .env.local or production environment variables.',
      { code: 'CPCB_KEY_MISSING' }
    );
  }

  const normalizedCity = normalizeCpcbCityName(params.city);
  const state = params.state?.trim() || undefined;
  const latitude = params.latitude;
  const longitude = params.longitude;
  const radiusKm = params.radiusKm ?? 70;
  const limit = params.limit ?? 100;
  const startOffset = params.offset ?? 0;

  const cacheKey = [
    normalizedCity ?? '',
    state ?? '',
    latitude !== undefined ? latitude.toFixed(3) : '',
    longitude !== undefined ? longitude.toFixed(3) : '',
    radiusKm,
    limit,
    startOffset,
  ].join('|');

  const cached = cpcbCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const result = await fetchCpcbDiscoveryWithKey(apiKey, params, {
    maxRetries: 0,
    userAgent: 'BreatheWiseAI/1.0',
  });

  if (result.dataCompleteness === 'complete') {
    cpcbCache.set(cacheKey, { expiresAt: Date.now() + CPCB_CACHE_TTL_MS, payload: result });
  }

  return result;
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
      'Rate limit exceeded. Please wait a moment before requesting CPCB air quality data.'
    );
  }

  const queryParams = parseQueryParams(req);
  const parsed = CpcbQuerySchema.safeParse({
    city: queryParams.get('city') ?? undefined,
    state: queryParams.get('state') ?? undefined,
    latitude: queryParams.get('latitude'),
    longitude: queryParams.get('longitude'),
    radiusKm: queryParams.get('radiusKm') ?? undefined,
    limit: queryParams.get('limit') ?? undefined,
    offset: queryParams.get('offset') ?? undefined,
  });

  if (!parsed.success) {
    return sendError(res, 400, 'Invalid query parameters', parsed.error.format());
  }

  try {
    const payload = await fetchCpcbDiscovery(parsed.data);
    sendJson(res, 200, payload);
  } catch (err: unknown) {
    if (err instanceof CpcbUpstreamError) {
      return sendError(res, err.statusCode, err.message, err.details);
    }
    const rawMsg = err instanceof Error ? err.message : 'Unknown error';
    const sanitizedMsg = rawMsg
      .replace(/api-key=[^&\s]+/gi, 'api-key=[REDACTED]')
      .replace(/https?:\/\/[^\s]+/gi, '[URL_REDACTED]');
    console.error('[CPCB API Error]', err instanceof Error ? err.name : 'Error', sanitizedMsg);
    return sendError(res, 500, 'Failed to fetch CPCB air quality data');
  }
}
