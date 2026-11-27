import type {
  AirQualitySnapshot,
  AqiScale,
  FamilyAlert,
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

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

/**
 * Validates ISO timestamps or CPCB DD-MM-YYYY HH:mm:ss timestamps.
 */
export function isValidEnvironmentalTimestamp(ts: string | null | undefined): boolean {
  if (!ts || ts.trim() === '' || ts.trim().toUpperCase() === 'NA') return false;
  const trimmed = ts.trim();
  const cpcbMatch = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (cpcbMatch) {
    const day = Number(cpcbMatch[1]);
    const month = Number(cpcbMatch[2]);
    const year = Number(cpcbMatch[3]);
    const hour = Number(cpcbMatch[4]);
    const min = Number(cpcbMatch[5]);
    const sec = Number(cpcbMatch[6]);
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || min > 59 || sec > 59) {
      return false;
    }
    const utc = new Date(Date.UTC(year, month - 1, day, hour, min, sec));
    return (
      utc.getUTCFullYear() === year &&
      utc.getUTCMonth() === month - 1 &&
      utc.getUTCDate() === day
    );
  }
  const parsed = Date.parse(trimmed);
  return !Number.isNaN(parsed);
}

function classifyPmTier(pm25: number | null, pm10: number | null): ExposureTier {
  if (pm25 === null && pm10 === null) return 'limited_data';
  if (
    (pm25 !== null && pm25 >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.pm2_5.highCaution) ||
    (pm10 !== null && pm10 >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.pm10.highCaution)
  ) {
    return 'high_caution';
  }
  if (
    (pm25 !== null && pm25 >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.pm2_5.elevated) ||
    (pm10 !== null && pm10 >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.pm10.elevated)
  ) {
    return 'elevated';
  }
  return 'normal';
}

function maxTier(a: ExposureTier, b: ExposureTier): ExposureTier {
  const rank: Record<ExposureTier, number> = {
    unavailable: 0,
    limited_data: 1,
    normal: 2,
    elevated: 3,
    high_caution: 4,
  };
  return rank[a] >= rank[b] ? a : b;
}

function evaluateCpcbSource(station: CpcbStationDetail | null): SourceEvaluation {
  if (!station) {
    return {
      available: false,
      sourceName: 'CPCB Ground Monitoring Network',
      sourceKind: 'ground_station',
      timestamp: null,
      timestampValid: false,
      freshness: 'unavailable',
      pm2_5: null,
      pm10: null,
      no2: null,
      ozone: null,
      primaryIndexValue: null,
      primaryIndexLabel: 'CPCB AQI Unavailable',
      isIndicativeOnly: false,
      tier: 'unavailable',
      missingFields: ['station'],
    };
  }

  const findAvg = (key: string): number | null => {
    const found = station.pollutants.find((p) => p.key === key);
    return found && isFiniteNumber(found.avg) ? found.avg : null;
  };

  const pm2_5 = findAvg('pm2_5');
  const pm10 = findAvg('pm10');
  const no2 = findAvg('nitrogen_dioxide');
  const ozone = findAvg('ozone');

  const missingFields: string[] = [];
  if (pm2_5 === null) missingFields.push('pm2_5');
  if (pm10 === null) missingFields.push('pm10');
  if (no2 === null) missingFields.push('nitrogen_dioxide');

  const timestampValid = isValidEnvironmentalTimestamp(station.lastUpdate);
  const freshness: FreshnessStatus = timestampValid ? station.freshness : 'unavailable';

  const hasOfficial = isFiniteNumber(station.officialAqi);
  const hasIndicative = isFiniteNumber(station.indicativeHourlyAqi);
  const primaryIndexValue = hasOfficial
    ? station.officialAqi
    : hasIndicative
      ? station.indicativeHourlyAqi
      : null;
  const primaryIndexLabel = hasOfficial
    ? 'Official 24-hr CPCB AQI'
    : hasIndicative
      ? 'Indicative 1-hr Snapshot Sub-Index (Not Official 24-hr AQI)'
      : 'CPCB Index Unavailable';

  let tier = classifyPmTier(pm2_5, pm10);
  if (primaryIndexValue !== null) {
    if (primaryIndexValue >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.cpcbIndicative.highCaution) {
      tier = maxTier(tier, 'high_caution');
    } else if (primaryIndexValue >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.cpcbIndicative.elevated) {
      tier = maxTier(tier, 'elevated');
    } else if (tier === 'limited_data') {
      tier = 'normal';
    }
  }

  return {
    available: true,
    sourceName: `CPCB Station: ${station.stationName}`,
    sourceKind: 'ground_station',
    timestamp: station.lastUpdate || null,
    timestampValid,
    freshness,
    pm2_5,
    pm10,
    no2,
    ozone,
    primaryIndexValue,
    primaryIndexLabel,
    isIndicativeOnly: !hasOfficial && hasIndicative,
    tier,
    missingFields,
  };
}

