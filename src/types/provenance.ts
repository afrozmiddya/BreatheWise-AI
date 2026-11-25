import { z } from 'zod';

export const DataKindSchema = z.enum(['live', 'forecast', 'estimate', 'unavailable']);
export type DataKind = z.infer<typeof DataKindSchema>;

export const FreshnessStatusSchema = z.enum(['fresh', 'aging', 'stale', 'unavailable']);
export type FreshnessStatus = z.infer<typeof FreshnessStatusSchema>;

export const DataProvenanceSchema = z.object({
  source: z.string().min(1),
  attribution: z.string().min(1),
  kind: DataKindSchema,
  fetchedAt: z.string().datetime().nullable(),
  dataTimestamp: z.string().nullable(),
  freshness: FreshnessStatusSchema,
  modelDomain: z.string().nullable().optional(),
  resolutionNote: z.string().nullable().optional(),
  limitations: z.array(z.string()).default([]),
});

export type DataProvenance = z.infer<typeof DataProvenanceSchema>;
