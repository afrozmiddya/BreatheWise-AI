import { z } from 'zod';
import { DataProvenanceSchema, FreshnessStatusSchema } from './provenance';

export const StationProviderIdSchema = z.enum(['cpcb', 'uk_air_defra']);
export type StationProviderId = z.infer<typeof StationProviderIdSchema>;

export const StationSourceTypeSchema = z.enum(['ground_station']);
export type StationSourceType = z.infer<typeof StationSourceTypeSchema>;

export const DataCompletenessSchema = z.enum(['complete', 'partial', 'unknown']);
export type DataCompleteness = z.infer<typeof DataCompletenessSchema>;

export const ProviderStatusSchema = z.enum(['ok', 'partial', 'unavailable', 'no_provider']);
export type ProviderStatus = z.infer<typeof ProviderStatusSchema>;

export const GroundStationPollutantSchema = z.object({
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
export type GroundStationPollutant = z.infer<typeof GroundStationPollutantSchema>;

export const GroundStationReadingSchema = z.object({
  provider: StationProviderIdSchema,
  providerLabel: z.string(),
  sourceType: StationSourceTypeSchema,
  stationId: z.string(),
  stationName: z.string(),
  city: z.string(),
  region: z.string(),
  country: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  distanceKm: z.number().nullable(),
  observedAt: z.string().nullable(),
  lastUpdate: z.string(),
  freshness: FreshnessStatusSchema,
  pollutants: z.array(GroundStationPollutantSchema),
  officialAqi: z.number().nullable(),
  officialAqiStatus: z.enum([
    'insufficient_historical_hours',
    'valid',
    'not_provided_by_network',
    'unavailable',
  ]),
  officialAqiNote: z.string(),
  indicativeHourlyAqi: z.number().nullable(),
  dominantPollutant: z.string().nullable(),
  dataCompleteness: DataCompletenessSchema,
  attribution: z.string(),
  license: z.string(),
});
export type GroundStationReading = z.infer<typeof GroundStationReadingSchema>;

export const StationDiscoveryResponseSchema = z.object({
  ok: z.boolean(),
  provider: StationProviderIdSchema.nullable(),
  providerLabel: z.string(),
  providerStatus: ProviderStatusSchema,
  dataCompleteness: DataCompletenessSchema,
  searchRadiusKm: z.number(),
  expandedRadiusKm: z.number().nullable(),
  stationCount: z.number(),
  matchedCoordinates: z.object({
    latitude: z.number(),
    longitude: z.number(),
  }),
  stations: z.array(GroundStationReadingSchema),
  message: z.string().nullable(),
  attribution: z.string(),
  license: z.string(),
  provenance: DataProvenanceSchema,
});
export type StationDiscoveryResponse = z.infer<typeof StationDiscoveryResponseSchema>;
