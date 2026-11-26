import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/services/queryKeys';

describe('TanStack Query Keys Uniqueness', () => {
  it('produces distinct airQuality keys for different forecastDays (Overview 1d vs AirQuality 3d)', () => {
    const overviewKey = queryKeys.airQuality(22.5726, 88.3639, 'Asia/Kolkata', 1);
    const airQualityKey = queryKeys.airQuality(22.5726, 88.3639, 'Asia/Kolkata', 3);

    expect(overviewKey).not.toEqual(airQualityKey);
    expect(overviewKey[4]).toBe(1);
    expect(airQualityKey[4]).toBe(3);
  });

  it('produces distinct weather keys for different forecastDays (Overview 1d vs AirQuality 3d)', () => {
    const overviewKey = queryKeys.weather(22.5726, 88.3639, 'Asia/Kolkata', 1);
    const airQualityKey = queryKeys.weather(22.5726, 88.3639, 'Asia/Kolkata', 3);

    expect(overviewKey).not.toEqual(airQualityKey);
    expect(overviewKey[4]).toBe(1);
    expect(airQualityKey[4]).toBe(3);
  });

  it('produces deterministic keys for identical coordinates and forecastDays', () => {
    const a = queryKeys.airQuality(22.57261, 88.36391, 'Asia/Kolkata', 3);
    const b = queryKeys.airQuality(22.57262, 88.36392, 'Asia/Kolkata', 3);
    expect(a).toEqual(b);
  });

  it('normalizes canonical geocode keys so identical queries share cache entries', () => {
    const a = queryKeys.geocode('  Kolkata ');
    const b = queryKeys.geocode('kolkata');
    expect(a).toEqual(['geocode', 'kolkata']);
    expect(a).toEqual(b);
  });

  it('keeps distinct geocode search queries separate', () => {
    expect(queryKeys.geocode('Kolkata')).not.toEqual(queryKeys.geocode('Delhi'));
    expect(queryKeys.geocode('')).toEqual(['geocode', '']);
  });
});
