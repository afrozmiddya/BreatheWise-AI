import { describe, expect, it } from 'vitest';
import { classifyAqi, getAqiScaleShortLabel } from '@/calculations/aqi-scales';

describe('classifyAqi', () => {
  it('classifies US EPA AQI breakpoints accurately', () => {
    expect(classifyAqi(25, 'us_aqi')).toMatchObject({
      scale: 'us_aqi',
      category: 'Good',
      tone: 'good',
    });
    expect(classifyAqi(50, 'us_aqi').category).toBe('Good');
    expect(classifyAqi(51, 'us_aqi').category).toBe('Moderate');
    expect(classifyAqi(125, 'us_aqi').category).toBe('Unhealthy for Sensitive Groups');
    expect(classifyAqi(175, 'us_aqi').category).toBe('Unhealthy');
    expect(classifyAqi(250, 'us_aqi').category).toBe('Very Unhealthy');
    expect(classifyAqi(350, 'us_aqi').category).toBe('Hazardous');
  });

  it('classifies European EEA AQI breakpoints accurately without mixing with US AQI', () => {
    expect(classifyAqi(15, 'european_aqi')).toMatchObject({
      scale: 'european_aqi',
      category: 'Good',
      tone: 'good',
    });
    expect(classifyAqi(30, 'european_aqi').category).toBe('Fair');
    expect(classifyAqi(50, 'european_aqi').category).toBe('Moderate');
    expect(classifyAqi(70, 'european_aqi').category).toBe('Poor');
    expect(classifyAqi(90, 'european_aqi').category).toBe('Very Poor');
    expect(classifyAqi(120, 'european_aqi')).toMatchObject({
      category: 'Extremely Poor',
      tone: 'hazardous',
    });
  });

  it('treats same numeric value differently per scale', () => {
    // 55 is Moderate under US EPA (51-100), but Moderate (40-60) under EU EEA, whereas 75 is Moderate under US EPA and Poor under EU EEA
    const us75 = classifyAqi(75, 'us_aqi');
    const eu75 = classifyAqi(75, 'european_aqi');
    expect(us75.category).toBe('Moderate');
    expect(eu75.category).toBe('Poor');
  });

  it('returns unavailable for null, undefined, NaN, and negative values', () => {
    for (const bad of [null, undefined, Number.NaN, -5]) {
      const res = classifyAqi(bad, 'us_aqi');
      expect(res.tone).toBe('unavailable');
      expect(res.category).toBe('Unavailable');
      expect(res.value).toBeNull();
    }
  });

  it('formats short scale labels cleanly', () => {
    expect(getAqiScaleShortLabel('us_aqi')).toBe('US AQI');
    expect(getAqiScaleShortLabel('european_aqi')).toBe('EU AQI');
  });
});
