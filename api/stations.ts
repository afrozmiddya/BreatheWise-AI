import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { parseQueryParams, sendError, sendJson } from './lib/cors.ts';
import { isIndianCoordinates, isUkCoordinates } from './lib/geo.ts';
import { checkRateLimit } from './lib/rateLimiter.ts';
import { fetchCpcbDiscovery, CpcbUpstreamError } from './cpcb-air-quality.ts';
import { fetchUkAirStations } from './lib/uk-air.ts';
import type { GroundStationReading, StationDiscoveryResponse } from '../src/types/monitoring.ts';

const requiredCoord = (min: number, max: number) =>
  z.preprocess(
    (val) =>
      val === null || val === undefined || (typeof val === 'string' && val.trim() === '')
        ? undefined
        : val,
    z.coerce.number().finite().min(min).max(max)
  );

const StationsQuerySchema = z.object({
  latitude: requiredCoord(-90, 90),
  longitude: requiredCoord(-180, 180),
  city: z.string().trim().max(100).optional(),
  radiusKm: z.coerce.number().min(1).max(200).default(70),
});

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed. Use GET.');
  }

  const rate = checkRateLimit(req, { maxRequests: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return sendError(
      res,
      429,
      'Rate limit exceeded. Please wait a moment before requesting station discovery.'
    );
  }

  const queryParams = parseQueryParams(req);
  const parsed = StationsQuerySchema.safeParse({
    latitude: queryParams.get('latitude'),
    longitude: queryParams.get('longitude'),
    city: queryParams.get('city') ?? undefined,
    radiusKm: queryParams.get('radiusKm') ?? undefined,
  });

  if (!parsed.success) {
    return sendError(res, 400, 'Invalid query parameters', parsed.error.format());
  }

  const { latitude, longitude, city, radiusKm } = parsed.data;

  // 1. India -> Official CPCB Ground Monitoring Network
  if (isIndianCoordinates(latitude, longitude)) {
    try {
      const cpcb = await fetchCpcbDiscovery({
        city,
        latitude,
        longitude,
        radiusKm,
      });

      const stations: GroundStationReading[] = cpcb.stations.map((st) => ({
        provider: 'cpcb',
        providerLabel: 'Central Pollution Control Board (CPCB)',
        sourceType: 'ground_station',
        stationId: st.stationId,
        stationName: st.stationName,
        city: st.city,
        region: st.state,
        country: st.country,
        latitude: st.latitude,
        longitude: st.longitude,
        distanceKm: st.distanceKm,
        observedAt: st.observedAt,
        lastUpdate: st.lastUpdate,
        freshness: st.freshness,
        pollutants: st.pollutants,
        officialAqi: st.officialAqi,
        officialAqiStatus: st.officialAqiStatus,
        officialAqiNote: st.officialAqiNote,
        indicativeHourlyAqi: st.indicativeHourlyAqi,
        dominantPollutant: st.dominantPollutant,
        dataCompleteness: cpcb.dataCompleteness,
        attribution: cpcb.provenance.attribution,
        license: 'Open Government Data Platform India',
      }));

      const response: StationDiscoveryResponse = {
        ok: true,
        provider: 'cpcb',
        providerLabel: 'Central Pollution Control Board (CPCB)',
        providerStatus: cpcb.dataCompleteness === 'partial' ? 'partial' : 'ok',
        dataCompleteness: cpcb.dataCompleteness,
        searchRadiusKm: radiusKm,
        expandedRadiusKm: null,
        stationCount: stations.length,
        matchedCoordinates: { latitude, longitude },
        stations,
        message:
          stations.length === 0
            ? `No active CPCB ground stations found within ${radiusKm} km.`
            : null,
        attribution: cpcb.provenance.attribution,
        license: 'Open Government Data Platform India',
        provenance: cpcb.provenance,
      };

      return sendJson(res, 200, response);
    } catch (err: unknown) {
      if (err instanceof CpcbUpstreamError) {
        return sendError(res, err.statusCode, err.message, err.details);
      }
      const rawMsg = err instanceof Error ? err.message : 'Unknown error';
      const sanitizedMsg = rawMsg
        .replace(/api-key=[^&\s]+/gi, 'api-key=[REDACTED]')
        .replace(/https?:\/\/[^\s]+/gi, '[URL_REDACTED]');
      console.error('[Stations CPCB Error]', err instanceof Error ? err.name : 'Error', sanitizedMsg);
      return sendError(res, 500, 'Failed to fetch CPCB air quality data');
    }
  }

  // 2. United Kingdom -> UK DEFRA UK-AIR SOS v1
  if (isUkCoordinates(latitude, longitude)) {
    try {
      const uk = await fetchUkAirStations({ latitude, longitude, radiusKm });
      const fetchedAt = uk.fetchedAt;
      const firstTs = uk.stations[0]?.observedAt ?? null;
      const firstFreshness = uk.stations[0]?.freshness ?? 'unavailable';

      const response: StationDiscoveryResponse = {
        ok: true,
        provider: 'uk_air_defra',
        providerLabel: 'UK DEFRA UK-AIR (AURN)',
        providerStatus: uk.dataCompleteness === 'partial' ? 'partial' : 'ok',
        dataCompleteness: uk.dataCompleteness,
        searchRadiusKm: radiusKm,
        expandedRadiusKm: null,
        stationCount: uk.stations.length,
        matchedCoordinates: { latitude, longitude },
        stations: uk.stations,
        message:
          uk.stations.length === 0
            ? `No active UK-AIR ground stations found within ${radiusKm} km.`
            : null,
        attribution: 'Department for Environment, Food and Rural Affairs (DEFRA) UK-AIR',
        license: 'Open Government Licence (OGL)',
        provenance: {
          source: 'UK DEFRA UK-AIR SOS API v1',
          attribution: 'Department for Environment, Food and Rural Affairs (DEFRA) UK-AIR (OGL)',
          kind: 'live',
          fetchedAt,
          dataTimestamp: firstTs,
          freshness: firstFreshness,
          limitations: [
            'Station readings reflect ground-level sensor measurements at specific UK-AIR AURN stations.',
            'Raw pollutant concentrations (µg/m³) are reported directly without inventing a synthetic UK DAQI.',
          ],
        },
      };

      return sendJson(res, 200, response);
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Unknown error';
      const sanitizedMsg = rawMsg.replace(/https?:\/\/[^\s]+/gi, '[URL_REDACTED]');
      console.error('[Stations UK-AIR Error]', err instanceof Error ? err.name : 'Error', sanitizedMsg);
      return sendError(res, 502, 'Failed to fetch UK-AIR ground-monitoring data');
    }
  }

  // 3. Other International Coordinates -> Honest no-ground-provider response
  const noProviderResponse: StationDiscoveryResponse = {
    ok: true,
    provider: null,
    providerLabel: 'No Regional Ground Provider Configured',
    providerStatus: 'no_provider',
    dataCompleteness: 'unknown',
    searchRadiusKm: radiusKm,
    expandedRadiusKm: null,
    stationCount: 0,
    matchedCoordinates: { latitude, longitude },
    stations: [],
    message:
      'No regional ground-station provider is configured for these coordinates. Open-Meteo / Copernicus CAMS model estimates remain available independently.',
    attribution: 'BreatheWise Monitoring Discovery',
    license: 'N/A',
    provenance: {
      source: 'BreatheWise Ground-Station Discovery',
      attribution: 'No ground-station network configured for this region',
      kind: 'unavailable',
      fetchedAt: new Date().toISOString(),
      dataTimestamp: null,
      freshness: 'unavailable',
      limitations: [
        'Absence of ground-station readings does not imply clean air; refer to Open-Meteo/CAMS regional model estimates.',
      ],
    },
  };

  return sendJson(res, 200, noProviderResponse);
}
