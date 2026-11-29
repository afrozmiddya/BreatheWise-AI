import { describe, expect, it } from 'vitest';
import {
  calculateAchievedAch,
  calculatePurifierCadr,
  evaluateVentilationGuidance,
} from '@/calculations/indoor-air';
import { compareTransportModes } from '@/calculations/sustainability';

describe('calculatePurifierCadr', () => {
  it('computes room volume and CADR in m3/h and CFM for metric inputs', () => {
    const res = calculatePurifierCadr({
      length: 4,
      width: 5,
      height: 3,
      unit: 'meters',
      targetAch: 5,
    });
    expect(res.status).toBe('valid');
    if (res.status === 'valid') {
      expect(res.volumeM3).toBe(60);
      expect(res.requiredCadrM3h).toBe(300);
      expect(res.requiredCadrCfm).toBeGreaterThan(170);
      expect(res.limitations.length).toBeGreaterThan(0);
    }
  });

  it('rejects zero, negative, or missing dimensions', () => {
    expect(
      calculatePurifierCadr({ length: 0, width: 4, height: 3, unit: 'meters', targetAch: 5 }).status
    ).toBe('invalid');
    expect(
      calculatePurifierCadr({ length: null, width: 4, height: 3, unit: 'meters', targetAch: 5 })
        .status
    ).toBe('invalid');
    expect(
      calculatePurifierCadr({ length: 4, width: 4, height: 3, unit: 'meters', targetAch: 20 })
        .status
    ).toBe('invalid');
  });
});

describe('calculateAchievedAch', () => {
  it('computes single and dual purifier ACH from CFM input', () => {
    const res = calculateAchievedAch(50, 200, 'cfm');
    expect(res.status).toBe('valid');
    if (res.status === 'valid') {
      expect(res.cadrM3h).toBe(340);
      expect(res.singleUnitAch).toBeCloseTo(6.8, 1);
      expect(res.dualUnitAch).toBeCloseTo(13.59, 1);
      expect(res.adequacyLabel).toBe('high');
    }
  });

  it('rejects non-positive purifier CADR', () => {
    expect(calculateAchievedAch(50, 0, 'm3h').status).toBe('invalid');
  });
});

describe('evaluateVentilationGuidance', () => {
  it('returns unavailable when outdoor PM2.5 is null', () => {
    expect(evaluateVentilationGuidance(null).status).toBe('unavailable');
  });

  it('advises favorable ventilation at or below 15 ug/m3 and keep_closed above 35 ug/m3', () => {
    expect(evaluateVentilationGuidance(12).status).toBe('favorable');
    expect(evaluateVentilationGuidance(25).status).toBe('caution');
    expect(evaluateVentilationGuidance(68).status).toBe('keep_closed');
  });
});

describe('compareTransportModes', () => {
  it('returns unavailable when distance is missing or non-positive', () => {
    expect(
      compareTransportModes({ distanceKm: null, baselineMode: 'petrol_car', outdoorPm25: 20 })
        .status
    ).toBe('unavailable');
    expect(
      compareTransportModes({ distanceKm: 0, baselineMode: 'petrol_car', outdoorPm25: 20 }).status
    ).toBe('unavailable');
  });

  it('flags active travel when outdoor PM2.5 exceeds 35 ug/m3', () => {
    const res = compareTransportModes({
      distanceKm: 10,
      baselineMode: 'petrol_car',
      outdoorPm25: 55,
    });
    expect(res.status).toBe('valid');
    if (res.status === 'valid') {
      expect(res.activeTravelAdvised).toBe(false);
      const cycling = res.rows.find((r) => r.mode === 'cycling');
      expect(cycling?.activeTravelCaution).toContain('55.0');
      expect(cycling?.savingsVsBaselineKg).toBeCloseTo(1.71, 2);
    }
  });
});