function evaluateCamsSource(
  airQuality: AirQualitySnapshot | null,
  aqiScale: AqiScale
): SourceEvaluation {
  if (!airQuality) {
    return {
      available: false,
      sourceName: 'Open-Meteo / Copernicus CAMS Model',
      sourceKind: 'model_estimate',
      timestamp: null,
      timestampValid: false,
      freshness: 'unavailable',
      pm2_5: null,
      pm10: null,
      no2: null,
      ozone: null,
      primaryIndexValue: null,
      primaryIndexLabel: 'Model Estimate Unavailable',
      isIndicativeOnly: false,
      tier: 'unavailable',
      missingFields: ['air_quality'],
    };
  }

  const getVal = (key: string): number | null => {
    const found = airQuality.pollutants.find((p) => p.key === key);
    return found && isFiniteNumber(found.value) ? found.value : null;
  };

  const pm2_5 = getVal('pm2_5');
  const pm10 = getVal('pm10');
  const no2 = getVal('nitrogen_dioxide');
  const ozone = getVal('ozone');

  const missingFields = [...airQuality.missingFields];
  if (pm2_5 === null && !missingFields.includes('pm2_5')) missingFields.push('pm2_5');

  const ts = airQuality.currentTime ?? airQuality.provenance.dataTimestamp;
  const timestampValid = isValidEnvironmentalTimestamp(ts);
  const freshness: FreshnessStatus = timestampValid ? airQuality.provenance.freshness : 'unavailable';

  let primaryIndexValue: number | null = null;
  let primaryIndexLabel = 'CAMS Model Estimate';
  if (aqiScale === 'european_aqi' && isFiniteNumber(airQuality.europeanAqi)) {
    primaryIndexValue = airQuality.europeanAqi;
    primaryIndexLabel = 'European EEA AQI (CAMS Model)';
  } else if (isFiniteNumber(airQuality.usAqi)) {
    primaryIndexValue = airQuality.usAqi;
    primaryIndexLabel =
      aqiScale === 'indian_cpcb'
        ? 'US EPA AQI (CAMS Model Reference — Not Official CPCB)'
        : 'US EPA AQI (CAMS Model)';
  }

  let tier = classifyPmTier(pm2_5, pm10);
  if (aqiScale === 'european_aqi' && isFiniteNumber(airQuality.europeanAqi)) {
    if (airQuality.europeanAqi >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.europeanAqi.highCaution) {
      tier = maxTier(tier, 'high_caution');
    } else if (airQuality.europeanAqi >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.europeanAqi.elevated) {
      tier = maxTier(tier, 'elevated');
    } else if (tier === 'limited_data') {
      tier = 'normal';
    }
  } else if (isFiniteNumber(airQuality.usAqi)) {
    if (airQuality.usAqi >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.usAqi.highCaution) {
      tier = maxTier(tier, 'high_caution');
    } else if (airQuality.usAqi >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.usAqi.elevated) {
      tier = maxTier(tier, 'elevated');
    } else if (tier === 'limited_data') {
      tier = 'normal';
    }
  }

  return {
    available: true,
    sourceName: airQuality.provenance.source,
    sourceKind: 'model_estimate',
    timestamp: ts,
    timestampValid,
    freshness,
    pm2_5,
    pm10,
    no2,
    ozone,
    primaryIndexValue,
    primaryIndexLabel,
    isIndicativeOnly: false,
    tier,
    missingFields,
  };
}

function evaluateForecast(airQuality: AirQualitySnapshot | null): ForecastPeakContext {
  if (!airQuality || airQuality.hourly.length === 0) {
    return {
      available: false,
      peakPm25: null,
      peakPm25Time: null,
      peakUsAqi: null,
      peakUsAqiTime: null,
      peakEuAqi: null,
      peakEuAqiTime: null,
      cleanerWindowTime: null,
      cleanerWindowPm25: null,
      hasUpcomingConcern: false,
    };
  }

  const next24 = airQuality.hourly.slice(0, 24);
  let peakPm25: number | null = null;
  let peakPm25Time: string | null = null;
  let peakUsAqi: number | null = null;
  let peakUsAqiTime: string | null = null;
  let peakEuAqi: number | null = null;
  let peakEuAqiTime: string | null = null;
  let cleanerWindowPm25: number | null = null;
  let cleanerWindowTime: string | null = null;

  for (const pt of next24) {
    if (isFiniteNumber(pt.pm2_5)) {
      if (peakPm25 === null || pt.pm2_5 > peakPm25) {
        peakPm25 = pt.pm2_5;
        peakPm25Time = pt.time;
      }
      if (cleanerWindowPm25 === null || pt.pm2_5 < cleanerWindowPm25) {
        cleanerWindowPm25 = pt.pm2_5;
        cleanerWindowTime = pt.time;
      }
    }
    if (isFiniteNumber(pt.usAqi) && (peakUsAqi === null || pt.usAqi > peakUsAqi)) {
      peakUsAqi = pt.usAqi;
      peakUsAqiTime = pt.time;
    }
    if (isFiniteNumber(pt.europeanAqi) && (peakEuAqi === null || pt.europeanAqi > peakEuAqi)) {
      peakEuAqi = pt.europeanAqi;
      peakEuAqiTime = pt.time;
    }
  }

  const hasUpcomingConcern =
    (peakPm25 !== null && peakPm25 >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.pm2_5.elevated) ||
    (peakUsAqi !== null && peakUsAqi >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.usAqi.elevated);

  return {
    available: peakPm25 !== null || peakUsAqi !== null || peakEuAqi !== null,
    peakPm25,
    peakPm25Time,
    peakUsAqi,
    peakUsAqiTime,
    peakEuAqi,
    peakEuAqiTime,
    cleanerWindowTime,
    cleanerWindowPm25,
    hasUpcomingConcern,
  };
}

