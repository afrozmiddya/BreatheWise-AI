import { StationDiscoveryResponseSchema, type StationDiscoveryResponse } from '@/types';
import { apiFetch } from '../http';

export interface StationDiscoveryQueryParams {
  latitude: number;
  longitude: number;
  city?: string;
  radiusKm?: number;
}

export async function fetchStations(
  params: StationDiscoveryQueryParams,
  signal?: AbortSignal
): Promise<StationDiscoveryResponse> {
  const searchParams = new URLSearchParams({
    latitude: String(params.latitude),
    longitude: String(params.longitude),
    radiusKm: String(params.radiusKm ?? 70),
  });
  if (params.city) {
    searchParams.set('city', params.city);
  }

  return apiFetch({
    url: `/api/stations?${searchParams.toString()}`,
    schema: StationDiscoveryResponseSchema,
    signal,
  });
}
