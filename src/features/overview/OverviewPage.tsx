import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Compass,
  Home,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Thermometer,
  Wind,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAppState } from '@/app/providers/AppContext';
import { classifyAqi, getAqiScaleShortLabel } from '@/calculations/aqi-scales';
import { DATA_ATTRIBUTION } from '@/lib/constants';
import { fetchAirQuality } from '@/services/air-quality/air-quality.service';
import { fetchWeather } from '@/services/weather/weather.service';
import { queryKeys } from '@/services/queryKeys';
import type { SelectedLocation } from '@/types';
import {
  AqiBadge,
  Badge,
  Button,
  buttonClassNames,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataProvenanceBar,
  EmptyState,
} from '@/components/ui';

const PRESET_CITIES = [
  { name: 'New Delhi', region: 'India (Smog Belt)', lat: 28.6139, lon: 77.209, timezone: 'Asia/Kolkata' },
  { name: 'London', region: 'United Kingdom', lat: 51.5074, lon: -0.1278, timezone: 'Europe/London' },
  { name: 'Paris', region: 'France', lat: 48.8566, lon: 2.3522, timezone: 'Europe/Paris' },
  { name: 'New York', region: 'United States', lat: 40.7128, lon: -74.006, timezone: 'America/New_York' },
];

export function OverviewPage() {
  const { location, setLocation, household, consent } = useAppState();

  const {
    data: aqiData,
    isLoading: isAqiLoading,
    refetch: refetchAqi,
  } = useQuery({
    queryKey: location
      ? queryKeys.airQuality(location.latitude, location.longitude, location.timezone)
      : ['air-quality', 'none'],
    queryFn: ({ signal }) =>
      location
        ? fetchAirQuality(
            {
              latitude: location.latitude,
              longitude: location.longitude,
              timezone: location.timezone,
              forecastDays: 1,
            },
            signal
          )
        : Promise.reject(new Error('No location')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  const { data: weatherData } = useQuery({
    queryKey: location
      ? queryKeys.weather(location.latitude, location.longitude, location.timezone)
      : ['weather', 'none'],
    queryFn: ({ signal }) =>
      location
        ? fetchWeather(
            {
              latitude: location.latitude,
              longitude: location.longitude,
              timezone: location.timezone,
              forecastDays: 1,
            },
            signal
          )
        : Promise.reject(new Error('No location')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  const handleSelectPreset = (preset: typeof PRESET_CITIES[number]) => {
    const loc: SelectedLocation = {
      name: preset.name,
      regionLabel: preset.region,
      latitude: preset.lat,
      longitude: preset.lon,
      timezone: preset.timezone,
      source: 'search',
      selectedAt: new Date().toISOString(),
    };
    setLocation(loc);
  };

  // Determine active AQI value
  let activeAqiValue: number | null = null;
  if (aqiData) {
    if (household.preferredAqiScale === 'us_aqi') {
      activeAqiValue = aqiData.usAqi;
    } else if (household.preferredAqiScale === 'european_aqi') {
      activeAqiValue = aqiData.europeanAqi;
    } else if (household.preferredAqiScale === 'indian_cpcb') {
      activeAqiValue = aqiData.cpcbStation?.cpcbAqi ?? aqiData.indianCpcbAqi ?? null;
    }
  }

  const classification = classifyAqi(activeAqiValue, household.preferredAqiScale);

  return (
    <div className="space-y-6">
      {/* 1. Provenance Banner */}
      {aqiData ? (
        <DataProvenanceBar provenance={aqiData.provenance} />
      ) : (
        <DataProvenanceBar
          provenance={{
            source: 'BreatheWise Real-Data Pipeline',
            attribution: DATA_ATTRIBUTION.openMeteo,
            kind: 'live',
            fetchedAt: null,
            dataTimestamp: null,
            freshness: 'unavailable',
            resolutionNote: 'Awaiting city selection to query Copernicus CAMS atmospheric grid (~11 km Europe, ~45 km global)',
            limitations: [
              'No environmental readings are fabricated. Choose a location to load real atmospheric and meteorological data.',
            ],
          }}
        />
      )}

      {/* 2. Command Center Hero Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Status Panel */}
        <Card accentTop className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <Badge tone={location ? 'emerald' : 'amber'}>
                    {location ? location.name : 'No Location Set'}
                  </Badge>
                  <AqiBadge severity={classification.tone}>
                    {getAqiScaleShortLabel(household.preferredAqiScale)}: {classification.category}
                  </AqiBadge>
                </div>
                <CardTitle className="text-xl">Urban Air Quality Command Center</CardTitle>
                <CardDescription>
                  Transparent environmental intelligence for winter smog navigation and daily decisions.
                </CardDescription>
              </div>

              {location && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => refetchAqi()}
                  leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${isAqiLoading ? 'animate-spin' : ''}`} />}
                >
                  Update
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent>
            {location ? (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-[var(--border-subtle)]">
                  <div>
                    <span className="text-xs font-mono text-slate-500 uppercase tracking-wider block">
                      Current {classification.scaleLabel}
                    </span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-4xl font-black text-slate-900 dark:text-slate-100">
                        {activeAqiValue !== null ? activeAqiValue : '—'}
                      </span>
                      <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                        {classification.category}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 max-w-md">
                      {classification.guidance}
                    </p>
                  </div>

                  <Link
                    to="/air-quality"
                    className={buttonClassNames({ variant: 'primary', size: 'sm' })}
                  >
                    <span>Full Air Quality Report</span>
                    <ArrowRight className="h-4 w-4 ml-1" />
                  </Link>
                </div>

                {/* Key Pollutant Snapshot */}
                {aqiData && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {aqiData.pollutants.slice(0, 3).map((p) => (
                      <div
                        key={p.key}
                        className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                      >
                        <span className="text-xs text-slate-500 block truncate">{p.label}</span>
                        <div className="mt-0.5 flex items-baseline gap-1">
                          <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                            {p.value !== null ? p.value : '—'}
                          </span>
                          <span className="text-xs font-mono text-slate-500">{p.unit}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                title="No active location configured"
                description="Select a preset city below or search any location to stream real Open-Meteo air quality model estimates and numerical weather predictions."
                action={
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {PRESET_CITIES.map((preset) => (
                        <Button
                          key={preset.name}
                          variant="secondary"
                          size="sm"
                          onClick={() => handleSelectPreset(preset)}
                          leftIcon={<MapPin className="h-3.5 w-3.5 text-emerald-500" />}
                        >
                          {preset.name}
                        </Button>
                      ))}
                    </div>
                    <div>
                      <Link
                        to="/settings"
                        className={buttonClassNames({ variant: 'primary', size: 'sm' })}
                      >
                        <Compass className="h-4 w-4 mr-1.5" />
                        <span>Search Any City in Settings</span>
                      </Link>
                    </div>
                  </div>
                }
              />
            )}
          </CardContent>
        </Card>

        {/* Configuration & Weather Widget */}
        <Card elevated>
          <CardHeader>
            <div>
              <CardTitle>Session Environment</CardTitle>
              <CardDescription>Active local parameters</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
              <span className="text-slate-500 dark:text-slate-400">AQI Standard</span>
              <Badge tone="teal">{classification.scaleLabel}</Badge>
            </div>

            {weatherData?.current && (
              <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Thermometer className="h-3.5 w-3.5 text-teal-500" />
                  <span>Weather</span>
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {weatherData.current.temperatureC ?? '—'}°C &bull; {weatherData.current.relativeHumidityPct ?? '—'}% RH
                </span>
              </div>
            )}

            {weatherData?.current && (
              <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Wind className="h-3.5 w-3.5 text-teal-500" />
                  <span>Dispersion Wind</span>
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {weatherData.current.windSpeedKmh ?? '—'} km/h
                </span>
              </div>
            )}

            <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
              <span className="text-slate-500 dark:text-slate-400">Local Persistence</span>
              <Badge tone={consent.persistenceEnabled ? 'emerald' : 'slate'}>
                {consent.persistenceEnabled ? 'Consented' : 'Session Only'}
              </Badge>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
              <span className="text-slate-500 dark:text-slate-400">Household</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {household.members.adults} adult{household.members.adults === 1 ? '' : 's'}
                {household.members.children > 0 ? `, ${household.members.children} child` : ''}
                {household.members.elderly > 0 ? `, ${household.members.elderly} elderly` : ''}
              </span>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              {DATA_ATTRIBUTION.medicalDisclaimer}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3. Intelligent Action Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <CalendarClock className="h-5 w-5 text-emerald-500" aria-hidden="true" />
              <CardTitle>SmartDay Optimizer</CardTitle>
            </div>
            <Badge tone="emerald">Phase 3 Ready</Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-600 dark:text-slate-400">
            <p>
              Deterministic schedule engine preserving fixed school/work windows while recommending
              cleaner ventilation and outdoor slots.
            </p>
            <Link
              to="/smartday"
              className="inline-flex items-center text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Open SmartDay Planner &rarr;
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <Home className="h-5 w-5 text-teal-500" aria-hidden="true" />
              <CardTitle>Indoor Air Lab</CardTitle>
            </div>
            <Badge tone="slate">Phase 4</Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-600 dark:text-slate-400">
            <p>
              Room volume &amp; CADR air purifier calculator, filter comparison matrices, and
              ventilation window timing.
            </p>
            <Link
              to="/indoor-air"
              className="inline-flex items-center text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Open Indoor Air Lab &rarr;
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-emerald-500" aria-hidden="true" />
              <CardTitle>Engineering Standards</CardTitle>
            </div>
            <Badge tone="emerald">Verified</Badge>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
              <span>Three distinct AQI standards: US EPA, European EEA &amp; Indian CPCB</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
              <span>Real Open-Meteo &amp; CAMS API pipelines — no synthetic fallbacks</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
              <span>Full temporal data validation and 16-hour CPCB validity rules</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
