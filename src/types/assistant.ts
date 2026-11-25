import { z } from 'zod';
import { AqiScaleSchema } from './air-quality';

export const AssistantRequestSchema = z.object({
  question: z.string().trim().min(2).max(600),
  locationName: z.string().min(1).max(120),
  aqiScale: AqiScaleSchema,
  airQualityContext: z
    .object({
      currentAqi: z.number().nullable(),
      pm2_5: z.number().nullable(),
      pm10: z.number().nullable(),
      ozone: z.number().nullable(),
      nitrogen_dioxide: z.number().nullable(),
      dataTimestamp: z.string().nullable(),
      source: z.string(),
    })
    .nullable(),
  householdSummary: z.string().max(400).optional(),
});
export type AssistantRequest = z.infer<typeof AssistantRequestSchema>;

export const AssistantStructuredResponseSchema = z.object({
  factualSummary: z.string(),
  recommendations: z.array(
    z.object({
      title: z.string(),
      action: z.string(),
      rationale: z.string(),
      priority: z.enum(['high', 'medium', 'low']),
    })
  ),
  assumptions: z.array(z.string()),
  limitations: z.array(z.string()),
  disclaimer: z.string(),
  generatedAt: z.string().datetime(),
  model: z.string(),
});
export type AssistantStructuredResponse = z.infer<typeof AssistantStructuredResponseSchema>;
