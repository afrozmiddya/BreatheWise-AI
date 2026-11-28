import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AirQualityPage } from '@/features/air-quality/AirQualityPage';
import { AppStateProvider } from '@/app/providers/AppContext';
import * as airQualityService from '@/services/air-quality/air-quality.service';
import * as weatherService from '@/services/weather/weather.service';
import * as stationsService from '@/services/stations/stations.service';
import type { AirQualitySnapshot, StationDiscoveryResponse } from '@/types';

const LONDON_AQI: AirQualitySnapshot = {
  latitude: 51.5085,
  longitude: -0.1257,
  timezone: 'Europe/London',
  currentTime: '2026-11-28T02:00',
  temporalResolution: 'hourly',
  modelResolutionKm: 11,
  usAqi: 52,
  europeanAqi: 30,
  indianCpcbAqi: null,
  cpcbStation: null,
  pollutants: [],
  hourly: [],
  provenance: {
    source: 'Open-Meteo Air Quality API / Copernicus CAMS',
    attribution: 'Open-Meteo',
    kind: 'estimate',
    fetchedAt: '2026-11-28T02:00:00.000Z',
    dataTimestamp: '2026-11-28T02:00',
    freshness: 'fresh',
    limitations: [],
  },
  missingFields: [],
};

const LONDON_STATIONS: StationDiscoveryResponse = {
  ok: true,
  provider: 'uk_air_defra',
  providerLabel: 'UK DEFRA UK-AIR (AURN)',
  providerStatus: 'partial',
  dataCompleteness: 'partial',
  searchRadiusKm: 70,
  expandedRadiusKm: null,
  stationCount: 1,
  matchedCoordinates: { latitude: 51.5085, longitude: -0.1257 },
  stations: [
    {
      provider: 'uk_air_defra',
      providerLabel: 'UK DEFRA UK-AIR (AURN)',
      sourceType: 'ground_station',
      stationId: 'uk-air-1334',
      stationName: 'London Bloomsbury',
      city: 'London',
      region: 'United Kingdom',
      country: 'United Kingdom',
      latitude: 51.52229,
      longitude: -0.125889,
      distanceKm: 1.5,
      observedAt: '2026-11-28T02:00:00.000Z',
      lastUpdate: '2026-11-28T02:00:00.000Z',
      freshness: 'fresh',
      pollutants: [
        {
          pollutantId: 'NO2',
          key: 'nitrogen_dioxide',
          label: 'NO₂ (Nitrogen Dioxide)',
          unit: 'µg/m³',
          min: null,
          max: null,
          avg: 16.64,
          indicativeSubIndex: null,
          category: null,
          status: 'available',
        },
      ],
      officialAqi: null,
      officialAqiStatus: 'not_provided_by_network',
      officialAqiNote:
        'UK DEFRA UK-AIR SOS v1 provides raw ground-station pollutant concentrations (µg/m³). BreatheWise does not invent a synthetic UK DAQI from single-hour snapshots.',
      indicativeHourlyAqi: null,
      dominantPollutant: null,
      dataCompleteness: 'partial',
      attribution: 'Department for Environment, Food and Rural Affairs (DEFRA) UK-AIR',
      license: 'Open Government Licence (OGL)',
    },
  ],
  message: null,
  attribution: 'Department for Environment, Food and Rural Affairs (DEFRA) UK-AIR',
  license: 'Open Government Licence (OGL)',
  provenance: {
    source: 'UK DEFRA UK-AIR SOS API v1',
    attribution: 'Department for Environment, Food and Rural Affairs (DEFRA) UK-AIR',
    kind: 'live',
    fetchedAt: '2026-11-28T02:00:00.000Z',
    dataTimestamp: '2026-11-28T02:00:00.000Z',
    freshness: 'fresh',
    limitations: [],
  },
};

describe('AirQualityPage London loading-state regression', () => {
  beforeEach(() => {
    vi.spyOn(airQualityService, 'fetchAirQuality').mockResolvedValue(LONDON_AQI);
    vi.spyOn(weatherService, 'fetchWeather').mockRejectedValue(new Error('Weather skipped'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays neutral loading header before provider is known and switches to UK-AIR once resolved', async () => {
    let resolveStations!: (value: StationDiscoveryResponse) => void;
    vi.spyOn(stationsService, 'fetchStations').mockImplementation(
      () =>
        new Promise<StationDiscoveryResponse>((resolve) => {
          resolveStations = resolve;
        })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AppStateProvider>
          <MemoryRouter>
            <AirQualityPage />
          </MemoryRouter>
        </AppStateProvider>
      </QueryClientProvider>
    );

    // Select London preset to trigger queries
    fireEvent.click(screen.getByRole('button', { name: 'London' }));

    // While loading, must NOT display CPCB provider branding
    expect(await screen.findByText('Ground Monitoring Station Discovery')).toBeInTheDocument();
    expect(screen.getByText('Detecting Regional Network')).toBeInTheDocument();
    expect(screen.queryByText('Official CPCB Ground Monitoring Stations')).not.toBeInTheDocument();
    expect(screen.queryByText('data.gov.in · CAAQMS')).not.toBeInTheDocument();

    // Resolve with UK-AIR stations
    resolveStations(LONDON_STATIONS);

    expect(
      await screen.findByText('UK DEFRA UK-AIR Ground Monitoring Stations')
    ).toBeInTheDocument();
    expect(screen.getByText('UK-AIR SOS v1 · OGL')).toBeInTheDocument();
    expect(screen.getByText('Partial Coverage')).toBeInTheDocument();
  });
});