function evaluateDispersion(weather: WeatherSnapshot | null): DispersionContext {
  if (!weather) {
    return {
      available: false,
      windSpeedKmh: null,
      relativeHumidityPct: null,
      precipitationMm: null,
      lowWindStagnation: false,
      timestamp: null,
    };
  }
  const wind = isFiniteNumber(weather.current.windSpeedKmh) ? weather.current.windSpeedKmh : null;
  const humidity = isFiniteNumber(weather.current.relativeHumidityPct)
    ? weather.current.relativeHumidityPct
    : null;
  const precip = isFiniteNumber(weather.current.precipitationMm)
    ? weather.current.precipitationMm
    : null;

  return {
    available: wind !== null || humidity !== null || precip !== null,
    windSpeedKmh: wind,
    relativeHumidityPct: humidity,
    precipitationMm: precip,
    lowWindStagnation: wind !== null && wind < ENVIRONMENTAL_REFERENCE_THRESHOLDS.lowWindDispersionKmh,
    timestamp: weather.current.time ?? weather.provenance.dataTimestamp,
  };
}

function getEffectiveTierForMember(
  baseTier: ExposureTier,
  member: FamilyMember
): ExposureTier {
  if (baseTier === 'unavailable' || baseTier === 'limited_data') return baseTier;
  if (member.exposurePreference === 'high_caution' && baseTier === 'normal') {
    return 'elevated';
  }
  return baseTier;
}

