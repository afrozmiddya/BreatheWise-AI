// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  clearCpcbCache,
  fetchCpcbDiscovery,
  normalizeCpcbCityName,
} from '../../api/cpcb-air-quality';
import {
  calculateUkAirFreshness,
  clearUkAirCaches,
  fetchUkAirStations,
  mapUkAirPollutant,
  parseUkAirCoordinates,
} from '../../api/lib/uk-air';
import stationsHandler from '../../api/stations';

function makeMockReq(url: string, method = 'GET'): IncomingMessage {
  return {
    url,
    method,
    headers: {},
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as IncomingMessage;
}

function makeMockRes() {
  let statusCode = 200;
  const headers: Record<string, string | string[]> = {};
  let body = '';

  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(code: number) {
      statusCode = code;
    },
    setHeader(name: string, value: string | string[]) {
      headers[name.toLowerCase()] = value;
    },
    getHeader(name: string) {
      return headers[name.toLowerCase()];
    },
    end(chunk?: string | Buffer) {
      if (chunk) body += chunk.toString();
    },
  } as unknown as ServerResponse;

  return {
    res,
    getStatus: () => statusCode,
    getJson: () => JSON.parse(body),
  };
}

function makeCpcbRecord(overrides: Record<string, unknown> = {}) {
  return {
    country: 'India',
    state: 'Delhi',
    city: 'Delhi',
    station: 'Anand Vihar, Delhi - DPCC',
    last_update: '28-11-2026 00:00:00',
    latitude: '28.646835',
    longitude: '77.316032',
    pollutant_id: 'PM2.5',
    pollutant_min: '80',
    pollutant_max: '180',
    pollutant_avg: '140',
    ...overrides,
  };
}

