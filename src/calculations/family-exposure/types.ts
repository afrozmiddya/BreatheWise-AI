import type {
  AirQualitySnapshot,
  AqiScale,
  FamilyHouseholdProfile,
  FamilyMember,
  FamilyMemberRole,
  FreshnessStatus,
  WeatherSnapshot,
} from '@/types';
import type { CpcbStationDetail } from '@/services/cpcb/cpcb.service';

/**
 * Documented general environmental reference benchmarks (NOT clinical thresholds
 * or official government warnings). Grounded in WHO 2021 24-hour guideline values
 * and standard AQI tier boundaries.
 */
export const ENVIRONMENTAL_REFERENCE_THRESHOLDS = {
  pm2_5: {
    who24hReference: 15, // µg/m³
    elevated: 35, // µg/m³
    highCaution: 75, // µg/m³
  },
  pm10: {
    who24hReference: 45, // µg/m³
    elevated: 100, // µg/m³
    highCaution: 200, // µg/m³
  },
  no2: {
    who24hReference: 25, // µg/m³
    elevated: 80, // µg/m³
  },
  usAqi: {
    elevated: 101,
    highCaution: 151,
  },
  europeanAqi: {
    elevated: 41,
    highCaution: 61,
  },
  cpcbIndicative: {
    elevated: 101,
    highCaution: 201,
  },
  lowWindDispersionKmh: 6,
  sourceDivergencePm25Delta: 25, // µg/m³ difference between station & regional model
} as const;

export type ExposureTier =
  | 'normal'
  | 'elevated'
  | 'high_caution'
  | 'limited_data'
  | 'unavailable';

export interface SourceEvaluation {
  available: boolean;
  sourceName: string;
  sourceKind: 'ground_station' | 'model_estimate';
  timestamp: string | null;
  timestampValid: boolean;
  freshness: FreshnessStatus;
  pm2_5: number | null;
  pm10: number | null;
  no2: number | null;
  ozone: number | null;
  primaryIndexValue: number | null;
  primaryIndexLabel: string;
  isIndicativeOnly: boolean;
  tier: ExposureTier;
  missingFields: string[];
}

export interface ForecastPeakContext {
  available: boolean;
  peakPm25: number | null;
  peakPm25Time: string | null;
  peakUsAqi: number | null;
  peakUsAqiTime: string | null;
  peakEuAqi: number | null;
  peakEuAqiTime: string | null;
  cleanerWindowTime: string | null;
  cleanerWindowPm25: number | null;
  hasUpcomingConcern: boolean;
}

export interface DispersionContext {
  available: boolean;
  windSpeedKmh: number | null;
  relativeHumidityPct: number | null;
  precipitationMm: number | null;
  lowWindStagnation: boolean;
  timestamp: string | null;
}

export interface PrecautionItem {
  id: string;
  title: string;
  action: string;
  rationale: string;
  sourceLabel: string;
  sourceKind: 'ground_station' | 'model_estimate' | 'system';
  timestamp: string | null;
  freshness: FreshnessStatus;
}

export interface MemberExposureGuidance {
  memberId: string;
  displayName: string;
  role: FamilyMemberRole;
  exposurePreference: FamilyMember['exposurePreference'];
  activityPattern: FamilyMember['activityPattern'];
  tier: ExposureTier;
  summary: string;
  precautions: PrecautionItem[];
}

export interface FamilyExposureEvaluation {
  overallTier: ExposureTier;
  confidence: 'high' | 'moderate' | 'limited' | 'unavailable';
  cpcb: SourceEvaluation;
  cams: SourceEvaluation;
  forecast: ForecastPeakContext;
  dispersion: DispersionContext;
  hasSourceConflict: boolean;
  sourceConflictNote: string | null;
  householdSummary: string;
  householdPrecautions: PrecautionItem[];
  memberGuidance: MemberExposureGuidance[];
  methodologyNotes: string[];
}

export interface FamilyExposureInput {
  cpcbStation: CpcbStationDetail | null;
  airQuality: AirQualitySnapshot | null;
  weather: WeatherSnapshot | null;
  aqiScale: AqiScale;
  familyProfile: FamilyHouseholdProfile;
  nowMs?: number;
}