function buildMemberPrecautions(
  member: FamilyMember,
  tier: ExposureTier,
  primarySource: SourceEvaluation | null,
  forecast: ForecastPeakContext,
  dispersion: DispersionContext
): PrecautionItem[] {
  const items: PrecautionItem[] = [];
  const srcLabel = primarySource?.sourceName ?? 'Environmental Pipeline';
  const srcKind = primarySource?.sourceKind ?? 'system';
  const srcTs = primarySource?.timestamp ?? null;
  const srcFreshness = primarySource?.freshness ?? 'unavailable';

  const pm25Text =
    primarySource?.pm2_5 !== null && primarySource?.pm2_5 !== undefined
      ? `PM2.5 is ${primarySource.pm2_5.toFixed(1)} µg/m³`
      : primarySource?.primaryIndexValue !== null && primarySource?.primaryIndexValue !== undefined
        ? `${primarySource.primaryIndexLabel} is ${primarySource.primaryIndexValue}`
        : 'Limited particulate readings are available';

  if (tier === 'unavailable' || tier === 'limited_data') {
    items.push({
      id: `${member.id}-unavailable`,
      title: 'Limited environmental context',
      action:
        'Check local air quality updates before prolonged outdoor plans, as current pollutant readings are unavailable or incomplete.',
      rationale: `${srcLabel} did not provide complete particulate measurements for this location.`,
      sourceLabel: srcLabel,
      sourceKind: srcKind,
      timestamp: srcTs,
      freshness: srcFreshness,
    });
    return items;
  }

  const isElevated = tier === 'elevated' || tier === 'high_caution';
  const isHigh = tier === 'high_caution';

  switch (member.role) {
    case 'child':
      items.push({
        id: `${member.id}-child-outdoor`,
        title: isHigh
          ? 'Shift vigorous outdoor play indoors'
          : isElevated
            ? 'Consider shortening prolonged outdoor play'
            : 'Normal outdoor activity awareness',
        action: isHigh
          ? 'Keep intense outdoor sports and extended playground time indoors while particulate concentrations remain high.'
          : isElevated
            ? 'Prefer shorter, lower-intensity outdoor breaks and schedule active play during relatively cleaner-air forecast hours.'
            : 'Current readings are below elevated particulate benchmarks; normal outdoor play is reasonable while monitoring updates.',
        rationale: `${pm25Text} (${srcLabel}). Children inhale more air per unit of body weight during active play.`,
        sourceLabel: srcLabel,
        sourceKind: srcKind,
        timestamp: srcTs,
        freshness: srcFreshness,
      });
      break;

    case 'elderly':
      items.push({
        id: `${member.id}-elderly-exposure`,
        title: isHigh
          ? 'Avoid unnecessary prolonged outdoor exposure'
          : isElevated
            ? 'Reduce prolonged outdoor exertion'
            : 'Routine environmental check',
        action: isHigh
          ? 'Stay indoors with windows closed during peak pollution hours and prioritize filtered indoor air.'
          : isElevated
            ? 'Consider moving walks or errands to mid-day or forecast windows with lower particulate estimates.'
            : 'Conditions are within lower-concern reference ranges; continue normal indoor ventilation habits.',
        rationale: `${pm25Text} (${srcLabel}). This is general environmental guidance, not medical advice.`,
        sourceLabel: srcLabel,
        sourceKind: srcKind,
        timestamp: srcTs,
        freshness: srcFreshness,
      });
      break;

    case 'outdoor_worker':
      items.push({
        id: `${member.id}-worker-precaution`,
        title: isElevated
          ? 'Plan shaded/indoor breaks and respiratory protection'
          : 'Standard outdoor shift awareness',
        action: isElevated
          ? 'Schedule heavier physical tasks away from peak traffic/smog hours, take periodic cleaner-air breaks, and follow applicable workplace particulate guidance (such as well-fitted N95/FFP2 respirators where appropriate).'
          : 'Maintain hydration and monitor hourly forecast changes for afternoon or evening buildup.',
        rationale: `${pm25Text} (${srcLabel}) with activity pattern "${member.activityPattern.replace('_', ' ')}".`,
        sourceLabel: srcLabel,
        sourceKind: srcKind,
        timestamp: srcTs,
        freshness: srcFreshness,
      });
      break;

    case 'commuter':
      items.push({
        id: `${member.id}-commuter-timing`,
        title: isElevated
          ? 'Consider shifting commute timing or reducing roadside exposure'
          : 'Standard commute awareness',
        action: isElevated
          ? 'Where practical, avoid peak rush-hour roadside corridors, keep vehicle vents on recirculate in heavy traffic, or consider a well-fitted particulate mask on exposed walks.'
          : 'Roadside micro-environments can still exceed regional estimates near heavy traffic; prefer quieter side streets when walking or cycling.',
        rationale: `${pm25Text} (${srcLabel}).`,
        sourceLabel: srcLabel,
        sourceKind: srcKind,
        timestamp: srcTs,
        freshness: srcFreshness,
      });
      break;

    case 'adult':
    default:
      items.push({
        id: `${member.id}-adult-general`,
        title: isHigh
          ? 'Move vigorous outdoor exercise indoors'
          : isElevated
            ? 'Moderate outdoor exertion during elevated readings'
            : 'General outdoor exposure awareness',
        action: isHigh
          ? 'Defer strenuous outdoor runs or cycling until dispersion improves or concentrations decline.'
          : isElevated
            ? 'Consider shorter outdoor sessions and keep indoor spaces closed against outdoor smoke or dust.'
            : 'Readings are currently below elevated particulate reference levels; keep an eye on evening dispersion.',
        rationale: `${pm25Text} (${srcLabel}).`,
        sourceLabel: srcLabel,
        sourceKind: srcKind,
        timestamp: srcTs,
        freshness: srcFreshness,
      });
      break;
  }

  if (forecast.available && forecast.cleanerWindowTime && forecast.cleanerWindowPm25 !== null && isElevated) {
    items.push({
      id: `${member.id}-forecast-window`,
      title: 'Relatively cleaner forecast window identified',
      action: `CAMS hourly model estimates lower PM2.5 (~${forecast.cleanerWindowPm25.toFixed(1)} µg/m³) around ${forecast.cleanerWindowTime.slice(11, 16) || forecast.cleanerWindowTime}.`,
      rationale: 'Derived from 24-hour Open-Meteo/CAMS hourly forecast estimates (not guaranteed pollution-free).',
      sourceLabel: 'Open-Meteo / Copernicus CAMS Forecast',
      sourceKind: 'model_estimate',
      timestamp: forecast.cleanerWindowTime,
      freshness: srcFreshness,
    });
  }

  if (dispersion.available && dispersion.lowWindStagnation && isElevated) {
    items.push({
      id: `${member.id}-dispersion-stagnation`,
      title: 'Low-wind pollutant stagnation context',
      action: `Surface wind is ${dispersion.windSpeedKmh?.toFixed(1)} km/h (< 6 km/h), so local emissions may linger near ground level.`,
      rationale: 'Low wind speeds reduce atmospheric dispersion of fine particulates.',
      sourceLabel: 'Open-Meteo Weather Context',
      sourceKind: 'model_estimate',
      timestamp: dispersion.timestamp,
      freshness: srcFreshness,
    });
  }

  return items;
}

