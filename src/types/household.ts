import { z } from 'zod';
import { AqiScaleSchema } from './air-quality';

export const HouseholdMembersSchema = z.object({
  adults: z.number().int().min(0).max(20),
  children: z.number().int().min(0).max(20),
  elderly: z.number().int().min(0).max(20),
  outdoorWorkers: z.number().int().min(0).max(20),
});
export type HouseholdMembers = z.infer<typeof HouseholdMembersSchema>;

export const TransportPreferenceSchema = z.enum([
  'walking',
  'cycling',
  'public_transit',
  'carpool',
  'private_car',
  'mixed',
]);
export type TransportPreference = z.infer<typeof TransportPreferenceSchema>;

export const BudgetTierSchema = z.enum(['low_cost', 'moderate', 'flexible']);
export type BudgetTier = z.infer<typeof BudgetTierSchema>;

export const HouseholdProfileSchema = z.object({
  members: HouseholdMembersSchema,
  workWindow: z
    .object({
      start: z.string().regex(/^\d{2}:\d{2}$/),
      end: z.string().regex(/^\d{2}:\d{2}$/),
    })
    .nullable(),
  schoolWindow: z
    .object({
      start: z.string().regex(/^\d{2}:\d{2}$/),
      end: z.string().regex(/^\d{2}:\d{2}$/),
    })
    .nullable(),
  preferredTransport: TransportPreferenceSchema.nullable(),
  budgetTier: BudgetTierSchema.nullable(),
  hasAirPurifier: z.boolean().nullable(),
  preferredAqiScale: AqiScaleSchema,
  onboardingCompleted: z.boolean(),
});
export type HouseholdProfile = z.infer<typeof HouseholdProfileSchema>;

export const LocalStorageConsentSchema = z.object({
  persistenceEnabled: z.boolean(),
  consentedAt: z.string().datetime().nullable(),
});
export type LocalStorageConsent = z.infer<typeof LocalStorageConsentSchema>;
