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

// ---------------------------------------------------------------------------
// Timezone-safe time & timestamp normalization helpers
// ---------------------------------------------------------------------------

/**
 * Parses "HH:mm" into minutes from midnight (0..1440). Returns null if invalid.
 */
export function parseTimeToMinutes(hhmm: string | undefined): number | null {
  if (!hhmm) return null;
  const match = hhmm.trim().match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h === 24 && m === 0) return 1440;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function formatMinutesToTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Normalizes any ISO-like timestamp ("Z", explicit "+/-HH:mm" offset, or localized
 * "YYYY-MM-DDTHH:mm") into a consistent target-timezone date, minuteOfDay, and hourKey.
 */
export function normalizeTimestampToTarget(
  isoString: string,
  timezone: string
): NormalizedTimestamp | null {
  if (!isoString) return null;
  const trimmed = isoString.trim();

  // Has explicit UTC 'Z' or numeric offset (+05:30, -04:00, +0530) -> project to target timezone
  const hasExplicitOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  if (hasExplicitOffset) {
    const d = new Date(trimmed);
    if (Number.isNaN(d.getTime())) return null;
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(d);
      const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
      const hour = Number(get('hour')) % 24;
      const minute = Number(get('minute'));
      const dateStr = `${get('year')}-${get('month')}-${get('day')}`;
      return {
        dateStr,
        minuteOfDay: hour * 60 + minute,
        hourKey: `${dateStr}T${String(hour).padStart(2, '0')}`,
      };
    } catch {
      return null;
    }
  }

  // Localized timestamp without offset (Open-Meteo default when &timezone= is passed)
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[2]);
  const m = Number(match[3]);
  if (h > 23 || m > 59) return null;
  const dateStr = match[1];
  return {
    dateStr,
    minuteOfDay: h * 60 + m,
    hourKey: `${dateStr}T${String(h).padStart(2, '0')}`,
  };
}

// Keep backwards-compatible alias for any external callers
export const extractLocalDateAndMinute = normalizeTimestampToTarget;

// ---------------------------------------------------------------------------
// Commitment merging & free-gap extraction
// ---------------------------------------------------------------------------

export function mergeBlockedIntervals(commitments: FixedCommitment[]): TimeInterval[] {
  const raw: Array<{ startMin: number; endMin: number }> = [];
  for (const c of commitments) {
    const startMin = parseTimeToMinutes(c.start);
    const endMin = parseTimeToMinutes(c.end);
    if (startMin === null || endMin === null || endMin <= startMin) continue;
    raw.push({ startMin, endMin });
  }

  if (raw.length === 0) return [];
  raw.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  const merged: Array<{ startMin: number; endMin: number }> = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const curr = raw[i];
    const last = merged[merged.length - 1];
    if (curr.startMin <= last.endMin) {
      last.endMin = Math.max(last.endMin, curr.endMin);
    } else {
      merged.push({ ...curr });
    }
  }

  return merged.map((m) => ({
    startMin: m.startMin,
    endMin: m.endMin,
    start: formatMinutesToTime(m.startMin),
    end: formatMinutesToTime(m.endMin),
  }));
}

export function computeFreeIntervals(
  blocked: TimeInterval[],
  dayStartMin: number = 5 * 60,
  dayEndMin: number = 22 * 60
): TimeInterval[] {
  const free: TimeInterval[] = [];
  let cursor = dayStartMin;

  for (const block of blocked) {
    if (block.endMin <= dayStartMin) continue;
    if (block.startMin >= dayEndMin) break;
    if (block.startMin > cursor) {
      free.push({
        startMin: cursor,
        endMin: Math.min(block.startMin, dayEndMin),
        start: formatMinutesToTime(cursor),
        end: formatMinutesToTime(Math.min(block.startMin, dayEndMin)),
      });
    }
    cursor = Math.max(cursor, block.endMin);
  }

  if (cursor < dayEndMin) {
    free.push({
      startMin: cursor,
      endMin: dayEndMin,
      start: formatMinutesToTime(cursor),
      end: formatMinutesToTime(dayEndMin),
    });
  }

  return free;
}

