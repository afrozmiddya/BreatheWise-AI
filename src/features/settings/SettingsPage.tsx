import { useState } from 'react';
import {
  Compass,
  Crosshair,
  Database,
  Loader2,
  MapPin,
  Moon,
  Scale,
  Search,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAppState } from '@/app/providers/AppContext';
import { DATA_ATTRIBUTION } from '@/lib/constants';
import { searchLocations } from '@/services/geocoding/geocoding.service';
import { queryKeys } from '@/services/queryKeys';
import type { LocationResult, SelectedLocation } from '@/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui';

export function SettingsPage() {
  const {
    theme,
    setTheme,
    location,
    setLocation,
    household,
    updateHousehold,
    setAqiScale,
    consent,
    setPersistenceConsent,
    clearLocalData,
  } = useAppState();

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [geoError, setGeoError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  // Trigger search on submit or debounce
  const {
    data: searchResults,
    isLoading: isSearching,
    isError: isSearchError,
    error: searchError,
  } = useQuery({
    queryKey: queryKeys.geocode(debouncedQuery),
    queryFn: ({ signal }) => searchLocations({ query: debouncedQuery, count: 6 }, signal),
    enabled: debouncedQuery.trim().length >= 2,
    staleTime: 5 * 60 * 1000,
  });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length >= 2) {
      setDebouncedQuery(searchQuery.trim());
    }
  };

  const handleSelectLocation = (item: LocationResult) => {
    const regionParts = [item.admin1, item.country].filter(Boolean);
    const selected: SelectedLocation = {
      name: item.name,
      regionLabel: regionParts.join(', '),
      latitude: Number(item.latitude.toFixed(4)),
      longitude: Number(item.longitude.toFixed(4)),
      timezone: item.timezone || 'auto',
      source: 'search',
      selectedAt: new Date().toISOString(),
    };
    setLocation(selected);
    setSearchQuery('');
    setDebouncedQuery('');
    setGeoError(null);
  };

  const handleBrowserGeolocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        const selected: SelectedLocation = {
          name: `Device Location (${lat}, ${lon})`,
          regionLabel: 'GPS Coordinates',
          latitude: lat,
          longitude: lon,
          timezone: 'auto',
          source: 'geolocation',
          selectedAt: new Date().toISOString(),
        };
        setLocation(selected);
      },
      (err) => {
        setIsLocating(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setGeoError('Location permission was denied. You can still search for your city above.');
            break;
          case err.POSITION_UNAVAILABLE:
            setGeoError('Location information is currently unavailable from your device.');
            break;
          case err.TIMEOUT:
            setGeoError('Location request timed out. Please try searching for your city instead.');
            break;
          default:
            setGeoError('An unknown error occurred while retrieving your location.');
        }
      },
      { timeout: 10000, maximumAge: 60000 }
    );
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* 1. Location Onboarding & Search */}
      <Card accentTop>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <Compass className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <div>
              <CardTitle>Location &amp; Environmental Area</CardTitle>
              <CardDescription>
                Search your city or provide device coordinates. All air quality, weather, and
                SmartDay calculations depend on your location.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Current Location Badge / Status */}
          {location ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-emerald-500 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-base text-slate-900 dark:text-slate-100">
                      {location.name}
                    </span>
                    <Badge tone="emerald">Active</Badge>
                    <Badge tone="slate" className="text-xs">
                      {location.source === 'geolocation' ? 'GPS' : 'Search'}
                    </Badge>
                  </div>
                  {location.regionLabel && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {location.regionLabel}
                    </p>
                  )}
                  <p className="text-xs font-mono text-slate-500 mt-1">
                    {location.latitude}° N, {location.longitude}° E &bull; Timezone: {location.timezone}
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation(null)}
                leftIcon={<X className="h-4 w-4" aria-hidden="true" />}
              >
                Change / Remove
              </Button>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <MapPin className="h-5 w-5 text-amber-500 shrink-0" aria-hidden="true" />
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  No location selected. Set a city below to activate live environmental forecasts.
                </span>
              </div>
            </div>
          )}

          {/* Search Form */}
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search city (e.g. New Delhi, London, Paris, Lahore, Tokyo)..."
                className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-primary)] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              disabled={searchQuery.trim().length < 2 || isSearching}
              leftIcon={isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined}
            >
              Search
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleBrowserGeolocation}
              disabled={isLocating}
              leftIcon={
                isLocating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Crosshair className="h-4 w-4" />
                )
              }
              title="Use Device Geolocation"
            >
              GPS
            </Button>
          </form>

          {geoError && (
            <p className="text-xs text-rose-500 dark:text-rose-400" role="alert">
              {geoError}
            </p>
          )}

          {/* Search Results */}
          {isSearching && (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Querying Open-Meteo Geocoding API...</span>
            </div>
          )}

          {isSearchError && (
            <p className="text-xs text-rose-500" role="alert">
              Error fetching location results: {searchError instanceof Error ? searchError.message : 'Unknown error'}
            </p>
          )}

          {searchResults && searchResults.results.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] overflow-hidden divide-y divide-[var(--border-subtle)]">
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/50 text-xs font-medium text-slate-500">
                Matching Locations ({searchResults.results.length})
              </div>
              {searchResults.results.map((item) => (
                <div
                  key={item.id}
                  className="p-3 flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {item.name}
                      {item.country && (
                        <span className="ml-1.5 font-normal text-xs text-slate-500">
                          ({[item.admin1, item.country].filter(Boolean).join(', ')})
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-500 mt-0.5">
                      Lat: {item.latitude.toFixed(3)}°, Lon: {item.longitude.toFixed(3)}° &bull; {item.timezone || 'UTC'}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleSelectLocation(item)}
                  >
                    Select
                  </Button>
                </div>
              ))}
            </div>
          )}

          {searchResults && searchResults.results.length === 0 && debouncedQuery && !isSearching && (
            <p className="text-xs text-slate-500">
              No matching locations found for &ldquo;{debouncedQuery}&rdquo;. Try another spelling or a nearby major city.
            </p>
          )}
        </CardContent>
      </Card>

      {/* 2. AQI Scale Preference */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <Scale className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <div>
              <CardTitle>AQI Index Standard</CardTitle>
              <CardDescription>
                Choose your official calculation standard. BreatheWise AI never mixes or silently converts values between standards.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {/* US EPA */}
          <button
            type="button"
            onClick={() => setAqiScale('us_aqi')}
            aria-pressed={household.preferredAqiScale === 'us_aqi'}
            className={[
              'rounded-xl border p-4 text-left transition-colors cursor-pointer',
              household.preferredAqiScale === 'us_aqi'
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
            ].join(' ')}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">US EPA AQI</span>
              {household.preferredAqiScale === 'us_aqi' && <Badge tone="emerald">Active</Badge>}
            </div>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
              0–500+ scale across 6 EPA categories. International benchmark for general air quality guidance.
            </p>
          </button>

          {/* European EEA */}
          <button
            type="button"
            onClick={() => setAqiScale('european_aqi')}
            aria-pressed={household.preferredAqiScale === 'european_aqi'}
            className={[
              'rounded-xl border p-4 text-left transition-colors cursor-pointer',
              household.preferredAqiScale === 'european_aqi'
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
            ].join(' ')}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">European EEA AQI</span>
              {household.preferredAqiScale === 'european_aqi' && <Badge tone="emerald">Active</Badge>}
            </div>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
              0–100+ scale across 6 European Environment Agency bands (Good to Extremely Poor).
            </p>
          </button>

          {/* Indian CPCB */}
          <button
            type="button"
            onClick={() => setAqiScale('indian_cpcb')}
            aria-pressed={household.preferredAqiScale === 'indian_cpcb'}
            className={[
              'rounded-xl border p-4 text-left transition-colors cursor-pointer',
              household.preferredAqiScale === 'indian_cpcb'
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
            ].join(' ')}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">Indian CPCB NAQI</span>
              {household.preferredAqiScale === 'indian_cpcb' && <Badge tone="emerald">Active</Badge>}
            </div>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
              0–500 scale across 6 CPCB categories (Good, Satisfactory, Moderately Polluted, Poor, Very Poor, Severe).
            </p>
          </button>
        </CardContent>
      </Card>

      {/* 3. Household Profile (Optional) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-indigo-500" aria-hidden="true" />
            <div>
              <CardTitle>Household Vulnerability Profile</CardTitle>
              <CardDescription>
                Tailors health alerts and SmartDay window recommendations to vulnerable members in your home.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
              Adults
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={household.members.adults}
              onChange={(e) =>
                updateHousehold((prev) => ({
                  ...prev,
                  members: { ...prev.members, adults: Math.max(1, parseInt(e.target.value) || 1) },
                }))
              }
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
              Children (&lt;14 yrs)
            </label>
            <input
              type="number"
              min={0}
              max={20}
              value={household.members.children}
              onChange={(e) =>
                updateHousehold((prev) => ({
                  ...prev,
                  members: { ...prev.members, children: Math.max(0, parseInt(e.target.value) || 0) },
                }))
              }
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
              Elderly (65+ yrs)
            </label>
            <input
              type="number"
              min={0}
              max={20}
              value={household.members.elderly}
              onChange={(e) =>
                updateHousehold((prev) => ({
                  ...prev,
                  members: { ...prev.members, elderly: Math.max(0, parseInt(e.target.value) || 0) },
                }))
              }
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
              Outdoor Workers
            </label>
            <input
              type="number"
              min={0}
              max={20}
              value={household.members.outdoorWorkers}
              onChange={(e) =>
                updateHousehold((prev) => ({
                  ...prev,
                  members: {
                    ...prev.members,
                    outdoorWorkers: Math.max(0, parseInt(e.target.value) || 0),
                  },
                }))
              }
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
            />
          </div>
        </CardContent>
      </Card>

      {/* 4. Appearance */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Appearance &amp; Accessibility</CardTitle>
            <CardDescription>
              Switch between deep navy dark mode and high-contrast light mode.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button
            variant={theme === 'dark' ? 'primary' : 'secondary'}
            onClick={() => setTheme('dark')}
            leftIcon={<Moon className="h-4 w-4" aria-hidden="true" />}
          >
            Dark Navy
          </Button>
          <Button
            variant={theme === 'light' ? 'primary' : 'secondary'}
            onClick={() => setTheme('light')}
            leftIcon={<Sun className="h-4 w-4" aria-hidden="true" />}
          >
            Light Mode
          </Button>
        </CardContent>
      </Card>

      {/* 5. Local Storage Consent */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-teal-500" aria-hidden="true" />
            <div>
              <CardTitle>Privacy &amp; Local Persistence</CardTitle>
              <CardDescription>
                Household preferences and selected locations are stored only in your browser and
                only when you explicitly consent.
              </CardDescription>
            </div>
          </div>
          <Badge tone={consent.persistenceEnabled ? 'emerald' : 'slate'}>
            {consent.persistenceEnabled ? 'Persistence Enabled' : 'Session Only'}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button
            variant={consent.persistenceEnabled ? 'secondary' : 'primary'}
            onClick={() => setPersistenceConsent(!consent.persistenceEnabled)}
          >
            {consent.persistenceEnabled
              ? 'Disable local persistence'
              : 'Enable local preference saving'}
          </Button>
          <Button
            variant="danger"
            onClick={clearLocalData}
            leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
          >
            Clear all local data
          </Button>
        </CardContent>
      </Card>

      {/* 6. Attribution */}
      <Card elevated>
        <CardHeader>
          <div>
            <CardTitle>Data Attribution &amp; Disclaimers</CardTitle>
            <CardDescription>Required open-data licenses and safety boundaries</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <p>{DATA_ATTRIBUTION.openMeteo}</p>
          <p>{DATA_ATTRIBUTION.openStreetMap}</p>
          <p className="font-medium text-slate-800 dark:text-slate-200">
            {DATA_ATTRIBUTION.medicalDisclaimer}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
