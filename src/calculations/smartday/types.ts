import type {
  AqiScale,
  HouseholdProfile,
  HourlyAirQualityPoint,
  HourlyWeatherPoint,
} from '@/types';

export interface FixedCommitment {
  id: string;
  title: string;
  /** HH:mm (24-hour local time in selected location's timezone) */
  start: string;
  /** HH:mm (24-hour local time in selected location's timezone) */
  end: string;
  category: 'work' | 'school' | 'family' | 'other';
}

export interface FlexibleActivity {
  id: string;
  title: string;
  durationMinutes: number;
  intensity: 'light' | 'moderate' | 'vigorous';
  preferredStart?: string;
  preferredEnd?: string;
}

export interface SmartDayInput {
  timezone: string;
  aqiScale: AqiScale;
  temporalResolution?: 'hourly' | 'three_hourly';
  hourlyAirQuality: HourlyAirQualityPoint[];
  hourlyWeather: HourlyWeatherPoint[];
  household: HouseholdProfile;
  fixedCommitments: FixedCommitment[];
  activities: FlexibleActivity[];
  /** Optional YYYY-MM-DD date to schedule; defaults to first date in forecast */
  targetDate?: string;
}

export interface TimeInterval {
  startMin: number;
  endMin: number;
  start: string;
  end: string;
}

export type ScoreMetricUsed = 'us_aqi' | 'european_aqi' | 'pm2_5_proxy' | 'unavailable';

export interface HourlyScorePoint {
  time: string;
  hourKey: string;
  minuteOfDay: number;
  coverageMinutes: number;
  label: string;
  primaryAqi: number | null;
  aqiSourceMetric: ScoreMetricUsed;
  isProxyEstimate: boolean;
  pm2_5: number | null;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  precipitationMm: number | null;
  relativeHumidityPct: number | null;
  /** Heuristic relative score (0-100), not a clinical or safety score */
  heuristicScore: number | null;
  dataAvailable: boolean;
}

export interface ScoredWindow {
  start: string;
  end: string;
  startMin: number;
  endMin: number;
  durationMinutes: number;
  /** Heuristic relative ranking (0-100), not a medical or safety score */
  heuristicScore: number;
  metricUsed: ScoreMetricUsed;
  isProxyEstimate: boolean;
  avgAqi: number | null;
  maxAqi: number | null;
  avgPm25: number | null;
  avgWindKmh: number | null;
  avgTempC: number | null;
  maxPrecipitationMm: number | null;
  withinPreferredRange: boolean;
  reason: string;
  cautionNote: string | null;
}

export interface ActivityRecommendation {
  activityId: string;
  activityTitle: string;
  durationMinutes: number;
  status:
    | 'recommended'
    | 'elevated_aqi_caution'
    | 'no_available_windows'
    | 'insufficient_forecast_data';
  metricUsed: ScoreMetricUsed;
  isProxyEstimate: boolean;
  preferredWindowBlocked: boolean;
  preferredBlockReason: string | null;
  recommendedWindow: ScoredWindow | null;
  alternatives: ScoredWindow[];
  explanation: string;
}

export interface DailyEnvironmentalSummary {
  targetDate: string | null;
  temporalResolution: 'hourly' | 'three_hourly';
  availableForecastHours: number;
  missingForecastHours: number;
  hasCoverageGaps: boolean;
  minAqi: number | null;
  maxAqi: number | null;
  avgAqi: number | null;
  avgWindKmh: number | null;
  minTempC: number | null;
  maxTempC: number | null;
  weatherCoverageCount: number;
  aqiMetricNote: string;
}

export interface SmartDayPlan {
  summary: DailyEnvironmentalSummary;
  hourlyTimeline: HourlyScorePoint[];
  blockedIntervals: TimeInterval[];
  freeIntervals: TimeInterval[];
  recommendations: ActivityRecommendation[];
}

export interface NormalizedTimestamp {
  dateStr: string;
  minuteOfDay: number;
  hourKey: string;
}
