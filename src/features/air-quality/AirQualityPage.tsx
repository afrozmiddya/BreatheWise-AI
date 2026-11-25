import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Compass,
  Gauge,
  Info,
  Layers,
  MapPin,
  RefreshCw,
  Settings,
  Thermometer,
  Wind,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAppState } from '@/app/providers/AppContext';
import { classifyAqi, getAqiScaleShortLabel } from '@/calculations/aqi-scales';
import { fetchAirQuality } from '@/services/air-quality/air-quality.service';
import { fetchWeather } from '@/services/weather/weather.service';
import { queryKeys } from '@/services/queryKeys';
import type { AqiScale, SelectedLocation } from '@/types';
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
} from '@/components/ui';

const PRESET_CITIES: Array<{ name: string; region: string; lat: number; lon: number; timezone: string }> = [
  { name: 'New Delhi', region: 'India (Smog Belt)', lat: 28.6139, lon: 77.209, timezone: 'Asia/Kolkata' },
  { name: 'London', region: 'United Kingdom', lat: 51.5074, lon: -0.1278, timezone: 'Europe/London' },
  { name: 'Paris', region: 'France', lat: 48.8566, lon: 2.3522, timezone: 'Europe/Paris' },
  { name: 'New York', region: 'United States', lat: 40.7128, lon: -74.006, timezone: 'America/New_York' },
];

