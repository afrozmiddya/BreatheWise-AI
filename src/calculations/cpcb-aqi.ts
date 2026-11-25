/**
 * Official Central Pollution Control Board (CPCB) India National Air Quality Index (NAQI)
 * Calculation Methodology (MoEFCC / CPCB, October 2014)
 *
 * Requirements enforced:
 * 1. All 8 official pollutants supported: PM2.5, PM10, NO2, SO2, CO, O3, NH3, Pb.
 * 2. Strict linear interpolation sub-index calculation using official breakpoint tables.
 * 3. Averaging period rules: 24-hour for PM2.5, PM10, NO2, SO2, NH3, Pb; 8-hour for CO, O3.
 * 4. Temporal data validity: Minimum 16 hours required for 24-hour averages.
 * 5. Minimum 3 valid pollutant sub-indices required.
 * 6. At least one must be PM2.5 or PM10.
 * 7. Single hourly readings cannot be treated as valid 24-hour averages for official AQI.
 * 8. Overall AQI = max(valid sub-indices).
 */

export type CpcbPollutantKey =
  | 'pm2_5'
  | 'pm10'
  | 'nitrogen_dioxide'
  | 'sulphur_dioxide'
  | 'carbon_monoxide'
  | 'ozone'
  | 'ammonia'
  | 'lead';

export interface CpcbBreakpointRow {
  bLo: number;
  bHi: number;
  iLo: number;
  iHi: number;
  category: CpcbCategory;
}

export type CpcbCategory =
  | 'Good'
  | 'Satisfactory'
  | 'Moderately Polluted'
  | 'Poor'
  | 'Very Poor'
  | 'Severe';

export interface PollutantInputData {
  concentration: number | null;
  /**
   * Number of valid hourly readings contributing to this concentration average.
   * Required for calculating a valid average:
   * - 24-hr parameters require >= 16 hours
   * - 8-hr parameters require >= 6 hours
   */
  validHoursCount?: number;
  /**
   * Specified averaging period in hours. Default is 24 (or 8 for CO/O3).
   */
  averagingPeriodHours?: number;
  /**
   * If true, concentration is an instantaneous or single-hour model/sensor reading,
   * which cannot satisfy the 16-hr official requirement.
   */
  isSingleHourlySnapshot?: boolean;
}

export interface CpcbSubIndexResult {
  pollutant: CpcbPollutantKey;
  concentration: number | null;
  subIndex: number | null;
  category: CpcbCategory | null;
  valid: boolean;
  invalidationReason?: string;
}

export interface CpcbCalculationResult {
  status: 'valid' | 'insufficient_data' | 'invalid_input';
  aqi: number | null;
  category: CpcbCategory | 'Unavailable';
  dominantPollutant: CpcbPollutantKey | null;
  subIndices: Record<CpcbPollutantKey, CpcbSubIndexResult>;
  validPollutantsCount: number;
  hasParticulate: boolean;
  reasons: string[];
}

/**
 * Official CPCB 2014 Breakpoint Tables
 * Units:
 * - PM10, PM2.5, NO2, SO2, O3, NH3, Pb in ug/m3
 * - CO in mg/m3
 */
