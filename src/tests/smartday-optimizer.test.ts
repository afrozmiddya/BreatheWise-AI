import { describe, expect, it, beforeEach } from 'vitest';
import {
  optimizeSmartDay,
  mergeBlockedIntervals,
  normalizeTimestampToTarget,
  type FixedCommitment,
  type FlexibleActivity,
} from '@/calculations/smartday-optimizer';
import {
  readStoredSmartDaySchedule,
  writeConsent,
  writeStoredSmartDaySchedule,
} from '@/lib/storage';
import type { HouseholdProfile, HourlyAirQualityPoint, HourlyWeatherPoint } from '@/types';

const baseHousehold: HouseholdProfile = {
  members: { adults: 2, children: 0, elderly: 0, outdoorWorkers: 0 },
  workWindow: { start: '09:00', end: '17:00' },
  schoolWindow: null,
  preferredTransport: 'public_transit',
  budgetTier: 'moderate',
  hasAirPurifier: false,
  preferredAqiScale: 'us_aqi',
  onboardingCompleted: true,
};

function makeHourlyDay(
  date: string,
  aqiByHour: Record<number, number | null>,
  windByHour: Record<number, number | null> = {}
): { aq: HourlyAirQualityPoint[]; weather: HourlyWeatherPoint[] } {
  const aq: HourlyAirQualityPoint[] = [];
  const weather: HourlyWeatherPoint[] = [];
  for (let h = 0; h < 24; h++) {
    const time = `${date}T${String(h).padStart(2, '0')}:00`;
    const usAqi = h in aqiByHour ? aqiByHour[h] : 90;
    aq.push({
      time,
      usAqi,
      europeanAqi: usAqi !== null ? Math.round(usAqi / 2.5) : null,
      pm2_5: usAqi !== null ? Math.round(usAqi * 0.45) : null,
      pm10: null,
      ozone: null,
      nitrogen_dioxide: null,
      sulphur_dioxide: null,
      carbon_monoxide: null,
    });
    weather.push({
      time,
      temperatureC: 24,
      relativeHumidityPct: 55,
      windSpeedKmh: h in windByHour ? windByHour[h] : 10,
      surfacePressureHpa: 1012,
      precipitationMm: 0,
    });
  }
  return { aq, weather };
}

