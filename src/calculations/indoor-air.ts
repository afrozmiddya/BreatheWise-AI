export type RoomDimensionUnit = 'meters' | 'feet';

export interface RoomPurifierInput {
  length: number | null;
  width: number | null;
  height: number | null;
  unit: RoomDimensionUnit;
  targetAch: number;
}

export type PurifierSizingResult =
  | {
      status: 'valid';
      volumeM3: number;
      volumeFt3: number;
      requiredCadrM3h: number;
      requiredCadrCfm: number;
      targetAch: number;
      assumptions: string[];
      limitations: string[];
    }
  | {
      status: 'invalid';
      reason: string;
    };

export interface VentilationGuidance {
  status: 'favorable' | 'caution' | 'keep_closed' | 'unavailable';
  title: string;
  recommendation: string;
  co2TradeoffNote: string;
  outdoorPm25: number | null;
}

const FEET_TO_METERS = 0.3048;
const M3_TO_FT3 = 35.3146667;

/**
 * Computes required air purifier Clean Air Delivery Rate (CADR) from room dimensions and target ACH.
 *
 * Formulas:
 * - `Volume (m³) = L × W × H` (converted from feet when `unit === 'feet'`)
 * - `CADR (m³/h) = Volume (m³) × targetACH`
 * - `CADR (CFM) = Volume (ft³) × targetACH / 60`
 */
export function calculatePurifierCadr(input: RoomPurifierInput): PurifierSizingResult {
  const { length, width, height, unit, targetAch } = input;

  if (
    length === null ||
    width === null ||
    height === null ||
    !Number.isFinite(length) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(targetAch)
  ) {
    return {
      status: 'invalid',
      reason: 'Enter valid numeric room dimensions (length, width, height) and target ACH.',
    };
  }

  if (length <= 0 || width <= 0 || height <= 0) {
    return {
      status: 'invalid',
      reason: 'Room length, width, and height must all be greater than zero.',
    };
  }

  if (targetAch < 1 || targetAch > 12) {
    return {
      status: 'invalid',
      reason: 'Target Air Changes per Hour (ACH) must be between 1 and 12.',
    };
  }

  const factor = unit === 'feet' ? FEET_TO_METERS : 1;
  const lengthM = length * factor;
  const widthM = width * factor;
  const heightM = height * factor;

  const volumeM3 = lengthM * widthM * heightM;
  const volumeFt3 = volumeM3 * M3_TO_FT3;

  const requiredCadrM3h = volumeM3 * targetAch;
  const requiredCadrCfm = (volumeFt3 * targetAch) / 60;

  return {
    status: 'valid',
    volumeM3: Number(volumeM3.toFixed(1)),
    volumeFt3: Number(volumeFt3.toFixed(0)),
    requiredCadrM3h: Math.round(requiredCadrM3h),
    requiredCadrCfm: Math.round(requiredCadrCfm),
    targetAch,
    assumptions: [
      'Assumes uniform air mixing within a single enclosed room with doors/windows closed.',
      'CADR ratings reflect maximum fan speed; running on quieter medium speeds delivers ~50–70% of rated CADR.',
    ],
    limitations: [
      'Mechanical HEPA / MERV-13 particle filters capture PM2.5 and dust but do NOT remove CO₂, carbon monoxide, or gaseous NO₂/VOCs.',
      'Filter efficiency degrades over time; pre-filters and media require periodic replacement.',
    ],
  };
}

export type CadrUnit = 'm3h' | 'cfm';

export type AchievedAchResult =
  | {
      status: 'valid';
      singleUnitAch: number;
      dualUnitAch: number;
      cadrM3h: number;
      cadrCfm: number;
      adequacyLabel: 'high' | 'moderate' | 'insufficient';
    }
  | {
      status: 'invalid';
      reason: string;
    };

const CFM_TO_M3H = 1.6990108;

/**
 * Computes achieved Air Changes per Hour (ACH) for 1 and 2 purifiers given room volume and purifier CADR.
 */
export function calculateAchievedAch(
  volumeM3: number | null,
  purifierCadr: number | null,
  cadrUnit: CadrUnit
): AchievedAchResult {
  if (
    volumeM3 === null ||
    purifierCadr === null ||
    !Number.isFinite(volumeM3) ||
    !Number.isFinite(purifierCadr) ||
    volumeM3 <= 0 ||
    purifierCadr <= 0
  ) {
    return {
      status: 'invalid',
      reason: 'Enter valid positive room volume and purifier CADR.',
    };
  }

  const cadrM3h = cadrUnit === 'cfm' ? purifierCadr * CFM_TO_M3H : purifierCadr;
  const cadrCfm = cadrUnit === 'cfm' ? purifierCadr : purifierCadr / CFM_TO_M3H;
  const singleUnitAch = Number((cadrM3h / volumeM3).toFixed(2));
  const dualUnitAch = Number(((cadrM3h * 2) / volumeM3).toFixed(2));

  const adequacyLabel: 'high' | 'moderate' | 'insufficient' =
    singleUnitAch >= 4.8 ? 'high' : singleUnitAch >= 3 ? 'moderate' : 'insufficient';

  return {
    status: 'valid',
    singleUnitAch,
    dualUnitAch,
    cadrM3h: Math.round(cadrM3h),
    cadrCfm: Math.round(cadrCfm),
    adequacyLabel,
  };
}

/**
 * Evaluates natural window ventilation vs. indoor filtration based on live outdoor PM2.5 (µg/m³).
 */
export function evaluateVentilationGuidance(outdoorPm25: number | null): VentilationGuidance {
  if (outdoorPm25 === null || !Number.isFinite(outdoorPm25)) {
    return {
      status: 'unavailable',
      title: 'Outdoor PM2.5 unavailable',
      recommendation:
        'Select a location or refresh air quality data to compare outdoor particulate levels before opening windows.',
      co2TradeoffNote:
        'Closed rooms accumulate indoor CO₂ and cooking aerosols; balance filtration with periodic ventilation when outdoor air improves.',
      outdoorPm25: null,
    };
  }

  if (outdoorPm25 <= 15) {
    return {
      status: 'favorable',
      title: 'Favorable for natural window ventilation',
      recommendation: `Outdoor PM2.5 (${outdoorPm25.toFixed(1)} µg/m³) is within the WHO 24h reference benchmark (15 µg/m³). Cross-ventilate to flush indoor CO₂ and cooking emissions.`,
      co2TradeoffNote: 'Natural airflow helps keep indoor CO₂ below 1,000 ppm.',
      outdoorPm25,
    };
  }

  if (outdoorPm25 <= 35) {
    return {
      status: 'caution',
      title: 'Brief, targeted ventilation only',
      recommendation: `Outdoor PM2.5 (${outdoorPm25.toFixed(1)} µg/m³) is moderate. Prefer short 10–15 minute cross-ventilation bursts and run indoor filtration afterward.`,
      co2TradeoffNote:
        'Short air exchanges prevent excessive CO₂ buildup without sustained particulate infiltration.',
      outdoorPm25,
    };
  }

  return {
    status: 'keep_closed',
    title: 'Keep windows closed & run indoor filtration',
    recommendation: `Outdoor PM2.5 (${outdoorPm25.toFixed(1)} µg/m³) exceeds 35 µg/m³. Keep exterior windows/doors sealed and run HEPA or DIY box-fan filtration.`,
    co2TradeoffNote:
      'Extended sealing increases indoor CO₂; briefly air out during the cleanest SmartDay forecast window if occupancy is high.',
    outdoorPm25,
  };
}
