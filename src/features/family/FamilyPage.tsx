import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  Compass,
  Info,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wind,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAppState } from '@/app/providers/AppContext';
import {
  evaluateFamilyExposure,
  generateFamilyAlerts,
  mergeAlertHistory,
  type ExposureTier,
} from '@/calculations/family-exposure';
import { DATA_ATTRIBUTION } from '@/lib/constants';
import { clearStoredFamilyAlerts } from '@/lib/storage';
import { fetchAirQuality } from '@/services/air-quality/air-quality.service';
import { fetchStations } from '@/services/stations/stations.service';
import { queryKeys } from '@/services/queryKeys';
import { fetchWeather } from '@/services/weather/weather.service';
import type { FamilyMember } from '@/types';
import {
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
  type BadgeTone,
} from '@/components/ui';
import { FamilyAlertsPanel } from './FamilyAlertsPanel';
import { HouseholdMemberManager, ROLE_LABELS } from './HouseholdMemberManager';

function isIndianCoordinates(lat: number, lon: number): boolean {
  return lat >= 6.5 && lat <= 37.5 && lon >= 68.0 && lon <= 97.5;
}

const TIER_BADGES: Record<ExposureTier, { label: string; tone: BadgeTone }> = {
  normal: { label: 'Lower Concern', tone: 'emerald' },
  elevated: { label: 'Elevated Precaution', tone: 'amber' },
  high_caution: { label: 'High Caution', tone: 'rose' },
  limited_data: { label: 'Limited Data', tone: 'slate' },
  unavailable: { label: 'Data Unavailable', tone: 'slate' },
};

