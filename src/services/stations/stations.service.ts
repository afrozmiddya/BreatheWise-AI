import { StationDiscoveryResponseSchema, type StationDiscoveryResponse } from '@/types';
import { apiFetch } from '../http';

export interface StationDiscoveryQueryParams {
  latitude: number;
  longitude: number;
  city?: string;
  radiusKm?: number;
}

function isIndianBoundingBox(latitude: number, longitude: number): boolean {
  return latitude >= 6.5 && latitude <= 37.5 && longitude >= 68.0 && longitude <= 97.5;
}

const DEFAULT_CPCB_RELAY_URL = 'https://breathewise-cpcb-relay.afrozmiddya573.workers.dev';

export function resolveCpcbRelayBaseUrl(): string | null {
  const raw = import.meta.env?.VITE_CPCB_RELAY_URL ?? DEFAULT_CPCB_RELAY_URL;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed;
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

  const relativeUrl = `/api/stations?${searchParams.toString()}`;
  const relayBase = resolveCpcbRelayBaseUrl();

  if (relayBase && isIndianBoundingBox(params.latitude, params.longitude)) {
    try {
      return await apiFetch({
        url: `${relayBase}${relativeUrl}`,
        schema: StationDiscoveryResponseSchema,
        signal,
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      // Graceful fallback to primary origin endpoint if relay is unreachable
    }
  }

  return apiFetch({
    url: relativeUrl,
    schema: StationDiscoveryResponseSchema,
    signal,
  });
}