// ---------------------------------------------------------------------------
// Deterministic environmental scoring
// ---------------------------------------------------------------------------

function scoreHour(
  aq: HourlyAirQualityPoint,
  weather: HourlyWeatherPoint | undefined,
  aqiScale: AqiScale,
  sensitivityMultiplier: number
): {
  primaryAqi: number | null;
  metric: ScoreMetricUsed;
  isProxyEstimate: boolean;
  score: number | null;
} {
  let primaryAqi: number | null = null;
  let metric: ScoreMetricUsed = 'unavailable';
  let isProxyEstimate = false;

  if (aqiScale === 'european_aqi' && aq.europeanAqi !== null) {
    primaryAqi = aq.europeanAqi;
    metric = 'european_aqi';
  } else if (aq.usAqi !== null) {
    primaryAqi = aq.usAqi;
    metric = 'us_aqi';
  } else if (aq.europeanAqi !== null) {
    primaryAqi = aq.europeanAqi;
    metric = 'european_aqi';
  } else if (aq.pm2_5 !== null) {
    // Keep primaryAqi strictly null — never present PM2.5 concentration as an AQI index
    primaryAqi = null;
    metric = 'pm2_5_proxy';
    isProxyEstimate = true;
  }

  if (metric === 'unavailable') {
    return { primaryAqi: null, metric: 'unavailable', isProxyEstimate: false, score: null };
  }

  // Heuristic relative penalty (0..95) — not a clinical or safety threshold
  let aqiPenalty = 0;
  if (metric === 'european_aqi' && primaryAqi !== null) {
    aqiPenalty = Math.min(95, (primaryAqi / 100) * 80);
  } else if (metric === 'us_aqi' && primaryAqi !== null) {
    aqiPenalty = Math.min(95, (primaryAqi / 250) * 85);
  } else if (aq.pm2_5 !== null) {
    aqiPenalty = Math.min(95, (aq.pm2_5 / 150) * 85);
  }

  let penalty = aqiPenalty * sensitivityMultiplier;

  // Apply weather dispersion & comfort modifiers ONLY when weather values exist
  if (weather) {
    if (weather.windSpeedKmh !== null) {
      if (weather.windSpeedKmh < 6) penalty += 7;
      else if (weather.windSpeedKmh >= 12) penalty -= 5;
    }
    if (weather.precipitationMm !== null && weather.precipitationMm > 0.5) {
      penalty += Math.min(18, weather.precipitationMm * 6);
    }
    if (weather.temperatureC !== null && (weather.temperatureC > 37 || weather.temperatureC < 4)) {
      penalty += 6;
    }
    if (weather.relativeHumidityPct !== null && weather.relativeHumidityPct > 85) {
      penalty += 4;
    }
  }

  const score = Math.round(Math.max(0, Math.min(100, 100 - penalty)));
  return { primaryAqi, metric, isProxyEstimate, score };
}

/**
 * Verifies that the entire requested [startMin, endMin) interval is continuously
 * covered by valid forecast intervals with zero uncovered gaps.
 */
function getCoveredMinutes(
  startMin: number,
  endMin: number,
  validPoints: HourlyScorePoint[]
): { fullyCovered: boolean; coveringPoints: HourlyScorePoint[] } {
  const overlapping: HourlyScorePoint[] = [];
  const intervals: Array<[number, number]> = [];

  for (const pt of validPoints) {
    const ptStart = pt.minuteOfDay;
    const ptEnd = ptStart + pt.coverageMinutes;
    const oStart = Math.max(startMin, ptStart);
    const oEnd = Math.min(endMin, ptEnd);
    if (oStart < oEnd) {
      overlapping.push(pt);
      intervals.push([oStart, oEnd]);
    }
  }

  if (intervals.length === 0) {
    return { fullyCovered: false, coveringPoints: [] };
  }

  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  let coveredCursor = startMin;
  for (const [iStart, iEnd] of intervals) {
    if (iStart > coveredCursor) {
      // Uncovered gap detected!
      return { fullyCovered: false, coveringPoints: [] };
    }
    coveredCursor = Math.max(coveredCursor, iEnd);
    if (coveredCursor >= endMin) break;
  }

  return {
    fullyCovered: coveredCursor >= endMin,
    coveringPoints: overlapping,
  };
}

