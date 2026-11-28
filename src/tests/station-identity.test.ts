// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildStationIdentity } from '../../api/lib/station-identity';
import { clearCpcbCache, fetchCpcbDiscovery } from '../../api/cpcb-air-quality';
import { clearUkAirCaches, fetchUkAirStations } from '../../api/lib/uk-air';

function makeCpcbRec(overrides: Record<string, unknown> = {}) {
  return {
    country: 'India',
    state: 'Delhi',
    city: 'Delhi',
    station: 'Anand Vihar, Delhi - DPCC',
    last_update: '28-11-2026 08:00:00',
    latitude: '28.6476',
    longitude: '77.3158',
    pollutant_id: 'PM2.5',
    min_value: '80',
    max_value: '180',
    avg_value: '140',
    ...overrides,
  };
}

describe('Station Identity & Deduplication Hierarchy', () => {
  beforeEach(() => {
    clearCpcbCache();
    clearUkAirCaches();
    process.env.CPCB_API_KEY = 'test-cpcb-key-not-real';
    vi.restoreAllMocks();
  });

  afterEach(() => {
    clearCpcbCache();
    clearUkAirCaches();
    delete process.env.CPCB_API_KEY;
    vi.unstubAllGlobals();
  });

  it('uses stable provider station ID when available and scopes by provider', () => {
    const uk = buildStationIdentity({
      provider: 'uk_air_defra',
      providerStationId: '1030',
      stationName: 'London Marylebone Road',
      latitude: 51.5225,
      longitude: -0.1546,
    });
    const cpcb = buildStationIdentity({
      provider: 'cpcb',
      providerStationId: '1030',
      stationName: 'London Marylebone Road',
      latitude: 51.5225,
      longitude: -0.1546,
    });
    expect(uk.stationId).toBe('uk-air-defra-1030');
    expect(cpcb.stationId).toBe('cpcb-1030');
    expect(uk.dedupKey).not.toBe(cpcb.dedupKey);
  });

  it('merges harmless punctuation/spacing differences at the same coordinates while preserving original name', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            total: 2,
            count: 2,
            records: [
              makeCpcbRec({ station: 'Anand Vihar, Delhi - DPCC', pollutant_id: 'PM2.5', avg_value: '140' }),
              makeCpcbRec({ station: 'Anand  Vihar  Delhi -  DPCC', pollutant_id: 'PM10', avg_value: '220' }),
            ],
          }),
          { status: 200 }
        )
      )
    );

    const res = await fetchCpcbDiscovery({ city: 'Delhi', latitude: 28.6519, longitude: 77.2315 });
    expect(res.stationCount).toBe(1);
    expect(res.stations[0].stationName).toBe('Anand Vihar, Delhi - DPCC');
    expect(res.stations[0].pollutants).toHaveLength(2);
  });

  it('does NOT merge genuinely different stations that share the same name at different coordinates', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            total: 2,
            count: 2,
            records: [
              makeCpcbRec({ station: 'Central Station', latitude: '28.610', longitude: '77.210', pollutant_id: 'PM2.5' }),
              makeCpcbRec({ station: 'Central Station', latitude: '28.750', longitude: '77.310', pollutant_id: 'PM2.5' }),
            ],
          }),
          { status: 200 }
        )
      )
    );

    const res = await fetchCpcbDiscovery({ city: 'Delhi', latitude: 28.6519, longitude: 77.2315 });
    expect(res.stationCount).toBe(2);
    expect(res.stations[0].stationId).not.toBe(res.stations[1].stationId);
  });

  it('handles missing or invalid coordinates without colliding with valid-coordinate stations', () => {
    const valid = buildStationIdentity({
      provider: 'cpcb',
      stationName: 'Pusa, Delhi - DPCC',
      city: 'Delhi',
      region: 'Delhi',
      latitude: 28.6368,
      longitude: 77.1736,
    });
    const missing = buildStationIdentity({
      provider: 'cpcb',
      stationName: 'Pusa, Delhi - DPCC',
      city: 'Delhi',
      region: 'Delhi',
      latitude: null,
      longitude: null,
    });
    const invalid = buildStationIdentity({
      provider: 'cpcb',
      stationName: 'Pusa, Delhi - DPCC',
      city: 'Mumbai',
      region: 'Maharashtra',
      latitude: 999,
      longitude: 77.1736,
    });

    expect(valid.dedupKey).not.toBe(missing.dedupKey);
    expect(missing.dedupKey).not.toBe(invalid.dedupKey);
  });

  it('deduplicates duplicate records across pagination pages', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: string | URL) => {
      const url = new URL(String(input));
      const offset = Number(url.searchParams.get('offset') ?? '0');
      if (offset === 0) {
        const page1 = Array.from({ length: 100 }, (_, i) =>
          makeCpcbRec({
            station: i === 0 ? 'ITO, Delhi - CPCB' : `Other Station ${i}`,
            pollutant_id: 'PM2.5',
            latitude: '28.6286',
            longitude: '77.2411',
          })
        );
        return new Response(JSON.stringify({ total: 102, count: 100, records: page1 }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          total: 102,
          count: 2,
          records: [
            makeCpcbRec({ station: 'ITO, Delhi - CPCB', pollutant_id: 'PM2.5', latitude: '28.6286', longitude: '77.2411' }),
            makeCpcbRec({ station: 'ITO, Delhi - CPCB', pollutant_id: 'PM10', latitude: '28.6286', longitude: '77.2411' }),
          ],
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchCpcbDiscovery({ city: 'Delhi', latitude: 28.6519, longitude: 77.2315 });
    const itoStations = res.stations.filter((s) => s.stationName === 'ITO, Delhi - CPCB');
    expect(itoStations).toHaveLength(1);
    expect(itoStations[0].pollutants).toHaveLength(2);
  });

  it('uses UK-AIR bbox query for complete London coverage in a single request', async () => {
    const nowMs = Date.now();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            id: '1',
            uom: 'ug.m-3',
            station: {
              properties: { id: 1334, label: 'London Bloomsbury-Nitrogen dioxide (air)' },
              geometry: { coordinates: [51.52229, -0.125889] },
            },
            parameters: { phenomenon: { id: '8', label: 'Nitrogen dioxide (air)' } },
            lastValue: { timestamp: nowMs - 15 * 60 * 1000, value: 24.5 },
          },
          {
            id: '2',
            uom: 'ug.m-3',
            station: {
              properties: { id: 1335, label: 'London Bloomsbury-Ozone (air)' },
              geometry: { coordinates: [51.52229, -0.125889] },
            },
            parameters: { phenomenon: { id: '7', label: 'Ozone (air)' } },
            lastValue: { timestamp: nowMs - 15 * 60 * 1000, value: 31.2 },
          },
          {
            id: '3',
            uom: 'ug.m-3',
            station: {
              properties: { id: 1336, label: 'London Bloomsbury-PM10 (air)' },
              geometry: { coordinates: [51.52229, -0.125889] },
            },
            parameters: { phenomenon: { id: '5', label: 'PM10' } },
            lastValue: { timestamp: nowMs - 15 * 60 * 1000, value: -99 },
          },
        ]),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchUkAirStations({ latitude: 51.5085, longitude: -0.1257, radiusKm: 70 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.dataCompleteness).toBe('complete');
    expect(res.stations).toHaveLength(1);
    expect(res.stations[0].stationName).toBe('London Bloomsbury');
    expect(res.stations[0].pollutants).toHaveLength(3);
    expect(res.stations[0].pollutants.find((p) => p.key === 'pm10')).toMatchObject({
      avg: null,
      status: 'unavailable',
    });
    expect(res.stations[0].officialAqi).toBeNull();
  });
});
