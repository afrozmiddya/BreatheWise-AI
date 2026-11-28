import { haversineDistanceKm } from './geo.ts';
import { buildStationIdentity } from './station-identity.ts';
import { calculatePollutantSubIndex, type CpcbPollutantKey } from '../../src/calculations/cpcb-aqi.ts';
import type { DataCompleteness } from '../../src/types/monitoring.ts';

export interface RawCpcbRecord {
  station_id?: string | number;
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
  observedAt: string | null;
  freshness: 'fresh' | 'aging' | 'stale' | 'unavailable';
  pollutants: NormalizedStationPollutant[];
  officialAqi: number | null;
  officialAqiStatus: 'insufficient_historical_hours' | 'valid' | 'unavailable';
  officialAqiNote: string;
  indicativeHourlyAqi: number | null;
  dominantPollutant: string | null;
}

export interface CpcbDiscoveryResult {
  ok: boolean;
  totalRecords: number;
  returnedRecords: number;
  stationCount: number;
  city: string | null;
  state: string | null;
  radiusKm: number;
  dataCompleteness: DataCompleteness;
  matchedCoordinates: { latitude: number; longitude: number } | null;
  stations: NormalizedStation[];
  provenance: {
    source: string;
    resourceId: string;
    kind: 'live';
    attribution: string;
    fetchedAt: string;
    dataTimestamp: string | null;
    freshness: 'fresh' | 'aging' | 'stale' | 'unavailable';
    limitations: string[];
  };
}

export const CPCB_RESOURCE_ID = '3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';
export const CPCB_UPSTREAM_URL = `https://api.data.gov.in/resource/${CPCB_RESOURCE_ID}`;
export const CPCB_MAX_PAGES = 6;

const CITY_ALIASES: Record<string, string> = {
  'new delhi': 'Delhi',
  'delhi ncr': 'Delhi',
  'national capital territory of delhi': 'Delhi',
  bangalore: 'Bengaluru',
  calcutta: 'Kolkata',
  bombay: 'Mumbai',
  madras: 'Chennai',
  gurgaon: 'Gurugram',
  pondicherry: 'Puducherry',
  trivandrum: 'Thiruvananthapuram',
  baroda: 'Vadodara',
  banaras: 'Varanasi',
  benares: 'Varanasi',
};

export function normalizeCpcbCityName(city: string | undefined): string | undefined {
  if (!city) return undefined;
  const trimmed = city.trim();
  if (!trimmed) return undefined;
  return CITY_ALIASES[trimmed.toLowerCase()] ?? trimmed;
}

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
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hours > 23 ||
    mins > 59 ||
    secs > 59
  ) {
    return null;
  }

  const utcCheck = new Date(Date.UTC(year, month - 1, day, hours, mins, secs));
  if (
    utcCheck.getUTCFullYear() !== year ||
    utcCheck.getUTCMonth() !== month - 1 ||
    utcCheck.getUTCDate() !== day
  ) {
    return null;
  }

  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  return new Date(utcCheck.getTime() - IST_OFFSET_MS);
}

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

export class CpcbUpstreamError extends Error {
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = 'CpcbUpstreamError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface CpcbDiscoveryParams {
  city?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  limit?: number;
  offset?: number;
}

export interface CpcbFetchOptions {
  maxRetries?: number;
  retryBackoffMs?: number;
  userAgent?: string;
}

