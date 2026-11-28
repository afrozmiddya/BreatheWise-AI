import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OverviewPage, resolveOverviewAqiDisplay } from '@/features/overview/OverviewPage';
import { AppStateProvider } from '@/app/providers/AppContext';
import type { AirQualitySnapshot, GroundStationReading, StationDiscoveryResponse } from '@/types';
import * as airQualityService from '@/services/air-quality/air-quality.service';
import * as weatherService from '@/services/weather/weather.service';
import * as stationsService from '@/services/stations/stations.service';

const MOCK_AQI_SNAPSHOT: AirQualitySnapshot = {
  latitude: 22.5726,
  longitude: 88.3639,
  timezone: 'Asia/Kolkata',
  currentTime: '2026-11-26T10:00',
  temporalResolution: 'hourly',
  modelResolutionKm: 45,
  usAqi: 155,
  europeanAqi: 72,
  indianCpcbAqi: null,
  cpcbStation: null,
  pollutants: [],
  hourly: [],
  missingFields: [],
  provenance: {
    source: 'Open-Meteo Air Quality API / Copernicus CAMS',
    attribution: 'Copernicus CAMS',
    kind: 'estimate',
    fetchedAt: '2026-11-26T04:30:00.000Z',
    dataTimestamp: '2026-11-26T10:00',
    freshness: 'fresh',
    limitations: [],
  },
};

function makeStation(overrides: Partial<GroundStationReading> = {}): GroundStationReading {
  return {
    provider: 'cpcb',
    providerLabel: 'CPCB India',
    sourceType: 'ground_station',
    stationId: 'victoria-kolkata-wbpcb',
    stationName: 'Victoria, Kolkata - WBPCB',
    city: 'Kolkata',
    region: 'West Bengal',
    country: 'India',
    latitude: 22.5448,
    longitude: 88.3426,
    distanceKm: 3.8,
    observedAt: '2026-11-26T04:30:00.000Z',
    lastUpdate: '26-11-2026 10:00:00',
    freshness: 'fresh',
    pollutants: [],
    officialAqi: null,
    officialAqiStatus: 'insufficient_historical_hours',
    officialAqiNote:
      'Official 24-hour CPCB AQI requires 16+ continuous hourly records per CPCB NAQI methodology.',
    indicativeHourlyAqi: 218,
    dominantPollutant: 'PM2.5 (Fine Particulates)',
    dataCompleteness: 'complete',
    attribution: 'Central Pollution Control Board (CPCB) / data.gov.in',
    license: 'Government Open Data License - India',
    ...overrides,
  };
}

