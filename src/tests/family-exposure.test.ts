import { describe, expect, it } from 'vitest';
import {
  evaluateFamilyExposure,
  generateFamilyAlerts,
  isValidEnvironmentalTimestamp,
  mergeAlertHistory,
} from '@/calculations/family-exposure';
import type { AirQualitySnapshot, FamilyHouseholdProfile, WeatherSnapshot } from '@/types';
import type { CpcbStationDetail } from '@/services/cpcb/cpcb.service';

function makeProfile(
  members: FamilyHouseholdProfile['members'] = [
    {
      id: 'm-adult',
      displayName: 'Riya',
      role: 'adult',
      exposurePreference: 'standard',
      activityPattern: 'mixed_outdoor',
    },
    {
      id: 'm-child',
      displayName: 'Aarav',
      role: 'child',
      exposurePreference: 'cautious',
      activityPattern: 'mixed_outdoor',
    },
    {
      id: 'm-elder',
      displayName: 'Dadu',
      role: 'elderly',
      exposurePreference: 'high_caution',
      activityPattern: 'mostly_indoor',
    },
    {
      id: 'm-worker',
      displayName: 'Kabir',
      role: 'outdoor_worker',
      exposurePreference: 'standard',
      activityPattern: 'extended_outdoor',
    },
    {
      id: 'm-commuter',
      displayName: 'Meera',
      role: 'commuter',
      exposurePreference: 'standard',
      activityPattern: 'commute_peak',
    },
  ]
): FamilyHouseholdProfile {
  return {
    version: 1,
    householdName: 'Test Household',
    members,
    updatedAt: '2026-11-26T10:00:00.000Z',
  };
}

function makeCpcbStation(overrides: Partial<CpcbStationDetail> = {}): CpcbStationDetail {
  return {
    stationId: 'fort-william',
    stationName: 'Fort William, Kolkata - WBPCB',
    city: 'Kolkata',
    state: 'West Bengal',
    country: 'India',
    latitude: 22.55,
    longitude: 88.34,
    distanceKm: 2.2,
    lastUpdate: '26-11-2026 10:00:00',
    freshness: 'fresh',
    pollutants: [
      {
        pollutantId: 'PM2.5',
        key: 'pm2_5',
        label: 'PM2.5',
        unit: 'µg/m³',
        min: 15,
        max: 28,
        avg: 20,
        indicativeSubIndex: 33,
        category: 'Good',
        status: 'available',
      },
      {
        pollutantId: 'PM10',
        key: 'pm10',
        label: 'PM10',
        unit: 'µg/m³',
        min: 30,
        max: 50,
        avg: 40,
        indicativeSubIndex: 40,
        category: 'Good',
        status: 'available',
      },
    ],
    officialAqi: null,
    officialAqiStatus: 'insufficient_historical_hours',
    officialAqiNote: 'Official 24-hour CPCB AQI requires 16+ continuous hourly records.',
    indicativeHourlyAqi: 40,
    dominantPollutant: 'PM10',
    ...overrides,
  };
}

function makeAirQuality(overrides: Partial<AirQualitySnapshot> = {}): AirQualitySnapshot {
  return {
    latitude: 22.5726,
    longitude: 88.3639,
    timezone: 'Asia/Kolkata',
    currentTime: '2026-11-26T10:00',
    temporalResolution: 'hourly',
    modelResolutionKm: 45,
    usAqi: 45,
    europeanAqi: 22,
    indianCpcbAqi: null,
    cpcbStation: null,
    pollutants: [
      { key: 'pm2_5', label: 'PM2.5', value: 18, unit: 'µg/m³', status: 'available' },
      { key: 'pm10', label: 'PM10', value: 35, unit: 'µg/m³', status: 'available' },
      { key: 'nitrogen_dioxide', label: 'NO2', value: 15, unit: 'µg/m³', status: 'available' },
    ],
    hourly: [
      {
        time: '2026-11-26T10:00',
        usAqi: 45,
        europeanAqi: 22,
        pm2_5: 18,
        pm10: 35,
        ozone: 30,
        nitrogen_dioxide: 15,
        sulphur_dioxide: 5,
        carbon_monoxide: 200,
      },
    ],
    missingFields: [],
    provenance: {
      source: 'Open-Meteo Air Quality API / Copernicus CAMS',
      attribution: 'Copernicus CAMS',
      kind: 'estimate',
      fetchedAt: '2026-11-26T04:30:00.000Z',
      dataTimestamp: '2026-11-26T10:00',
      freshness: 'fresh',
      limitations: [],
    },
    ...overrides,
  };
}