describe('SmartDay Deterministic Optimizer', () => {
  it('preserves fixed commitments and never schedules inside blocked intervals', () => {
    const { aq, weather } = makeHourlyDay('2026-11-26', {
      10: 25, // Cleaner hour, but inside work commitment!
      11: 25,
      18: 60, // Free hour
      19: 60,
    });

    const commitments: FixedCommitment[] = [
      { id: 'w1', title: 'Office Work', start: '09:00', end: '17:00', category: 'work' },
    ];
    const activities: FlexibleActivity[] = [
      { id: 'a1', title: 'Outdoor Walk', durationMinutes: 60, intensity: 'moderate' },
    ];

    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: aq,
      hourlyWeather: weather,
      household: baseHousehold,
      fixedCommitments: commitments,
      activities,
    });

    const rec = plan.recommendations[0];
    expect(rec.recommendedWindow).not.toBeNull();
    // Must not overlap 09:00..17:00 (540..1020)
    const startMin = rec.recommendedWindow!.startMin;
    const endMin = rec.recommendedWindow!.endMin;
    expect(endMin <= 540 || startMin >= 1020).toBe(true);
    expect(rec.recommendedWindow!.start).toBe('18:00');
  });

  it('merges overlapping commitments accurately', () => {
    const merged = mergeBlockedIntervals([
      { id: '1', title: 'A', start: '09:00', end: '12:00', category: 'work' },
      { id: '2', title: 'B', start: '11:00', end: '14:00', category: 'family' },
      { id: '3', title: 'C', start: '16:00', end: '17:00', category: 'other' },
    ]);

    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ start: '09:00', end: '14:00' });
    expect(merged[1]).toMatchObject({ start: '16:00', end: '17:00' });
  });

  it('handles missing AQI values without fabricating readings', () => {
    const { aq, weather } = makeHourlyDay('2026-11-26', {
      6: null,
      7: null,
      17: 45,
      18: 45,
    });
    // Also null out pm2_5 for hours 6 and 7 so they are genuinely unavailable
    aq[6].pm2_5 = null;
    aq[6].europeanAqi = null;
    aq[7].pm2_5 = null;
    aq[7].europeanAqi = null;

    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: aq,
      hourlyWeather: weather,
      household: baseHousehold,
      fixedCommitments: [],
      activities: [{ id: 'a1', title: 'Jog', durationMinutes: 60, intensity: 'vigorous' }],
    });

    expect(plan.summary.missingForecastHours).toBe(2);
    expect(plan.recommendations[0].recommendedWindow?.start).toBe('17:00');
  });

  it('handles missing weather values gracefully without crashing or fabricating', () => {
    const { aq } = makeHourlyDay('2026-11-26', { 18: 40, 19: 40 });
    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: aq,
      hourlyWeather: [], // completely missing weather
      household: baseHousehold,
      fixedCommitments: [],
      activities: [{ id: 'a1', title: 'Walk', durationMinutes: 60, intensity: 'light' }],
    });

    expect(plan.summary.avgWindKmh).toBeNull();
    expect(plan.summary.minTempC).toBeNull();
    expect(plan.recommendations[0].recommendedWindow?.avgWindKmh).toBeNull();
    expect(plan.recommendations[0].recommendedWindow?.start).toBe('18:00');
  });

  it('accounts for different activity durations (e.g. 90m cannot fit in a 60m gap)', () => {
    const { aq, weather } = makeHourlyDay('2026-11-26', { 12: 20, 18: 55, 19: 55 });
    const commitments: FixedCommitment[] = [
      { id: '1', title: 'Morning', start: '05:00', end: '12:00', category: 'work' },
      { id: '2', title: 'Afternoon', start: '13:00', end: '18:00', category: 'work' },
    ];
    // Gap 12:00-13:00 is 60m; gap 18:00-22:00 is 240m
    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: aq,
      hourlyWeather: weather,
      household: baseHousehold,
      fixedCommitments: commitments,
      activities: [{ id: 'a1', title: 'Long Run', durationMinutes: 90, intensity: 'vigorous' }],
    });

    const rec = plan.recommendations[0];
    expect(rec.recommendedWindow).not.toBeNull();
    expect(rec.recommendedWindow!.durationMinutes).toBe(90);
    expect(rec.recommendedWindow!.startMin).toBeGreaterThanOrEqual(18 * 60);
  });

  it('reports no_available_windows when commitments fill the entire waking day', () => {
    const { aq, weather } = makeHourlyDay('2026-11-26', {});
    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: aq,
      hourlyWeather: weather,
      household: baseHousehold,
      fixedCommitments: [
        { id: 'all', title: 'All Day Shift', start: '05:00', end: '22:00', category: 'work' },
      ],
      activities: [{ id: 'a1', title: 'Walk', durationMinutes: 45, intensity: 'light' }],
    });

    expect(plan.freeIntervals).toHaveLength(0);
    expect(plan.recommendations[0].status).toBe('no_available_windows');
    expect(plan.recommendations[0].recommendedWindow).toBeNull();
  });

  it('ranks cleaner windows higher and provides alternatives when preferred window is blocked', () => {
    const { aq, weather } = makeHourlyDay(
      '2026-11-26',
      { 6: 35, 7: 35, 17: 160, 18: 65, 19: 65, 20: 80 },
      { 6: 14, 7: 14, 18: 8, 19: 8 }
    );
    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: aq,
      hourlyWeather: weather,
      household: baseHousehold,
      fixedCommitments: [
        { id: 'w1', title: 'Work', start: '09:00', end: '17:00', category: 'work' },
      ],
      activities: [
        {
          id: 'a1',
          title: 'Cycling',
          durationMinutes: 60,
          intensity: 'vigorous',
          preferredStart: '10:00',
          preferredEnd: '12:00',
        },
      ],
    });

    const rec = plan.recommendations[0];
    expect(rec.preferredWindowBlocked).toBe(true);
    expect(rec.recommendedWindow?.start).toBe('06:00');
    expect(rec.alternatives.length).toBeGreaterThanOrEqual(1);
    expect(rec.explanation).not.toMatch(/\bsafe\b/i);
  });

  it('handles UTC Z and explicit offset timestamps across timezone boundaries accurately', () => {
    // 2026-11-26T00:30:00Z == 2026-11-26T06:00:00+05:30 == 06:00 IST
    const utcParsed = normalizeTimestampToTarget('2026-11-26T00:30:00Z', 'Asia/Kolkata');
    const offsetParsed = normalizeTimestampToTarget('2026-11-26T06:00:00+05:30', 'Asia/Kolkata');
    const localParsed = normalizeTimestampToTarget('2026-11-26T06:00', 'Asia/Kolkata');

    expect(utcParsed).toEqual({ dateStr: '2026-11-26', minuteOfDay: 360, hourKey: '2026-11-26T06' });
    expect(offsetParsed).toEqual(utcParsed);
    expect(localParsed).toEqual(utcParsed);
  });

  it('matches weather and air-quality points across different equivalent timestamp formats', () => {
    const aq: HourlyAirQualityPoint[] = [
      {
        time: '2026-11-26T00:30:00Z', // 06:00 IST
        usAqi: 50,
        europeanAqi: 20,
        pm2_5: 15,
        pm10: null,
        ozone: null,
        nitrogen_dioxide: null,
        sulphur_dioxide: null,
        carbon_monoxide: null,
      },
    ];
    const weather: HourlyWeatherPoint[] = [
      {
        time: '2026-11-26T06:00:00+05:30', // Same instant in IST
        temperatureC: 21,
        relativeHumidityPct: 60,
        windSpeedKmh: 14,
        surfacePressureHpa: 1014,
        precipitationMm: 0,
      },
    ];

    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: aq,
      hourlyWeather: weather,
      household: baseHousehold,
      fixedCommitments: [],
      activities: [{ id: 'a1', title: 'Walk', durationMinutes: 60, intensity: 'light' }],
    });

    expect(plan.hourlyTimeline[0].windSpeedKmh).toBe(14);
    expect(plan.hourlyTimeline[0].temperatureC).toBe(21);
    expect(plan.recommendations[0].recommendedWindow?.avgWindKmh).toBe(14);
  });

  it('rejects windows with missing middle hours or partial coverage', () => {
    // Only 06:00 and 08:00 exist (07:00 is missing -> 1-hour gap!)
    const aq: HourlyAirQualityPoint[] = [
      { time: '2026-11-26T06:00', usAqi: 30, europeanAqi: 15, pm2_5: 10, pm10: null, ozone: null, nitrogen_dioxide: null, sulphur_dioxide: null, carbon_monoxide: null },
      { time: '2026-11-26T08:00', usAqi: 30, europeanAqi: 15, pm2_5: 10, pm10: null, ozone: null, nitrogen_dioxide: null, sulphur_dioxide: null, carbon_monoxide: null },
    ];

    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: aq,
      hourlyWeather: [],
      household: baseHousehold,
      fixedCommitments: [],
      // 90-min activity cannot fit in either isolated 60-min block
      activities: [{ id: 'a1', title: 'Long Run', durationMinutes: 90, intensity: 'moderate' }],
    });

    expect(plan.summary.hasCoverageGaps).toBe(true);
    expect(plan.recommendations[0].status).toBe('insufficient_forecast_data');
    expect(plan.recommendations[0].recommendedWindow).toBeNull();
  });

  it('supports three-hourly interval coverage and detects three-hourly gaps', () => {
    // 06:00 covers 06:00-09:00; 09:00 missing; 12:00 covers 12:00-15:00
    const aq: HourlyAirQualityPoint[] = [
      { time: '2026-11-26T06:00', usAqi: 45, europeanAqi: 20, pm2_5: 12, pm10: null, ozone: null, nitrogen_dioxide: null, sulphur_dioxide: null, carbon_monoxide: null },
      { time: '2026-11-26T12:00', usAqi: 70, europeanAqi: 30, pm2_5: 22, pm10: null, ozone: null, nitrogen_dioxide: null, sulphur_dioxide: null, carbon_monoxide: null },
    ];

    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      temporalResolution: 'three_hourly',
      hourlyAirQuality: aq,
      hourlyWeather: [],
      household: baseHousehold,
      fixedCommitments: [],
      activities: [{ id: 'a1', title: 'Walk', durationMinutes: 60, intensity: 'light' }],
    });

    expect(plan.summary.temporalResolution).toBe('three_hourly');
    expect(plan.summary.hasCoverageGaps).toBe(true);
    // 06:00-07:00 is covered by the 06:00 three-hourly slot, while 09:00-12:00 gap is excluded
    expect(plan.recommendations[0].recommendedWindow?.start).toBe('06:00');
  });

  it('never displays PM2.5 as an AQI value and separates PM2.5-only and mixed data', () => {
    const aq: HourlyAirQualityPoint[] = [
      // Hour 18: AQI present
      { time: '2026-11-26T18:00', usAqi: 80, europeanAqi: null, pm2_5: 28, pm10: null, ozone: null, nitrogen_dioxide: null, sulphur_dioxide: null, carbon_monoxide: null },
      // Hour 19: PM2.5-only (no AQI)
      { time: '2026-11-26T19:00', usAqi: null, europeanAqi: null, pm2_5: 25, pm10: null, ozone: null, nitrogen_dioxide: null, sulphur_dioxide: null, carbon_monoxide: null },
    ];

    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: aq,
      hourlyWeather: [],
      household: baseHousehold,
      fixedCommitments: [],
      activities: [
        { id: 'mixed', title: 'Mixed 90m', durationMinutes: 90, intensity: 'light' },
      ],
    });

    // Hour 19 must keep primaryAqi null
    expect(plan.hourlyTimeline[1].primaryAqi).toBeNull();
    expect(plan.hourlyTimeline[1].aqiSourceMetric).toBe('pm2_5_proxy');
    expect(plan.hourlyTimeline[1].isProxyEstimate).toBe(true);

    // Window spanning 18:00-19:30 (mixed) must report as proxy with avgAqi null
    const rec = plan.recommendations[0];
    expect(rec.isProxyEstimate).toBe(true);
    expect(rec.metricUsed).toBe('pm2_5_proxy');
    expect(rec.recommendedWindow?.avgAqi).toBeNull();
    expect(rec.recommendedWindow?.avgPm25).toBe(26.5);
  });

  it('handles empty forecasts without throwing or fabricating recommendations', () => {
    const plan = optimizeSmartDay({
      timezone: 'Asia/Kolkata',
      aqiScale: 'us_aqi',
      hourlyAirQuality: [],
      hourlyWeather: [],
      household: baseHousehold,
      fixedCommitments: [],
      activities: [{ id: 'a1', title: 'Walk', durationMinutes: 30, intensity: 'light' }],
    });

    expect(plan.summary.availableForecastHours).toBe(0);
    expect(plan.summary.avgAqi).toBeNull();
    expect(plan.recommendations[0].status).toBe('insufficient_forecast_data');
    expect(plan.recommendations[0].recommendedWindow).toBeNull();
  });
});