describe('OverviewPage Indian CPCB AQI Display & Scale Isolation', () => {
  it('returns indicative hourly AQI from nearest CPCB station without claiming official 24-hr AQI', () => {
    const station = makeStation({ officialAqi: null, indicativeHourlyAqi: 218 });
    const res = resolveOverviewAqiDisplay('indian_cpcb', MOCK_AQI_SNAPSHOT, station, true);

    expect(res.value).toBe(218);
    expect(res.isIndicativeHourly).toBe(true);
    expect(res.sourceLabel).toContain('Indicative 1-Hour Snapshot');
    expect(res.sourceLabel).toContain('Not Official 24h AQI');
    expect(res.officialAqiNote).toContain('16+ continuous hourly records');
  });

  it('returns unavailable (null, never 0 or US/EU AQI) when no CPCB stations exist', () => {
    const res = resolveOverviewAqiDisplay('indian_cpcb', MOCK_AQI_SNAPSHOT, null, true);

    expect(res.value).toBeNull();
    expect(res.isIndicativeHourly).toBe(false);
    expect(res.sourceLabel).toBe('CPCB Ground Station Unavailable');
  });

  it('returns unavailable (null, never 0) when station indicativeHourlyAqi and officialAqi are both null', () => {
    const station = makeStation({ officialAqi: null, indicativeHourlyAqi: null });
    const res = resolveOverviewAqiDisplay('indian_cpcb', MOCK_AQI_SNAPSHOT, station, true);

    expect(res.value).toBeNull();
    expect(res.isIndicativeHourly).toBe(false);
    expect(res.officialAqiNote).toContain('16+ continuous hourly records');
  });

  it('switches cleanly between indian_cpcb, us_aqi, and european_aqi without mixing values', () => {
    const station = makeStation({ indicativeHourlyAqi: 218 });

    expect(resolveOverviewAqiDisplay('indian_cpcb', MOCK_AQI_SNAPSHOT, station, true).value).toBe(218);
    expect(resolveOverviewAqiDisplay('us_aqi', MOCK_AQI_SNAPSHOT, station, true).value).toBe(155);
    expect(resolveOverviewAqiDisplay('european_aqi', MOCK_AQI_SNAPSHOT, station, true).value).toBe(72);
  });

  describe('OverviewPage component rendering with CPCB station data', () => {
    beforeEach(() => {
      window.localStorage.setItem(
        'breathewise:consent:v1',
        JSON.stringify({ persistenceEnabled: true, consentedAt: '2026-11-26T00:00:00.000Z' })
      );
      window.localStorage.setItem(
        'breathewise:location:v1',
        JSON.stringify({
          name: 'Kolkata',
          regionLabel: 'West Bengal, India',
          latitude: 22.5726,
          longitude: 88.3639,
          timezone: 'Asia/Kolkata',
          source: 'search',
          selectedAt: '2026-11-26T00:00:00.000Z',
        })
      );
      window.localStorage.setItem('breathewise:aqi-scale:v1', 'indian_cpcb');

      vi.spyOn(airQualityService, 'fetchAirQuality').mockResolvedValue(MOCK_AQI_SNAPSHOT);
      vi.spyOn(weatherService, 'fetchWeather').mockResolvedValue({
        latitude: 22.5726,
        longitude: 88.3639,
        timezone: 'Asia/Kolkata',
        current: {
          time: '2026-11-26T10:00',
          temperatureC: 24,
          apparentTemperatureC: 24,
          relativeHumidityPct: 60,
          windSpeedKmh: 8,
          windDirectionDeg: 180,
          windGustsKmh: 12,
          surfacePressureHpa: 1013,
          precipitationMm: 0,
          weatherCode: 1,
        },
        hourly: [],
        daily: [],
        provenance: {
          source: 'Open-Meteo Weather API',
          attribution: 'Open-Meteo',
          kind: 'forecast',
          fetchedAt: '2026-11-26T04:30:00.000Z',
          dataTimestamp: '2026-11-26T10:00',
          freshness: 'fresh',
          limitations: [],
        },
      });
    });

    it('displays station indicative hourly AQI and official-AQI-unavailable note when indian_cpcb is selected', async () => {
      const stationsResp: StationDiscoveryResponse = {
        ok: true,
        provider: 'cpcb',
        providerLabel: 'CPCB India',
        providerStatus: 'ok',
        dataCompleteness: 'complete',
        searchRadiusKm: 70,
        expandedRadiusKm: null,
        stationCount: 1,
        matchedCoordinates: { latitude: 22.5726, longitude: 88.3639 },
        stations: [makeStation()],
        message: null,
        attribution: 'Central Pollution Control Board (CPCB) / data.gov.in',
        license: 'Government Open Data License - India',
        provenance: {
          source: 'Central Pollution Control Board (CPCB) / data.gov.in',
          attribution: 'CPCB',
          kind: 'live',
          fetchedAt: '2026-11-26T04:30:00.000Z',
          dataTimestamp: '26-11-2026 10:00:00',
          freshness: 'fresh',
          limitations: [],
        },
      };
      vi.spyOn(stationsService, 'fetchStations').mockResolvedValue(stationsResp);

      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={qc}>
          <AppStateProvider>
            <MemoryRouter>
              <OverviewPage />
            </MemoryRouter>
          </AppStateProvider>
        </QueryClientProvider>
      );

      expect(await screen.findByText('218')).toBeInTheDocument();
      expect(screen.getByText(/Not Official 24h AQI/i)).toBeInTheDocument();
      expect(screen.getByText(/16\+ continuous hourly records/i)).toBeInTheDocument();
    });
  });
});
