import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppStateProvider, useAppState } from '@/app/providers/AppContext';
import { FamilyPage } from '@/features/family/FamilyPage';
import * as airQualityService from '@/services/air-quality/air-quality.service';
import * as weatherService from '@/services/weather/weather.service';
import * as stationsService from '@/services/stations/stations.service';
import type { AirQualitySnapshot, StationDiscoveryResponse } from '@/types';

const MOCK_AQ: AirQualitySnapshot = {
  latitude: 22.5726,
  longitude: 88.3639,
  timezone: 'Asia/Kolkata',
  currentTime: '2026-11-26T10:00',
  temporalResolution: 'hourly',
  modelResolutionKm: 45,
  usAqi: 145,
  europeanAqi: 65,
  indianCpcbAqi: null,
  cpcbStation: null,
  pollutants: [
    { key: 'pm2_5', label: 'PM2.5', value: 52, unit: 'µg/m³', status: 'available' },
    { key: 'pm10', label: 'PM10', value: 90, unit: 'µg/m³', status: 'available' },
  ],
  hourly: [
    {
      time: '2026-11-26T10:00',
      usAqi: 145,
      europeanAqi: 65,
      pm2_5: 52,
      pm10: 90,
      ozone: 35,
      nitrogen_dioxide: 22,
      sulphur_dioxide: 8,
      carbon_monoxide: 400,
    },
  ],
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

const MOCK_STATIONS: StationDiscoveryResponse = {
  ok: true,
  provider: 'cpcb',
  providerLabel: 'CPCB India',
  providerStatus: 'ok',
  dataCompleteness: 'complete',
  searchRadiusKm: 70,
  expandedRadiusKm: null,
  stationCount: 1,
  matchedCoordinates: { latitude: 22.5726, longitude: 88.3639 },
  message: null,
  attribution: 'Central Pollution Control Board (CPCB) / data.gov.in',
  license: 'Government Open Data License - India',
  stations: [
    {
      provider: 'cpcb',
      providerLabel: 'CPCB India',
      sourceType: 'ground_station',
      stationId: 'fort-william',
      stationName: 'Fort William, Kolkata - WBPCB',
      city: 'Kolkata',
      region: 'West Bengal',
      country: 'India',
      latitude: 22.55,
      longitude: 88.34,
      distanceKm: 2.2,
      observedAt: '2026-11-26T04:30:00.000Z',
      lastUpdate: '26-11-2026 10:00:00',
      freshness: 'fresh',
      pollutants: [
        {
          pollutantId: 'PM2.5',
          key: 'pm2_5',
          label: 'PM2.5',
          unit: 'µg/m³',
          min: 40,
          max: 65,
          avg: 58,
          indicativeSubIndex: 97,
          category: 'Satisfactory',
          status: 'available',
        },
      ],
      officialAqi: null,
      officialAqiStatus: 'insufficient_historical_hours',
      officialAqiNote: 'Official 24-hour CPCB AQI requires 16+ continuous hourly records.',
      indicativeHourlyAqi: 97,
      dominantPollutant: 'PM2.5',
      dataCompleteness: 'complete',
      attribution: 'Central Pollution Control Board (CPCB) / data.gov.in',
      license: 'Government Open Data License - India',
    },
  ],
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

function renderFamilyPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AppStateProvider>
        <MemoryRouter>
          <FamilyPage />
        </MemoryRouter>
      </AppStateProvider>
    </QueryClientProvider>
  );
}