// ---------------------------------------------------------------------------
// Main Optimizer
// ---------------------------------------------------------------------------

export function optimizeSmartDay(input: SmartDayInput): SmartDayPlan {
  const {
    timezone,
    aqiScale,
    temporalResolution = 'hourly',
    hourlyAirQuality,
    hourlyWeather,
    household,
    fixedCommitments,
    activities,
    targetDate: explicitDate,
  } = input;

  let targetDate: string | null = explicitDate ?? null;
  if (!targetDate && hourlyAirQuality.length > 0) {
    const firstParsed = normalizeTimestampToTarget(hourlyAirQuality[0].time, timezone);
    targetDate = firstParsed?.dateStr ?? null;
  }

  // Index weather by normalized target-timezone hourKey (YYYY-MM-DDTHH)
  const weatherByHourKey = new Map<string, HourlyWeatherPoint>();
  for (const w of hourlyWeather) {
    const norm = normalizeTimestampToTarget(w.time, timezone);
    if (norm && !weatherByHourKey.has(norm.hourKey)) {
      weatherByHourKey.set(norm.hourKey, w);
    }
  }

  const hasSensitiveGroup = household.members.children > 0 || household.members.elderly > 0;
  const baseSensitivity = hasSensitiveGroup ? 1.12 : 1.0;
  const stepCoverageMinutes = temporalResolution === 'three_hourly' ? 180 : 60;

  // Build deduplicated timeline for targetDate
  const seenHourKeys = new Set<string>();
  const hourlyTimeline: HourlyScorePoint[] = [];

  for (const aq of hourlyAirQuality) {
    const norm = normalizeTimestampToTarget(aq.time, timezone);
    if (!norm) continue;
    if (targetDate && norm.dateStr !== targetDate) continue;
    if (seenHourKeys.has(norm.hourKey)) continue;
    seenHourKeys.add(norm.hourKey);

    const weather = weatherByHourKey.get(norm.hourKey);
    const { primaryAqi, metric, isProxyEstimate, score } = scoreHour(
      aq,
      weather,
      aqiScale,
      baseSensitivity
    );

    hourlyTimeline.push({
      time: aq.time,
      hourKey: norm.hourKey,
      minuteOfDay: norm.minuteOfDay,
      coverageMinutes: stepCoverageMinutes,
      label: formatMinutesToTime(norm.minuteOfDay),
      primaryAqi,
      aqiSourceMetric: metric,
      isProxyEstimate,
      pm2_5: aq.pm2_5,
      temperatureC: weather?.temperatureC ?? null,
      windSpeedKmh: weather?.windSpeedKmh ?? null,
      precipitationMm: weather?.precipitationMm ?? null,
      relativeHumidityPct: weather?.relativeHumidityPct ?? null,
      heuristicScore: score,
      dataAvailable: score !== null,
    });
  }

  hourlyTimeline.sort((a, b) => a.minuteOfDay - b.minuteOfDay);

  const blockedIntervals = mergeBlockedIntervals(fixedCommitments);
  const freeIntervals = computeFreeIntervals(blockedIntervals, 5 * 60, 22 * 60);

  // Detect coverage gaps (missing steps inside timeline or fewer than expected points)
  const expectedSteps = temporalResolution === 'three_hourly' ? 8 : 24;
  let hasGapBetweenPoints = false;
  for (let i = 1; i < hourlyTimeline.length; i++) {
    if (hourlyTimeline[i].minuteOfDay - hourlyTimeline[i - 1].minuteOfDay > stepCoverageMinutes) {
      hasGapBetweenPoints = true;
      break;
    }
  }
  const missingForecastHours =
    hourlyTimeline.filter((h) => !h.dataAvailable).length +
    Math.max(0, expectedSteps - hourlyTimeline.length);

  const validAqis = hourlyTimeline
    .map((h) => h.primaryAqi)
    .filter((v): v is number => v !== null);
  const validWinds = hourlyTimeline
    .map((h) => h.windSpeedKmh)
    .filter((v): v is number => v !== null);
  const validTemps = hourlyTimeline
    .map((h) => h.temperatureC)
    .filter((v): v is number => v !== null);

  const summary: DailyEnvironmentalSummary = {
    targetDate,
    temporalResolution,
    availableForecastHours: hourlyTimeline.filter((h) => h.dataAvailable).length,
    missingForecastHours,
    hasCoverageGaps: hasGapBetweenPoints || hourlyTimeline.some((h) => !h.dataAvailable),
    minAqi: validAqis.length > 0 ? Math.min(...validAqis) : null,
    maxAqi: validAqis.length > 0 ? Math.max(...validAqis) : null,
    avgAqi:
      validAqis.length > 0
        ? Math.round(validAqis.reduce((s, v) => s + v, 0) / validAqis.length)
        : null,
    avgWindKmh:
      validWinds.length > 0
        ? Number((validWinds.reduce((s, v) => s + v, 0) / validWinds.length).toFixed(1))
        : null,
    minTempC: validTemps.length > 0 ? Math.min(...validTemps) : null,
    maxTempC: validTemps.length > 0 ? Math.max(...validTemps) : null,
    weatherCoverageCount: hourlyTimeline.filter(
      (h) => h.temperatureC !== null || h.windSpeedKmh !== null
    ).length,
    aqiMetricNote:
      temporalResolution === 'three_hourly'
        ? 'Scored using 3-hourly Copernicus CAMS intervals; rankings are heuristic relative estimates.'
        : aqiScale === 'indian_cpcb'
          ? 'Hourly forecast uses Copernicus CAMS US EPA AQI & PM2.5 estimates (official 24h CPCB NAQI requires ground station aggregation).'
          : aqiScale === 'european_aqi'
            ? 'Scored using Copernicus CAMS European EEA AQI hourly forecast.'
            : 'Scored using Copernicus CAMS US EPA AQI hourly forecast.',
  };

  const validPoints = hourlyTimeline.filter((h) => h.dataAvailable);
  const recommendations: ActivityRecommendation[] = activities.map((activity) =>
    evaluateActivity(
      activity,
      freeIntervals,
      blockedIntervals,
      validPoints,
      aqiScale,
      hasSensitiveGroup
    )
  );

  return {
    summary,
    hourlyTimeline,
    blockedIntervals,
    freeIntervals,
    recommendations,
  };
}

