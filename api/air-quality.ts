import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { parseQueryParams, sendError, sendJson } from './lib/cors.ts';
import { checkRateLimit } from './lib/rateLimiter.ts';

const requiredCoord = (min: number, max: number) =>
  z.preprocess(
    (val) =>
      val === null || val === undefined || (typeof val === 'string' && val.trim() === '')
        ? undefined
        : val,
    z.coerce.number().finite().min(min).max(max)
  );

const AirQualityQuerySchema = z.object({
  latitude: requiredCoord(-90, 90),
  longitude: requiredCoord(-180, 180),
  timezone: z.string().default('auto'),
  forecastDays: z.coerce.number().int().min(1).max(7).default(3),
});

interface OpenMeteoHourlyAqi {
  time: string[];
  us_aqi?: (number | null)[];
  european_aqi?: (number | null)[];
  pm2_5?: (number | null)[];
  pm10?: (number | null)[];
  ozone?: (number | null)[];
  nitrogen_dioxide?: (number | null)[];
  sulphur_dioxide?: (number | null)[];
  carbon_monoxide?: (number | null)[];
}

interface OpenMeteoCurrentAqi {
  time?: string;
  us_aqi?: number | null;
  european_aqi?: number | null;
  pm2_5?: number | null;
  pm10?: number | null;
  ozone?: number | null;
  nitrogen_dioxide?: number | null;
  sulphur_dioxide?: number | null;
  carbon_monoxide?: number | null;
}

interface OpenMeteoAirQualityResponse {
  latitude: number;
  longitude: number;
  timezone: string;
  current?: OpenMeteoCurrentAqi;
  hourly?: OpenMeteoHourlyAqi;
}

function calculateFreshness(dataTimestamp: string | null | undefined): 'fresh' | 'aging' | 'stale' | 'unavailable' {
  if (!dataTimestamp) return 'unavailable';
  try {
    const dataTime = new Date(dataTimestamp).getTime();
    const now = Date.now();
    const diffHours = (now - dataTime) / (1000 * 60 * 60);

    if (diffHours < 3) return 'fresh';
    if (diffHours < 8) return 'aging';
    return 'stale';
  } catch {
    return 'unavailable';
  }
}

function isIndianSubcontinent(lat: number, lon: number): boolean {
  return lat >= 6.5 && lat <= 37.5 && lon >= 68.0 && lon <= 97.5;
}