function isRetryableStatus(status: number): boolean {
  return status >= 500 && status <= 599;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchCpcbPageWithRetry(
  url: string,
  options: Required<CpcbFetchOptions>
): Promise<RawCpcbResponse> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= options.maxRetries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const upstreamRes = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': options.userAgent,
        },
      });
      clearTimeout(timeoutId);

      if (!upstreamRes.ok) {
        if (upstreamRes.status === 429) {
          throw new CpcbUpstreamError(
            429,
            'Upstream data.gov.in rate limit reached. Please retry in a few moments.'
          );
        }
        if (upstreamRes.status === 401 || upstreamRes.status === 403) {
          throw new CpcbUpstreamError(
            502,
            'Upstream CPCB authentication failed. Verify that CPCB_API_KEY is valid on data.gov.in.'
          );
        }
        if (isRetryableStatus(upstreamRes.status) && attempt < options.maxRetries) {
          await delay(options.retryBackoffMs);
          continue;
        }
        throw new CpcbUpstreamError(
          502,
          `Upstream CPCB air quality service returned status ${upstreamRes.status}`
        );
      }

      const rawData = (await upstreamRes.json()) as RawCpcbResponse;
      if (!rawData || typeof rawData !== 'object' || !Array.isArray(rawData.records)) {
        throw new CpcbUpstreamError(
          502,
          'Upstream CPCB air quality service returned malformed payload'
        );
      }

      return rawData;
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      if (err instanceof CpcbUpstreamError) {
        if (attempt < options.maxRetries && err.statusCode >= 500 && !err.message.includes('authentication') && !err.message.includes('malformed')) {
          lastError = err;
          await delay(options.retryBackoffMs);
          continue;
        }
        throw err;
      }

      lastError = err;
      if (attempt < options.maxRetries) {
        await delay(options.retryBackoffMs);
        continue;
      }

      if (err instanceof Error && err.name === 'AbortError') {
        throw new CpcbUpstreamError(
          504,
          'Upstream CPCB data.gov.in request timed out after 10 seconds'
        );
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Upstream CPCB request failed');
}