export function evaluateFamilyExposure(input: FamilyExposureInput): FamilyExposureEvaluation {
  const cpcb = evaluateCpcbSource(input.cpcbStation);
  const cams = evaluateCamsSource(input.airQuality, input.aqiScale);
  const forecast = evaluateForecast(input.airQuality);
  const dispersion = evaluateDispersion(input.weather);

  // Determine overall tier without merging raw numbers
  let overallTier: ExposureTier = 'unavailable';
  if (cpcb.available && cams.available) {
    overallTier = maxTier(cpcb.tier, cams.tier);
  } else if (cpcb.available) {
    overallTier = cpcb.tier;
  } else if (cams.available) {
    overallTier = cams.tier;
  } else if (forecast.available) {
    overallTier = forecast.hasUpcomingConcern ? 'elevated' : 'normal';
  }

  // Detect conflicting source readings (ground station vs regional model)
  let hasSourceConflict = false;
  let sourceConflictNote: string | null = null;
  if (cpcb.available && cams.available && cpcb.pm2_5 !== null && cams.pm2_5 !== null) {
    const diff = Math.abs(cpcb.pm2_5 - cams.pm2_5);
    if (
      diff >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.sourceDivergencePm25Delta ||
      (cpcb.tier !== cams.tier && cpcb.tier !== 'limited_data' && cams.tier !== 'limited_data')
    ) {
      hasSourceConflict = true;
      sourceConflictNote = `Ground station PM2.5 (${cpcb.pm2_5.toFixed(1)} µg/m³) differs from the CAMS regional model estimate (${cams.pm2_5.toFixed(1)} µg/m³) by ${diff.toFixed(1)} µg/m³. Both readings are shown separately because hyper-local station measurements often vary from ~45 km regional grid averages.`;
    }
  }

  const confidence: FamilyExposureEvaluation['confidence'] =
    cpcb.available && cams.available && cpcb.freshness !== 'stale' && cams.freshness !== 'stale'
      ? 'high'
      : cpcb.available || cams.available
        ? cpcb.freshness === 'stale' || cams.freshness === 'stale' || overallTier === 'limited_data'
          ? 'limited'
          : 'moderate'
        : forecast.available
          ? 'limited'
          : 'unavailable';

  // Prefer a valid, non-stale source as primary reference
  const cpcbUsable = cpcb.available && cpcb.timestampValid && cpcb.freshness !== 'stale';
  const camsUsable = cams.available && cams.timestampValid && cams.freshness !== 'stale';
  const primarySource: SourceEvaluation | null = cpcbUsable
    ? cpcb
    : camsUsable
      ? cams
      : cpcb.available
        ? cpcb
        : cams.available
          ? cams
          : null;

  const householdPrecautions: PrecautionItem[] = [];
  if (overallTier === 'unavailable') {
    householdPrecautions.push({
      id: 'household-unavailable',
      title: 'Environmental data unavailable',
      action: 'Select a location or retry fetching air quality data to generate household guidance.',
      rationale: 'BreatheWise AI never fabricates environmental readings when live providers are unavailable.',
      sourceLabel: 'System Integrity Guardrail',
      sourceKind: 'system',
      timestamp: null,
      freshness: 'unavailable',
    });
  } else if (overallTier === 'high_caution') {
    householdPrecautions.push({
      id: 'household-high-caution',
      title: 'Prioritize indoor air protection for the household',
      action:
        'Keep exterior doors and windows closed during peak particulate hours, run HEPA air filtration if available, and defer strenuous outdoor routines.',
      rationale: `Evaluated from ${primarySource?.sourceName ?? 'available forecast data'} against documented particulate reference benchmarks.`,
      sourceLabel: primarySource?.sourceName ?? 'CAMS Forecast',
      sourceKind: primarySource?.sourceKind ?? 'model_estimate',
      timestamp: primarySource?.timestamp ?? null,
      freshness: primarySource?.freshness ?? 'unavailable',
    });
  } else if (overallTier === 'elevated') {
    householdPrecautions.push({
      id: 'household-elevated',
      title: 'Adjust outdoor timing for sensitive household roles',
      action:
        'Shorten prolonged outdoor exertion for children, elderly residents, and cautious members; use cleaner forecast windows for errands.',
      rationale: `Particulate or AQI readings exceed lower-concern reference benchmarks in ${primarySource?.sourceName ?? 'available forecast data'}.`,
      sourceLabel: primarySource?.sourceName ?? 'CAMS Forecast',
      sourceKind: primarySource?.sourceKind ?? 'model_estimate',
      timestamp: primarySource?.timestamp ?? null,
      freshness: primarySource?.freshness ?? 'unavailable',
    });
  } else if (overallTier === 'normal') {
    householdPrecautions.push({
      id: 'household-normal',
      title: 'Standard daily environmental awareness',
      action:
        'Current available readings are within lower-concern reference ranges. Continue monitoring hourly forecasts if evening stagnation is expected.',
      rationale: `Based on ${primarySource?.sourceName ?? 'available forecast data'}.`,
      sourceLabel: primarySource?.sourceName ?? 'CAMS Forecast',
      sourceKind: primarySource?.sourceKind ?? 'model_estimate',
      timestamp: primarySource?.timestamp ?? null,
      freshness: primarySource?.freshness ?? 'unavailable',
    });
  } else {
    householdPrecautions.push({
      id: 'household-limited',
      title: 'Incomplete pollutant readings',
      action:
        'Key particulate fields (PM2.5/PM10) are missing from the current snapshot. Treat guidance as limited-confidence until complete observations arrive.',
      rationale: 'Missing fields are preserved as null and never converted to zero.',
      sourceLabel: primarySource?.sourceName ?? 'System',
      sourceKind: primarySource?.sourceKind ?? 'system',
      timestamp: primarySource?.timestamp ?? null,
      freshness: primarySource?.freshness ?? 'unavailable',
    });
  }

  const memberGuidance: MemberExposureGuidance[] = input.familyProfile.members.map((member) => {
    const memberTier = getEffectiveTierForMember(overallTier, member);
    const precautions = buildMemberPrecautions(
      member,
      memberTier,
      primarySource,
      forecast,
      dispersion
    );
    return {
      memberId: member.id,
      displayName: member.displayName,
      role: member.role,
      exposurePreference: member.exposurePreference,
      activityPattern: member.activityPattern,
      tier: memberTier,
      summary: precautions[0]?.title ?? 'Environmental guidance ready',
      precautions,
    };
  });

  const householdSummary =
    overallTier === 'unavailable'
      ? 'No live ground-station or model readings are currently available.'
      : overallTier === 'high_caution'
        ? 'High-caution particulate conditions detected; prioritize indoor spaces and reduce prolonged outdoor exertion.'
        : overallTier === 'elevated'
          ? 'Elevated pollution conditions detected; consider shifting outdoor activities for vulnerable or cautious household members.'
          : overallTier === 'limited_data'
            ? 'Partial environmental data available; key particulate measurements are missing.'
            : 'Current readings are within lower-concern reference ranges across available sources.';

  const methodologyNotes = [
    'WHO 2021 AQG values (15 µg/m³ PM2.5, 45 µg/m³ PM10, 25 µg/m³ NO₂) are 24-hour averaging guidelines and are NOT applied directly as 1-hour pass/fail limits. BreatheWise elevated (PM2.5 ≥ 35 µg/m³) and high-caution (PM2.5 ≥ 75 µg/m³) tiers are application-defined hourly heuristic screening levels—not clinical thresholds or official government warnings.',
    'CPCB ground-station observations (1-hour snapshots) and Open-Meteo/CAMS model estimates (1-hour regional grid) are evaluated independently, and US EPA, European EEA, and Indian CPCB AQI scales are never treated as numerically equivalent.',
    'Missing pollutant fields remain null and are never coerced to zero.',
  ];

  return {
    overallTier,
    confidence,
    cpcb,
    cams,
    forecast,
    dispersion,
    hasSourceConflict,
    sourceConflictNote,
    householdSummary,
    householdPrecautions,
    memberGuidance,
    methodologyNotes,
  };
}