function isEuropeanDomain(lat: number, lon: number): boolean {
  return lat >= 35.0 && lat <= 71.0 && lon >= -25.0 && lon <= 45.0;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed. Use GET.');
  }

  const rate = checkRateLimit(req, { maxRequests: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return sendError(res, 429, 'Rate limit exceeded. Please wait a moment before refreshing air quality data.');
  }

  const params = parseQueryParams(req);
  const parsed = AirQualityQuerySchema.safeParse({
    latitude: params.get('latitude'),
    longitude: params.get('longitude'),
    timezone: params.get('timezone') ?? undefined,
    forecastDays: params.get('forecastDays') ?? undefined,
  });

  if (!parsed.success) {
    return sendError(res, 400, 'Invalid query parameters', parsed.error.format());
  }

  const { latitude, longitude, timezone, forecastDays } = parsed.data;

  // Upstream Open-Meteo Air Quality URL
  const upstreamUrl = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
  upstreamUrl.searchParams.set('latitude', String(latitude));
  upstreamUrl.searchParams.set('longitude', String(longitude));
  upstreamUrl.searchParams.set('timezone', timezone);
  upstreamUrl.searchParams.set('forecast_days', String(forecastDays));
  upstreamUrl.searchParams.set(
    'current',
    'us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide'
  );
  upstreamUrl.searchParams.set(
    'hourly',
    'us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide'
  );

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
        return sendError(res, 429, 'Upstream air quality API rate limit reached. Please retry in a few moments.');
      }
      return sendError(res, 502, `Upstream air quality service returned status ${upstreamRes.status}`);
    }

    const data = (await upstreamRes.json()) as OpenMeteoAirQualityResponse;
    const fetchedAt = new Date().toISOString();
    const current = data.current || {};
    const hourly = data.hourly || { time: [] };

    // Determine spatial and temporal resolution
    const inEurope = isEuropeanDomain(latitude, longitude);
    const inIndia = isIndianSubcontinent(latitude, longitude);

    const modelResolutionKm = inEurope ? 11 : 45;
    const modelDomain = inEurope
      ? 'Copernicus CAMS European Regional Ensemble (~11 km)'
      : 'Copernicus CAMS Global Atmospheric Model (~45 km)';

    // Check forecast step interval
    let temporalResolution: 'hourly' | 'three_hourly' = 'hourly';
    if (hourly.time.length >= 2) {
      const t0 = new Date(hourly.time[0]).getTime();
      const t1 = new Date(hourly.time[1]).getTime();
      const stepHours = Math.round((t1 - t0) / (1000 * 60 * 60));
      if (stepHours >= 3) {
        temporalResolution = 'three_hourly';
      }
    }

    // Build pollutant readings (never converting nulls to 0)
    const missingFields: string[] = [];
    const getPollutant = (
      key:
        | 'pm2_5'
        | 'pm10'
        | 'ozone'
        | 'nitrogen_dioxide'
        | 'sulphur_dioxide'
        | 'carbon_monoxide',
      label: string,
      unit: string
    ) => {
      const val = current[key];
      const isAvailable = val !== undefined && val !== null && Number.isFinite(val);
      if (!isAvailable) {
        missingFields.push(key);
      }
      return {
        key,
        label,
        value: isAvailable ? val : null,
        unit,
        status: isAvailable ? ('available' as const) : ('unavailable' as const),
      };
    };

    const pollutants = [
      getPollutant('pm2_5', 'PM2.5 (Fine Particulates)', 'µg/m³'),
      getPollutant('pm10', 'PM10 (Coarse Particulates)', 'µg/m³'),
      getPollutant('nitrogen_dioxide', 'NO₂ (Nitrogen Dioxide)', 'µg/m³'),
      getPollutant('ozone', 'O₃ (Surface Ozone)', 'µg/m³'),
      getPollutant('sulphur_dioxide', 'SO₂ (Sulphur Dioxide)', 'µg/m³'),
      getPollutant('carbon_monoxide', 'CO (Carbon Monoxide)', 'µg/m³'),
    ];

    // Build hourly points
    const hourlyPoints = hourly.time.map((time, idx) => ({
      time,
      usAqi: hourly.us_aqi?.[idx] ?? null,
      europeanAqi: hourly.european_aqi?.[idx] ?? null,
      pm2_5: hourly.pm2_5?.[idx] ?? null,
      pm10: hourly.pm10?.[idx] ?? null,
      ozone: hourly.ozone?.[idx] ?? null,
      nitrogen_dioxide: hourly.nitrogen_dioxide?.[idx] ?? null,
      sulphur_dioxide: hourly.sulphur_dioxide?.[idx] ?? null,
      carbon_monoxide: hourly.carbon_monoxide?.[idx] ?? null,
    }));

    // Limitations array grounded in scientific reality
    const limitations = [
      `Model spatial resolution is approximately ${modelResolutionKm} km. Regional atmospheric models cannot resolve hyper-local street-level emissions, narrow urban street canyons, or specific traffic intersections.`,
      'Readings represent regional atmospheric model estimates, not localized ground sensor measurements.',
      'Surface measurements and models cannot definitively confirm atmospheric temperature inversions without vertical soundings.',
    ];

    if (inIndia) {
      limitations.push(
        'For Indian locations: Official CPCB monitoring station readings require station telemetry via data.gov.in. When unavailable, Copernicus CAMS model estimates (~45 km grid) are presented.'
      );
    }

    const freshness = calculateFreshness(current.time);

    sendJson(res, 200, {
      latitude: data.latitude,
      longitude: data.longitude,
      timezone: data.timezone,
      currentTime: current.time ?? null,
      temporalResolution,
      modelResolutionKm,
      usAqi: current.us_aqi ?? null,
      europeanAqi: current.european_aqi ?? null,
      indianCpcbAqi: null, // Model output cannot be relabeled as official Indian CPCB AQI
      cpcbStation: null,
      pollutants,
      hourly: hourlyPoints,
      missingFields,
      provenance: {
        source: 'Open-Meteo Air Quality API / Copernicus CAMS',
        attribution: 'Contains modified Copernicus Atmosphere Monitoring Service information [2026]',
        kind: 'estimate',
        fetchedAt,
        dataTimestamp: current.time ?? null,
        freshness,
        modelDomain,
        resolutionNote: `~${modelResolutionKm} km grid resolution (${temporalResolution === 'three_hourly' ? '3-hourly' : 'hourly'} steps)`,
        limitations,
      },
    });
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === 'AbortError') {
      return sendError(res, 504, 'Upstream air quality request timed out after 10 seconds');
    }
    const rawMsg = err instanceof Error ? err.message : 'Unknown error';
    const sanitizedMsg = rawMsg
      .replace(/(?:api[-_]?key|token|secret)=[^&\s]+/gi, '[CREDENTIAL_REDACTED]')
      .replace(/https?:\/\/[^\s]+/gi, '[URL_REDACTED]')
      .replace(/[A-Za-z]:\\[^\s]+|\/(?:[^\s/]+\/)+[^\s]+/g, '[PATH_REDACTED]');
    console.error('[Air Quality API Error]', err instanceof Error ? err.name : 'Error', sanitizedMsg);
    return sendError(res, 500, 'Failed to fetch air quality data');
  }
}
