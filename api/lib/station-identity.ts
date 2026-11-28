export interface StationIdentityInput {
  provider: string;
  providerStationId?: string | number | null;
  stationName: string;
  city?: string | null;
  region?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export function normalizeStationNameSlug(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'unknown-station';
}

export function isValidStationCoordinates(
  lat: number | null | undefined,
  lon: number | null | undefined
): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * Builds a deterministic, collision-resistant station identity key:
 * 1. Uses stable provider-specific station ID when present.
 * 2. Otherwise combines provider + normalized station name + validated coordinates (3 d.p.).
 * 3. When coordinates are missing/invalid, scopes by provider + normalized name + city + region + 'no-coords'.
 */
export function buildStationIdentity(input: StationIdentityInput): {
  dedupKey: string;
  stationId: string;
} {
  const providerSlug = normalizeStationNameSlug(input.provider);
  const rawId =
    input.providerStationId !== undefined && input.providerStationId !== null
      ? String(input.providerStationId).trim()
      : '';

  if (rawId) {
    const cleanId = rawId.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
    const prefixed = cleanId.toLowerCase().startsWith(`${providerSlug}-`)
      ? cleanId
      : `${providerSlug}-${cleanId}`;
    return {
      dedupKey: `${providerSlug}:id:${cleanId.toLowerCase()}`,
      stationId: prefixed,
    };
  }

  const nameSlug = normalizeStationNameSlug(input.stationName);
  if (
    typeof input.latitude === 'number' &&
    typeof input.longitude === 'number' &&
    isValidStationCoordinates(input.latitude, input.longitude)
  ) {
    const latKey = input.latitude.toFixed(3);
    const lonKey = input.longitude.toFixed(3);
    return {
      dedupKey: `${providerSlug}:name-geo:${nameSlug}:${latKey},${lonKey}`,
      stationId: `${providerSlug}-${nameSlug}-${latKey}-${lonKey}`,
    };
  }

  const citySlug = normalizeStationNameSlug(input.city || 'unknown-city');
  const regionSlug = normalizeStationNameSlug(input.region || 'unknown-region');
  return {
    dedupKey: `${providerSlug}:name-loc:${nameSlug}:${citySlug}:${regionSlug}:no-coords`,
    stationId: `${providerSlug}-${nameSlug}-${citySlug}-no-coords`,
  };
}
