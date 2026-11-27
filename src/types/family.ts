import { z } from 'zod';
import { FreshnessStatusSchema } from './provenance';

export const FamilyMemberRoleSchema = z.enum([
  'adult',
  'child',
  'elderly',
  'outdoor_worker',
  'commuter',
]);
export type FamilyMemberRole = z.infer<typeof FamilyMemberRoleSchema>;

export const ExposurePreferenceSchema = z.enum(['standard', 'cautious', 'high_caution']);
export type ExposurePreference = z.infer<typeof ExposurePreferenceSchema>;

export const ActivityPatternSchema = z.enum([
  'mostly_indoor',
  'mixed_outdoor',
  'commute_peak',
  'extended_outdoor',
]);
export type ActivityPattern = z.infer<typeof ActivityPatternSchema>;

export const FamilyMemberSchema = z.object({
  id: z.string().min(1).max(64),
  displayName: z.string().trim().min(1).max(50),
  role: FamilyMemberRoleSchema,
  exposurePreference: ExposurePreferenceSchema.default('standard'),
  activityPattern: ActivityPatternSchema.default('mixed_outdoor'),
});
export type FamilyMember = z.infer<typeof FamilyMemberSchema>;

export const FamilyHouseholdProfileSchema = z.object({
  version: z.literal(1),
  householdName: z.string().trim().min(1).max(60),
  members: z.array(FamilyMemberSchema).max(20),
  updatedAt: z.string().datetime().nullable(),
});
export type FamilyHouseholdProfile = z.infer<typeof FamilyHouseholdProfileSchema>;

export const AlertSeveritySchema = z.enum([
  'info',
  'advisory',
  'caution',
  'high_caution',
  'data_warning',
]);
export type AlertSeverity = z.infer<typeof AlertSeveritySchema>;

export const AlertCategorySchema = z.enum([
  'observation',
  'forecast',
  'data_quality',
  'recovery',
]);
export type AlertCategory = z.infer<typeof AlertCategorySchema>;

export const FamilyAlertSchema = z.object({
  id: z.string().min(1).max(160),
  title: z.string().min(1).max(140),
  severity: AlertSeveritySchema,
  category: AlertCategorySchema,
  affectedPollutant: z.string().min(1).max(60),
  relevantReading: z.string().min(1).max(120),
  source: z.string().min(1).max(140),
  sourceKind: z.enum(['ground_station', 'model_estimate', 'system']),
  timestamp: z.string().nullable(),
  freshness: FreshnessStatusSchema,
  explanation: z.string().min(1).max(500),
  suggestedAction: z.string().min(1).max(400),
  read: z.boolean().default(false),
  generatedAt: z.string().datetime(),
});
export type FamilyAlert = z.infer<typeof FamilyAlertSchema>;

export const FamilyAlertHistorySchema = z.object({
  version: z.literal(1),
  alerts: z.array(FamilyAlertSchema).max(50),
});
export type FamilyAlertHistory = z.infer<typeof FamilyAlertHistorySchema>;
