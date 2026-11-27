import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { parseQueryParams, sendError, sendJson } from './lib/cors.ts';
import { checkRateLimit } from './lib/rateLimiter.ts';
import { calculatePollutantSubIndex, type CpcbPollutantKey } from '../src/calculations/cpcb-aqi.ts';

/**
 * Zod validation schema for CPCB Air Quality query parameters
 */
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
  radiusKm: z.coerce.number().min(1).max(200).default(50),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

interface RawCpcbRecord {
  country?: string;
  state?: string;
  city?: string;
  station?: string;
  last_update?: string;
  latitude?: string | number;
  longitude?: string | number;
  pollutant_id?: string;
  min_value?: string | number | null;
  max_value?: string | number | null;
  avg_value?: string | number | null;
}

interface RawCpcbResponse {
  status?: string;
  total?: number;
  count?: number;
  records?: RawCpcbRecord[];
  message?: string;
}

export interface NormalizedStationPollutant {
  pollutantId: string;
  key: CpcbPollutantKey | 'unknown';
  label: string;
  unit: string;
  min: number | null;
  max: number | null;
  avg: number | null;
  indicativeSubIndex: number | null;
  category: string | null;
  status: 'available' | 'unavailable';
}

export interface NormalizedStation {
  stationId: string;
  stationName: string;
  city: string;
  state: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  lastUpdate: string;
  freshness: 'fresh' | 'aging' | 'stale' | 'unavailable';
  pollutants: NormalizedStationPollutant[];
  /**
   * Official CPCB 24-hour AQI requires 16+ continuous hours.
   * Real-time snapshot feeds only offer the latest hourly observation,
   * so official 24-hr AQI cannot be certified.
   */
  officialAqi: number | null;
  officialAqiStatus: 'insufficient_historical_hours' | 'valid' | 'unavailable';
  officialAqiNote: string;
  /**
   * 1-Hour snapshot indicative peak sub-index (for real-time intensity observation only)
   */
  indicativeHourlyAqi: number | null;
  dominantPollutant: string | null;
}

/**
 * Safely resolves CPCB_API_KEY from environment or .env.local
 */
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

/**
 * Calculates Haversine distance in kilometers between two lat/lon coordinates
 */
function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

/**
 * Parses CPCB last_update date string (DD-MM-YYYY HH:mm:ss) explicitly in Asia/Kolkata (UTC+05:30).
 * Does not depend on the server machine's local timezone.
 */
export function parseCpcbDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr || dateStr === 'NA') return null;
  const match = dateStr.trim().match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const hours = Number(match[4]);
  const mins = Number(match[5]);
  const secs = Number(match[6]);

  if (
    month < 1 || month > 12 ||
    day < 1 || day > 31 ||
    hours > 23 || mins > 59 || secs > 59
  ) {
    return null;
  }

  // Validate no calendar rollover (e.g., 31-02-2026 -> Mar 3) using UTC
  const utcCheck = new Date(Date.UTC(year, month - 1, day, hours, mins, secs));
  if (
    utcCheck.getUTCFullYear() !== year ||
    utcCheck.getUTCMonth() !== month - 1 ||
    utcCheck.getUTCDate() !== day
  ) {
    return null;
  }

  // IST (Asia/Kolkata) is permanently UTC+05:30 with no DST
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  return new Date(utcCheck.getTime() - IST_OFFSET_MS);
}

/**
 * Classifies CPCB observation freshness:
 * - fresh: age < 2 hours
 * - aging: 2 hours <= age < 4 hours
 * - stale: age >= 4 hours
 * - unavailable: missing, invalid, or future timestamp
 */
export function calculateStationFreshness(
  date: Date | null,
  nowMs: number = Date.now()
): 'fresh' | 'aging' | 'stale' | 'unavailable' {
  if (!date || Number.isNaN(date.getTime())) return 'unavailable';
  const diffMs = nowMs - date.getTime();
  if (diffMs < 0) return 'unavailable';
  const diffHours = diffMs / (1000 * 60 * 60);
  if (diffHours < 2) return 'fresh';
  if (diffHours < 4) return 'aging';
  return 'stale';
}

