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

const WeatherQuerySchema = z.object({
  latitude: requiredCoord(-90, 90),
  longitude: requiredCoord(-180, 180),
  timezone: z.string().default('auto'),
  forecastDays: z.coerce.number().int().min(1).max(7).default(3),
});

interface OpenMeteoWeatherResponse {
  latitude: number;
  longitude: number;
  timezone: string;
  current?: {
    time?: string;
    temperature_2m?: number | null;
    relative_humidity_2m?: number | null;
    apparent_temperature?: number | null;
    precipitation?: number | null;
    weather_code?: number | null;
    surface_pressure?: number | null;
    wind_speed_10m?: number | null;
    wind_direction_10m?: number | null;
    wind_gusts_10m?: number | null;
  };
  hourly?: {
    time: string[];
    temperature_2m?: (number | null)[];
    relative_humidity_2m?: (number | null)[];
    precipitation?: (number | null)[];
    surface_pressure?: (number | null)[];
    wind_speed_10m?: (number | null)[];
  };
  daily?: {
    time: string[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    sunrise?: string[];
    sunset?: string[];
    precipitation_sum?: (number | null)[];
    wind_speed_10m_max?: (number | null)[];
  };
}

function calculateFreshness(timestamp: string | null | undefined): 'fresh' | 'aging' | 'stale' | 'unavailable' {
  if (!timestamp) return 'unavailable';
  try {
    const diffHours = (Date.now() - new Date(timestamp).getTime()) / (1000 * 60 * 60);
    if (diffHours < 2) return 'fresh';
    if (diffHours < 6) return 'aging';
    return 'stale';
  } catch {
    return 'unavailable';
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed. Use GET.');
  }

  const rate = checkRateLimit(req, { maxRequests: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return sendError(res, 429, 'Rate limit exceeded. Please wait a moment before requesting weather data.');
  }

  const params = parseQueryParams(req);
  const parsed = WeatherQuerySchema.safeParse({
    latitude: params.get('latitude'),
    longitude: params.get('longitude'),
    timezone: params.get('timezone') ?? undefined,
    forecastDays: params.get('forecastDays') ?? undefined,
  });

  if (!parsed.success) {
    return sendError(res, 400, 'Invalid query parameters', parsed.error.format());
  }

  const { latitude, longitude, timezone, forecastDays } = parsed.data;

  const upstreamUrl = new URL('https://api.open-meteo.com/v1/forecast');
  upstreamUrl.searchParams.set('latitude', String(latitude));
  upstreamUrl.searchParams.set('longitude', String(longitude));
  upstreamUrl.searchParams.set('timezone', timezone);
  upstreamUrl.searchParams.set('forecast_days', String(forecastDays));
  upstreamUrl.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m'
  );
  upstreamUrl.searchParams.set(
    'hourly',
    'temperature_2m,relative_humidity_2m,precipitation,surface_pressure,wind_speed_10m'
  );
  upstreamUrl.searchParams.set(
    'daily',
    'temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,wind_speed_10m_max'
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
        return sendError(res, 429, 'Upstream weather service rate limit reached. Please retry in a moment.');
      }
      return sendError(res, 502, `Upstream weather service returned status ${upstreamRes.status}`);
    }

    const data = (await upstreamRes.json()) as OpenMeteoWeatherResponse;
    const fetchedAt = new Date().toISOString();
    const current = data.current || {};
    const hourly = data.hourly || { time: [] };
    const daily = data.daily || { time: [] };

    const hourlyPoints = hourly.time.map((time, idx) => ({
      time,
      temperatureC: hourly.temperature_2m?.[idx] ?? null,
      relativeHumidityPct: hourly.relative_humidity_2m?.[idx] ?? null,
      windSpeedKmh: hourly.wind_speed_10m?.[idx] ?? null,
      surfacePressureHpa: hourly.surface_pressure?.[idx] ?? null,
      precipitationMm: hourly.precipitation?.[idx] ?? null,
    }));

    const dailyPoints = daily.time.map((date, idx) => ({
      date,
      tempMaxC: daily.temperature_2m_max?.[idx] ?? null,
      tempMinC: daily.temperature_2m_min?.[idx] ?? null,
      sunrise: daily.sunrise?.[idx] ?? null,
      sunset: daily.sunset?.[idx] ?? null,
      precipitationSumMm: daily.precipitation_sum?.[idx] ?? null,
      windSpeedMaxKmh: daily.wind_speed_10m_max?.[idx] ?? null,
    }));

    sendJson(res, 200, {
      latitude: data.latitude,
      longitude: data.longitude,
      timezone: data.timezone,
      current: {
        time: current.time ?? null,
        temperatureC: current.temperature_2m ?? null,
        apparentTemperatureC: current.apparent_temperature ?? null,
        relativeHumidityPct: current.relative_humidity_2m ?? null,
        windSpeedKmh: current.wind_speed_10m ?? null,
        windDirectionDeg: current.wind_direction_10m ?? null,
        windGustsKmh: current.wind_gusts_10m ?? null,
        surfacePressureHpa: current.surface_pressure ?? null,
        precipitationMm: current.precipitation ?? null,
        weatherCode: current.weather_code ?? null,
      },
      hourly: hourlyPoints,
      daily: dailyPoints,
      provenance: {
        source: 'Open-Meteo Weather API (ECMWF & Global NWP)',
        attribution: 'Weather data by Open-Meteo under CC BY 4.0',
        kind: 'live',
        fetchedAt,
        dataTimestamp: current.time ?? null,
        freshness: calculateFreshness(current.time),
        resolutionNote: 'Numerical weather prediction model output (~10 km resolution)',
        limitations: [
          'Surface wind speed and pressure provide dispersion context, but cannot confirm temperature inversion without atmospheric sounding measurements.',
          'Local microclimates (such as valley fog or street heat islands) may vary from model grid averages.',
        ],
      },
    });
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === 'AbortError') {
      return sendError(res, 504, 'Upstream weather request timed out after 10 seconds');
    }
    const rawMsg = err instanceof Error ? err.message : 'Unknown error';
    const sanitizedMsg = rawMsg
      .replace(/(?:api[-_]?key|token|secret)=[^&\s]+/gi, '[CREDENTIAL_REDACTED]')
      .replace(/https?:\/\/[^\s]+/gi, '[URL_REDACTED]')
      .replace(/[A-Za-z]:\\[^\s]+|\/(?:[^\s/]+\/)+[^\s]+/g, '[PATH_REDACTED]');
    console.error('[Weather API Error]', err instanceof Error ? err.name : 'Error', sanitizedMsg);
    return sendError(res, 500, 'Failed to fetch weather forecast');
  }
}
