import { z } from 'zod';
import {
  AqiScaleSchema,
  FamilyAlertHistorySchema,
  FamilyHouseholdProfileSchema,
  HouseholdProfileSchema,
  LocalStorageConsentSchema,
  SelectedLocationSchema,
  type AqiScale,
  type FamilyAlert,
  type FamilyHouseholdProfile,
  type HouseholdProfile,
  type LocalStorageConsent,
  type SelectedLocation,
} from '@/types';
import type { FixedCommitment, FlexibleActivity } from '@/calculations/smartday-optimizer';
import { clientEnv } from './env';

const STORAGE_KEYS = {
  consent: 'breathewise:consent:v1',
  location: 'breathewise:location:v1',
  household: 'breathewise:household:v1',
  theme: 'breathewise:theme:v1',
  aqiScale: 'breathewise:aqi-scale:v1',
  smartDaySchedule: 'breathewise:smartday-schedule:v1',
  familyProfile: 'breathewise:family-profile:v1',
  familyAlerts: 'breathewise:family-alerts:v1',
} as const;

export type ThemeMode = 'dark' | 'light';

export function getDefaultHouseholdProfile(): HouseholdProfile {
  return {
    members: {
      adults: 1,
      children: 0,
      elderly: 0,
      outdoorWorkers: 0,
    },
    workWindow: null,
    schoolWindow: null,
    preferredTransport: null,
    budgetTier: null,
    hasAirPurifier: null,
    preferredAqiScale: clientEnv.VITE_DEFAULT_AQI_SCALE,
    onboardingCompleted: false,
  };
}

export function readConsent(): LocalStorageConsent {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.consent);
    if (!raw) return { persistenceEnabled: false, consentedAt: null };
    const parsed = LocalStorageConsentSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { persistenceEnabled: false, consentedAt: null };
  } catch {
    return { persistenceEnabled: false, consentedAt: null };
  }
}

export function writeConsent(enabled: boolean): LocalStorageConsent {
  const next: LocalStorageConsent = {
    persistenceEnabled: enabled,
    consentedAt: enabled ? new Date().toISOString() : null,
  };
  try {
    if (enabled) {
      window.localStorage.setItem(STORAGE_KEYS.consent, JSON.stringify(next));
    } else {
      clearAllLocalData();
    }
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
  return next;
}

export function clearAllLocalData(): void {
  try {
    Object.values(STORAGE_KEYS).forEach((key) => {
      window.localStorage.removeItem(key);
    });
  } catch {
    // Ignore storage errors
  }
}

export function readStoredLocation(): SelectedLocation | null {
  if (!readConsent().persistenceEnabled) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.location);
    if (!raw) return null;
    const parsed = SelectedLocationSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeStoredLocation(location: SelectedLocation | null): void {
  if (!readConsent().persistenceEnabled) return;
  try {
    if (location === null) {
      window.localStorage.removeItem(STORAGE_KEYS.location);
    } else {
      window.localStorage.setItem(STORAGE_KEYS.location, JSON.stringify(location));
    }
  } catch {
    // Ignore storage errors
  }
}

export function readStoredHousehold(): HouseholdProfile | null {
  if (!readConsent().persistenceEnabled) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.household);
    if (!raw) return null;
    const parsed = HouseholdProfileSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeStoredHousehold(profile: HouseholdProfile): void {
  if (!readConsent().persistenceEnabled) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.household, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

export function readStoredTheme(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.theme);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function writeStoredTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // Ignore storage errors
  }
}

export function readStoredAqiScale(): AqiScale {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.aqiScale);
    const parsed = AqiScaleSchema.safeParse(raw);
    return parsed.success ? parsed.data : clientEnv.VITE_DEFAULT_AQI_SCALE;
  } catch {
    return clientEnv.VITE_DEFAULT_AQI_SCALE;
  }
}

export function writeStoredAqiScale(scale: AqiScale): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.aqiScale, scale);
  } catch {
    // Ignore storage errors
  }
}

