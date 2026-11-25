import { z } from 'zod';
import { DataProvenanceSchema } from './provenance';

export const AqiScaleSchema = z.enum(['us_aqi', 'european_aqi', 'indian_cpcb']);
export type AqiScale = z.infer<typeof AqiScaleSchema>;

export const PollutantKeySchema = z.enum([
  'pm2_5',
  'pm10',
  'ozone',
  'nitrogen_dioxide',
  'sulphur_dioxide',
  'carbon_monoxide',
  'ammonia',
  'lead',
]);
export type PollutantKey = z.infer<typeof PollutantKeySchema>;

export const PollutantReadingSchema = z.object({
  key: PollutantKeySchema,
  label: z.string(),
  value: z.number().nullable(),
  unit: z.string(),
  averagingPeriodHours: z.number().optional(),
  status: z.enum(['available', 'unavailable']),
});
export type PollutantReading = z.infer<typeof PollutantReadingSchema>;

export const HourlyAirQualityPointSchema = z.object({
  time: z.string(),
  usAqi: z.number().nullable(),
  europeanAqi: z.number().nullable(),
  pm2_5: z.number().nullable(),
  pm10: z.number().nullable(),
  ozone: z.number().nullable(),
  nitrogen_dioxide: z.number().nullable(),
  sulphur_dioxide: z.number().nullable(),
  carbon_monoxide: z.number().nullable(),
});
export type HourlyAirQualityPoint = z.infer<typeof HourlyAirQualityPointSchema>;

export const CpcbStationReadingSchema = z.object({
  stationId: z.string(),
  stationName: z.string(),
  city: z.string(),
  state: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  distanceKm: z.number().nullable().optional(),
  lastUpdate: z.string(),
  cpcbAqi: z.number().nullable(),
  cpcbCategory: z.string().nullable(),
  dominantPollutant: z.string().nullable(),
  subIndices: z.record(z.string(), z.number().nullable()).optional(),
  pollutantRawAvg: z.record(z.string(), z.number().nullable()).optional(),
  status: z.enum(['verified_station_reading', 'insufficient_pollutants', 'stale', 'unavailable']),
  provenanceNote: z.string(),
});
export type CpcbStationReading = z.infer<typeof CpcbStationReadingSchema>;

export const AirQualitySnapshotSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string(),
  currentTime: z.string().nullable(),
  temporalResolution: z.enum(['hourly', 'three_hourly']).default('hourly'),
  modelResolutionKm: z.number().nullable().optional(),
  usAqi: z.number().nullable(),
  europeanAqi: z.number().nullable(),
  indianCpcbAqi: z.number().nullable().optional(),
  cpcbStation: CpcbStationReadingSchema.nullable().optional(),
  pollutants: z.array(PollutantReadingSchema),
  hourly: z.array(HourlyAirQualityPointSchema),
  missingFields: z.array(z.string()),
  provenance: DataProvenanceSchema,
});
export type AirQualitySnapshot = z.infer<typeof AirQualitySnapshotSchema>;