function parseNumber(val: string | number | null | undefined): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const trimmed = val.trim();
  if (trimmed === '' || trimmed === 'NA' || trimmed === 'null') return null;
  const parsed = parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapPollutantMetadata(rawId: string): {
  key: CpcbPollutantKey | 'unknown';
  label: string;
  unit: string;
} {
  const norm = rawId.trim().toUpperCase();
  switch (norm) {
    case 'PM2.5':
    case 'PM25':
      return { key: 'pm2_5', label: 'PM2.5 (Fine Particulates)', unit: 'µg/m³' };
    case 'PM10':
      return { key: 'pm10', label: 'PM10 (Coarse Particulates)', unit: 'µg/m³' };
    case 'NO2':
      return { key: 'nitrogen_dioxide', label: 'NO₂ (Nitrogen Dioxide)', unit: 'µg/m³' };
    case 'SO2':
      return { key: 'sulphur_dioxide', label: 'SO₂ (Sulphur Dioxide)', unit: 'µg/m³' };
    case 'CO':
      return { key: 'carbon_monoxide', label: 'CO (Carbon Monoxide)', unit: 'mg/m³' };
    case 'OZONE':
    case 'O3':
      return { key: 'ozone', label: 'O₃ (Surface Ozone)', unit: 'µg/m³' };
    case 'NH3':
      return { key: 'ammonia', label: 'NH₃ (Ammonia)', unit: 'µg/m³' };
    case 'PB':
    case 'LEAD':
      return { key: 'lead', label: 'Pb (Lead)', unit: 'µg/m³' };
    default:
      return { key: 'unknown', label: rawId, unit: 'µg/m³' };
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed. Use GET.');
  }

  // Rate limiting (60 requests per minute per IP)
  const rate = checkRateLimit(req, { maxRequests: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return sendError(
      res,
      429,
      'Rate limit exceeded. Please wait a moment before requesting CPCB air quality data.'
    );
  }

  const apiKey = resolveCpcbApiKey();
  if (!apiKey) {
    return sendError(
      res,
      503,
      'CPCB API key is not configured on the server. Set CPCB_API_KEY in .env.local or production environment variables.',
      { code: 'CPCB_KEY_MISSING' }
    );
  }

  const queryParams = parseQueryParams(req);
  const parsed = CpcbQuerySchema.safeParse({
    city: queryParams.get('city') ?? undefined,
    state: queryParams.get('state') ?? undefined,
    latitude: queryParams.get('latitude') ?? undefined,
    longitude: queryParams.get('longitude') ?? undefined,
    radiusKm: queryParams.get('radiusKm') ?? undefined,
    limit: queryParams.get('limit') ?? undefined,
    offset: queryParams.get('offset') ?? undefined,
  });

  if (!parsed.success) {
    return sendError(res, 400, 'Invalid query parameters', parsed.error.format());
  }

  const { city, state, latitude, longitude, radiusKm, limit, offset } = parsed.data;

  // Safe query construction using URLSearchParams
  const upstreamUrl = new URL(
    'https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69'
  );
  upstreamUrl.searchParams.set('api-key', apiKey);
  upstreamUrl.searchParams.set('format', 'json');
  upstreamUrl.searchParams.set('offset', String(offset));
  upstreamUrl.searchParams.set('limit', String(limit));

  if (city) {
    upstreamUrl.searchParams.set('filters[city]', city);
  }
  if (state) {
    upstreamUrl.searchParams.set('filters[state]', state);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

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
        return sendError(
          res,
          429,
          'Upstream data.gov.in rate limit reached. Please retry in a few moments.'
        );
      }
      if (upstreamRes.status === 401 || upstreamRes.status === 403) {
        return sendError(
          res,
          502,
          'Upstream CPCB authentication failed. Verify that CPCB_API_KEY is valid on data.gov.in.'
        );
      }
      return sendError(
        res,
        502,
        `Upstream CPCB air quality service returned status ${upstreamRes.status}`
      );
    }

    const rawData = (await upstreamRes.json()) as RawCpcbResponse;
    const rawRecords = rawData.records || [];

    // Group records by station
    const stationMap = new Map<string, {
      stationName: string;
      city: string;
      state: string;
      country: string;
      latitude: number | null;
      longitude: number | null;
      lastUpdateStr: string;
      pollutants: NormalizedStationPollutant[];
    }>();

    for (const rec of rawRecords) {
      const stationName = rec.station?.trim() || 'Unknown Station';
      const cityVal = rec.city?.trim() || city || 'Unknown City';
      const stateVal = rec.state?.trim() || state || 'India';
      const countryVal = rec.country?.trim() || 'India';
      const lat = parseNumber(rec.latitude);
      const lon = parseNumber(rec.longitude);
      const lastUpdateStr = rec.last_update?.trim() || '';

      if (!stationMap.has(stationName)) {
        stationMap.set(stationName, {
          stationName,
          city: cityVal,
          state: stateVal,
          country: countryVal,
          latitude: lat,
          longitude: lon,
          lastUpdateStr,
          pollutants: [],
        });
      }

      const stationEntry = stationMap.get(stationName)!;

      if (rec.pollutant_id) {
        const meta = mapPollutantMetadata(rec.pollutant_id);
        const min = parseNumber(rec.min_value);
        const max = parseNumber(rec.max_value);
        const avg = parseNumber(rec.avg_value);
        const isAvailable = avg !== null;

        // Compute 1-hour indicative sub-index (if known pollutant)
        let indicativeSubIndex: number | null = null;
        let category: string | null = null;

        if (isAvailable && meta.key !== 'unknown') {
          // Use our verified sub-index formula with 24 hours assumed for indicative scaling
          const subRes = calculatePollutantSubIndex(meta.key, {
            concentration: avg,
            validHoursCount: 24, // Evaluates raw concentration against official CPCB breakpoints
          });
          if (subRes.valid) {
            indicativeSubIndex = subRes.subIndex;
            category = subRes.category;
          }
        }

        stationEntry.pollutants.push({
          pollutantId: rec.pollutant_id,
          key: meta.key,
          label: meta.label,
          unit: meta.unit,
          min,
          max,
          avg,
          indicativeSubIndex,
          category,
          status: isAvailable ? 'available' : 'unavailable',
        });
      }
    }

    // Convert grouped stations to array & compute distances / freshness
    const stations: NormalizedStation[] = [];

    for (const [stationName, entry] of stationMap.entries()) {
      let distanceKm: number | null = null;
      if (
        latitude !== undefined &&
        longitude !== undefined &&
        entry.latitude !== null &&
        entry.longitude !== null
      ) {
        distanceKm = haversineDistanceKm(latitude, longitude, entry.latitude, entry.longitude);
        // Filter out if beyond requested radius unless city matches explicitly
        if (distanceKm > radiusKm && !city) {
          continue;
        }
      }

      const updateDate = parseCpcbDate(entry.lastUpdateStr);
      const freshness = calculateStationFreshness(updateDate);

      // Determine indicative peak sub-index
      let peakSubIndex: number | null = null;
      let dominantPollutant: string | null = null;

      for (const p of entry.pollutants) {
        if (p.indicativeSubIndex !== null) {
          if (peakSubIndex === null || p.indicativeSubIndex > peakSubIndex) {
            peakSubIndex = p.indicativeSubIndex;
            dominantPollutant = p.label;
          }
        }
      }

      stations.push({
        stationId: stationName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        stationName,
        city: entry.city,
        state: entry.state,
        country: entry.country,
        latitude: entry.latitude,
        longitude: entry.longitude,
        distanceKm,
        lastUpdate: entry.lastUpdateStr,
        freshness,
        pollutants: entry.pollutants,
        officialAqi: null, // Strictly enforced: single-hour snapshot cannot claim 24h official AQI
        officialAqiStatus: 'insufficient_historical_hours',
        officialAqiNote:
          'Official 24-hour CPCB AQI requires 16+ continuous hourly records per CPCB NAQI methodology. Individual live 1-hour sensor concentrations are displayed below.',
        indicativeHourlyAqi: peakSubIndex,
        dominantPollutant,
      });
    }

    // Sort stations: closest distance first (or alphabetically if no distance)
    stations.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      return a.stationName.localeCompare(b.stationName);
    });

    sendJson(res, 200, {
      ok: true,
      totalRecords: rawData.total || rawRecords.length,
      returnedRecords: rawRecords.length,
      stationCount: stations.length,
      city: city || null,
      state: state || null,
      matchedCoordinates:
        latitude !== undefined && longitude !== undefined ? { latitude, longitude } : null,
      stations,
      provenance: {
        source: 'Central Pollution Control Board (CPCB) / data.gov.in',
        resourceId: '3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69',
        kind: 'live',
        attribution:
          'Data published by Central Pollution Control Board and State Pollution Control Boards via Open Government Data Platform India',
        fetchedAt: new Date().toISOString(),
        dataTimestamp: stations.length > 0 ? stations[0].lastUpdate : null,
        freshness: stations.length > 0 ? stations[0].freshness : 'unavailable',
        limitations: [
          'Station readings reflect ground-level sensor measurements at specific monitoring stations, not continuous street-level coverage.',
          'Readings represent the latest reported hourly snapshot; official 24-hour CPCB AQI is certified only when 16+ continuous hourly samples are aggregated.',
        ],
      },
    });
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === 'AbortError') {
      return sendError(res, 504, 'Upstream CPCB data.gov.in request timed out after 10 seconds');
    }
    const rawMsg = err instanceof Error ? err.message : 'Unknown error';
    const sanitizedMsg = rawMsg
      .replace(/api-key=[^&\s]+/gi, 'api-key=[REDACTED]')
      .replace(/https?:\/\/[^\s]+/gi, '[URL_REDACTED]');
    console.error('[CPCB API Error]', err instanceof Error ? err.name : 'Error', sanitizedMsg);
    return sendError(res, 500, 'Failed to fetch CPCB air quality data');
  }
}