/**
 * Deterministic alert generator producing observation, forecast, data-quality,
 * and recovery alerts without fabricating historical alerts.
 */
export function generateFamilyAlerts(
  evaluation: FamilyExposureEvaluation,
  previousAlerts: FamilyAlert[] = [],
  nowIso: string = new Date().toISOString()
): FamilyAlert[] {
  const alerts: FamilyAlert[] = [];

  // 1. CPCB Ground-Station Observation Alerts
  if (evaluation.cpcb.available) {
    if (!evaluation.cpcb.timestampValid || evaluation.cpcb.freshness === 'stale') {
      alerts.push({
        id: `data_quality:cpcb:stale:${evaluation.cpcb.timestamp ?? 'invalid'}`,
        title: !evaluation.cpcb.timestampValid
          ? 'CPCB station timestamp invalid or missing'
          : 'CPCB ground-station observation is stale',
        severity: 'data_warning',
        category: 'data_quality',
        affectedPollutant: 'Station Telemetry',
        relevantReading: evaluation.cpcb.timestamp ?? 'Invalid timestamp',
        source: evaluation.cpcb.sourceName,
        sourceKind: 'ground_station',
        timestamp: evaluation.cpcb.timestamp,
        freshness: evaluation.cpcb.freshness,
        explanation:
          'The nearest CPCB ground station reported a stale or invalid observation timestamp; current local conditions may have changed.',
        suggestedAction: 'Cross-check CAMS regional model estimates or refresh station telemetry.',
        read: false,
        generatedAt: nowIso,
      });
    }

    if (
      evaluation.cpcb.timestampValid &&
      evaluation.cpcb.freshness !== 'stale' &&
      (evaluation.cpcb.tier === 'elevated' || evaluation.cpcb.tier === 'high_caution')
    ) {
      const pmVal =
        evaluation.cpcb.pm2_5 !== null
          ? `PM2.5: ${evaluation.cpcb.pm2_5.toFixed(1)} µg/m³`
          : evaluation.cpcb.primaryIndexValue !== null
            ? `${evaluation.cpcb.primaryIndexLabel}: ${evaluation.cpcb.primaryIndexValue}`
            : 'Elevated particulates';

      alerts.push({
        id: `observation:cpcb:${evaluation.cpcb.tier}:${evaluation.cpcb.timestamp ?? 'current'}`,
        title:
          evaluation.cpcb.tier === 'high_caution'
            ? 'High-caution particulate observation at ground station'
            : 'Elevated particulate observation at ground station',
        severity: evaluation.cpcb.tier === 'high_caution' ? 'high_caution' : 'caution',
        category: 'observation',
        affectedPollutant: evaluation.cpcb.pm2_5 !== null ? 'PM2.5' : 'PM10 / Sub-Index',
        relevantReading: pmVal,
        source: evaluation.cpcb.sourceName,
        sourceKind: 'ground_station',
        timestamp: evaluation.cpcb.timestamp,
        freshness: evaluation.cpcb.freshness,
        explanation:
          'Ground-station sensor measurements exceed general environmental reference benchmarks.',
        suggestedAction:
          'Reduce prolonged outdoor exertion for children, elderly residents, and outdoor workers.',
        read: false,
        generatedAt: nowIso,
      });
    }
  }

  // 2. Open-Meteo / CAMS Model Alerts
  if (evaluation.cams.available) {
    if (!evaluation.cams.timestampValid || evaluation.cams.freshness === 'stale') {
      alerts.push({
        id: `data_quality:cams:stale:${evaluation.cams.timestamp ?? 'invalid'}`,
        title: 'CAMS atmospheric model data is stale or missing timestamp',
        severity: 'data_warning',
        category: 'data_quality',
        affectedPollutant: 'Model Context',
        relevantReading: evaluation.cams.timestamp ?? 'Unavailable',
        source: evaluation.cams.sourceName,
        sourceKind: 'model_estimate',
        timestamp: evaluation.cams.timestamp,
        freshness: evaluation.cams.freshness,
        explanation: 'The regional atmospheric model snapshot has aged beyond fresh thresholds.',
        suggestedAction: 'Trigger a manual refresh before relying on this snapshot for scheduling.',
        read: false,
        generatedAt: nowIso,
      });
    }

    if (
      evaluation.cams.timestampValid &&
      evaluation.cams.freshness !== 'stale' &&
      (evaluation.cams.tier === 'elevated' || evaluation.cams.tier === 'high_caution')
    ) {
      const readingText =
        evaluation.cams.pm2_5 !== null
          ? `PM2.5: ${evaluation.cams.pm2_5.toFixed(1)} µg/m³`
          : evaluation.cams.primaryIndexValue !== null
            ? `${evaluation.cams.primaryIndexLabel}: ${evaluation.cams.primaryIndexValue}`
            : 'Elevated model reading';

      alerts.push({
        id: `observation:cams:${evaluation.cams.tier}:${evaluation.cams.timestamp ?? 'current'}`,
        title:
          evaluation.cams.tier === 'high_caution'
            ? 'High-caution CAMS regional model estimate'
            : 'Elevated CAMS regional model estimate',
        severity: evaluation.cams.tier === 'high_caution' ? 'high_caution' : 'caution',
        category: 'observation',
        affectedPollutant: evaluation.cams.pm2_5 !== null ? 'PM2.5' : 'AQI Model',
        relevantReading: readingText,
        source: evaluation.cams.sourceName,
        sourceKind: 'model_estimate',
        timestamp: evaluation.cams.timestamp,
        freshness: evaluation.cams.freshness,
        explanation:
          'Copernicus CAMS regional model estimates exceed general environmental reference benchmarks.',
        suggestedAction: 'Review SmartDay Planner for relatively lower-exposure outdoor windows.',
        read: false,
        generatedAt: nowIso,
      });
    }
  }

  // 3. Forecast-based upcoming concern
  if (evaluation.forecast.available && evaluation.forecast.hasUpcomingConcern && evaluation.forecast.peakPm25 !== null) {
    alerts.push({
      id: `forecast:cams:pm25:${evaluation.forecast.peakPm25Time ?? '24h'}`,
      title: 'Upcoming elevated PM2.5 forecast within 24 hours',
      severity:
        evaluation.forecast.peakPm25 >= ENVIRONMENTAL_REFERENCE_THRESHOLDS.pm2_5.highCaution
          ? 'caution'
          : 'advisory',
      category: 'forecast',
      affectedPollutant: 'PM2.5 (24h Forecast Peak)',
      relevantReading: `Peak ~${evaluation.forecast.peakPm25.toFixed(1)} µg/m³`,
      source: 'Open-Meteo / Copernicus CAMS Forecast',
      sourceKind: 'model_estimate',
      timestamp: evaluation.forecast.peakPm25Time,
      freshness: evaluation.cams.freshness,
      explanation:
        'Hourly model forecast indicates elevated fine particulate concentrations over the next 24 hours.',
      suggestedAction:
        'Plan outdoor commutes or children’s outdoor play before or after the forecast peak window.',
      read: false,
      generatedAt: nowIso,
    });
  }

  // 4. Missing data alert when both sources unavailable or key particulate fields missing
  if (!evaluation.cpcb.available && !evaluation.cams.available) {
    alerts.push({
      id: 'data_quality:system:both_unavailable',
      title: 'Environmental data sources unavailable',
      severity: 'data_warning',
      category: 'data_quality',
      affectedPollutant: 'All Pollutants',
      relevantReading: 'No live readings',
      source: 'BreatheWise Data Pipeline',
      sourceKind: 'system',
      timestamp: null,
      freshness: 'unavailable',
      explanation:
        'Neither CPCB ground-station observations nor CAMS model estimates are currently available.',
      suggestedAction: 'Verify location selection in Settings or retry the data request.',
      read: false,
      generatedAt: nowIso,
    });
  } else if (evaluation.overallTier === 'limited_data') {
    alerts.push({
      id: `data_quality:system:missing_fields:${evaluation.cpcb.timestamp ?? evaluation.cams.timestamp ?? 'now'}`,
      title: 'Key particulate measurements missing',
      severity: 'data_warning',
      category: 'data_quality',
      affectedPollutant: 'PM2.5 / PM10',
      relevantReading: 'Null sensor/model values',
      source: evaluation.cpcb.available ? evaluation.cpcb.sourceName : evaluation.cams.sourceName,
      sourceKind: evaluation.cpcb.available ? 'ground_station' : 'model_estimate',
      timestamp: evaluation.cpcb.timestamp ?? evaluation.cams.timestamp,
      freshness: evaluation.cpcb.available ? evaluation.cpcb.freshness : evaluation.cams.freshness,
      explanation: 'Particulate concentrations were null in the upstream response and were not approximated.',
      suggestedAction: 'Wait for the next hourly update or check the complementary data source.',
      read: false,
      generatedAt: nowIso,
    });
  }

  // 5. Recovery alert when previous elevated observation existed and current valid, non-stale readings improved to normal
  const hadPreviousElevated = previousAlerts.some(
    (a) =>
      a.category === 'observation' &&
      (a.severity === 'caution' || a.severity === 'high_caution')
  );
  const recoverySrc =
    evaluation.cpcb.available && evaluation.cpcb.timestampValid && evaluation.cpcb.freshness !== 'stale'
      ? evaluation.cpcb
      : evaluation.cams;
  if (
    hadPreviousElevated &&
    evaluation.overallTier === 'normal' &&
    recoverySrc.available &&
    recoverySrc.timestampValid &&
    recoverySrc.freshness !== 'stale'
  ) {
    const recoveryVal =
      recoverySrc.pm2_5 !== null
        ? `PM2.5: ${recoverySrc.pm2_5.toFixed(1)} µg/m³`
        : recoverySrc.primaryIndexValue !== null
          ? `${recoverySrc.primaryIndexLabel}: ${recoverySrc.primaryIndexValue}`
          : 'Lower-concern range';
    alerts.push({
      id: `recovery:${recoverySrc.sourceKind}:${recoverySrc.timestamp ?? 'latest'}`,
      title: 'Air quality readings improved to lower-concern range',
      severity: 'info',
      category: 'recovery',
      affectedPollutant: 'PM2.5 / AQI',
      relevantReading: recoveryVal,
      source: recoverySrc.sourceName,
      sourceKind: recoverySrc.sourceKind,
      timestamp: recoverySrc.timestamp,
      freshness: recoverySrc.freshness,
      explanation:
        'Newer environmental readings show particulate levels have declined below elevated reference benchmarks compared to earlier alerts.',
      suggestedAction:
        'Normal outdoor routines may be resumed with standard environmental awareness.',
      read: false,
      generatedAt: nowIso,
    });
  }

  return alerts;
}

/**
 * Merges newly generated alerts into existing history while preventing duplicates
 * by stable alert ID and preserving read state.
 */
export function mergeAlertHistory(
  existing: FamilyAlert[],
  incoming: FamilyAlert[],
  maxEntries: number = 50
): FamilyAlert[] {
  const byId = new Map<string, FamilyAlert>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const alert of incoming) {
    const prev = byId.get(alert.id);
    if (prev) {
      byId.set(alert.id, {
        ...alert,
        read: prev.read,
        generatedAt: prev.generatedAt,
      });
    } else {
      byId.set(alert.id, alert);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))
    .slice(0, maxEntries);
}