describe('Phase 3.6 Global Station Discovery', () => {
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

  describe('CPCB city alias normalization & bounded pagination', () => {
    it('normalizes known Indian city aliases for CPCB queries', () => {
      expect(normalizeCpcbCityName('New Delhi')).toBe('Delhi');
      expect(normalizeCpcbCityName('  new delhi ')).toBe('Delhi');
      expect(normalizeCpcbCityName('Bangalore')).toBe('Bengaluru');
      expect(normalizeCpcbCityName('Bombay')).toBe('Mumbai');
      expect(normalizeCpcbCityName('Calcutta')).toBe('Kolkata');
      expect(normalizeCpcbCityName('Madras')).toBe('Chennai');
      expect(normalizeCpcbCityName('Kolkata')).toBe('Kolkata');
    });

    it('paginates across 413 Delhi records (5 pages) and returns dataCompleteness=complete', async () => {
      const totalRecords = 413;
      const fetchMock = vi.fn().mockImplementation(async (input: string | URL) => {
        const url = new URL(String(input));
        expect(url.searchParams.get('filters[city]')).toBe('Delhi');
        const offset = Number(url.searchParams.get('offset') ?? '0');
        const limit = Number(url.searchParams.get('limit') ?? '100');
        const count = Math.min(limit, totalRecords - offset);
        const pageIndex = Math.floor(offset / limit);
        const records = Array.from({ length: count }, (_, idx) => {
          const stationIdx = offset + idx;
          return makeCpcbRecord({
            station: `Delhi Station ${Math.floor(stationIdx / 7)} - DPCC`,
            pollutant_id: ['PM2.5', 'PM10', 'NO2', 'SO2', 'CO', 'OZONE', 'NH3'][stationIdx % 7],
            latitude: String(28.61 + (stationIdx % 5) * 0.01),
            longitude: String(77.21 + (stationIdx % 5) * 0.01),
          });
        });

        return new Response(
          JSON.stringify({
            total: totalRecords,
            count: records.length,
            records,
            status: `page-${pageIndex}`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      vi.stubGlobal('fetch', fetchMock);

      const result = await fetchCpcbDiscovery({
        city: 'New Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        radiusKm: 70,
      });

      expect(fetchMock).toHaveBeenCalledTimes(5);
      expect(result.ok).toBe(true);
      expect(result.totalRecords).toBe(413);
      expect(result.returnedRecords).toBe(413);
      expect(result.dataCompleteness).toBe('complete');
      expect(result.stations.length).toBeGreaterThan(10);
      for (let i = 1; i < result.stations.length; i++) {
        expect(result.stations[i].distanceKm ?? 0).toBeGreaterThanOrEqual(
          result.stations[i - 1].distanceKm ?? 0
        );
      }
    });

    it('paginates across 161 Mumbai records (2 pages) and merges duplicate station pollutants', async () => {
      const totalRecords = 161;
      const fetchMock = vi.fn().mockImplementation(async (input: string | URL) => {
        const url = new URL(String(input));
        const offset = Number(url.searchParams.get('offset') ?? '0');
        const count = Math.min(100, totalRecords - offset);
        const records = Array.from({ length: count }, (_, idx) =>
          makeCpcbRecord({
            state: 'Maharashtra',
            city: 'Mumbai',
            station: idx % 2 === 0 ? 'Bandra, Mumbai - MPCB' : 'Colaba, Mumbai - MPCB',
            pollutant_id: idx % 3 === 0 ? 'PM2.5' : 'PM10',
            latitude: idx % 2 === 0 ? '19.062' : '18.910',
            longitude: idx % 2 === 0 ? '72.846' : '72.815',
          })
        );
        return new Response(JSON.stringify({ total: totalRecords, count: records.length, records }), {
          status: 200,
        });
      });

      vi.stubGlobal('fetch', fetchMock);

      const result = await fetchCpcbDiscovery({
        city: 'Mumbai',
        latitude: 19.076,
        longitude: 72.8777,
        radiusKm: 70,
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result.dataCompleteness).toBe('complete');
      expect(result.stationCount).toBe(2);
      expect(result.stations[0].distanceKm!).toBeLessThanOrEqual(result.stations[1].distanceKm!);
    });

    it('preserves Kolkata 6-station discovery and filters out-of-radius stations', async () => {
      const kolkataCoords = [
        { name: 'Victoria, Kolkata - WBPCB', lat: '22.5448', lon: '88.3426' },
        { name: 'Fort William, Kolkata - WBPCB', lat: '22.5567', lon: '88.3426' },
        { name: 'Ballygunge, Kolkata - WBPCB', lat: '22.5367', lon: '88.3638' },
        { name: 'Rabindra Bharati, Kolkata - WBPCB', lat: '22.6279', lon: '88.3804' },
        { name: 'Bidhannagar, Kolkata - WBPCB', lat: '22.5815', lon: '88.4100' },
        { name: 'Jadavpur, Kolkata - WBPCB', lat: '22.4993', lon: '88.3692' },
        { name: 'Durgapur Far Station', lat: '23.5204', lon: '87.3119' },
      ];
      const records = kolkataCoords.map((s) =>
        makeCpcbRecord({
          state: 'West Bengal',
          city: 'Kolkata',
          station: s.name,
          latitude: s.lat,
          longitude: s.lon,
        })
      );

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(JSON.stringify({ total: records.length, count: records.length, records }), {
            status: 200,
          })
        )
      );

      const result = await fetchCpcbDiscovery({
        city: 'Kolkata',
        latitude: 22.5726,
        longitude: 88.3639,
        radiusKm: 70,
      });

      expect(result.stationCount).toBe(6);
      expect(result.stations.some((s) => s.stationName.includes('Durgapur'))).toBe(false);
    });

    it('returns dataCompleteness=partial on later-page failure and does not cache partial responses', async () => {
      let callCount = 0;
      const fetchMock = vi.fn().mockImplementation(async (input: string | URL) => {
        callCount += 1;
        const url = new URL(String(input));
        const offset = Number(url.searchParams.get('offset') ?? '0');
        if (offset === 0) {
          const records = Array.from({ length: 100 }, (_, i) =>
            makeCpcbRecord({ station: `Station ${i}` })
          );
          return new Response(JSON.stringify({ total: 200, count: 100, records }), { status: 200 });
        }
        return new Response('Upstream error', { status: 502 });
      });

      vi.stubGlobal('fetch', fetchMock);

      const first = await fetchCpcbDiscovery({
        city: 'Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        radiusKm: 70,
      });

      expect(first.dataCompleteness).toBe('partial');
      expect(first.stations.length).toBeGreaterThan(0);
      expect(callCount).toBe(2);

      // Should NOT have cached partial result; calling again invokes fetch again
      await fetchCpcbDiscovery({
        city: 'Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        radiusKm: 70,
      });
      expect(callCount).toBe(4);
    });

    it('caches complete CPCB responses for identical parameters', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            total: 1,
            count: 1,
            records: [makeCpcbRecord()],
          }),
          { status: 200 }
        )
      );
      vi.stubGlobal('fetch', fetchMock);

      await fetchCpcbDiscovery({ city: 'Delhi', latitude: 28.6139, longitude: 77.209, radiusKm: 70 });
      await fetchCpcbDiscovery({ city: 'Delhi', latitude: 28.6139, longitude: 77.209, radiusKm: 70 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('marks exactly 6 full pages (total=600) complete, and >6 pages (total=650) partial without caching', async () => {
      const makePagedFetch = (totalRecords: number) =>
        vi.fn().mockImplementation(async (input: string | URL) => {
          const url = new URL(String(input));
          const offset = Number(url.searchParams.get('offset') ?? '0');
          const limit = Number(url.searchParams.get('limit') ?? '100');
          const count = Math.min(limit, totalRecords - offset);
          const records = Array.from({ length: count }, (_, idx) =>
            makeCpcbRecord({
              station: `Boundary Station ${(offset + idx) % 20} - DPCC`,
              pollutant_id: ['PM2.5', 'PM10', 'NO2', 'SO2', 'CO'][idx % 5],
            })
          );
          return new Response(JSON.stringify({ total: totalRecords, count: records.length, records }), {
            status: 200,
          });
        });

      // Exactly 600 records = 6 full pages -> complete
      const exactMock = makePagedFetch(600);
      vi.stubGlobal('fetch', exactMock);
      const exactRes = await fetchCpcbDiscovery({
        city: 'Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        radiusKm: 70,
      });
      expect(exactMock).toHaveBeenCalledTimes(6);
      expect(exactRes.returnedRecords).toBe(600);
      expect(exactRes.dataCompleteness).toBe('complete');

      // Clear cache, then test 650 records (> 6 pages cap) -> partial & NOT cached
      clearCpcbCache();
      const overMock = makePagedFetch(650);
      vi.stubGlobal('fetch', overMock);
      const overRes = await fetchCpcbDiscovery({
        city: 'Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        radiusKm: 70,
      });
      expect(overMock).toHaveBeenCalledTimes(6);
      expect(overRes.totalRecords).toBe(650);
      expect(overRes.returnedRecords).toBe(600);
      expect(overRes.dataCompleteness).toBe('partial');

      // Calling again should hit fetchMock again because partial responses are not cached
      await fetchCpcbDiscovery({
        city: 'Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        radiusKm: 70,
      });
      expect(overMock).toHaveBeenCalledTimes(12);
    });
  });

  describe('UK-AIR DEFRA SOS adapter', () => {
    it('parses array and string coordinates accurately', () => {
      expect(parseUkAirCoordinates([51.52253, -0.154611])).toEqual({
        lat: 51.52253,
        lon: -0.154611,
      });
      expect(parseUkAirCoordinates('51.52253 -0.154611')).toEqual({
        lat: 51.52253,
        lon: -0.154611,
      });
      expect(parseUkAirCoordinates(null)).toBeNull();
    });

    it('maps UK-AIR pollutants and units without inventing AQI', () => {
      expect(mapUkAirPollutant('6001', 'ug.m-3')).toEqual({
        pollutantId: 'PM2.5',
        key: 'pm2_5',
        label: 'PM2.5 (Fine Particulates)',
        unit: 'µg/m³',
      });
      expect(mapUkAirPollutant('Nitrogen dioxide (air)', 'ug.m-3')).toEqual({
        pollutantId: 'NO2',
        key: 'nitrogen_dioxide',
        label: 'NO₂ (Nitrogen Dioxide)',
        unit: 'µg/m³',
      });
    });

    it('computes freshness accurately for ISO timestamps', () => {
      const now = Date.parse('2026-11-28T00:00:00.000Z');
      expect(calculateUkAirFreshness('2026-11-27T23:00:00.000Z', now)).toBe('fresh');
      expect(calculateUkAirFreshness('2026-11-27T21:00:00.000Z', now)).toBe('aging');
      expect(calculateUkAirFreshness('2026-11-26T00:00:00.000Z', now)).toBe('stale');
      expect(calculateUkAirFreshness(null, now)).toBe('unavailable');
    });

    it('discovers nearby UK-AIR stations, converts epoch timestamps, handles nulls, and preserves officialAqi=null', async () => {
      const nowMs = Date.now();
      const fetchMock = vi.fn().mockImplementation(async (input: string | URL) => {
        const url = String(input);
        if (url.includes('/stations')) {
          return new Response(
            JSON.stringify([
              {
                properties: { id: 'uk-1', label: 'London Marylebone Road' },
                geometry: { coordinates: [51.52253, -0.154611] },
              },
              {
                properties: { id: 'uk-far', label: 'Edinburgh St Leonards' },
                geometry: { coordinates: [55.945589, -3.182186] },
              },
            ]),
            { status: 200 }
          );
        }
        if (url.includes('/timeseries')) {
          return new Response(
            JSON.stringify([
              {
                id: 'ts-pm25',
                uom: 'ug.m-3',
                parameters: {
                  phenomenon: { id: '6001', label: 'Particulate matter PM2.5 (aerosol)' },
                },
                lastValue: { timestamp: nowMs - 30 * 60 * 1000, value: 14.2 },
              },
              {
                id: 'ts-no2',
                uom: 'ug.m-3',
                parameters: {
                  phenomenon: { id: '8', label: 'Nitrogen dioxide (air)' },
                },
                lastValue: { timestamp: nowMs - 30 * 60 * 1000, value: null },
              },
            ]),
            { status: 200 }
          );
        }
        return new Response('Not found', { status: 404 });
      });

      vi.stubGlobal('fetch', fetchMock);

      const res = await fetchUkAirStations({
        latitude: 51.5074,
        longitude: -0.1278,
        radiusKm: 70,
      });

      expect(res.dataCompleteness).toBe('complete');
      expect(res.stations).toHaveLength(1);
      expect(res.stations[0].stationName).toBe('London Marylebone Road');
      expect(res.stations[0].officialAqi).toBeNull();
      expect(res.stations[0].officialAqiStatus).toBe('not_provided_by_network');
      expect(res.stations[0].attribution).toContain('DEFRA');
      expect(res.stations[0].license).toContain('Open Government Licence');
      expect(res.stations[0].pollutants).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: 'pm2_5',
            avg: 14.2,
            unit: 'µg/m³',
            status: 'available',
          }),
        ])
      );
    });
  });

  describe('Unified /api/stations handler', () => {
    it('returns 400 on missing or invalid coordinates and 405 on POST', async () => {
      const postRes = makeMockRes();
      await stationsHandler(makeMockReq('/api/stations?latitude=51.5&longitude=-0.1', 'POST'), postRes.res);
      expect(postRes.getStatus()).toBe(405);

      const missingRes = makeMockRes();
      await stationsHandler(makeMockReq('/api/stations?city=London'), missingRes.res);
      expect(missingRes.getStatus()).toBe(400);

      const badRes = makeMockRes();
      await stationsHandler(makeMockReq('/api/stations?latitude=999&longitude=0'), badRes.res);
      expect(badRes.getStatus()).toBe(400);
    });

    it('routes India coordinates to CPCB, UK coordinates to UK-AIR, and other regions to no_provider', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(async (input: string | URL) => {
          const url = String(input);
          if (url.includes('api.data.gov.in')) {
            return new Response(
              JSON.stringify({
                total: 1,
                count: 1,
                records: [makeCpcbRecord()],
              }),
              { status: 200 }
            );
          }
          if (url.includes('uk-air.defra.gov.uk') && url.includes('/stations')) {
            return new Response(
              JSON.stringify([
                {
                  properties: { id: 'uk-1', label: 'London Bloomsbury' },
                  geometry: { coordinates: [51.52229, -0.125889] },
                },
              ]),
              { status: 200 }
            );
          }
          if (url.includes('uk-air.defra.gov.uk') && url.includes('/timeseries')) {
            return new Response(
              JSON.stringify([
                {
                  id: 'ts-uk-1',
                  uom: 'ug.m-3',
                  parameters: {
                    phenomenon: { id: '6001', label: 'Particulate matter PM2.5 (aerosol)' },
                  },
                  lastValue: { timestamp: Date.now() - 10 * 60 * 1000, value: 11.4 },
                },
              ]),
              { status: 200 }
            );
          }
          return new Response('Not found', { status: 404 });
        })
      );

      // 1. India -> CPCB
      const indiaRes = makeMockRes();
      await stationsHandler(
        makeMockReq('/api/stations?latitude=28.6139&longitude=77.2090&city=New%20Delhi'),
        indiaRes.res
      );
      expect(indiaRes.getStatus()).toBe(200);
      expect(indiaRes.getJson().provider).toBe('cpcb');
      expect(indiaRes.getJson().providerStatus).toBe('ok');

      // 2. UK -> UK-AIR DEFRA
      const ukRes = makeMockRes();
      await stationsHandler(
        makeMockReq('/api/stations?latitude=51.5074&longitude=-0.1278&city=London'),
        ukRes.res
      );
      expect(ukRes.getStatus()).toBe(200);
      expect(ukRes.getJson().provider).toBe('uk_air_defra');
      expect(ukRes.getJson().stations[0].officialAqi).toBeNull();

      // 3. Tokyo -> no_provider (never implies clean air)
      const tokyoRes = makeMockRes();
      await stationsHandler(
        makeMockReq('/api/stations?latitude=35.6762&longitude=139.6503&city=Tokyo'),
        tokyoRes.res
      );
      expect(tokyoRes.getStatus()).toBe(200);
      const tokyoJson = tokyoRes.getJson();
      expect(tokyoJson.provider).toBeNull();
      expect(tokyoJson.providerStatus).toBe('no_provider');
      expect(tokyoJson.stations).toEqual([]);
      expect(tokyoJson.message).toMatch(/no regional ground-station provider/i);
    });

    it('returns sanitized 502 error without leaking API key when upstream fails', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network failure test-cpcb-key-not-real')));

      const errRes = makeMockRes();
      await stationsHandler(
        makeMockReq('/api/stations?latitude=28.6139&longitude=77.2090&city=Delhi'),
        errRes.res
      );
      expect(errRes.getStatus()).toBeGreaterThanOrEqual(500);
      const bodyStr = JSON.stringify(errRes.getJson());
      expect(bodyStr).not.toContain('test-cpcb-key-not-real');
    });
  });
});
