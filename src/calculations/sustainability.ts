export type TransportMode =
  | 'petrol_car'
  | 'diesel_car'
  | 'motorcycle'
  | 'carpool_2'
  | 'electric_car'
  | 'public_transit'
  | 'cycling'
  | 'walking';

export interface TransportModeSpec {
  id: TransportMode;
  label: string;
  kgCo2ePerKm: number;
  isActiveTravel: boolean;
  sourceNote: string;
}

/**
 * Documented per-kilometer emission factors (kg CO₂e / passenger-km)
 * derived from UK DEFRA / EPA passenger transport benchmarks.
 */
export const TRANSPORT_MODE_SPECS: Record<TransportMode, TransportModeSpec> = {
  petrol_car: {
    id: 'petrol_car',
    label: 'Solo Petrol Car',
    kgCo2ePerKm: 0.171,
    isActiveTravel: false,
    sourceNote: 'Average passenger petrol vehicle (single occupant)',
  },
  diesel_car: {
    id: 'diesel_car',
    label: 'Solo Diesel Car',
    kgCo2ePerKm: 0.168,
    isActiveTravel: false,
    sourceNote: 'Average passenger diesel vehicle (single occupant)',
  },
  motorcycle: {
    id: 'motorcycle',
    label: 'Motorcycle / Scooter',
    kgCo2ePerKm: 0.113,
    isActiveTravel: false,
    sourceNote: 'Average two-wheeler combustion engine',
  },
  carpool_2: {
    id: 'carpool_2',
    label: 'Carpool (2+ Occupants)',
    kgCo2ePerKm: 0.085,
    isActiveTravel: false,
    sourceNote: 'Shared petrol/diesel ride split across 2 passengers',
  },
  electric_car: {
    id: 'electric_car',
    label: 'Electric Vehicle (Grid Avg)',
    kgCo2ePerKm: 0.053,
    isActiveTravel: false,
    sourceNote: 'Lifecycle grid-electricity average; zero tailpipe exhaust',
  },
  public_transit: {
    id: 'public_transit',
    label: 'Public Transit (Bus / Metro)',
    kgCo2ePerKm: 0.041,
    isActiveTravel: false,
    sourceNote: 'Per-passenger urban transit average',
  },
  cycling: {
    id: 'cycling',
    label: 'Cycling',
    kgCo2ePerKm: 0,
    isActiveTravel: true,
    sourceNote: 'Zero direct tailpipe emissions',
  },
  walking: {
    id: 'walking',
    label: 'Walking',
    kgCo2ePerKm: 0,
    isActiveTravel: true,
    sourceNote: 'Zero direct tailpipe emissions',
  },
};

export interface TransportComparisonInput {
  distanceKm: number | null;
  baselineMode: TransportMode;
  outdoorPm25: number | null;
}

export interface ModeComparisonRow {
  mode: TransportMode;
  label: string;
  tripCo2eKg: number;
  savingsVsBaselineKg: number;
  isActiveTravel: boolean;
  activeTravelCaution: string | null;
  sourceNote: string;
}

export type TransportComparisonResult =
  | {
      status: 'valid';
      distanceKm: number;
      baselineMode: TransportMode;
      baselineCo2eKg: number;
      rows: ModeComparisonRow[];
      activeTravelAdvised: boolean;
      airQualityNote: string;
      methodologyDisclaimer: string;
    }
  | {
      status: 'unavailable';
      reason: string;
    };

/**
 * Compares per-trip CO₂e emissions across transport modes and evaluates active-travel
 * suitability against live outdoor PM2.5 concentrations.
 *
 * Returns `status: 'unavailable'` when `distanceKm` is missing, non-finite, or `<= 0`.
 */
export function compareTransportModes(
  input: TransportComparisonInput
): TransportComparisonResult {
  const { distanceKm, baselineMode, outdoorPm25 } = input;

  if (distanceKm === null || !Number.isFinite(distanceKm) || distanceKm <= 0) {
    return {
      status: 'unavailable',
      reason: 'Enter a positive trip distance (km) to calculate mode-shift emissions.',
    };
  }

  const baselineSpec = TRANSPORT_MODE_SPECS[baselineMode];
  const baselineCo2eKg = Number((distanceKm * baselineSpec.kgCo2ePerKm).toFixed(3));
  const elevatedOutdoorPm25 =
    outdoorPm25 !== null && Number.isFinite(outdoorPm25) && outdoorPm25 > 35;

  const rows: ModeComparisonRow[] = Object.values(TRANSPORT_MODE_SPECS).map((spec) => {
    const tripCo2eKg = Number((distanceKm * spec.kgCo2ePerKm).toFixed(3));
    const savingsVsBaselineKg = Number((baselineCo2eKg - tripCo2eKg).toFixed(3));
    const activeTravelCaution =
      spec.isActiveTravel && elevatedOutdoorPm25
        ? `Outdoor PM2.5 is ${outdoorPm25?.toFixed(1)} µg/m³ (> 35 µg/m³); enclosed public transit or carpooling reduces inhaled particulate dose.`
        : null;

    return {
      mode: spec.id,
      label: spec.label,
      tripCo2eKg,
      savingsVsBaselineKg,
      isActiveTravel: spec.isActiveTravel,
      activeTravelCaution,
      sourceNote: spec.sourceNote,
    };
  });

  const airQualityNote =
    outdoorPm25 === null || !Number.isFinite(outdoorPm25)
      ? 'Live outdoor PM2.5 is unavailable; check Air Quality before prolonged cycling or walking.'
      : elevatedOutdoorPm25
        ? `Outdoor PM2.5 is elevated (${outdoorPm25.toFixed(1)} µg/m³). Prefer public transit or carpooling over vigorous active travel.`
        : `Outdoor PM2.5 is ${outdoorPm25.toFixed(1)} µg/m³ (≤ 35 µg/m³), suitable for walking or cycling.`;

  return {
    status: 'valid',
    distanceKm,
    baselineMode,
    baselineCo2eKg,
    rows,
    activeTravelAdvised: !elevatedOutdoorPm25,
    airQualityNote,
    methodologyDisclaimer:
      'Individual trip shifts reduce personal emissions and local tailpipe exhaust, but one trip does not measurably alter city-wide AQI.',
  };
}
