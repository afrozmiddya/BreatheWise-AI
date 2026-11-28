import { haversineDistanceKm } from './geo.ts';
import { buildStationIdentity } from './station-identity.ts';
import type {
  DataCompleteness,
  GroundStationPollutant,
  GroundStationReading,
} from '../../src/types/monitoring.ts';
import type { FreshnessStatus } from '../../src/types/provenance.ts';

const UK_AIR_BASE = 'https://uk-air.defra.gov.uk/sos-ukair/api/v1';
const UK_AIR_ATTRIBUTION = 'Department for Environment, Food and Rural Affairs (DEFRA) UK-AIR';
const UK_AIR_LICENSE = 'Open Government Licence (OGL)';

interface RawUkAirStation {
  properties?: {
    id?: number | string;
    label?: string;
  };
  geometry?: {
    coordinates?: unknown;
  };
}

interface RawUkAirTimeseries {
  id?: string | number;
  label?: string;
  uom?: string;
  station?: RawUkAirStation;
  lastValue?: {
    timestamp?: number | null;
    value?: number | null;
  } | null;
  parameters?: {
    phenomenon?: {
      id?: string;
      label?: string;
    };
  };
}

const STATION_DIR_TTL_MS = 15 * 60 * 1000;
const RESPONSE_CACHE_TTL_MS = 5 * 60 * 1000;

let stationDirectoryCache: { expiresAt: number; stations: RawUkAirStation[] } | null = null;
const ukAirResponseCache = new Map<
  string,
  {
    expiresAt: number;
    stations: GroundStationReading[];
    dataCompleteness: DataCompleteness;
    fetchedAt: string;
  }
>();

export function clearUkAirCaches(): void {
  stationDirectoryCache = null;
  ukAirResponseCache.clear();
}

export function parseUkAirCoordinates(coords: unknown): { lat: number; lon: number } | null {
  if (Array.isArray(coords) && coords.length >= 2) {
    const lat = Number(coords[0]);
    const lon = Number(coords[1]);
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      return { lat, lon };
    }
    return null;
  }
  if (typeof coords === 'string') {
    const parts = coords.trim().split(/\s+/);
    if (parts.length >= 2) {
      const lat = Number(parts[0]);
      const lon = Number(parts[1]);
      if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
        return { lat, lon };
      }
    }
  }
  return null;
}

export function mapUkAirUnit(uom?: string): string {
  if (!uom) return 'µg/m³';
  const norm = uom.trim().toLowerCase();
  if (norm === 'ug.m-3' || norm === 'ug/m3') return 'µg/m³';
  if (norm === 'mg.m-3' || norm === 'mg/m3') return 'mg/m³';
  return uom;
}

export function mapUkAirPollutant(
  phenomenonLabelOrId: string,
  uom?: string
): { pollutantId: string; key: string; label: string; unit: string } | null {
  const raw = phenomenonLabelOrId.trim();
  const unit = mapUkAirUnit(uom);
  const tail = raw.split('/').pop() ?? raw;

  switch (tail) {
    case '8':
      return { pollutantId: 'NO2', key: 'nitrogen_dioxide', label: 'NO₂ (Nitrogen Dioxide)', unit };
    case '5':
      return { pollutantId: 'PM10', key: 'pm10', label: 'PM10 (Coarse Particulates)', unit };
    case '6001':
      return { pollutantId: 'PM2.5', key: 'pm2_5', label: 'PM2.5 (Fine Particulates)', unit };
    case '7':
      return { pollutantId: 'O3', key: 'ozone', label: 'O₃ (Surface Ozone)', unit };
    case '1':
      return { pollutantId: 'SO2', key: 'sulphur_dioxide', label: 'SO₂ (Sulphur Dioxide)', unit };
    case '10':
      return { pollutantId: 'CO', key: 'carbon_monoxide', label: 'CO (Carbon Monoxide)', unit };
    default: {
      const upper = raw.toUpperCase();
      if (upper.includes('PM2.5') || upper.includes('PM25')) {
        return { pollutantId: 'PM2.5', key: 'pm2_5', label: 'PM2.5 (Fine Particulates)', unit };
      }
      if (upper.includes('PM10')) {
        return { pollutantId: 'PM10', key: 'pm10', label: 'PM10 (Coarse Particulates)', unit };
      }
      if (upper.includes('NITROGEN DIOXIDE')) {
        return { pollutantId: 'NO2', key: 'nitrogen_dioxide', label: 'NO₂ (Nitrogen Dioxide)', unit };
      }
      if (upper.includes('OZONE')) {
        return { pollutantId: 'O3', key: 'ozone', label: 'O₃ (Surface Ozone)', unit };
      }
      if (upper.includes('SULPHUR DIOXIDE')) {
        return { pollutantId: 'SO2', key: 'sulphur_dioxide', label: 'SO₂ (Sulphur Dioxide)', unit };
      }
      if (upper.includes('CARBON MONOXIDE')) {
        return { pollutantId: 'CO', key: 'carbon_monoxide', label: 'CO (Carbon Monoxide)', unit };
      }
      return null;
    }
  }
}

