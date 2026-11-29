export interface PresetCity {
  name: string;
  region: string;
  lat: number;
  lon: number;
  timezone: string;
}

/**
 * Curated quick-select cities across CPCB (India), UK-AIR (UK), and CAMS-only regions.
 */
export const PRESET_CITIES: readonly PresetCity[] = [
  { name: 'Kolkata', region: 'West Bengal, India', lat: 22.5726, lon: 88.3639, timezone: 'Asia/Kolkata' },
  { name: 'New Delhi', region: 'India (Smog Belt)', lat: 28.6139, lon: 77.209, timezone: 'Asia/Kolkata' },
  { name: 'London', region: 'United Kingdom', lat: 51.5074, lon: -0.1278, timezone: 'Europe/London' },
  { name: 'Paris', region: 'France', lat: 48.8566, lon: 2.3522, timezone: 'Europe/Paris' },
  { name: 'New York', region: 'United States', lat: 40.7128, lon: -74.006, timezone: 'America/New_York' },
];

/**
 * Bounding-box check for Indian subcontinent coordinates where CPCB ground stations apply.
 */
export function isIndianCoordinates(lat: number, lon: number): boolean {
  return lat >= 6.5 && lat <= 37.5 && lon >= 68.0 && lon <= 97.5;
}