export const CPCB_BREAKPOINTS: Record<CpcbPollutantKey, CpcbBreakpointRow[]> = {
  pm10: [
    { bLo: 0, bHi: 50, iLo: 0, iHi: 50, category: 'Good' },
    { bLo: 51, bHi: 100, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bLo: 101, bHi: 250, iLo: 101, iHi: 200, category: 'Moderately Polluted' },
    { bLo: 251, bHi: 350, iLo: 201, iHi: 300, category: 'Poor' },
    { bLo: 351, bHi: 430, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bLo: 431, bHi: 500, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  pm2_5: [
    { bLo: 0, bHi: 30, iLo: 0, iHi: 50, category: 'Good' },
    { bLo: 31, bHi: 60, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bLo: 61, bHi: 90, iLo: 101, iHi: 200, category: 'Moderately Polluted' },
    { bLo: 91, bHi: 120, iLo: 201, iHi: 300, category: 'Poor' },
    { bLo: 121, bHi: 250, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bLo: 251, bHi: 380, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  nitrogen_dioxide: [
    { bLo: 0, bHi: 40, iLo: 0, iHi: 50, category: 'Good' },
    { bLo: 41, bHi: 80, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bLo: 81, bHi: 180, iLo: 101, iHi: 200, category: 'Moderately Polluted' },
    { bLo: 181, bHi: 280, iLo: 201, iHi: 300, category: 'Poor' },
    { bLo: 281, bHi: 400, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bLo: 401, bHi: 500, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  sulphur_dioxide: [
    { bLo: 0, bHi: 40, iLo: 0, iHi: 50, category: 'Good' },
    { bLo: 41, bHi: 80, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bLo: 81, bHi: 380, iLo: 101, iHi: 200, category: 'Moderately Polluted' },
    { bLo: 381, bHi: 800, iLo: 201, iHi: 300, category: 'Poor' },
    { bLo: 801, bHi: 1600, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bLo: 1601, bHi: 2000, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  carbon_monoxide: [
    { bLo: 0, bHi: 1.0, iLo: 0, iHi: 50, category: 'Good' },
    { bLo: 1.1, bHi: 2.0, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bLo: 2.1, bHi: 10.0, iLo: 101, iHi: 200, category: 'Moderately Polluted' },
    { bLo: 10.1, bHi: 17.0, iLo: 201, iHi: 300, category: 'Poor' },
    { bLo: 17.1, bHi: 34.0, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bLo: 34.1, bHi: 50.0, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  ozone: [
    { bLo: 0, bHi: 50, iLo: 0, iHi: 50, category: 'Good' },
    { bLo: 51, bHi: 100, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bLo: 101, bHi: 168, iLo: 101, iHi: 200, category: 'Moderately Polluted' },
    { bLo: 169, bHi: 208, iLo: 201, iHi: 300, category: 'Poor' },
    { bLo: 209, bHi: 748, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bLo: 749, bHi: 1000, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  ammonia: [
    { bLo: 0, bHi: 200, iLo: 0, iHi: 50, category: 'Good' },
    { bLo: 201, bHi: 400, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bLo: 401, bHi: 800, iLo: 101, iHi: 200, category: 'Moderately Polluted' },
    { bLo: 801, bHi: 1200, iLo: 201, iHi: 300, category: 'Poor' },
    { bLo: 1201, bHi: 1800, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bLo: 1801, bHi: 2400, iLo: 401, iHi: 500, category: 'Severe' },
  ],
  lead: [
    { bLo: 0, bHi: 0.5, iLo: 0, iHi: 50, category: 'Good' },
    { bLo: 0.6, bHi: 1.0, iLo: 51, iHi: 100, category: 'Satisfactory' },
    { bLo: 1.1, bHi: 2.0, iLo: 101, iHi: 200, category: 'Moderately Polluted' },
    { bLo: 2.1, bHi: 3.0, iLo: 201, iHi: 300, category: 'Poor' },
    { bLo: 3.1, bHi: 3.5, iLo: 301, iHi: 400, category: 'Very Poor' },
    { bLo: 3.6, bHi: 5.0, iLo: 401, iHi: 500, category: 'Severe' },
  ],
};

/**
 * Maps an index value (0-500) to its official CPCB Category
 */
export function getCpcbCategory(aqi: number): CpcbCategory {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Satisfactory';
  if (aqi <= 200) return 'Moderately Polluted';
  if (aqi <= 300) return 'Poor';
  if (aqi <= 400) return 'Very Poor';
  return 'Severe';
}

/**
 * Calculates the individual pollutant sub-index using linear interpolation:
 * I_p = ((I_Hi - I_Lo) / (B_Hi - B_Lo)) * (C_p - B_Lo) + I_Lo
 */
export function calculatePollutantSubIndex(
  pollutant: CpcbPollutantKey,
  input: PollutantInputData
): CpcbSubIndexResult {
  const { concentration, validHoursCount, isSingleHourlySnapshot } = input;

  if (concentration === null || concentration === undefined || !Number.isFinite(concentration) || concentration < 0) {
    return {
      pollutant,
      concentration: null,
      subIndex: null,
      category: null,
      valid: false,
      invalidationReason: 'Missing or negative concentration value',
    };
  }

  // Check temporal validity
  const isEightHour = pollutant === 'carbon_monoxide' || pollutant === 'ozone';
  const minRequiredHours = isEightHour ? 6 : 16;

  if (isSingleHourlySnapshot) {
    return {
      pollutant,
      concentration,
      subIndex: null,
      category: null,
      valid: false,
      invalidationReason: `Single hourly snapshot provided. CPCB requires a ${isEightHour ? '8-hour (min 6 valid hours)' : '24-hour (min 16 valid hours)'} average.`,
    };
  }

  if (validHoursCount !== undefined && validHoursCount < minRequiredHours) {
    return {
      pollutant,
      concentration,
      subIndex: null,
      category: null,
      valid: false,
      invalidationReason: `Insufficient data: only ${validHoursCount} hours available (minimum ${minRequiredHours} required).`,
    };
  }

  const table = CPCB_BREAKPOINTS[pollutant];
  if (!table || table.length === 0) {
    return {
      pollutant,
      concentration,
      subIndex: null,
      category: null,
      valid: false,
      invalidationReason: 'No breakpoint table available for pollutant',
    };
  }

  // Find corresponding breakpoint bracket
  for (let i = 0; i < table.length; i++) {
    const row = table[i];
    const isLastRow = i === table.length - 1;

    if (concentration <= row.bHi || isLastRow) {
      // Linear interpolation
      const spanB = row.bHi - row.bLo;
      const spanI = row.iHi - row.iLo;
      let calculatedIndex: number;

      if (spanB === 0) {
        calculatedIndex = row.iLo;
      } else {
        calculatedIndex = ((spanI / spanB) * (concentration - row.bLo)) + row.iLo;
      }

      // Round to nearest integer per CPCB standard
      const subIndex = Math.min(500, Math.max(0, Math.round(calculatedIndex)));
      const category = getCpcbCategory(subIndex);

      return {
        pollutant,
        concentration,
        subIndex,
        category,
        valid: true,
      };
    }
  }

  // Fallback for extreme concentration exceeding table
  return {
    pollutant,
    concentration,
    subIndex: 500,
    category: 'Severe',
    valid: true,
  };
}

/**
 * Calculates official Indian CPCB National AQI from pollutant inputs.
 * Enforces:
 * - At least 3 valid pollutants
 * - At least one particulate (PM2.5 or PM10)
 * - Returns unavailable/insufficient_data when criteria are not met.
 */
export function calculateCpcbAqi(
  inputs: Partial<Record<CpcbPollutantKey, PollutantInputData>>
): CpcbCalculationResult {
  const pollutantKeys: CpcbPollutantKey[] = [
    'pm2_5',
    'pm10',
    'nitrogen_dioxide',
    'sulphur_dioxide',
    'carbon_monoxide',
    'ozone',
    'ammonia',
    'lead',
  ];

  const subIndices = {} as Record<CpcbPollutantKey, CpcbSubIndexResult>;
  const reasons: string[] = [];
  let validCount = 0;
  let hasParticulate = false;
  let maxSubIndex = -1;
  let dominantPollutant: CpcbPollutantKey | null = null;

  for (const key of pollutantKeys) {
    const input = inputs[key] ?? { concentration: null };
    const res = calculatePollutantSubIndex(key, input);
    subIndices[key] = res;

    if (res.valid && res.subIndex !== null) {
      validCount++;
      if (key === 'pm2_5' || key === 'pm10') {
        hasParticulate = true;
      }
      if (res.subIndex > maxSubIndex) {
        maxSubIndex = res.subIndex;
        dominantPollutant = key;
      }
    } else if (res.invalidationReason) {
      reasons.push(`${key}: ${res.invalidationReason}`);
    }
  }

  // Validate CPCB minimum data requirements
  if (validCount < 3) {
    reasons.unshift(
      `CPCB minimum requirement not met: at least 3 valid pollutant sub-indices required (found ${validCount}).`
    );
    return {
      status: 'insufficient_data',
      aqi: null,
      category: 'Unavailable',
      dominantPollutant: null,
      subIndices,
      validPollutantsCount: validCount,
      hasParticulate,
      reasons,
    };
  }

  if (!hasParticulate) {
    reasons.unshift(
      'CPCB requirement not met: at least one valid particulate sub-index (PM2.5 or PM10) is mandatory.'
    );
    return {
      status: 'insufficient_data',
      aqi: null,
      category: 'Unavailable',
      dominantPollutant: null,
      subIndices,
      validPollutantsCount: validCount,
      hasParticulate,
      reasons,
    };
  }

  const finalAqi = maxSubIndex;
  const finalCategory = getCpcbCategory(finalAqi);

  return {
    status: 'valid',
    aqi: finalAqi,
    category: finalCategory,
    dominantPollutant,
    subIndices,
    validPollutantsCount: validCount,
    hasParticulate,
    reasons,
  };
}