describe('SmartDay Versioned Local Persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('does not persist schedule when local storage consent is disabled', () => {
    writeConsent(false);
    writeStoredSmartDaySchedule({
      commitments: [{ id: 'c1', title: 'Work', start: '09:00', end: '17:00', category: 'work' }],
      activities: [{ id: 'a1', title: 'Walk', durationMinutes: 30, intensity: 'light' }],
    });
    expect(readStoredSmartDaySchedule()).toBeNull();
  });

  it('persists valid v1 schedule when consent is enabled and safely recovers from corrupted storage', () => {
    writeConsent(true);
    writeStoredSmartDaySchedule({
      commitments: [{ id: 'c1', title: 'Work', start: '09:00', end: '17:00', category: 'work' }],
      activities: [{ id: 'a1', title: 'Walk', durationMinutes: 30, intensity: 'light' }],
    });

    const loaded = readStoredSmartDaySchedule();
    expect(loaded).not.toBeNull();
    expect(loaded?.commitments).toHaveLength(1);
    expect(loaded?.activities[0].durationMinutes).toBe(30);

    // Corrupt stored JSON
    window.localStorage.setItem('breathewise:smartday-schedule:v1', '{broken-json');
    expect(readStoredSmartDaySchedule()).toBeNull();

    // Invalid schema version
    window.localStorage.setItem(
      'breathewise:smartday-schedule:v1',
      JSON.stringify({ version: 99, commitments: [], activities: [] })
    );
    expect(readStoredSmartDaySchedule()).toBeNull();
  });
});
