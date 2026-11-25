import { WeatherSnapshotSchema, type WeatherSnapshot } from '@/types';
import { apiFetch } from '../http';

export interface WeatherQueryParams {
  latitude: number;
  longitude: number;
  timezone?: string;
  forecastDays?: number;
}

export async function fetchWeather(
  params: WeatherQueryParams,
  signal?: AbortSignal
): Promise<WeatherSnapshot> {
  const searchParams = new URLSearchParams({
    latitude: String(params.latitude),
    longitude: String(params.longitude),
    timezone: params.timezone ?? 'auto',
    forecastDays: String(params.forecastDays ?? 3),
  });

  return apiFetch({
    url: `/api/weather?${searchParams.toString()}`,
    schema: WeatherSnapshotSchema,
    signal,
  });
}
