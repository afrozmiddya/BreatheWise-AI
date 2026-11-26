import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Trash2,
  Wind,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAppState } from '@/app/providers/AppContext';
import { classifyAqi } from '@/calculations/aqi-scales';
import {
  optimizeSmartDay,
  type FixedCommitment,
  type FlexibleActivity,
} from '@/calculations/smartday-optimizer';
import { fetchAirQuality } from '@/services/air-quality/air-quality.service';
import { fetchWeather } from '@/services/weather/weather.service';
import { fetchCpcbStations } from '@/services/cpcb/cpcb.service';
import { queryKeys } from '@/services/queryKeys';
import type { HouseholdProfile, SelectedLocation } from '@/types';
import {
  AqiBadge,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataProvenanceBar,
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/ui';

const PRESET_CITIES = [
  { name: 'Kolkata', region: 'West Bengal, India', lat: 22.5726, lon: 88.3639, timezone: 'Asia/Kolkata' },
  { name: 'New Delhi', region: 'India (Smog Belt)', lat: 28.6139, lon: 77.209, timezone: 'Asia/Kolkata' },
  { name: 'London', region: 'United Kingdom', lat: 51.5074, lon: -0.1278, timezone: 'Europe/London' },
  { name: 'Paris', region: 'France', lat: 48.8566, lon: 2.3522, timezone: 'Europe/Paris' },
  { name: 'New York', region: 'United States', lat: 40.7128, lon: -74.006, timezone: 'America/New_York' },
];

function isIndianCoordinates(lat: number, lon: number): boolean {
  return lat >= 6.5 && lat <= 37.5 && lon >= 68.0 && lon <= 97.5;
}

function buildInitialCommitments(household: HouseholdProfile): FixedCommitment[] {
  const list: FixedCommitment[] = [];
  if (household.workWindow) {
    list.push({
      id: 'work-default',
      title: 'Work / Core Hours',
      start: household.workWindow.start,
      end: household.workWindow.end,
      category: 'work',
    });
  } else {
    list.push({
      id: 'work-default',
      title: 'Work / Study Block',
      start: '09:00',
      end: '17:00',
      category: 'work',
    });
  }
  if (household.schoolWindow) {
    list.push({
      id: 'school-default',
      title: 'School Commute & Hours',
      start: household.schoolWindow.start,
      end: household.schoolWindow.end,
      category: 'school',
    });
  }
  return list;
}

const INITIAL_ACTIVITIES: FlexibleActivity[] = [
  {
    id: 'act-walk',
    title: 'Outdoor Walk / Errands',
    durationMinutes: 45,
    intensity: 'light',
    preferredStart: '07:00',
    preferredEnd: '10:00',
  },
  {
    id: 'act-exercise',
    title: 'Outdoor Exercise / Run',
    durationMinutes: 60,
    intensity: 'vigorous',
    preferredStart: '17:00',
    preferredEnd: '20:00',
  },
];

export function SmartDayPage() {
  const { location, setLocation, household } = useAppState();
  const isIndia = location ? isIndianCoordinates(location.latitude, location.longitude) : false;

  const [commitments, setCommitments] = useState<FixedCommitment[]>(() =>
    buildInitialCommitments(household)
  );
  const [activities, setActivities] = useState<FlexibleActivity[]>(INITIAL_ACTIVITIES);

  // Add commitment form state
  const [newCommitmentTitle, setNewCommitmentTitle] = useState('');
  const [newCommitmentStart, setNewCommitmentStart] = useState('13:00');
  const [newCommitmentEnd, setNewCommitmentEnd] = useState('14:00');
  const [newCommitmentCat, setNewCommitmentCat] = useState<FixedCommitment['category']>('family');

  // Add activity form state
  const [newActivityTitle, setNewActivityTitle] = useState('');
  const [newActivityDuration, setNewActivityDuration] = useState(60);
  const [newActivityIntensity, setNewActivityIntensity] =
    useState<FlexibleActivity['intensity']>('moderate');
  const [newActivityPrefStart, setNewActivityPrefStart] = useState('');
  const [newActivityPrefEnd, setNewActivityPrefEnd] = useState('');

  // Queries (distinct 3-day keys matching AirQualityPage)
  const {
    data: aqiData,
    isLoading: isAqiLoading,
    isError: isAqiError,
    error: aqiError,
    refetch: refetchAqi,
    isFetching: isAqiFetching,
  } = useQuery({
    queryKey: location
      ? queryKeys.airQuality(location.latitude, location.longitude, location.timezone, 3)
      : ['air-quality', 'none'],
    queryFn: ({ signal }) =>
      location
        ? fetchAirQuality(
            {
              latitude: location.latitude,
              longitude: location.longitude,
              timezone: location.timezone,
              forecastDays: 3,
            },
            signal
          )
        : Promise.reject(new Error('No location selected')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  const {
    data: weatherData,
    refetch: refetchWeather,
    isFetching: isWeatherFetching,
  } = useQuery({
    queryKey: location
      ? queryKeys.weather(location.latitude, location.longitude, location.timezone, 3)
      : ['weather', 'none'],
    queryFn: ({ signal }) =>
      location
        ? fetchWeather(
            {
              latitude: location.latitude,
              longitude: location.longitude,
              timezone: location.timezone,
              forecastDays: 3,
            },
            signal
          )
        : Promise.reject(new Error('No location selected')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  const { data: cpcbData } = useQuery({
    queryKey: location
      ? queryKeys.cpcbStations(location.name, location.latitude, location.longitude)
      : ['cpcb-stations', 'none'],
    queryFn: ({ signal }) =>
      location
        ? fetchCpcbStations(
            {
              city: location.name,
              latitude: location.latitude,
              longitude: location.longitude,
              radiusKm: 70,
            },
            signal
          )
        : Promise.reject(new Error('No location')),
    enabled: Boolean(location && isIndia),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  // Deterministic SmartDay schedule computation
  const plan = useMemo(() => {
    if (!location || !aqiData) return null;
    return optimizeSmartDay({
      timezone: location.timezone,
      aqiScale: household.preferredAqiScale,
      hourlyAirQuality: aqiData.hourly,
      hourlyWeather: weatherData?.hourly ?? [],
      household,
      fixedCommitments: commitments,
      activities,
    });
  }, [location, aqiData, weatherData, household, commitments, activities]);

  const handleSelectPreset = (preset: (typeof PRESET_CITIES)[number]) => {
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

  const handleAddCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommitmentTitle.trim() || newCommitmentEnd <= newCommitmentStart) return;
    setCommitments((prev) => [
      ...prev,
      {
        id: `c-${Date.now()}`,
        title: newCommitmentTitle.trim(),
        start: newCommitmentStart,
        end: newCommitmentEnd,
        category: newCommitmentCat,
      },
    ]);
    setNewCommitmentTitle('');
  };

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActivityTitle.trim()) return;
    setActivities((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        title: newActivityTitle.trim(),
        durationMinutes: newActivityDuration,
        intensity: newActivityIntensity,
        preferredStart: newActivityPrefStart || undefined,
        preferredEnd: newActivityPrefEnd || undefined,
      },
    ]);
    setNewActivityTitle('');
    setNewActivityPrefStart('');
    setNewActivityPrefEnd('');
  };

  if (!location) {
    return (
      <div className="space-y-6 max-w-4xl">
        <EmptyState
          title="Select a Location for SmartDay Scheduling"
          description="SmartDay evaluates live Copernicus CAMS hourly air-quality and numerical weather forecasts to rank relatively cleaner windows around your fixed commitments."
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
              <Link
                to="/settings"
                className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                <Settings className="h-4 w-4" />
                <span>Search any city in Settings →</span>
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  if (isAqiLoading) {
    return (
      <LoadingState
        label={`Fetching hourly Copernicus CAMS air quality and weather dispersion data for ${location.name}…`}
        rows={4}
      />
    );
  }

  if (isAqiError || !aqiData || !plan) {
    return (
      <ErrorState
        title="Unable to Load Forecast for SmartDay"
        message={
          aqiError instanceof Error
            ? aqiError.message
            : 'Forecast pipeline could not be reached. SmartDay never fabricates schedules without live data.'
        }
        onRetry={() => {
          refetchAqi();
          refetchWeather();
        }}
      />
    );
  }

  const nearestCpcb = cpcbData?.stations?.[0];
  const displayScale = household.preferredAqiScale === 'european_aqi' ? 'european_aqi' : 'us_aqi';
  const avgClassification = classifyAqi(plan.summary.avgAqi, displayScale);

  return (
    <div className="space-y-6">
      {/* H. Data Source & Freshness Indicators */}
      <DataProvenanceBar provenance={aqiData.provenance} />

      {isIndia && nearestCpcb && (
        <div className="rounded-xl border border-teal-500/30 bg-teal-500/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>
              <strong>Nearest Official CPCB Ground Station:</strong> {nearestCpcb.stationName} (
              {nearestCpcb.distanceKm ?? '—'} km) &bull; Updated {nearestCpcb.lastUpdate}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge tone={nearestCpcb.freshness === 'fresh' ? 'emerald' : nearestCpcb.freshness === 'aging' ? 'amber' : 'rose'}>
              CPCB: {nearestCpcb.freshness}
            </Badge>
            <Badge tone="slate">Hourly schedule uses CAMS forecast</Badge>
          </div>
        </div>
      )}

      {/* Top Location & Refresh Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--surface-primary)] border border-[var(--border-subtle)] p-4 rounded-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          <CalendarClock className="h-5 w-5 text-emerald-500 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                SmartDay Deterministic Schedule &mdash; {location.name}
              </h2>
              {plan.summary.targetDate && (
                <Badge tone="teal">{plan.summary.targetDate}</Badge>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Timezone: {location.timezone} &bull; {plan.summary.aqiMetricNote}
            </p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            refetchAqi();
            refetchWeather();
          }}
          disabled={isAqiFetching || isWeatherFetching}
          leftIcon={
            <RefreshCw
              className={`h-3.5 w-3.5 ${isAqiFetching || isWeatherFetching ? 'animate-spin' : ''}`}
            />
          }
        >
          Refresh Forecast
        </Button>
      </div>

      {/* A. Daily Environmental Summary & C. Weather Context */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5 pb-4">
            <span className="text-xs text-slate-500 uppercase tracking-wider block">
              Daily Forecast AQI Range
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {plan.summary.minAqi !== null && plan.summary.maxAqi !== null
                  ? `${plan.summary.minAqi} – ${plan.summary.maxAqi}`
                  : '—'}
              </span>
              {plan.summary.avgAqi !== null && (
                <AqiBadge severity={avgClassification.tone}>{avgClassification.category}</AqiBadge>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Daily average: {plan.summary.avgAqi ?? 'Unavailable'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <span className="text-xs text-slate-500 uppercase tracking-wider block">
              Wind Dispersion Context
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {plan.summary.avgWindKmh !== null ? `${plan.summary.avgWindKmh} km/h` : '—'}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              {plan.summary.avgWindKmh === null
                ? 'Weather wind forecast unavailable'
                : plan.summary.avgWindKmh < 6
                  ? 'Low wind — surface pollutant stagnation likely'
                  : plan.summary.avgWindKmh >= 12
                    ? 'Moderate-to-brisk dispersion expected'
                    : 'Light-to-moderate surface ventilation'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <span className="text-xs text-slate-500 uppercase tracking-wider block">
              Temperature Window
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {plan.summary.minTempC !== null && plan.summary.maxTempC !== null
                  ? `${plan.summary.minTempC}° – ${plan.summary.maxTempC}°C`
                  : '—'}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              {plan.summary.weatherCoverageCount > 0
                ? `${plan.summary.weatherCoverageCount} hourly weather points matched`
                : 'Hourly weather points unavailable'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <span className="text-xs text-slate-500 uppercase tracking-wider block">
              Forecast Coverage &amp; Free Time
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {plan.summary.availableForecastHours} hrs
              </span>
              {plan.summary.missingForecastHours > 0 && (
                <Badge tone="amber">{plan.summary.missingForecastHours} missing</Badge>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              {plan.freeIntervals.length} conflict-free daytime gap(s)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* B. Hourly AQI Timeline */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-500" />
                <span>Hourly Air-Quality &amp; Suitability Timeline</span>
              </CardTitle>
              <CardDescription>
                Blocked commitment hours are marked with a lock badge. SmartDay only recommends conflict-free windows with verified forecast points.
              </CardDescription>
            </div>
            <Badge tone="slate">Deterministic Engine · No LLM</Badge>
          </div>
        </CardHeader>
        <CardContent>
          {plan.hourlyTimeline.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No hourly forecast points available for today.
            </p>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[680px] flex items-end gap-1.5 h-40 pt-6 border-b border-[var(--border-subtle)]">
                {plan.hourlyTimeline.map((pt) => {
                  const isBlocked = plan.blockedIntervals.some(
                    (b) => pt.minuteOfDay >= b.startMin && pt.minuteOfDay < b.endMin
                  );
                  const maxScale = displayScale === 'european_aqi' ? 120 : 300;
                  const heightPct =
                    pt.primaryAqi !== null
                      ? Math.min(100, Math.max(12, (pt.primaryAqi / maxScale) * 100))
                      : 10;
                  const cls = classifyAqi(pt.primaryAqi, displayScale);
                  const barColor = !pt.dataAvailable
                    ? 'bg-slate-300 dark:bg-slate-700'
                    : cls.tone === 'good'
                      ? 'bg-emerald-500'
                      : cls.tone === 'moderate'
                        ? 'bg-amber-500'
                        : cls.tone === 'sensitive'
                          ? 'bg-orange-500'
                          : cls.tone === 'unhealthy'
                            ? 'bg-rose-500'
                            : 'bg-purple-600';

                  return (
                    <div
                      key={pt.time}
                      className="flex-1 flex flex-col items-center group relative h-full justify-end"
                    >
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-2 bg-slate-900 text-white text-[10px] py-1 px-2 rounded shadow-md pointer-events-none whitespace-nowrap z-20">
                        {pt.label}: {pt.primaryAqi !== null ? `AQI ${pt.primaryAqi}` : 'No AQI'}
                        {pt.windSpeedKmh !== null ? ` · ${pt.windSpeedKmh} km/h` : ''}
                        {isBlocked ? ' · Blocked' : ''}
                      </div>
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-[18px] rounded-t ${barColor} ${
                          isBlocked ? 'opacity-35 ring-1 ring-slate-400' : 'opacity-90'
                        } group-hover:opacity-100 transition-all`}
                      />
                      <span className="mt-1.5 text-[9px] text-slate-500 font-mono">
                        {pt.minuteOfDay % 180 === 0 ? pt.label.slice(0, 2) : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main 2-Column Workspace: E/F/G Recommendations + D. Commitments & Activities */}
      <div className="grid gap-6 lg:grid-cols-3 items-start">
        {/* Left/Main (2 cols): E. Recommended Windows, F. Alternatives, G. Explanations */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              <span>Recommended Outdoor Windows &amp; Alternatives</span>
            </h3>
            <span className="text-xs text-slate-500">
              {activities.length} scheduled activit{activities.length === 1 ? 'y' : 'ies'}
            </span>
          </div>

          {plan.recommendations.map((rec) => {
            const best = rec.recommendedWindow;
            return (
              <Card key={rec.activityId} accentTop>
                <CardHeader className="border-b border-[var(--border-subtle)] pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{rec.activityTitle}</CardTitle>
                      <CardDescription>Duration: {rec.durationMinutes} minutes</CardDescription>
                    </div>
                    <Badge
                      tone={
                        rec.status === 'recommended'
                          ? 'emerald'
                          : rec.status === 'elevated_aqi_caution'
                            ? 'amber'
                            : 'rose'
                      }
                    >
                      {rec.status === 'recommended'
                        ? 'Relatively Cleaner Window'
                        : rec.status === 'elevated_aqi_caution'
                          ? 'Elevated AQI — Caution'
                          : rec.status === 'no_available_windows'
                            ? 'No Free Window'
                            : 'Insufficient Forecast'}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-4">
                  {best ? (
                    <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                          <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                            {best.start} – {best.end}
                          </span>
                          {best.withinPreferredRange && (
                            <Badge tone="teal">Matches Preference</Badge>
                          )}
                        </div>
                        <Badge tone="emerald">Suitability: {best.suitabilityScore}/100</Badge>
                      </div>

                      <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-400">
                        <span>Avg AQI: <strong>{best.avgAqi ?? '—'}</strong></span>
                        <span>Peak AQI: <strong>{best.maxAqi ?? '—'}</strong></span>
                        <span>PM2.5: <strong>{best.avgPm25 !== null ? `${best.avgPm25} µg/m³` : '—'}</strong></span>
                        <span>Wind: <strong>{best.avgWindKmh !== null ? `${best.avgWindKmh} km/h` : '—'}</strong></span>
                        <span>Temp: <strong>{best.avgTempC !== null ? `${best.avgTempC}°C` : '—'}</strong></span>
                      </div>

                      {best.cautionNote && (
                        <div className="mt-2 rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>{best.cautionNote}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 text-xs text-rose-700 dark:text-rose-300">
                      No conflict-free window with valid forecast data was found for this activity.
                    </div>
                  )}

                  {/* G. Explanation of Recommendation */}
                  <div className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2 leading-relaxed">
                    <Info className="h-4 w-4 text-teal-500 shrink-0 mt-0.5" />
                    <p>{rec.explanation}</p>
                  </div>

                  {/* F. Alternative Time Suggestions */}
                  {rec.alternatives.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                        Alternative Windows
                      </span>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {rec.alternatives.map((alt) => (
                          <div
                            key={`${alt.start}-${alt.end}`}
                            className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-slate-50/60 dark:bg-slate-900/30 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-slate-100">
                              <span>{alt.start}–{alt.end}</span>
                              <span className="text-teal-600 dark:text-teal-400">{alt.suitabilityScore}/100</span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Avg AQI: {alt.avgAqi ?? '—'} &bull; Wind: {alt.avgWindKmh !== null ? `${alt.avgWindKmh} km/h` : '—'}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}

          {/* Honesty / Transparency Footer Note */}
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <Wind className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
            <p>
              <strong>Transparency Notice:</strong> SmartDay identifies relatively cleaner windows from forecasted AQI and wind dispersion — it never labels any outdoor window as pollution-free or medically risk-free.
            </p>
          </div>
        </div>

        {/* Right (1 col): D. Fixed Commitments Timeline & Flexible Activities */}
        <div className="space-y-4">
          {/* Fixed Commitments Card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Lock className="h-4 w-4 text-slate-500" />
                <span>Fixed Commitments</span>
              </CardTitle>
              <CardDescription>
                Protected blocks that SmartDay will never schedule over.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                {commitments.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--border-subtle)] bg-slate-50/50 dark:bg-slate-900/30 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {c.title}
                      </p>
                      <p className="text-slate-500 font-mono">
                        {c.start} – {c.end} ({c.category})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCommitments((prev) => prev.filter((item) => item.id !== c.id))}
                      aria-label={`Remove ${c.title}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddCommitment} className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <input
                  type="text"
                  value={newCommitmentTitle}
                  onChange={(e) => setNewCommitmentTitle(e.target.value)}
                  placeholder="Add fixed commitment..."
                  aria-label="Commitment title"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    value={newCommitmentStart}
                    onChange={(e) => setNewCommitmentStart(e.target.value)}
                    aria-label="Commitment start time"
                    className="px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                  />
                  <input
                    type="time"
                    value={newCommitmentEnd}
                    onChange={(e) => setNewCommitmentEnd(e.target.value)}
                    aria-label="Commitment end time"
                    className="px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                  />
                </div>
                <div className="flex gap-2">
                  <select
                    value={newCommitmentCat}
                    onChange={(e) =>
                      setNewCommitmentCat(e.target.value as FixedCommitment['category'])
                    }
                    aria-label="Commitment category"
                    className="flex-1 px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                  >
                    <option value="work">Work</option>
                    <option value="school">School</option>
                    <option value="family">Family</option>
                    <option value="other">Other</option>
                  </select>
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={!newCommitmentTitle.trim() || newCommitmentEnd <= newCommitmentStart}
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Add
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Flexible Activities Card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4 text-emerald-500" />
                <span>Flexible Outdoor Activities</span>
              </CardTitle>
              <CardDescription>
                Configure activities, durations, and optional preferred windows.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                {activities.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--border-subtle)] bg-slate-50/50 dark:bg-slate-900/30 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {a.title}
                      </p>
                      <p className="text-slate-500">
                        {a.durationMinutes} min &bull; {a.intensity}
                        {a.preferredStart && a.preferredEnd
                          ? ` • Pref: ${a.preferredStart}–${a.preferredEnd}`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivities((prev) => prev.filter((item) => item.id !== a.id))}
                      aria-label={`Remove ${a.title}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddActivity} className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <input
                  type="text"
                  value={newActivityTitle}
                  onChange={(e) => setNewActivityTitle(e.target.value)}
                  placeholder="Add outdoor activity..."
                  aria-label="Activity title"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newActivityDuration}
                    onChange={(e) => setNewActivityDuration(Number(e.target.value))}
                    aria-label="Activity duration"
                    className="px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                  >
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                    <option value={90}>90 min</option>
                    <option value={120}>120 min</option>
                  </select>
                  <select
                    value={newActivityIntensity}
                    onChange={(e) =>
                      setNewActivityIntensity(e.target.value as FlexibleActivity['intensity'])
                    }
                    aria-label="Activity intensity"
                    className="px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                  >
                    <option value="light">Light</option>
                    <option value="moderate">Moderate</option>
                    <option value="vigorous">Vigorous</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    value={newActivityPrefStart}
                    onChange={(e) => setNewActivityPrefStart(e.target.value)}
                    aria-label="Preferred start time"
                    className="px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                  />
                  <input
                    type="time"
                    value={newActivityPrefEnd}
                    onChange={(e) => setNewActivityPrefEnd(e.target.value)}
                    aria-label="Preferred end time"
                    className="px-2 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  className="w-full"
                  disabled={!newActivityTitle.trim()}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add Outdoor Activity
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
