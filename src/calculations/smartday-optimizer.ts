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

export interface HourlyScorePoint {
  time: string;
  minuteOfDay: number;
  label: string;
  primaryAqi: number | null;
  aqiSourceMetric: 'us_aqi' | 'european_aqi' | 'pm2_5_proxy' | 'unavailable';
  pm2_5: number | null;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  precipitationMm: number | null;
  relativeHumidityPct: number | null;
  suitabilityScore: number | null;
  dataAvailable: boolean;
}

export interface ScoredWindow {
  start: string;
  end: string;
  startMin: number;
  endMin: number;
  durationMinutes: number;
  suitabilityScore: number;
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
  preferredWindowBlocked: boolean;
  preferredBlockReason: string | null;
  recommendedWindow: ScoredWindow | null;
  alternatives: ScoredWindow[];
  explanation: string;
}

export interface DailyEnvironmentalSummary {
  targetDate: string | null;
  availableForecastHours: number;
  missingForecastHours: number;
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

// ---------------------------------------------------------------------------
// Timezone-safe time & formatting helpers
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
 * Extracts YYYY-MM-DD and minuteOfDay directly from an ISO-like timestamp string
 * (e.g. "2026-11-26T08:00" or "2026-11-26T08:00:00+05:30") without converting
 * through the host machine's local timezone.
 * If the string ends with "Z", converts to target timezone via Intl.DateTimeFormat.
 */
export function extractLocalDateAndMinute(
  isoString: string,
  timezone: string
): { dateStr: string; minuteOfDay: number } | null {
  if (!isoString) return null;

  // UTC 'Z' timestamp -> project into target IANA timezone
  if (isoString.endsWith('Z')) {
    const d = new Date(isoString);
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
      return {
        dateStr: `${get('year')}-${get('month')}-${get('day')}`,
        minuteOfDay: hour * 60 + minute,
      };
    } catch {
      return null;
    }
  }