export function calculateUkAirFreshness(
  observedAtIso: string | null,
  nowMs: number = Date.now()
): FreshnessStatus {
  if (!observedAtIso) return 'unavailable';
  const ts = Date.parse(observedAtIso);
  if (Number.isNaN(ts)) return 'unavailable';
  const diffMs = nowMs - ts;
  if (diffMs < 0) return 'unavailable';
  const diffHours = diffMs / (1000 * 60 * 60);
  if (diffHours < 2) return 'fresh';
  if (diffHours < 4) return 'aging';
  return 'stale';
}

function extractBaseStationName(rawLabel: string): string {
  const idx = rawLabel.indexOf('-');
  return (idx > 0 ? rawLabel.slice(0, idx) : rawLabel).trim();
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number = 10_000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'BreatheWiseAI/1.0',
      },
    });
    if (!res.ok) {
      throw new Error(`UK-AIR upstream returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function buildUkAirBboxParam(latitude: number, longitude: number, radiusKm: number): string {
  const latDelta = radiusKm / 111.32;
  const cosLat = Math.max(0.1, Math.cos((latitude * Math.PI) / 180));
  const lonDelta = radiusKm / (111.32 * cosLat);
  return JSON.stringify({
    ll: {
      type: 'Point',
      coordinates: [Number((longitude - lonDelta).toFixed(4)), Number((latitude - latDelta).toFixed(4))],
    },
    ur: {
      type: 'Point',
      coordinates: [Number((longitude + lonDelta).toFixed(4)), Number((latitude + latDelta).toFixed(4))],
    },
  });
}

function buildUkAirStationReading(input: {
  stationId: string;
  stationName: string;
  lat: number;
  lon: number;
  distanceKm: number;
  observedAt: string | null;
  freshness: FreshnessStatus;
  pollutants: GroundStationPollutant[];
  dataCompleteness: DataCompleteness;
}): GroundStationReading {
  return {
    provider: 'uk_air_defra',
    providerLabel: 'UK DEFRA UK-AIR (AURN)',
    sourceType: 'ground_station',
    stationId: input.stationId,
    stationName: input.stationName,
    city: input.stationName,
    region: 'United Kingdom',
    country: 'United Kingdom',
    latitude: input.lat,
    longitude: input.lon,
    distanceKm: input.distanceKm,
    observedAt: input.observedAt,
    lastUpdate: input.observedAt ?? 'Unavailable',
    freshness: input.freshness,
    pollutants: input.pollutants,
    officialAqi: null,
    officialAqiStatus: 'not_provided_by_network',
    officialAqiNote:
      'UK DEFRA UK-AIR SOS v1 provides raw ground-station pollutant concentrations (µg/m³). BreatheWise does not invent a synthetic UK DAQI from single-hour snapshots.',
    indicativeHourlyAqi: null,
    dominantPollutant: null,
    dataCompleteness: input.dataCompleteness,
    attribution: UK_AIR_ATTRIBUTION,
    license: UK_AIR_LICENSE,
  };
}

export async function fetchUkAirStations(params: {
  latitude: number;
  longitude: number;
  radiusKm?: number;
}): Promise<{
  stations: GroundStationReading[];
  dataCompleteness: DataCompleteness;
  fetchedAt: string;
}> {
  const radiusKm = params.radiusKm ?? 70;
  const cacheKey = `${params.latitude.toFixed(3)}|${params.longitude.toFixed(3)}|${radiusKm}`;
  const cached = ukAirResponseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      stations: cached.stations,
      dataCompleteness: cached.dataCompleteness,
      fetchedAt: cached.fetchedAt,
    };
  }

  const fetchedAt = new Date().toISOString();

  // Fast, exhaustive single-request spatial bbox query supported by UK-AIR SOS v1
  try {
    const bboxParam = buildUkAirBboxParam(params.latitude, params.longitude, radiusKm);
    const bboxSeries = await fetchJsonWithTimeout<RawUkAirTimeseries[]>(
      `${UK_AIR_BASE}/timeseries?expanded=true&bbox=${encodeURIComponent(bboxParam)}`,
      10000
    );

    if (
      Array.isArray(bboxSeries) &&
      (bboxSeries.length === 0 ||
        bboxSeries.some((ts) => ts.station?.geometry?.coordinates !== undefined))
    ) {
      const grouped = new Map<
        string,
        {
          stationId: string;
          stationName: string;
          lat: number;
          lon: number;
          distanceKm: number;
          latestTsMs: number | null;
          pollutantMap: Map<string, GroundStationPollutant>;
        }
      >();

      for (const ts of bboxSeries) {
        const coords = parseUkAirCoordinates(ts.station?.geometry?.coordinates);
        const rawLabel = ts.station?.properties?.label?.trim();
        const featureId = ts.station?.properties?.id;
        if (!coords || !rawLabel || featureId === undefined) continue;

        const distanceKm = haversineDistanceKm(params.latitude, params.longitude, coords.lat, coords.lon);
        if (distanceKm > radiusKm) continue;

        const phenom =
          ts.parameters?.phenomenon?.label ??
          ts.parameters?.phenomenon?.id ??
          ts.label ??
          '';
        const mapped = mapUkAirPollutant(phenom, ts.uom);
        if (!mapped) continue;

        const baseName = extractBaseStationName(rawLabel);
        const identity = buildStationIdentity({
          provider: 'uk-air',
          stationName: baseName,
          latitude: coords.lat,
          longitude: coords.lon,
        });

        if (!grouped.has(identity.dedupKey)) {
          grouped.set(identity.dedupKey, {
            stationId: `uk-air-${featureId}`,
            stationName: baseName,
            lat: coords.lat,
            lon: coords.lon,
            distanceKm,
            latestTsMs: null,
            pollutantMap: new Map(),
          });
        }

        const entry = grouped.get(identity.dedupKey)!;
        const rawVal = ts.lastValue?.value;
        const val =
          typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal >= 0
            ? Number(rawVal.toFixed(2))
            : null;
        const tsMs =
          typeof ts.lastValue?.timestamp === 'number' && Number.isFinite(ts.lastValue.timestamp)
            ? ts.lastValue.timestamp
            : null;

        if (tsMs !== null && (entry.latestTsMs === null || tsMs > entry.latestTsMs)) {
          entry.latestTsMs = tsMs;
        }

        if (
          !entry.pollutantMap.has(mapped.key) ||
          (entry.pollutantMap.get(mapped.key)!.avg === null && val !== null)
        ) {
          entry.pollutantMap.set(mapped.key, {
            pollutantId: mapped.pollutantId,
            key: mapped.key,
            label: mapped.label,
            unit: mapped.unit,
            min: null,
            max: null,
            avg: val,
            indicativeSubIndex: null,
            category: null,
            status: val !== null ? 'available' : 'unavailable',
          });
        }
      }

      const stations: GroundStationReading[] = [];
      for (const entry of grouped.values()) {
        const pollutants = Array.from(entry.pollutantMap.values());
        if (pollutants.length === 0) continue;
        const observedAt = entry.latestTsMs !== null ? new Date(entry.latestTsMs).toISOString() : null;
        stations.push(
          buildUkAirStationReading({
            stationId: entry.stationId,
            stationName: entry.stationName,
            lat: entry.lat,
            lon: entry.lon,
            distanceKm: entry.distanceKm,
            observedAt,
            freshness: calculateUkAirFreshness(observedAt),
            pollutants,
            dataCompleteness: 'complete',
          })
        );
      }

      stations.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
      ukAirResponseCache.set(cacheKey, {
        expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS,
        stations,
        dataCompleteness: 'complete',
        fetchedAt,
      });

      return { stations, dataCompleteness: 'complete', fetchedAt };
    }
  } catch {
    // Fall back to bounded /stations + per-station /timeseries queries if bbox fails
  }

  let rawStations: RawUkAirStation[];
  if (stationDirectoryCache && stationDirectoryCache.expiresAt > Date.now()) {
    rawStations = stationDirectoryCache.stations;
  } else {
    rawStations = await fetchJsonWithTimeout<RawUkAirStation[]>(`${UK_AIR_BASE}/stations`);
    stationDirectoryCache = {
      expiresAt: Date.now() + STATION_DIR_TTL_MS,
      stations: rawStations,
    };
  }

  // Group UK-AIR station features (often one feature per pollutant) by robust station identity
  const grouped = new Map<
    string,
    {
      stationName: string;
      lat: number;
      lon: number;
      distanceKm: number;
      featureIds: string[];
    }
  >();

  for (const st of rawStations) {
    const coords = parseUkAirCoordinates(st.geometry?.coordinates);
    const id = st.properties?.id;
    const rawLabel = st.properties?.label?.trim();
    if (!coords || id === undefined || !rawLabel) continue;

    const distanceKm = haversineDistanceKm(params.latitude, params.longitude, coords.lat, coords.lon);
    if (distanceKm > radiusKm) continue;

    const baseName = extractBaseStationName(rawLabel);
    const identity = buildStationIdentity({
      provider: 'uk-air',
      stationName: baseName,
      latitude: coords.lat,
      longitude: coords.lon,
    });

    if (!grouped.has(identity.dedupKey)) {
      grouped.set(identity.dedupKey, {
        stationName: baseName,
        lat: coords.lat,
        lon: coords.lon,
        distanceKm,
        featureIds: [String(id)],
      });
    } else {
      grouped.get(identity.dedupKey)!.featureIds.push(String(id));
    }
  }

  const nearestGroups = Array.from(grouped.values())
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 10);

  let partialFailure = grouped.size > nearestGroups.length;

  const stations: GroundStationReading[] = [];

  await Promise.all(
    nearestGroups.map(async (group) => {
      const pollutantMap = new Map<string, GroundStationPollutant>();
      let latestTsMs: number | null = null;

      // Query timeseries for the station group's feature IDs (capped per station)
      const featureIds = group.featureIds.slice(0, 8);
      await Promise.all(
        featureIds.map(async (fid) => {
          try {
            const tsList = await fetchJsonWithTimeout<RawUkAirTimeseries[]>(
              `${UK_AIR_BASE}/timeseries?expanded=true&station=${encodeURIComponent(fid)}`
            );
            for (const ts of tsList) {
              const phenom =
                ts.parameters?.phenomenon?.label ??
                ts.parameters?.phenomenon?.id ??
                ts.label ??
                '';
              const mapped = mapUkAirPollutant(phenom, ts.uom);
              if (!mapped) continue;

              const rawVal = ts.lastValue?.value;
              const val =
                typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal >= 0
                  ? Number(rawVal.toFixed(2))
                  : null;
              const tsMs =
                typeof ts.lastValue?.timestamp === 'number' && Number.isFinite(ts.lastValue.timestamp)
                  ? ts.lastValue.timestamp
                  : null;

              if (tsMs !== null && (latestTsMs === null || tsMs > latestTsMs)) {
                latestTsMs = tsMs;
              }

              if (!pollutantMap.has(mapped.key) || (pollutantMap.get(mapped.key)!.avg === null && val !== null)) {
                pollutantMap.set(mapped.key, {
                  pollutantId: mapped.pollutantId,
                  key: mapped.key,
                  label: mapped.label,
                  unit: mapped.unit,
                  min: null,
                  max: null,
                  avg: val,
                  indicativeSubIndex: null,
                  category: null,
                  status: val !== null ? 'available' : 'unavailable',
                });
              }
            }
          } catch {
            partialFailure = true;
          }
        })
      );

      const pollutants = Array.from(pollutantMap.values());
      if (pollutants.length === 0) return;

      const observedAt = latestTsMs !== null ? new Date(latestTsMs).toISOString() : null;
      stations.push(
        buildUkAirStationReading({
          stationId: `uk-air-${group.featureIds[0]}`,
          stationName: group.stationName,
          lat: group.lat,
          lon: group.lon,
          distanceKm: group.distanceKm,
          observedAt,
          freshness: calculateUkAirFreshness(observedAt),
          pollutants,
          dataCompleteness: partialFailure ? 'partial' : 'complete',
        })
      );
    })
  );

  stations.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));

  const dataCompleteness: DataCompleteness = partialFailure ? 'partial' : 'complete';
  if (dataCompleteness === 'complete') {
    ukAirResponseCache.set(cacheKey, {
      expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS,
      stations,
      dataCompleteness,
      fetchedAt,
    });
  }

  return { stations, dataCompleteness, fetchedAt };
}