function evaluateActivity(
  activity: FlexibleActivity,
  freeIntervals: TimeInterval[],
  blockedIntervals: TimeInterval[],
  validPoints: HourlyScorePoint[],
  aqiScale: AqiScale,
  hasSensitiveGroup: boolean
): ActivityRecommendation {
  const duration = Math.max(15, activity.durationMinutes);
  const prefStart = parseTimeToMinutes(activity.preferredStart);
  const prefEnd = parseTimeToMinutes(activity.preferredEnd);
  const hasPreferred = prefStart !== null && prefEnd !== null && prefEnd > prefStart;

  if (validPoints.length === 0) {
    return {
      activityId: activity.id,
      activityTitle: activity.title,
      durationMinutes: duration,
      status: 'insufficient_forecast_data',
      metricUsed: 'unavailable',
      isProxyEstimate: false,
      preferredWindowBlocked: false,
      preferredBlockReason: null,
      recommendedWindow: null,
      alternatives: [],
      explanation:
        'Live air-quality forecast data is unavailable for this date. SmartDay will not fabricate placeholder recommendations.',
    };
  }

  let preferredWindowBlocked = false;
  let preferredBlockReason: string | null = null;
  if (hasPreferred && prefStart !== null && prefEnd !== null) {
    if (prefEnd - prefStart < duration) {
      preferredWindowBlocked = true;
      preferredBlockReason = `Preferred range (${activity.preferredStart}–${activity.preferredEnd}) is shorter than the ${duration}-minute duration.`;
    } else {
      const overlapsBlock = blockedIntervals.some(
        (b) => Math.max(b.startMin, prefStart) < Math.min(b.endMin, prefEnd)
      );
      if (overlapsBlock) {
        const freeInsidePref = freeIntervals.some((f) => {
          const overlapStart = Math.max(f.startMin, prefStart);
          const overlapEnd = Math.min(f.endMin, prefEnd);
          return overlapEnd - overlapStart >= duration;
        });
        if (!freeInsidePref) {
          preferredWindowBlocked = true;
          preferredBlockReason = `Preferred range (${activity.preferredStart}–${activity.preferredEnd}) conflicts with your fixed commitments.`;
        }
      }
    }
  }

  const candidates: ScoredWindow[] = [];
  const stepMin = 30;
  const intensityAdjustment =
    activity.intensity === 'vigorous' ? -5 : activity.intensity === 'light' ? 2 : 0;

  for (const free of freeIntervals) {
    if (free.endMin - free.startMin < duration) continue;
    for (let startMin = free.startMin; startMin + duration <= free.endMin; startMin += stepMin) {
      const endMin = startMin + duration;

      // Priority 2: Require 100% continuous forecast coverage across [startMin, endMin)
      const { fullyCovered, coveringPoints } = getCoveredMinutes(startMin, endMin, validPoints);
      if (!fullyCovered || coveringPoints.length === 0) {
        continue;
      }

      const avgScoreRaw =
        coveringPoints.reduce((s, h) => s + (h.heuristicScore ?? 0), 0) / coveringPoints.length;
      const heuristicScore = Math.round(
        Math.max(0, Math.min(100, avgScoreRaw + intensityAdjustment))
      );

      const aqis = coveringPoints
        .map((h) => h.primaryAqi)
        .filter((v): v is number => v !== null);
      const pm25s = coveringPoints.map((h) => h.pm2_5).filter((v): v is number => v !== null);
      const winds = coveringPoints
        .map((h) => h.windSpeedKmh)
        .filter((v): v is number => v !== null);
      const temps = coveringPoints
        .map((h) => h.temperatureC)
        .filter((v): v is number => v !== null);
      const precips = coveringPoints
        .map((h) => h.precipitationMm)
        .filter((v): v is number => v !== null);

      const hasProxyPoint = coveringPoints.some((h) => h.isProxyEstimate);
      const metricUsed: ScoreMetricUsed =
        aqis.length === coveringPoints.length
          ? coveringPoints[0].aqiSourceMetric
          : hasProxyPoint || pm25s.length > 0
            ? 'pm2_5_proxy'
            : coveringPoints[0].aqiSourceMetric;
      const isProxyEstimate = metricUsed === 'pm2_5_proxy';

      // Never report AQI if any covering hour fell back to PM2.5 proxy without an AQI index
      const avgAqi =
        !isProxyEstimate && aqis.length > 0
          ? Math.round(aqis.reduce((s, v) => s + v, 0) / aqis.length)
          : null;
      const maxAqi = !isProxyEstimate && aqis.length > 0 ? Math.max(...aqis) : null;

      const avgPm25 =
        pm25s.length > 0
          ? Number((pm25s.reduce((s, v) => s + v, 0) / pm25s.length).toFixed(1))
          : null;
      const avgWindKmh =
        winds.length > 0
          ? Number((winds.reduce((s, v) => s + v, 0) / winds.length).toFixed(1))
          : null;
      const avgTempC =
        temps.length > 0
          ? Number((temps.reduce((s, v) => s + v, 0) / temps.length).toFixed(1))
          : null;
      const maxPrecipitationMm = precips.length > 0 ? Math.max(...precips) : null;

      const withinPreferredRange = Boolean(
        hasPreferred &&
          prefStart !== null &&
          prefEnd !== null &&
          startMin >= prefStart &&
          endMin <= prefEnd
      );

      const elevatedAqiThreshold = aqiScale === 'european_aqi' ? 60 : 120;
      const elevatedPm25Threshold = 55;
      const isElevated =
        (maxAqi !== null && maxAqi > elevatedAqiThreshold) ||
        (avgPm25 !== null && avgPm25 > elevatedPm25Threshold);

      const cautionNote = isElevated
        ? maxAqi !== null
          ? `Forecasted AQI peaks at ${maxAqi} during this window; reduce exertion or shorten outdoor exposure${
              hasSensitiveGroup ? ' (sensitive household members present)' : ''
            }.`
          : `Forecasted PM2.5 averages ${avgPm25} µg/m³ (proxy estimate); reduce exertion or shorten outdoor exposure${
              hasSensitiveGroup ? ' (sensitive household members present)' : ''
            }.`
        : null;

      const windNote =
        avgWindKmh !== null
          ? avgWindKmh >= 10
            ? `with stronger dispersion (${avgWindKmh} km/h wind)`
            : avgWindKmh < 6
              ? `though light wind (${avgWindKmh} km/h) limits dispersion`
              : `with moderate wind (${avgWindKmh} km/h)`
          : 'with weather dispersion data unavailable';

      const metricText = isProxyEstimate
        ? `PM2.5 proxy estimate (avg ${avgPm25 ?? '—'} µg/m³; no AQI index)`
        : `average forecasted AQI ${avgAqi ?? '—'}`;
      const reason = `Relatively cleaner ${duration}-minute window (${metricText}) ${windNote}.`;

      candidates.push({
        start: formatMinutesToTime(startMin),
        end: formatMinutesToTime(endMin),
        startMin,
        endMin,
        durationMinutes: duration,
        heuristicScore,
        metricUsed,
        isProxyEstimate,
        avgAqi,
        maxAqi,
        avgPm25,
        avgWindKmh,
        avgTempC,
        maxPrecipitationMm,
        withinPreferredRange,
        reason,
        cautionNote,
      });
    }
  }

  if (candidates.length === 0) {
    const hasFreeSpace = freeIntervals.some((f) => f.endMin - f.startMin >= duration);
    return {
      activityId: activity.id,
      activityTitle: activity.title,
      durationMinutes: duration,
      status: hasFreeSpace ? 'insufficient_forecast_data' : 'no_available_windows',
      metricUsed: validPoints[0].aqiSourceMetric,
      isProxyEstimate: validPoints.some((p) => p.isProxyEstimate),
      preferredWindowBlocked,
      preferredBlockReason,
      recommendedWindow: null,
      alternatives: [],
      explanation: hasFreeSpace
        ? `Available free intervals lack continuous ${duration}-minute forecast coverage (missing or gapped hours).`
        : `No ${duration}-minute conflict-free window is available between 05:00 and 22:00.`,
    };
  }

  candidates.sort(
    (a, b) =>
      b.heuristicScore - a.heuristicScore ||
      Number(b.withinPreferredRange) - Number(a.withinPreferredRange) ||
      a.startMin - b.startMin
  );

  const best = candidates[0];
  const alternatives: ScoredWindow[] = [];
  for (let i = 1; i < candidates.length && alternatives.length < 3; i++) {
    const c = candidates[i];
    const tooClose = [best, ...alternatives].some(
      (chosen) => Math.abs(chosen.startMin - c.startMin) < 60
    );
    if (!tooClose) {
      alternatives.push(c);
    }
  }

  const isElevated = best.cautionNote !== null;
  const explanationParts: string[] = [];
  if (preferredWindowBlocked && preferredBlockReason) {
    explanationParts.push(preferredBlockReason);
  }
  explanationParts.push(
    `${best.start}–${best.end} ranks highest among conflict-free windows (heuristic rank ${best.heuristicScore}/100, ${
      best.isProxyEstimate
        ? `PM2.5 proxy avg ${best.avgPm25 ?? '—'} µg/m³`
        : `avg AQI ${best.avgAqi ?? '—'}`
    }).`
  );
  if (isElevated) {
    explanationParts.push(
      'Note: This is a relatively cleaner window compared to other hours today, not a low-risk or pollution-free period.'
    );
  }

  return {
    activityId: activity.id,
    activityTitle: activity.title,
    durationMinutes: duration,
    status: isElevated ? 'elevated_aqi_caution' : 'recommended',
    metricUsed: best.metricUsed,
    isProxyEstimate: best.isProxyEstimate,
    preferredWindowBlocked,
    preferredBlockReason,
    recommendedWindow: best,
    alternatives,
    explanation: explanationParts.join(' '),
  };
}