  // Localized Open-Meteo format: YYYY-MM-DDTHH:mm(:ss)?([+-]HH:mm)?
  const match = isoString.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[2]);
  const m = Number(match[3]);
  if (h > 23 || m > 59) return null;
  return {
    dateStr: match[1],
    minuteOfDay: h * 60 + m,
  };
}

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
  metric: HourlyScorePoint['aqiSourceMetric'];
  score: number | null;
} {
  let primaryAqi: number | null = null;
  let metric: HourlyScorePoint['aqiSourceMetric'] = 'unavailable';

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
    // Fallback deterministic PM2.5 proxy score if AQI index is missing
    primaryAqi = null;
    metric = 'pm2_5_proxy';
  }

  if (metric === 'unavailable') {
    return { primaryAqi: null, metric: 'unavailable', score: null };
  }

  // Normalize AQI to a 0..100 penalty (lower AQI = higher suitability)
  let aqiPenalty = 0;
  if (metric === 'european_aqi' && primaryAqi !== null) {
    aqiPenalty = Math.min(95, (primaryAqi / 100) * 80);
  } else if (metric === 'us_aqi' && primaryAqi !== null) {
    aqiPenalty = Math.min(95, (primaryAqi / 250) * 85);
  } else if (aq.pm2_5 !== null) {
    aqiPenalty = Math.min(95, (aq.pm2_5 / 150) * 85);
  }

  let penalty = aqiPenalty * sensitivityMultiplier;

  // Apply weather dispersion & comfort adjustments ONLY if weather values exist
  if (weather) {
    if (weather.windSpeedKmh !== null) {
      if (weather.windSpeedKmh < 6) penalty += 7; // stagnant air traps surface pollutants
      else if (weather.windSpeedKmh >= 12) penalty -= 5; // stronger ventilation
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
  return { primaryAqi, metric, score };
}

// ---------------------------------------------------------------------------
// Main Optimizer
// ---------------------------------------------------------------------------

export function optimizeSmartDay(input: SmartDayInput): SmartDayPlan {
  const {
    timezone,
    aqiScale,
    hourlyAirQuality,
    hourlyWeather,
    household,
    fixedCommitments,
    activities,
    targetDate: explicitDate,
  } = input;

  // Determine target date from explicit input or first forecast entry
  let targetDate: string | null = explicitDate ?? null;
  if (!targetDate && hourlyAirQuality.length > 0) {
    const firstParsed = extractLocalDateAndMinute(hourlyAirQuality[0].time, timezone);
    targetDate = firstParsed?.dateStr ?? null;
  }

  // Index weather by timestamp for O(1) lookup
  const weatherByTime = new Map<string, HourlyWeatherPoint>();
  for (const w of hourlyWeather) {
    weatherByTime.set(w.time, w);
  }

  const hasSensitiveGroup = household.members.children > 0 || household.members.elderly > 0;
  const baseSensitivity = hasSensitiveGroup ? 1.12 : 1.0;

  // Build hourly timeline for the target date
  const hourlyTimeline: HourlyScorePoint[] = [];
  for (const aq of hourlyAirQuality) {
    const parsed = extractLocalDateAndMinute(aq.time, timezone);
    if (!parsed) continue;
    if (targetDate && parsed.dateStr !== targetDate) continue;

    const weather = weatherByTime.get(aq.time);
    const { primaryAqi, metric, score } = scoreHour(aq, weather, aqiScale, baseSensitivity);

    hourlyTimeline.push({
      time: aq.time,
      minuteOfDay: parsed.minuteOfDay,
      label: formatMinutesToTime(parsed.minuteOfDay),
      primaryAqi,
      aqiSourceMetric: metric,
      pm2_5: aq.pm2_5,
      temperatureC: weather?.temperatureC ?? null,
      windSpeedKmh: weather?.windSpeedKmh ?? null,
      precipitationMm: weather?.precipitationMm ?? null,
      relativeHumidityPct: weather?.relativeHumidityPct ?? null,
      suitabilityScore: score,
      dataAvailable: score !== null,
    });
  }

  hourlyTimeline.sort((a, b) => a.minuteOfDay - b.minuteOfDay);

  // Merge fixed commitments and compute free intervals (05:00 - 22:00)
  const blockedIntervals = mergeBlockedIntervals(fixedCommitments);
  const freeIntervals = computeFreeIntervals(blockedIntervals, 5 * 60, 22 * 60);

  // Summary statistics (strictly from real non-null data)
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
    availableForecastHours: hourlyTimeline.filter((h) => h.dataAvailable).length,
    missingForecastHours: hourlyTimeline.filter((h) => !h.dataAvailable).length,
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
    weatherCoverageCount: validTemps.length + validWinds.length > 0
      ? hourlyTimeline.filter((h) => h.temperatureC !== null || h.windSpeedKmh !== null).length
      : 0,
    aqiMetricNote:
      aqiScale === 'indian_cpcb'
        ? 'Hourly forecast uses Copernicus CAMS US EPA AQI & PM2.5 estimates (official 24h CPCB NAQI requires ground station aggregation).'
        : aqiScale === 'european_aqi'
          ? 'Scored using Copernicus CAMS European EEA AQI hourly forecast.'
          : 'Scored using Copernicus CAMS US EPA AQI hourly forecast.',
  };

  // Evaluate each flexible activity
  const recommendations: ActivityRecommendation[] = activities.map((activity) =>
    evaluateActivity(activity, freeIntervals, blockedIntervals, hourlyTimeline, aqiScale, hasSensitiveGroup)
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
  hourlyTimeline: HourlyScorePoint[],
  aqiScale: AqiScale,
  hasSensitiveGroup: boolean
): ActivityRecommendation {
  const duration = Math.max(15, activity.durationMinutes);
  const prefStart = parseTimeToMinutes(activity.preferredStart);
  const prefEnd = parseTimeToMinutes(activity.preferredEnd);
  const hasPreferred = prefStart !== null && prefEnd !== null && prefEnd > prefStart;

  if (hourlyTimeline.length === 0 || hourlyTimeline.every((h) => !h.dataAvailable)) {
    return {
      activityId: activity.id,
      activityTitle: activity.title,
      durationMinutes: duration,
      status: 'insufficient_forecast_data',
      preferredWindowBlocked: false,
      preferredBlockReason: null,
      recommendedWindow: null,
      alternatives: [],
      explanation:
        'Live hourly air-quality forecast data is unavailable for this date. SmartDay will not fabricate placeholder recommendations.',
    };
  }

  // Check if preferred window is blocked by commitments or too short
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

  // Generate candidate windows in 30-minute increments inside free intervals
  const candidates: ScoredWindow[] = [];
  const stepMin = 30;
  const intensityAdjustment = activity.intensity === 'vigorous' ? -5 : activity.intensity === 'light' ? 2 : 0;

  for (const free of freeIntervals) {
    if (free.endMin - free.startMin < duration) continue;
    for (let startMin = free.startMin; startMin + duration <= free.endMin; startMin += stepMin) {
      const endMin = startMin + duration;
      // Match forecast hours covering [startMin, endMin)
      const coveringHours = hourlyTimeline.filter((h) => {
        const hourStart = h.minuteOfDay;
        const hourEnd = hourStart + 60;
        return Math.max(hourStart, startMin) < Math.min(hourEnd, endMin);
      });

      if (coveringHours.length === 0 || coveringHours.some((h) => !h.dataAvailable)) {
        continue;
      }

      const avgScoreRaw =
        coveringHours.reduce((s, h) => s + (h.suitabilityScore ?? 0), 0) / coveringHours.length;
      const suitabilityScore = Math.round(Math.max(0, Math.min(100, avgScoreRaw + intensityAdjustment)));

      const aqis = coveringHours.map((h) => h.primaryAqi).filter((v): v is number => v !== null);
      const pm25s = coveringHours.map((h) => h.pm2_5).filter((v): v is number => v !== null);
      const winds = coveringHours.map((h) => h.windSpeedKmh).filter((v): v is number => v !== null);
      const temps = coveringHours.map((h) => h.temperatureC).filter((v): v is number => v !== null);
      const precips = coveringHours
        .map((h) => h.precipitationMm)
        .filter((v): v is number => v !== null);

      const avgAqi = aqis.length > 0 ? Math.round(aqis.reduce((s, v) => s + v, 0) / aqis.length) : null;
      const maxAqi = aqis.length > 0 ? Math.max(...aqis) : null;
      const avgPm25 =
        pm25s.length > 0 ? Number((pm25s.reduce((s, v) => s + v, 0) / pm25s.length).toFixed(1)) : null;
      const avgWindKmh =
        winds.length > 0 ? Number((winds.reduce((s, v) => s + v, 0) / winds.length).toFixed(1)) : null;
      const avgTempC =
        temps.length > 0 ? Number((temps.reduce((s, v) => s + v, 0) / temps.length).toFixed(1)) : null;
      const maxPrecipitationMm = precips.length > 0 ? Math.max(...precips) : null;

      const withinPreferredRange = Boolean(
        hasPreferred && prefStart !== null && prefEnd !== null && startMin >= prefStart && endMin <= prefEnd
      );

      const elevatedThreshold = aqiScale === 'european_aqi' ? 60 : 120;
      const cautionNote =
        maxAqi !== null && maxAqi > elevatedThreshold
          ? `Forecasted AQI peaks at ${maxAqi} during this window; reduce exertion or shorten outdoor exposure${
              hasSensitiveGroup ? ' (sensitive household members present)' : ''
            }.`
          : null;

      const windNote =
        avgWindKmh !== null
          ? avgWindKmh >= 10
            ? `with favorable dispersion (${avgWindKmh} km/h wind)`
            : avgWindKmh < 6
              ? `though light wind (${avgWindKmh} km/h) limits dispersion`
              : `with moderate wind (${avgWindKmh} km/h)`
          : 'with weather dispersion data unavailable';

      const aqiText = avgAqi !== null ? `average forecasted AQI ${avgAqi}` : 'lower relative PM2.5';
      const reason = `Relatively cleaner ${duration}-minute window (${aqiText}) ${windNote}.`;

      candidates.push({
        start: formatMinutesToTime(startMin),
        end: formatMinutesToTime(endMin),
        startMin,
        endMin,
        durationMinutes: duration,
        suitabilityScore,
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
    return {
      activityId: activity.id,
      activityTitle: activity.title,
      durationMinutes: duration,
      status: 'no_available_windows',
      preferredWindowBlocked,
      preferredBlockReason,
      recommendedWindow: null,
      alternatives: [],
      explanation: `No ${duration}-minute conflict-free window with valid forecast coverage is available between 05:00 and 22:00.`,
    };
  }

  // Sort by highest suitabilityScore, preferring preferred-range ties and earlier start times
  candidates.sort(
    (a, b) =>
      b.suitabilityScore - a.suitabilityScore ||
      Number(b.withinPreferredRange) - Number(a.withinPreferredRange) ||
      a.startMin - b.startMin
  );

  const best = candidates[0];

  // Pick up to 3 distinct non-overlapping (or >= 60 min shifted) alternatives
  const alternatives: ScoredWindow[] = [];
  for (let i = 1; i < candidates.length && alternatives.length < 3; i++) {
    const c = candidates[i];
    const tooClose = [best, ...alternatives].some((chosen) => Math.abs(chosen.startMin - c.startMin) < 60);
    if (!tooClose) {
      alternatives.push(c);
    }
  }

  const elevatedThreshold = aqiScale === 'european_aqi' ? 60 : 120;
  const isElevated = best.maxAqi !== null && best.maxAqi > elevatedThreshold;

  const explanationParts: string[] = [];
  if (preferredWindowBlocked && preferredBlockReason) {
    explanationParts.push(preferredBlockReason);
  }
  explanationParts.push(
    `${best.start}–${best.end} ranks highest among conflict-free windows (score ${best.suitabilityScore}/100, ${
      best.avgAqi !== null ? `avg AQI ${best.avgAqi}` : 'PM2.5-based estimate'
    }).`
  );
  if (isElevated) {
    explanationParts.push(
      'Note: This is a relatively cleaner window compared to other hours today, not a pollution-free or risk-free period.'
    );
  }

  return {
    activityId: activity.id,
    activityTitle: activity.title,
    durationMinutes: duration,
    status: isElevated ? 'elevated_aqi_caution' : 'recommended',
    preferredWindowBlocked,
    preferredBlockReason,
    recommendedWindow: best,
    alternatives,
    explanation: explanationParts.join(' '),
  };
}