export function FamilyPage() {
  const {
    location,
    household,
    consent,
    familyProfile,
    updateFamilyProfile,
    familyAlerts: alertHistory,
    updateFamilyAlerts,
    deleteFamilyData,
  } = useAppState();
  const isIndia = location ? isIndianCoordinates(location.latitude, location.longitude) : false;

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  // Shared React Query caches (matching OverviewPage keys)
  const {
    data: aqiData,
    isLoading: isAqiLoading,
    isError: isAqiError,
    error: aqiError,
    refetch: refetchAqi,
    isFetching: isAqiFetching,
  } = useQuery({
    queryKey: location
      ? queryKeys.airQuality(location.latitude, location.longitude, location.timezone, 1)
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
        : Promise.reject(new Error('No location selected')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  const { data: weatherData, refetch: refetchWeather } = useQuery({
    queryKey: location
      ? queryKeys.weather(location.latitude, location.longitude, location.timezone, 1)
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
        : Promise.reject(new Error('No location selected')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  const {
    data: stationsData,
    isLoading: isStationsLoading,
    isError: isStationsError,
    refetch: refetchStations,
  } = useQuery({
    queryKey: location
      ? queryKeys.stations(location.latitude, location.longitude, location.name, 70)
      : ['stations', 'none'],
    queryFn: ({ signal }) =>
      location
        ? fetchStations(
            {
              city: location.name,
              latitude: location.latitude,
              longitude: location.longitude,
              radiusKm: 70,
            },
            signal
          )
        : Promise.reject(new Error('No location')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const nearestStation =
    stationsData?.stations && stationsData.stations.length > 0 ? stationsData.stations[0] : null;
  const isCpcbStation = nearestStation?.provider === 'cpcb';
  const isUkAirStation = nearestStation?.provider === 'uk_air_defra';

  const evaluation = useMemo(
    () =>
      evaluateFamilyExposure({
        cpcbStation:
          isCpcbStation && nearestStation
            ? {
                ...nearestStation,
                state: nearestStation.region,
                officialAqiStatus:
                  nearestStation.officialAqiStatus === 'not_provided_by_network'
                    ? 'unavailable'
                    : nearestStation.officialAqiStatus,
              }
            : null,
        airQuality: aqiData ?? null,
        weather: weatherData ?? null,
        aqiScale: household.preferredAqiScale,
        familyProfile,
      }),
    [isCpcbStation, nearestStation, aqiData, weatherData, household.preferredAqiScale, familyProfile]
  );

  const currentAlerts = useMemo(() => {
    if (!location) return [];
    return generateFamilyAlerts(evaluation, alertHistory);
    // Intentionally omit alertHistory from dependencies to avoid re-running on mark-read;
    // recovery checks compare against previous alerts captured before this evaluation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evaluation, location]);

  // Append newly generated alerts to real alert history without duplicating IDs
  useEffect(() => {
    if (!location || currentAlerts.length === 0) return;
    updateFamilyAlerts((prev) => mergeAlertHistory(prev, currentAlerts));
  }, [currentAlerts, location, updateFamilyAlerts]);

  const handleRefreshAll = () => {
    refetchAqi();
    refetchWeather();
    refetchStations();
  };

  const handleUpdateHouseholdName = (householdName: string) => {
    updateFamilyProfile((prev) => ({
      ...prev,
      householdName,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleAddMember = (memberInput: Omit<FamilyMember, 'id'>) => {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `member-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newMember: FamilyMember = { id, ...memberInput };
    updateFamilyProfile((prev) => ({
      ...prev,
      members: [...prev.members, newMember],
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleUpdateMember = (updated: FamilyMember) => {
    updateFamilyProfile((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleRemoveMember = (memberId: string) => {
    updateFamilyProfile((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== memberId),
      updatedAt: new Date().toISOString(),
    }));
    if (selectedMemberId === memberId) {
      setSelectedMemberId(null);
    }
  };

  const handleDeleteStoredProfile = () => {
    deleteFamilyData();
    setSelectedMemberId(null);
  };

  const handleMarkAlertRead = (alertId: string) => {
    updateFamilyAlerts((prev) =>
      prev.map((item) => (item.id === alertId ? { ...item, read: true } : item))
    );
  };

  const handleClearAlertHistory = () => {
    clearStoredFamilyAlerts();
    updateFamilyAlerts(() => []);
  };

  const visibleMemberGuidance = selectedMemberId
    ? evaluation.memberGuidance.filter((m) => m.memberId === selectedMemberId)
    : evaluation.memberGuidance;

  const overallTierMeta = TIER_BADGES[evaluation.overallTier];
  const bothProvidersFailed = Boolean(
    location && isAqiError && (stationsData?.providerStatus === 'no_provider' || isStationsError)
  );
  const isInitialLoading = Boolean(location && isAqiLoading && isStationsLoading);

  return (
    <div className="space-y-6">
      {/* Data Provenance Bar */}
      {aqiData ? (
        <DataProvenanceBar provenance={aqiData.provenance} missingFields={aqiData.missingFields} />
      ) : stationsData?.provenance ? (
        <DataProvenanceBar provenance={stationsData.provenance} />
      ) : (
        <DataProvenanceBar
          provenance={{
            source: 'CPCB & Open-Meteo Environmental Pipeline',
            attribution: DATA_ATTRIBUTION.openMeteo,
            kind: 'unavailable',
            fetchedAt: null,
            dataTimestamp: null,
            freshness: 'unavailable',
            resolutionNote: location
              ? 'Loading or awaiting environmental provider response'
              : 'Select a location in Settings or Overview to load environmental context',
            limitations: [DATA_ATTRIBUTION.medicalDisclaimer],
          }}
        />
      )}

      {/* Non-Medical Environmental Guidance Banner */}
      <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/8 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong className="font-semibold text-slate-900 dark:text-slate-100">
            Environmental Guidance Only:
          </strong>{' '}
          {DATA_ATTRIBUTION.medicalDisclaimer} BreatheWise AI is not an official government warning
          system and does not guarantee protection.
        </p>
      </div>

      {/* Location Empty State */}
      {!location && (
        <EmptyState
          title="Select a location for Family Protection"
          description="Household member management works anytime, while live CPCB ground-station and CAMS model exposure guidance requires an active city."
          icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
          action={
            <Link to="/settings">
              <Button variant="primary" size="sm" leftIcon={<Compass className="h-4 w-4" />}>
                Choose Location in Settings
              </Button>
            </Link>
          }
        />
      )}

      {/* Loading & Error States */}
      {isInitialLoading && <LoadingState label="Loading household environmental context..." rows={4} />}

      {bothProvidersFailed && (
        <ErrorState
          title="Environmental providers temporarily unavailable"
          message={
            aqiError instanceof Error
              ? aqiError.message
              : 'Unable to retrieve CPCB or Open-Meteo environmental readings.'
          }
          onRetry={handleRefreshAll}
        />
      )}

      {/* A. Family Overview */}
      <Card accentTop>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <Badge tone="teal">
                  <Users className="h-3 w-3" aria-hidden="true" />
                  {familyProfile.householdName}
                </Badge>
                <Badge tone={overallTierMeta.tone}>{overallTierMeta.label}</Badge>
                <Badge tone="slate">Confidence: {evaluation.confidence}</Badge>
              </div>
              <CardTitle className="text-xl">Family Exposure Overview</CardTitle>
              <CardDescription>{evaluation.householdSummary}</CardDescription>
            </div>

            {location && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRefreshAll}
                leftIcon={
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isAqiFetching ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                }
              >
                Refresh Data
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-slate-900/40 p-3">
              <span className="text-slate-500 block">Configured Members</span>
              <span className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 block">
                {familyProfile.members.length}
              </span>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-slate-900/40 p-3">
              <span className="text-slate-500 block">Active Location</span>
              <span className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 block truncate">
                {location ? `${location.name}` : 'No location selected'}
              </span>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-slate-900/40 p-3">
              <span className="text-slate-500 block">Available Sources</span>
              <span className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 block">
                {[
                  evaluation.cpcb.available
                    ? 'CPCB Station'
                    : isUkAirStation
                      ? 'UK-AIR Station'
                      : null,
                  evaluation.cams.available ? 'CAMS Model' : null,
                ]
                  .filter(Boolean)
                  .join(' + ') || 'Unavailable'}
              </span>
            </div>
          </div>

          {evaluation.hasSourceConflict && evaluation.sourceConflictNote && (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <Info className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" aria-hidden="true" />
              <p>{evaluation.sourceConflictNote}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* B. Household Members */}
      <HouseholdMemberManager
        profile={familyProfile}
        selectedMemberId={selectedMemberId}
        persistenceEnabled={consent.persistenceEnabled}
        onSelectMember={setSelectedMemberId}
        onUpdateHouseholdName={handleUpdateHouseholdName}
        onAddMember={handleAddMember}
        onUpdateMember={handleUpdateMember}
        onRemoveMember={handleRemoveMember}
        onDeleteStoredProfile={handleDeleteStoredProfile}
      />

      {/* C. Environmental Conditions (Strictly Separated Sources) */}
      {location && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Ground-Station Observation Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-teal-500" aria-hidden="true" />
                  <span>
                    {isUkAirStation
                      ? 'UK-AIR Ground-Station Observation'
                      : isIndia
                        ? 'CPCB Ground-Station Observation'
                        : 'Ground-Station Observation'}
                  </span>
                </CardTitle>
                <Badge
                  tone={
                    evaluation.cpcb.available || (isUkAirStation && nearestStation)
                      ? 'emerald'
                      : 'slate'
                  }
                >
                  {evaluation.cpcb.available
                    ? `Freshness: ${evaluation.cpcb.freshness}`
                    : isUkAirStation && nearestStation
                      ? `Freshness: ${nearestStation.freshness}`
                      : stationsData?.providerStatus === 'no_provider'
                        ? 'No Ground Provider'
                        : 'Unavailable'}
                </Badge>
              </div>
              <CardDescription>
                {nearestStation
                  ? `${nearestStation.stationName} (${nearestStation.distanceKm ?? '—'} km away)`
                  : stationsData?.providerStatus === 'no_provider'
                    ? 'No ground monitoring provider is configured for this region yet.'
                    : 'No nearby ground station reading returned.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {evaluation.cpcb.available && nearestStation ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                      <span className="text-slate-500 block">
                        {evaluation.cpcb.isIndicativeOnly
                          ? 'Indicative 1-hr Snapshot (Not Official 24h AQI)'
                          : 'Official 24-hr CPCB AQI'}
                      </span>
                      <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {evaluation.cpcb.primaryIndexValue ?? 'Unavailable'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                      <span className="text-slate-500 block">PM2.5 / PM10 (µg/m³)</span>
                      <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {evaluation.cpcb.pm2_5 !== null ? evaluation.cpcb.pm2_5 : '—'} /{' '}
                        {evaluation.cpcb.pm10 !== null ? evaluation.cpcb.pm10 : '—'}
                      </span>
                    </div>
                  </div>
                  <p className="text-slate-500">
                    Type: Ground-station observation &bull; Timestamp:{' '}
                    {evaluation.cpcb.timestamp ?? 'Unavailable'}
                  </p>
                  {evaluation.cpcb.isIndicativeOnly && (
                    <p className="text-amber-600 dark:text-amber-400">
                      {nearestStation.officialAqiNote}
                    </p>
                  )}
                </>
              ) : isUkAirStation && nearestStation ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                      <span className="text-slate-500 block">Official UK DAQI</span>
                      <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        Not Provided
                      </span>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                      <span className="text-slate-500 block">PM2.5 / PM10 (µg/m³)</span>
                      <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {nearestStation.pollutants.find((p) => p.key === 'pm2_5')?.avg ?? '—'} /{' '}
                        {nearestStation.pollutants.find((p) => p.key === 'pm10')?.avg ?? '—'}
                      </span>
                    </div>
                  </div>
                  <p className="text-slate-500">
                    Type: UK-AIR DEFRA ground-station observation &bull; Timestamp:{' '}
                    {nearestStation.lastUpdate || 'Unavailable'}
                  </p>
                  <p className="text-amber-600 dark:text-amber-400">
                    {nearestStation.officialAqiNote}
                  </p>
                </>
              ) : (
                <p className="text-slate-500">
                  Ground-station observations are unavailable for this query; model-based guidance
                  continues independently when Open-Meteo/CAMS data is available.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Open-Meteo / CAMS Model Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                  <span>Open-Meteo / CAMS Model Estimate</span>
                </CardTitle>
                <Badge tone={evaluation.cams.available ? 'teal' : 'slate'}>
                  {evaluation.cams.available
                    ? `Freshness: ${evaluation.cams.freshness}`
                    : 'Unavailable'}
                </Badge>
              </div>
              <CardDescription>
                Regional atmospheric model (~{aqiData?.modelResolutionKm ?? 45} km grid) &amp;
                weather dispersion context.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {evaluation.cams.available ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                      <span className="text-slate-500 block">{evaluation.cams.primaryIndexLabel}</span>
                      <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {evaluation.cams.primaryIndexValue ?? 'Unavailable'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                      <span className="text-slate-500 block">PM2.5 / PM10 / NO₂ (µg/m³)</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {evaluation.cams.pm2_5 ?? '—'} / {evaluation.cams.pm10 ?? '—'} /{' '}
                        {evaluation.cams.no2 ?? '—'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Wind className="h-3.5 w-3.5" aria-hidden="true" />
                      Wind:{' '}
                      {evaluation.dispersion.windSpeedKmh !== null
                        ? `${evaluation.dispersion.windSpeedKmh} km/h`
                        : 'Unavailable'}
                    </span>
                    <span>
                      &bull; RH:{' '}
                      {evaluation.dispersion.relativeHumidityPct !== null
                        ? `${evaluation.dispersion.relativeHumidityPct}%`
                        : 'Unavailable'}
                    </span>
                    <span>&bull; Timestamp: {evaluation.cams.timestamp ?? 'Unavailable'}</span>
                  </div>
                </>
              ) : (
                <p className="text-slate-500">
                  Open-Meteo/CAMS model estimates are currently unavailable.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* D. Personalized Guidance */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            <span>Personalized Household &amp; Member Guidance</span>
          </CardTitle>
          <CardDescription>
            Every recommendation states its underlying reading, data source, and timestamp.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Household-wide */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Household-Wide Guidance
            </h3>
            {evaluation.householdPrecautions.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </span>
                  <Badge tone="slate">{item.sourceKind.replace('_', ' ')}</Badge>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">{item.action}</p>
                <p className="text-[11px] text-slate-500">
                  Why: {item.rationale} &bull; Source: {item.sourceLabel} &bull; Timestamp:{' '}
                  {item.timestamp ?? 'Unavailable'} &bull; Freshness: {item.freshness}
                </p>
              </div>
            ))}
          </div>

          {/* Member-specific */}
          {visibleMemberGuidance.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Member-Specific Precautions
              </h3>
              <div className="grid gap-4 lg:grid-cols-2">
                {visibleMemberGuidance.map((mg) => {
                  const badgeMeta = TIER_BADGES[mg.tier];
                  return (
                    <div
                      key={mg.memberId}
                      className="rounded-xl border border-[var(--border-subtle)] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                            {mg.displayName}
                          </span>
                          <span className="ml-2 text-xs text-slate-500">
                            ({ROLE_LABELS[mg.role]})
                          </span>
                        </div>
                        <Badge tone={badgeMeta.tone}>{badgeMeta.label}</Badge>
                      </div>

                      <div className="space-y-2.5">
                        {mg.precautions.map((p) => (
                          <div
                            key={p.id}
                            className="rounded-lg bg-slate-50/80 dark:bg-slate-900/50 p-3 space-y-1 text-xs"
                          >
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {p.title}
                            </p>
                            <p className="text-slate-700 dark:text-slate-300">{p.action}</p>
                            <p className="text-[11px] text-slate-500">
                              Rationale: {p.rationale} ({p.sourceLabel}, {p.timestamp ?? 'No timestamp'})
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* E. Alerts & Alert History */}
      <FamilyAlertsPanel
        currentAlerts={currentAlerts}
        alertHistory={alertHistory}
        onMarkRead={handleMarkAlertRead}
        onClearHistory={handleClearAlertHistory}
      />

      {/* F. Data Transparency */}
      <Card elevated>
        <CardHeader>
          <CardTitle>Data Transparency &amp; Calculation Methodology</CardTitle>
          <CardDescription>
            Source separation, freshness, missing-data handling, and documented reference rules.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-slate-600 dark:text-slate-400">
          <ul className="space-y-1.5 list-disc pl-4">
            {evaluation.methodologyNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          {evaluation.cpcb.missingFields.length > 0 && evaluation.cpcb.available && (
            <p className="text-amber-700 dark:text-amber-300">
              CPCB missing fields: {evaluation.cpcb.missingFields.join(', ')}
            </p>
          )}
          {evaluation.cams.missingFields.length > 0 && evaluation.cams.available && (
            <p className="text-amber-700 dark:text-amber-300">
              CAMS missing fields: {evaluation.cams.missingFields.join(', ')}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