export function AirQualityPage() {
  const { location, setLocation, household, setAqiScale } = useAppState();
  const [activeScaleTab, setActiveScaleTab] = useState<AqiScale>(household.preferredAqiScale);

  // Keep active scale tab synced if user changes preference
  const effectiveScale = activeScaleTab || household.preferredAqiScale;

  const {
    data: aqiData,
    isLoading: isAqiLoading,
    isError: isAqiError,
    error: aqiError,
    refetch: refetchAqi,
    isFetching: isAqiFetching,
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
  } = useQuery({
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
              forecastDays: 3,
            },
            signal
          )
        : Promise.reject(new Error('No location selected')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  const handleRefresh = () => {
    refetchAqi();
    refetchWeather();
  };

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

  // If no location configured
  if (!location) {
    return (
      <div className="space-y-6 max-w-4xl">
        <EmptyState
          title="Location Required for Live Air Quality"
          description="BreatheWise AI displays genuine Copernicus CAMS atmospheric model estimates and numerical weather forecasts tailored to your coordinates. Select a city below or search in Settings."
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
                  className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  <Settings className="h-4 w-4" />
                  <span>Search any city in Settings &rarr;</span>
                </Link>
              </div>
            </div>
          }
        />
      </div>
    );
  }

  // Loading state
  if (isAqiLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-48 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  // Error state
  if (isAqiError || !aqiData) {
    return (
      <div className="space-y-6">
        <Card accentTop className="border-rose-500/40">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 text-rose-500" />
              <div>
                <CardTitle>Unable to Fetch Air Quality Data</CardTitle>
                <CardDescription>
                  {aqiError instanceof Error ? aqiError.message : 'An error occurred while connecting to the environmental API.'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              This may be due to an upstream rate limit, temporary network interruption, or invalid coordinate query.
              BreatheWise AI never falls back to synthetic or fabricated readings.
            </p>
            <div className="flex gap-3">
              <Button variant="primary" onClick={handleRefresh}>
                Try Again
              </Button>
              <Link to="/settings">
                <Button variant="secondary">Change Location</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Determine active AQI value and classification
  let activeAqiValue: number | null = null;
  let isCpcbStationReading = false;

  if (effectiveScale === 'us_aqi') {
    activeAqiValue = aqiData.usAqi;
  } else if (effectiveScale === 'european_aqi') {
    activeAqiValue = aqiData.europeanAqi;
  } else if (effectiveScale === 'indian_cpcb') {
    if (aqiData.cpcbStation?.cpcbAqi) {
      activeAqiValue = aqiData.cpcbStation.cpcbAqi;
      isCpcbStationReading = true;
    } else {
      activeAqiValue = aqiData.indianCpcbAqi ?? null;
    }
  }

  const classification = classifyAqi(activeAqiValue, effectiveScale);

  // WHO Reference Guidelines for comparison
  const WHO_GUIDELINES: Record<string, { guideline: string; label: string }> = {
    pm2_5: { guideline: '15 µg/m³ (24h avg)', label: 'WHO Benchmark' },
    pm10: { guideline: '45 µg/m³ (24h avg)', label: 'WHO Benchmark' },
    nitrogen_dioxide: { guideline: '25 µg/m³ (24h avg)', label: 'WHO Benchmark' },
    ozone: { guideline: '100 µg/m³ (8h avg)', label: 'WHO Benchmark' },
    sulphur_dioxide: { guideline: '40 µg/m³ (24h avg)', label: 'WHO Benchmark' },
    carbon_monoxide: { guideline: '4 mg/m³ (24h avg)', label: 'WHO Benchmark' },
  };

  return (
    <div className="space-y-6">
      {/* 1. Data Provenance Bar */}
      <DataProvenanceBar provenance={aqiData.provenance} />

      {/* 2. Top Location & Refresh Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--surface-primary)] border border-[var(--border-subtle)] p-4 rounded-xl">
        <div className="flex items-center gap-2.5">
          <MapPin className="h-5 w-5 text-emerald-500 shrink-0" aria-hidden="true" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-base text-slate-900 dark:text-slate-100">
                {location.name}
              </span>
              {location.regionLabel && (
                <span className="text-xs text-slate-500">({location.regionLabel})</span>
              )}
            </div>
            <p className="text-xs font-mono text-slate-500">
              {location.latitude}° N, {location.longitude}° E &bull; Grid: ~{aqiData.modelResolutionKm ?? 45} km &bull; {aqiData.temporalResolution === 'three_hourly' ? '3-Hourly Model Steps' : 'Hourly Steps'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/settings">
            <Button variant="ghost" size="sm" leftIcon={<Compass className="h-3.5 w-3.5" />}>
              Change
            </Button>
          </Link>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRefresh}
            disabled={isAqiFetching}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${isAqiFetching ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* 3. Hero AQI Banner */}
      <Card accentTop className="overflow-hidden">
        <CardHeader className="border-b border-[var(--border-subtle)] bg-slate-50/50 dark:bg-slate-900/30">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Gauge className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                <CardTitle className="text-lg">Air Quality Index Status</CardTitle>
                <Badge tone={isCpcbStationReading ? 'emerald' : 'amber'}>
                  {isCpcbStationReading ? 'Ground Station Telemetry' : 'CAMS Model Estimate'}
                </Badge>
              </div>
              <CardDescription>
                {classification.scaleLabel} &bull; Model time: {aqiData.currentTime ? new Date(aqiData.currentTime).toLocaleString() : 'Recent'}
              </CardDescription>
            </div>

            {/* Quick Scale Selector Tabs */}
            <div className="flex rounded-xl p-1 bg-slate-200/70 dark:bg-slate-800 border border-[var(--border-subtle)] text-xs">
              <button
                type="button"
                onClick={() => {
                  setActiveScaleTab('us_aqi');
                  setAqiScale('us_aqi');
                }}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  effectiveScale === 'us_aqi'
                    ? 'bg-[var(--surface-primary)] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                US EPA
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveScaleTab('european_aqi');
                  setAqiScale('european_aqi');
                }}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  effectiveScale === 'european_aqi'
                    ? 'bg-[var(--surface-primary)] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                European EEA
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveScaleTab('indian_cpcb');
                  setAqiScale('indian_cpcb');
                }}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  effectiveScale === 'indian_cpcb'
                    ? 'bg-[var(--surface-primary)] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Indian CPCB
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          <div className="grid gap-6 md:grid-cols-3 items-center">
            {/* Left: Big AQI Value */}
            <div className="text-center md:text-left md:border-r border-[var(--border-subtle)] md:pr-6">
              <div className="text-5xl font-black tracking-tight text-slate-900 dark:text-slate-100">
                {activeAqiValue !== null ? activeAqiValue : '—'}
              </div>
              <div className="mt-2 flex items-center justify-center md:justify-start gap-2">
                <AqiBadge severity={classification.tone}>
                  {classification.category}
                </AqiBadge>
                <span className="text-xs text-slate-500 font-mono">
                  {getAqiScaleShortLabel(effectiveScale)}
                </span>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                {effectiveScale === 'indian_cpcb' && activeAqiValue === null
                  ? 'Official Indian CPCB station data requires verified station telemetry via data.gov.in. Switch to US EPA or European EEA scale above for continuous CAMS model estimates.'
                  : `Calculated strictly according to ${classification.scaleLabel} breakpoints.`}
              </p>
            </div>

            {/* Right: Health Guidance & Action */}
            <div className="md:col-span-2 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Info className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                <span>Health Guidance &amp; Recommended Precautions</span>
              </h4>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {classification.guidance}
              </p>
              <div className="pt-2 flex flex-wrap gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/60 border border-[var(--border-subtle)] text-slate-600 dark:text-slate-300">
                  <span className="font-semibold block text-slate-900 dark:text-slate-100 mb-0.5">
                    Outdoor Routine
                  </span>
                  {activeAqiValue === null
                    ? 'Awaiting verified station readings; switch to US or EU scale above for model-based routine advice.'
                    : activeAqiValue > 150
                      ? 'Shift intense cardiovascular workouts indoors; avoid morning rush hour.'
                      : 'Normal outdoor activities acceptable; keep monitoring changes.'}
                </div>
                <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/60 border border-[var(--border-subtle)] text-slate-600 dark:text-slate-300">
                  <span className="font-semibold block text-slate-900 dark:text-slate-100 mb-0.5">
                    Indoor Ventilation
                  </span>
                  {activeAqiValue === null
                    ? 'Inspect individual pollutant concentrations below or switch to model estimate.'
                    : activeAqiValue > 150
                      ? 'Keep windows closed; run HEPA air filtration if available.'
                      : 'Ventilate during midday when atmospheric boundary layer is highest.'}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 4. Pollutants Grid */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Layers className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            <span>Pollutant Breakdown (Current Model Reading)</span>
          </h3>
          <span className="text-xs text-slate-500">
            Source: Copernicus CAMS Model Grid (~{aqiData.modelResolutionKm ?? 45} km)
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {aqiData.pollutants.map((item) => {
            const who = WHO_GUIDELINES[item.key];
            const isAvailable = item.status === 'available' && item.value !== null;

            return (
              <Card key={item.key} className="relative overflow-hidden">
                <CardContent className="pt-5 pb-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wider block">
                        {item.label}
                      </span>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                          {isAvailable ? item.value : '—'}
                        </span>
                        <span className="text-xs font-mono text-slate-500">{item.unit}</span>
                      </div>
                    </div>
                    <Badge tone={isAvailable ? 'emerald' : 'slate'} className="text-[10px]">
                      {isAvailable ? 'Available' : 'Unavailable'}
                    </Badge>
                  </div>

                  {who && (
                    <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-slate-500">
                      <span>{who.label}:</span>
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                        {who.guideline}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* 5. Forecast Timeline */}
      {aqiData.hourly && aqiData.hourly.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle>Forecast Timeline (Next 48 Hours)</CardTitle>
                <CardDescription>
                  {aqiData.temporalResolution === 'three_hourly'
                    ? '3-hourly model intervals. Timestamps preserved without artificial interpolation.'
                    : 'Hourly numerical atmospheric forecast.'}
                </CardDescription>
              </div>
              <Badge tone="teal">
                {aqiData.temporalResolution === 'three_hourly' ? '3-Hourly Intervals' : 'Hourly Intervals'}
              </Badge>
            </div>
          </CardHeader>

          <CardContent>
            {/* Visual Bar/Curve Timeline representation */}
            <div className="space-y-4">
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[650px] flex items-end gap-1.5 h-36 pt-4 border-b border-[var(--border-subtle)]">
                  {aqiData.hourly.slice(0, 24).map((pt, idx) => {
                    const val = effectiveScale === 'european_aqi' ? pt.europeanAqi : pt.usAqi;
                    const maxVal = effectiveScale === 'european_aqi' ? 120 : 350;
                    const heightPct = val ? Math.min(100, Math.max(10, (val / maxVal) * 100)) : 10;
                    const cls = classifyAqi(val, effectiveScale);

                    const barColor =
                      cls.tone === 'good'
                        ? 'bg-emerald-500'
                        : cls.tone === 'moderate'
                          ? 'bg-amber-500'
                          : cls.tone === 'sensitive'
                            ? 'bg-orange-500'
                            : cls.tone === 'unhealthy'
                              ? 'bg-rose-500'
                              : cls.tone === 'very_unhealthy'
                                ? 'bg-purple-600'
                                : 'bg-red-950';

                    const timeLabel = new Date(pt.time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    });

                    return (
                      <div
                        key={idx}
                        className="flex-1 flex flex-col items-center group relative h-full justify-end"
                      >
                        {/* Hover Tooltip */}
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-10 bg-slate-900 text-white text-[10px] py-1 px-2 rounded shadow-md pointer-events-none whitespace-nowrap z-20">
                          {timeLabel}: {val !== null ? `${val} (${cls.category})` : 'No data'}
                        </div>

                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-[20px] rounded-t ${barColor} opacity-85 group-hover:opacity-100 transition-all`}
                        />
                        <span className="mt-2 text-[9px] text-slate-500 font-mono truncate w-full text-center">
                          {idx % 3 === 0 ? timeLabel : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2">
                <span>Hover over bars to inspect time windows and AQI category.</span>
                <Link
                  to="/smartday"
                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Optimize daily schedule with SmartDay &rarr;
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 6. Winter Smog & Weather Context */}
      {weatherData && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <Thermometer className="h-5 w-5 text-teal-500" aria-hidden="true" />
              <div>
                <CardTitle>Winter Smog &amp; Atmospheric Dispersion Context</CardTitle>
                <CardDescription>
                  Numerical weather prediction parameters that influence surface pollutant trapping and stagnation.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-[var(--border-subtle)]">
                <span className="text-xs text-slate-500 block">Temperature</span>
                <span className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {weatherData.current.temperatureC !== null
                    ? `${weatherData.current.temperatureC}°C`
                    : '—'}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  Apparent: {weatherData.current.apparentTemperatureC ?? '—'}°C
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-[var(--border-subtle)]">
                <span className="text-xs text-slate-500 block">Relative Humidity</span>
                <span className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {weatherData.current.relativeHumidityPct !== null
                    ? `${weatherData.current.relativeHumidityPct}%`
                    : '—'}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  {weatherData.current.relativeHumidityPct && weatherData.current.relativeHumidityPct > 70
                    ? 'High (promotes haze & hygroscopic growth)'
                    : 'Moderate'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-[var(--border-subtle)]">
                <span className="text-xs text-slate-500 block">Surface Wind</span>
                <span className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {weatherData.current.windSpeedKmh !== null
                    ? `${weatherData.current.windSpeedKmh} km/h`
                    : '—'}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  {weatherData.current.windSpeedKmh && weatherData.current.windSpeedKmh < 6
                    ? 'Stagnant (traps ground particulates)'
                    : 'Ventilating'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-[var(--border-subtle)]">
                <span className="text-xs text-slate-500 block">Surface Pressure</span>
                <span className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {weatherData.current.surfacePressureHpa !== null
                    ? `${Math.round(weatherData.current.surfacePressureHpa)} hPa`
                    : '—'}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  Atmospheric barometric weight
                </span>
              </div>
            </div>

            {/* Scientific Caveat Note */}
            <div className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/20 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
              <Wind className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                <strong>Meteorological Transparency:</strong> Calm surface winds (&lt;6 km/h) combined with high relative humidity (&gt;70%) create conditions favorable for severe smog stagnation. However, surface observations alone cannot definitively verify a thermal inversion cap without vertical atmospheric soundings (radiosondes).
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