function makeWeather(windSpeedKmh: number = 10): WeatherSnapshot {
  return {
    latitude: 22.5726,
    longitude: 88.3639,
    timezone: 'Asia/Kolkata',
    current: {
      time: '2026-11-26T10:00',
      temperatureC: 24,
      apparentTemperatureC: 24,
      relativeHumidityPct: 55,
      windSpeedKmh,
      windDirectionDeg: 180,
      windGustsKmh: 15,
      surfacePressureHpa: 1013,
      precipitationMm: 0,
      weatherCode: 1,
    },
    hourly: [],
    daily: [],
    provenance: {
      source: 'Open-Meteo Weather API',
      attribution: 'Open-Meteo',
      kind: 'forecast',
      fetchedAt: '2026-11-26T04:30:00.000Z',
      dataTimestamp: '2026-11-26T10:00',
      freshness: 'fresh',
      limitations: [],
    },
  };
}

describe('Family Exposure Guidance & Alert Engine', () => {
  it('generates role-specific guidance with explanations for all 5 roles under normal conditions', () => {
    const result = evaluateFamilyExposure({
      cpcbStation: makeCpcbStation(),
      airQuality: makeAirQuality(),
      weather: makeWeather(12),
      aqiScale: 'us_aqi',
      familyProfile: makeProfile(),
    });

    expect(result.overallTier).toBe('normal');
    expect(result.confidence).toBe('high');
    expect(result.memberGuidance).toHaveLength(5);

    for (const mg of result.memberGuidance) {
      expect(mg.precautions.length).toBeGreaterThan(0);
      expect(mg.precautions[0].rationale).toBeTruthy();
      expect(mg.precautions[0].sourceLabel).toContain('CPCB Station');
    }
    // High-caution preference member elevates normal -> elevated
    const elderly = result.memberGuidance.find((m) => m.role === 'elderly');
    expect(elderly?.tier).toBe('elevated');
  });

  it('escalates guidance and includes cleaner window + stagnation notes under elevated conditions', () => {
    const elevatedAq = makeAirQuality({
      usAqi: 165,
      pollutants: [
        { key: 'pm2_5', label: 'PM2.5', value: 82, unit: 'µg/m³', status: 'available' },
        { key: 'pm10', label: 'PM10', value: 140, unit: 'µg/m³', status: 'available' },
      ],
      hourly: [
        {
          time: '2026-11-26T10:00',
          usAqi: 165,
          europeanAqi: 75,
          pm2_5: 82,
          pm10: 140,
          ozone: 40,
          nitrogen_dioxide: 30,
          sulphur_dioxide: 8,
          carbon_monoxide: 500,
        },
        {
          time: '2026-11-26T14:00',
          usAqi: 90,
          europeanAqi: 35,
          pm2_5: 28,
          pm10: 55,
          ozone: 45,
          nitrogen_dioxide: 20,
          sulphur_dioxide: 6,
          carbon_monoxide: 300,
        },
      ],
    });

    const result = evaluateFamilyExposure({
      cpcbStation: null,
      airQuality: elevatedAq,
      weather: makeWeather(3.5),
      aqiScale: 'us_aqi',
      familyProfile: makeProfile(),
    });

    expect(result.overallTier).toBe('high_caution');
    const child = result.memberGuidance.find((m) => m.role === 'child');
    expect(child?.precautions.some((p) => p.title.includes('indoors'))).toBe(true);
    expect(child?.precautions.some((p) => p.title.includes('cleaner forecast window'))).toBe(true);
    expect(child?.precautions.some((p) => p.title.includes('stagnation'))).toBe(true);
  });

  it('handles missing pollutant data without converting nulls to zero', () => {
    const missingAq = makeAirQuality({
      usAqi: null,
      europeanAqi: null,
      pollutants: [
        { key: 'pm2_5', label: 'PM2.5', value: null, unit: 'µg/m³', status: 'unavailable' },
        { key: 'pm10', label: 'PM10', value: null, unit: 'µg/m³', status: 'unavailable' },
      ],
      hourly: [],
      missingFields: ['pm2_5', 'pm10'],
    });

    const result = evaluateFamilyExposure({
      cpcbStation: null,
      airQuality: missingAq,
      weather: null,
      aqiScale: 'us_aqi',
      familyProfile: makeProfile(),
    });

    expect(result.cams.pm2_5).toBeNull();
    expect(result.overallTier).toBe('limited_data');
    expect(result.confidence).toBe('limited');
    const alerts = generateFamilyAlerts(result);
    expect(alerts.some((a) => a.category === 'data_quality')).toBe(true);
  });

  it('supports CPCB-only, CAMS-only, forecast-only, and both-unavailable modes', () => {
    const cpcbOnly = evaluateFamilyExposure({
      cpcbStation: makeCpcbStation(),
      airQuality: null,
      weather: null,
      aqiScale: 'indian_cpcb',
      familyProfile: makeProfile(),
    });
    expect(cpcbOnly.cpcb.available).toBe(true);
    expect(cpcbOnly.cams.available).toBe(false);
    expect(cpcbOnly.overallTier).toBe('normal');

    const camsOnly = evaluateFamilyExposure({
      cpcbStation: null,
      airQuality: makeAirQuality(),
      weather: null,
      aqiScale: 'us_aqi',
      familyProfile: makeProfile(),
    });
    expect(camsOnly.cpcb.available).toBe(false);
    expect(camsOnly.cams.available).toBe(true);
    expect(camsOnly.overallTier).toBe('normal');

    const forecastOnly = evaluateFamilyExposure({
      cpcbStation: null,
      airQuality: makeAirQuality({
        usAqi: null,
        europeanAqi: null,
        pollutants: [],
        hourly: [
          {
            time: '2026-11-26T18:00',
            usAqi: 130,
            europeanAqi: 55,
            pm2_5: 50,
            pm10: 85,
            ozone: 30,
            nitrogen_dioxide: 20,
            sulphur_dioxide: 5,
            carbon_monoxide: 400,
          },
        ],
      }),
      weather: null,
      aqiScale: 'us_aqi',
      familyProfile: makeProfile(),
    });
    expect(forecastOnly.forecast.hasUpcomingConcern).toBe(true);

    const bothUnavailable = evaluateFamilyExposure({
      cpcbStation: null,
      airQuality: null,
      weather: null,
      aqiScale: 'us_aqi',
      familyProfile: makeProfile(),
    });
    expect(bothUnavailable.overallTier).toBe('unavailable');
    expect(bothUnavailable.confidence).toBe('unavailable');
    const alerts = generateFamilyAlerts(bothUnavailable);
    expect(alerts.some((a) => a.id === 'data_quality:system:both_unavailable')).toBe(true);
  });

  it('detects stale observations and invalid timestamps', () => {
    expect(isValidEnvironmentalTimestamp('26-11-2026 10:00:00')).toBe(true);
    expect(isValidEnvironmentalTimestamp('31-02-2026 10:00:00')).toBe(false);
    expect(isValidEnvironmentalTimestamp('NA')).toBe(false);

    const staleStation = makeCpcbStation({
      lastUpdate: '31-02-2026 10:00:00',
      freshness: 'stale',
      indicativeHourlyAqi: 260,
      pollutants: [
        {
          pollutantId: 'PM2.5',
          key: 'pm2_5',
          label: 'PM2.5',
          unit: 'µg/m³',
          min: 90,
          max: 110,
          avg: 100,
          indicativeSubIndex: 260,
          category: 'Poor',
          status: 'available',
        },
      ],
    });
    const evalRes = evaluateFamilyExposure({
      cpcbStation: staleStation,
      airQuality: null,
      weather: null,
      aqiScale: 'indian_cpcb',
      familyProfile: makeProfile(),
    });
    expect(evalRes.cpcb.timestampValid).toBe(false);
    expect(evalRes.cpcb.freshness).toBe('unavailable');
    const alerts = generateFamilyAlerts(evalRes);
    expect(alerts.some((a) => a.severity === 'data_warning')).toBe(true);
    // Stale/invalid data must not emit misleading active pollution observation alerts
    expect(alerts.some((a) => a.category === 'observation')).toBe(false);

    // Valid but stale observation also must not emit active pollution or recovery alerts
    const validStaleStation = makeCpcbStation({
      lastUpdate: '26-11-2026 02:00:00',
      freshness: 'stale',
    });
    const validStaleEval = evaluateFamilyExposure({
      cpcbStation: validStaleStation,
      airQuality: null,
      weather: null,
      aqiScale: 'indian_cpcb',
      familyProfile: makeProfile(),
    });
    const staleRecovery = generateFamilyAlerts(validStaleEval, [
      {
        id: 'observation:cpcb:elevated:prev',
        title: 'Prev elevated',
        severity: 'caution',
        category: 'observation',
        affectedPollutant: 'PM2.5',
        relevantReading: 'PM2.5: 60 µg/m³',
        source: 'CPCB',
        sourceKind: 'ground_station',
        timestamp: '26-11-2026 01:00:00',
        freshness: 'fresh',
        explanation: 'Elevated',
        suggestedAction: 'Reduce',
        read: false,
        generatedAt: '2026-11-26T01:05:00.000Z',
      },
    ]);
    expect(staleRecovery.some((a) => a.category === 'recovery')).toBe(false);
  });

  it('detects conflicting source values without merging CPCB and CAMS readings', () => {
    const highCpcb = makeCpcbStation({
      indicativeHourlyAqi: 260,
      pollutants: [
        {
          pollutantId: 'PM2.5',
          key: 'pm2_5',
          label: 'PM2.5',
          unit: 'µg/m³',
          min: 95,
          max: 120,
          avg: 110,
          indicativeSubIndex: 260,
          category: 'Poor',
          status: 'available',
        },
      ],
    });
    const lowCams = makeAirQuality({ usAqi: 48 });

    const evalRes = evaluateFamilyExposure({
      cpcbStation: highCpcb,
      airQuality: lowCams,
      weather: null,
      aqiScale: 'us_aqi',
      familyProfile: makeProfile(),
    });

    expect(evalRes.hasSourceConflict).toBe(true);
    expect(evalRes.sourceConflictNote).toContain('110.0 µg/m³');
    expect(evalRes.sourceConflictNote).toContain('18.0 µg/m³');
    expect(evalRes.cpcb.pm2_5).toBe(110);
    expect(evalRes.cams.pm2_5).toBe(18);
  });

  it('prevents duplicate alert IDs and generates recovery alert when conditions improve', () => {
    const elevatedEval = evaluateFamilyExposure({
      cpcbStation: makeCpcbStation({
        indicativeHourlyAqi: 220,
        pollutants: [
          {
            pollutantId: 'PM2.5',
            key: 'pm2_5',
            label: 'PM2.5',
            unit: 'µg/m³',
            min: 80,
            max: 100,
            avg: 90,
            indicativeSubIndex: 220,
            category: 'Poor',
            status: 'available',
          },
        ],
      }),
      airQuality: null,
      weather: null,
      aqiScale: 'indian_cpcb',
      familyProfile: makeProfile(),
    });

    const firstAlerts = generateFamilyAlerts(elevatedEval, [], '2026-11-26T10:05:00.000Z');
    const mergedOnce = mergeAlertHistory([], firstAlerts);
    const mergedTwice = mergeAlertHistory(mergedOnce, firstAlerts);
    expect(mergedTwice.length).toBe(mergedOnce.length);

    // Now conditions improve to normal
    const normalEval = evaluateFamilyExposure({
      cpcbStation: makeCpcbStation({ lastUpdate: '26-11-2026 14:00:00' }),
      airQuality: null,
      weather: null,
      aqiScale: 'indian_cpcb',
      familyProfile: makeProfile(),
    });

    const recoveryAlerts = generateFamilyAlerts(
      normalEval,
      mergedTwice,
      '2026-11-26T14:05:00.000Z'
    );
    expect(recoveryAlerts.some((a) => a.category === 'recovery')).toBe(true);
  });
});
