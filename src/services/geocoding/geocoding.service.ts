import { GeocodeResponseSchema, type GeocodeResponse } from '@/types';
import { apiFetch } from '../http';

export interface GeocodeSearchParams {
  query: string;
  count?: number;
}

export async function searchLocations(
  params: GeocodeSearchParams,
  signal?: AbortSignal
): Promise<GeocodeResponse> {
  const searchParams = new URLSearchParams({
    name: params.query.trim(),
    count: String(params.count ?? 6),
  });

  return apiFetch({
    url: `/api/geocode?${searchParams.toString()}`,
    schema: GeocodeResponseSchema,
    signal,
  });
}
