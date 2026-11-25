import { AirQualitySnapshotSchema, type AirQualitySnapshot } from '@/types';
import { apiFetch } from '../http';

export interface AirQualityQueryParams {
  latitude: number;
  longitude: number;
  timezone?: string;
  forecastDays?: number;
}

export async function fetchAirQuality(
  params: AirQualityQueryParams,
  signal?: AbortSignal
): Promise<AirQualitySnapshot> {
  const searchParams = new URLSearchParams({
    latitude: String(params.latitude),
    longitude: String(params.longitude),
    timezone: params.timezone ?? 'auto',
    forecastDays: String(params.forecastDays ?? 3),
  });

  return apiFetch({
    url: `/api/air-quality?${searchParams.toString()}`,
    schema: AirQualitySnapshotSchema,
    signal,
  });
}