describe('FamilyPage UI & Consent-Gated Persistence', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('shows location empty state when no location is set and allows session-only member creation without persisting', async () => {
    const user = userEvent.setup();
    renderFamilyPage();

    expect(screen.getByText(/Select a location for Family Protection/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Display Name/i), 'Aarav');
    await user.selectOptions(screen.getByLabelText(/^Role$/i), 'child');
    await user.click(screen.getByRole('button', { name: /Add Member/i }));

    expect(screen.getAllByText('Aarav').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Member-Specific Precautions/i)).toBeInTheDocument();
    // Consent is disabled by default -> localStorage must remain empty
    expect(window.localStorage.getItem('breathewise:family-profile:v1')).toBeNull();
  });

  it('persists household profile, edits/removes members, and deletes stored profile when consent is enabled', async () => {
    window.localStorage.setItem(
      'breathewise:consent:v1',
      JSON.stringify({ persistenceEnabled: true, consentedAt: '2026-11-26T00:00:00.000Z' })
    );

    const user = userEvent.setup();
    renderFamilyPage();

    // Update household name
    const hhInput = screen.getByLabelText(/Household Name/i);
    await user.clear(hhInput);
    await user.type(hhInput, 'Middya Home');
    await user.click(screen.getByRole('button', { name: /Save Name/i }));
    expect(window.localStorage.getItem('breathewise:family-profile:v1')).toContain('Middya Home');

    // Add member
    await user.type(screen.getByLabelText(/Display Name/i), 'Grandma');
    await user.selectOptions(screen.getByLabelText(/^Role$/i), 'elderly');
    await user.click(screen.getByRole('button', { name: /Add Member/i }));
    expect(window.localStorage.getItem('breathewise:family-profile:v1')).toContain('Grandma');

    // Edit member
    await user.click(screen.getByRole('button', { name: /Edit Grandma/i }));
    const nameInput = screen.getByLabelText(/Display Name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Dida');
    await user.click(screen.getByRole('button', { name: /Update Member/i }));
    expect(screen.getAllByText('Dida').length).toBeGreaterThanOrEqual(2);

    // Remove member
    await user.click(screen.getByRole('button', { name: /Remove Dida/i }));
    expect(screen.queryByText('Dida')).not.toBeInTheDocument();

    // Delete stored household profile (must reset Household Name input immediately without reload)
    await user.click(screen.getByRole('button', { name: /Delete Household Data/i }));
    expect(window.localStorage.getItem('breathewise:family-profile:v1')).toBeNull();
    expect(screen.getByLabelText(/Household Name/i)).toHaveValue('My Household');
    expect(screen.getByText('Configured Members (0)')).toBeInTheDocument();
  });

  it('migrates session-only Family data when persistence consent is enabled and clears it when disabled', async () => {
    function ConsentTestHarness() {
      const { setPersistenceConsent, consent } = useAppState();
      return (
        <div>
          <button type="button" onClick={() => setPersistenceConsent(!consent.persistenceEnabled)}>
            {consent.persistenceEnabled ? 'Disable Consent' : 'Enable Consent'}
          </button>
          <Routes>
            <Route path="*" element={<FamilyPage />} />
          </Routes>
        </div>
      );
    }

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={qc}>
        <AppStateProvider>
          <MemoryRouter>
            <ConsentTestHarness />
          </MemoryRouter>
        </AppStateProvider>
      </QueryClientProvider>
    );

    // Create session-only household name & member before consent
    const hhInput = screen.getByLabelText(/Household Name/i);
    await user.clear(hhInput);
    await user.type(hhInput, 'Session Home');
    await user.click(screen.getByRole('button', { name: /Save Name/i }));
    await user.type(screen.getByLabelText(/Display Name/i), 'Aarav');
    await user.click(screen.getByRole('button', { name: /Add Member/i }));
    expect(window.localStorage.getItem('breathewise:family-profile:v1')).toBeNull();

    // Grant consent -> session data migrates to localStorage
    await user.click(screen.getByRole('button', { name: 'Enable Consent' }));
    expect(window.localStorage.getItem('breathewise:family-profile:v1')).toContain('Session Home');
    expect(window.localStorage.getItem('breathewise:family-profile:v1')).toContain('Aarav');

    // Revoke consent -> stored profile is removed from localStorage
    await user.click(screen.getByRole('button', { name: 'Disable Consent' }));
    expect(window.localStorage.getItem('breathewise:family-profile:v1')).toBeNull();
  });

  it('renders loading state, live CPCB + CAMS guidance, and real alert history', async () => {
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

    vi.spyOn(airQualityService, 'fetchAirQuality').mockResolvedValue(MOCK_AQ);
    vi.spyOn(stationsService, 'fetchStations').mockResolvedValue(MOCK_STATIONS);
    vi.spyOn(weatherService, 'fetchWeather').mockRejectedValue(new Error('Weather timeout'));

    renderFamilyPage();

    expect(screen.getByText(/Loading household environmental context/i)).toBeInTheDocument();

    expect((await screen.findAllByText(/Fort William, Kolkata - WBPCB/i)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Open-Meteo \/ CAMS Model Estimate/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText(/Elevated particulate observation/i).length).toBeGreaterThan(0);
    });
  });

  it('renders ErrorState when both environmental providers fail', async () => {
    window.localStorage.setItem(
      'breathewise:consent:v1',
      JSON.stringify({ persistenceEnabled: true, consentedAt: '2026-11-26T00:00:00.000Z' })
    );
    window.localStorage.setItem(
      'breathewise:location:v1',
      JSON.stringify({
        name: 'London',
        regionLabel: 'United Kingdom',
        latitude: 51.5074,
        longitude: -0.1278,
        timezone: 'Europe/London',
        source: 'search',
        selectedAt: '2026-11-26T00:00:00.000Z',
      })
    );

    vi.spyOn(airQualityService, 'fetchAirQuality').mockRejectedValue(
      new Error('Upstream air quality unavailable')
    );
    vi.spyOn(weatherService, 'fetchWeather').mockRejectedValue(new Error('Weather unavailable'));

    renderFamilyPage();

    expect(
      await screen.findByText(/Environmental providers temporarily unavailable/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry request/i })).toBeInTheDocument();
  });
});
