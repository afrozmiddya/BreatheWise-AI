import { z } from 'zod';

export const LocationResultSchema = z.object({
  id: z.number(),
  name: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  elevation: z.number().nullable().optional(),
  country: z.string().optional(),
  countryCode: z.string().optional(),
  admin1: z.string().optional(),
  timezone: z.string().optional(),
  population: z.number().nullable().optional(),
});
export type LocationResult = z.infer<typeof LocationResultSchema>;

export const SelectedLocationSchema = z.object({
  name: z.string().min(1),
  regionLabel: z.string().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().default('auto'),
  source: z.enum(['search', 'geolocation']),
  selectedAt: z.string().datetime(),
});
export type SelectedLocation = z.infer<typeof SelectedLocationSchema>;

export const GeocodeResponseSchema = z.object({
  results: z.array(LocationResultSchema),
  fetchedAt: z.string().datetime(),
  source: z.string(),
});
export type GeocodeResponse = z.infer<typeof GeocodeResponseSchema>;