export async function fetchCpcbDiscoveryWithKey(
  apiKey: string,
  params: CpcbDiscoveryParams,
  fetchOptions: CpcbFetchOptions = {}
): Promise<CpcbDiscoveryResult> {
  const options: Required<CpcbFetchOptions> = {
    maxRetries: fetchOptions.maxRetries ?? 0,
    retryBackoffMs: fetchOptions.retryBackoffMs ?? 350,
    userAgent: fetchOptions.userAgent ?? 'BreatheWiseAI/1.0',
  };

  const normalizedCity = normalizeCpcbCityName(params.city);
  const state = params.state?.trim() || undefined;
  const latitude = params.latitude;
  const longitude = params.longitude;
  const radiusKm = params.radiusKm ?? 70;
  const limit = params.limit ?? 100;
  const startOffset = params.offset ?? 0;

  const allRecords: RawCpcbRecord[] = [];
  let totalRecords = 0;
  let pagesFetched = 0;
  let currentOffset = startOffset;
  let partialDueToError = false;
  let truncatedByCap = false;

  while (pagesFetched < CPCB_MAX_PAGES) {
    const upstreamUrl = new URL(CPCB_UPSTREAM_URL);
    upstreamUrl.searchParams.set('api-key', apiKey);
    upstreamUrl.searchParams.set('format', 'json');
    upstreamUrl.searchParams.set('offset', String(currentOffset));
    upstreamUrl.searchParams.set('limit', String(limit));

    if (normalizedCity) {
      upstreamUrl.searchParams.set('filters[city]', normalizedCity);
    }
    if (state) {
      upstreamUrl.searchParams.set('filters[state]', state);
    }

    try {
      const rawData = await fetchCpcbPageWithRetry(upstreamUrl.toString(), options);
      const pageRecords = rawData.records || [];
      if (pagesFetched === 0) {
        totalRecords = rawData.total ?? pageRecords.length;
      }

      allRecords.push(...pageRecords);
      pagesFetched += 1;
      currentOffset += pageRecords.length;

      if (pageRecords.length < limit || currentOffset >= totalRecords) {
        break;
      }
      if (pagesFetched >= CPCB_MAX_PAGES && currentOffset < totalRecords) {
        truncatedByCap = true;
      }
    } catch (err: unknown) {
      if (pagesFetched > 0) {
        partialDueToError = true;
        break;
      }
      throw err;
    }
  }

  const stationMap = new Map<
    string,
    {
      stationId: string;
      stationName: string;
      city: string;
      state: string;
      country: string;
      latitude: number | null;
      longitude: number | null;
      lastUpdateStr: string;
      pollutantByKey: Map<string, NormalizedStationPollutant>;
    }
  >();

  for (const rec of allRecords) {
    const stationName = rec.station?.trim() || 'Unknown Station';
    const cityVal = rec.city?.trim() || normalizedCity || 'Unknown City';
    const stateVal = rec.state?.trim() || state || 'India';
    const countryVal = rec.country?.trim() || 'India';
    const lat = parseNumber(rec.latitude);
    const lon = parseNumber(rec.longitude);
    const lastUpdateStr = rec.last_update?.trim() || '';
    const identity = buildStationIdentity({
      provider: 'cpcb',
      providerStationId: rec.station_id ?? null,
      stationName,
      city: cityVal,
      region: stateVal,
      latitude: lat,
      longitude: lon,
    });

    if (!stationMap.has(identity.dedupKey)) {
      stationMap.set(identity.dedupKey, {
        stationId: identity.stationId,
        stationName,
        city: cityVal,
        state: stateVal,
        country: countryVal,
        latitude: lat,
        longitude: lon,
        lastUpdateStr,
        pollutantByKey: new Map(),
      });
    }

    const stationEntry = stationMap.get(identity.dedupKey)!;
    if (stationEntry.latitude === null && lat !== null) stationEntry.latitude = lat;
    if (stationEntry.longitude === null && lon !== null) stationEntry.longitude = lon;

    if (rec.pollutant_id) {
      const meta = mapPollutantMetadata(rec.pollutant_id);
      const min = parseNumber(rec.min_value);
      const max = parseNumber(rec.max_value);
      const avg = parseNumber(rec.avg_value);
      const isAvailable = avg !== null;

      let indicativeSubIndex: number | null = null;
      let category: string | null = null;

      if (isAvailable && meta.key !== 'unknown') {
        const subRes = calculatePollutantSubIndex(meta.key, {
          concentration: avg,
          validHoursCount: 24,
        });
        if (subRes.valid) {
          indicativeSubIndex = subRes.subIndex;
          category = subRes.category;
        }
      }

      const pollutantDedupKey = `${meta.key}:${rec.pollutant_id.trim().toUpperCase()}`;
      if (!stationEntry.pollutantByKey.has(pollutantDedupKey)) {
        stationEntry.pollutantByKey.set(pollutantDedupKey, {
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
  }

  const stations: NormalizedStation[] = [];
  for (const entry of stationMap.values()) {
    let distanceKm: number | null = null;
    if (
      latitude !== undefined &&
      longitude !== undefined &&
      entry.latitude !== null &&
      entry.longitude !== null
    ) {
      distanceKm = haversineDistanceKm(latitude, longitude, entry.latitude, entry.longitude);
      if (distanceKm > radiusKm) {
        continue;
      }
    }

    const updateDate = parseCpcbDate(entry.lastUpdateStr);
    const freshness = calculateStationFreshness(updateDate);
    const pollutants = Array.from(entry.pollutantByKey.values());

    let peakSubIndex: number | null = null;
    let dominantPollutant: string | null = null;

    for (const p of pollutants) {
      if (p.indicativeSubIndex !== null) {
        if (peakSubIndex === null || p.indicativeSubIndex > peakSubIndex) {
          peakSubIndex = p.indicativeSubIndex;
          dominantPollutant = p.label;
        }
      }
    }

    stations.push({
      stationId: entry.stationId,
      stationName: entry.stationName,
      city: entry.city,
      state: entry.state,
      country: entry.country,
      latitude: entry.latitude,
      longitude: entry.longitude,
      distanceKm,
      lastUpdate: entry.lastUpdateStr,
      observedAt: updateDate ? updateDate.toISOString() : null,
      freshness,
      pollutants,
      officialAqi: null,
      officialAqiStatus: 'insufficient_historical_hours',
      officialAqiNote:
        'Official 24-hour CPCB AQI requires 16+ continuous hourly records per CPCB NAQI methodology. Individual live 1-hour sensor concentrations are displayed below.',
      indicativeHourlyAqi: peakSubIndex,
      dominantPollutant,
    });
  }

  stations.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.distanceKm !== null) return -1;
    if (b.distanceKm !== null) return 1;
    return a.stationName.localeCompare(b.stationName);
  });

  const dataCompleteness: DataCompleteness =
    partialDueToError || truncatedByCap ? 'partial' : 'complete';

  return {
    ok: true,
    totalRecords,
    returnedRecords: allRecords.length,
    stationCount: stations.length,
    city: normalizedCity || null,
    state: state || null,
    radiusKm,
    dataCompleteness,
    matchedCoordinates:
      latitude !== undefined && longitude !== undefined ? { latitude, longitude } : null,
    stations,
    provenance: {
      source: 'Central Pollution Control Board (CPCB) / data.gov.in',
      resourceId: CPCB_RESOURCE_ID,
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
  };
}
