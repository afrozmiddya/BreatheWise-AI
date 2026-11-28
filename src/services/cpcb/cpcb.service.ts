import { z } from 'zod';
import { apiFetch } from '../http';
import { resolveCpcbRelayBaseUrl } from '../stations/stations.service';
import { DataProvenanceSchema } from '@/types/provenance';

export const CpcbPollutantReadingSchema = z.object({
  pollutantId: z.string(),
  key: z.string(),
  label: z.string(),
  unit: z.string(),
  min: z.number().nullable(),
  max: z.number().nullable(),
  avg: z.number().nullable(),
  indicativeSubIndex: z.number().nullable(),
  category: z.string().nullable(),
  status: z.enum(['available', 'unavailable']),
});
export type CpcbPollutantReading = z.infer<typeof CpcbPollutantReadingSchema>;

export const CpcbStationDetailSchema = z.object({
  stationId: z.string(),
  stationName: z.string(),
  city: z.string(),
  state: z.string(),
  country: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  distanceKm: z.number().nullable(),
  lastUpdate: z.string(),
  observedAt: z.string().nullable().optional(),
  freshness: z.enum(['fresh', 'aging', 'stale', 'unavailable']),
  pollutants: z.array(CpcbPollutantReadingSchema),
  officialAqi: z.number().nullable(),
  officialAqiStatus: z.enum(['insufficient_historical_hours', 'valid', 'unavailable']),
  officialAqiNote: z.string(),
  indicativeHourlyAqi: z.number().nullable(),
  dominantPollutant: z.string().nullable(),
});
export type CpcbStationDetail = z.infer<typeof CpcbStationDetailSchema>;

export const CpcbResponseSchema = z.object({
  ok: z.boolean(),
  totalRecords: z.number(),
  returnedRecords: z.number(),
  stationCount: z.number(),
  city: z.string().nullable(),
  state: z.string().nullable(),
  radiusKm: z.number().optional(),
  dataCompleteness: z.enum(['complete', 'partial', 'unknown']).optional(),
  matchedCoordinates: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
    })
    .nullable(),
  stations: z.array(CpcbStationDetailSchema),
  provenance: DataProvenanceSchema,
});
export type CpcbResponse = z.infer<typeof CpcbResponseSchema>;

export interface CpcbStationQueryParams {
  city?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  limit?: number;
  offset?: number;
}

export async function fetchCpcbStations(
  params: CpcbStationQueryParams,
  signal?: AbortSignal
): Promise<CpcbResponse> {
  const searchParams = new URLSearchParams();

  if (params.city) searchParams.set('city', params.city);
  if (params.state) searchParams.set('state', params.state);
  if (params.latitude !== undefined) searchParams.set('latitude', String(params.latitude));
  if (params.longitude !== undefined) searchParams.set('longitude', String(params.longitude));
  if (params.radiusKm !== undefined) searchParams.set('radiusKm', String(params.radiusKm));
  if (params.limit !== undefined) searchParams.set('limit', String(params.limit));
  if (params.offset !== undefined) searchParams.set('offset', String(params.offset));

  const relativeUrl = `/api/cpcb-air-quality?${searchParams.toString()}`;
  const relayBase = resolveCpcbRelayBaseUrl();

  if (relayBase) {
    try {
      return await apiFetch({
        url: `${relayBase}${relativeUrl}`,
        schema: CpcbResponseSchema,
        signal,
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      // Graceful fallback to primary origin endpoint if relay is unreachable
    }
  }

  return apiFetch({
    url: relativeUrl,
    schema: CpcbResponseSchema,
    signal,
  });
}