const SmartDayScheduleSchema = z.object({
  version: z.literal(1),
  commitments: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().min(1).max(80),
      start: z.string().regex(/^\d{2}:\d{2}$/),
      end: z.string().regex(/^\d{2}:\d{2}$/),
      category: z.enum(['work', 'school', 'family', 'other']),
    })
  ),
  activities: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().min(1).max(80),
      durationMinutes: z.number().int().min(15).max(480),
      intensity: z.enum(['light', 'moderate', 'vigorous']),
      preferredStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      preferredEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    })
  ),
});

export interface StoredSmartDaySchedule {
  commitments: FixedCommitment[];
  activities: FlexibleActivity[];
}

export function readStoredSmartDaySchedule(): StoredSmartDaySchedule | null {
  if (!readConsent().persistenceEnabled) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.smartDaySchedule);
    if (!raw) return null;
    const parsed = SmartDayScheduleSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      // Remove corrupted or incompatible schedule payload safely
      window.localStorage.removeItem(STORAGE_KEYS.smartDaySchedule);
      return null;
    }
    return {
      commitments: parsed.data.commitments,
      activities: parsed.data.activities,
    };
  } catch {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.smartDaySchedule);
    } catch {
      // Ignore storage errors
    }
    return null;
  }
}

export function writeStoredSmartDaySchedule(schedule: StoredSmartDaySchedule): void {
  if (!readConsent().persistenceEnabled) return;
  try {
    const payload = SmartDayScheduleSchema.parse({
      version: 1,
      commitments: schedule.commitments,
      activities: schedule.activities,
    });
    window.localStorage.setItem(STORAGE_KEYS.smartDaySchedule, JSON.stringify(payload));
  } catch {
    // Ignore validation or storage quota errors
  }
}

export function getDefaultFamilyHouseholdProfile(): FamilyHouseholdProfile {
  return {
    version: 1,
    householdName: 'My Household',
    members: [],
    updatedAt: null,
  };
}

export function readStoredFamilyProfile(): FamilyHouseholdProfile | null {
  if (!readConsent().persistenceEnabled) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.familyProfile);
    if (!raw) return null;
    const parsed = FamilyHouseholdProfileSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      window.localStorage.removeItem(STORAGE_KEYS.familyProfile);
      return null;
    }
    return parsed.data;
  } catch {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.familyProfile);
    } catch {
      // Ignore storage errors
    }
    return null;
  }
}

export function writeStoredFamilyProfile(profile: FamilyHouseholdProfile): void {
  if (!readConsent().persistenceEnabled) return;
  try {
    const payload = FamilyHouseholdProfileSchema.parse(profile);
    window.localStorage.setItem(STORAGE_KEYS.familyProfile, JSON.stringify(payload));
  } catch {
    // Ignore validation or storage quota errors
  }
}

export function clearStoredFamilyProfile(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.familyProfile);
  } catch {
    // Ignore storage errors
  }
}

export function readStoredFamilyAlerts(): FamilyAlert[] {
  if (!readConsent().persistenceEnabled) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.familyAlerts);
    if (!raw) return [];
    const parsed = FamilyAlertHistorySchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      window.localStorage.removeItem(STORAGE_KEYS.familyAlerts);
      return [];
    }
    return parsed.data.alerts;
  } catch {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.familyAlerts);
    } catch {
      // Ignore storage errors
    }
    return [];
  }
}

export function writeStoredFamilyAlerts(alerts: FamilyAlert[]): void {
  if (!readConsent().persistenceEnabled) return;
  try {
    const payload = FamilyAlertHistorySchema.parse({
      version: 1,
      alerts: alerts.slice(0, 50),
    });
    window.localStorage.setItem(STORAGE_KEYS.familyAlerts, JSON.stringify(payload));
  } catch {
    // Ignore validation or storage quota errors
  }
}

export function clearStoredFamilyAlerts(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.familyAlerts);
  } catch {
    // Ignore storage errors
  }
}
