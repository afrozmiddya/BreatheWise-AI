import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Leaf, Route } from 'lucide-react';
import { useAppState } from '@/app/providers/AppContext';
import {
  compareTransportModes,
  TRANSPORT_MODE_SPECS,
  type TransportMode,
} from '@/calculations/sustainability';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataProvenanceBar,
} from '@/components/ui';
import { fetchAirQuality } from '@/services/air-quality/air-quality.service';
import { queryKeys } from '@/services/queryKeys';

export function SustainabilityPage() {
  const { location } = useAppState();

  const [distanceInput, setDistanceInput] = useState('8');
  const [baselineMode, setBaselineMode] = useState<TransportMode>('petrol_car');

  const { data: aqiData } = useQuery({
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
            },
            signal
          )
        : Promise.reject(new Error('No location')),
    enabled: Boolean(location),
    staleTime: 5 * 60 * 1000,
  });

  const parsedDistance = useMemo(() => {
    const trimmed = distanceInput.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }, [distanceInput]);

  const outdoorPm25 =
    aqiData?.pollutants.find((p) => p.key === 'pm2_5')?.value ?? null;

  const comparison = useMemo(
    () =>
      compareTransportModes({
        distanceKm: parsedDistance,
        baselineMode,
        outdoorPm25,
      }),
    [parsedDistance, baselineMode, outdoorPm25]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Sustainable Choices
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Transparent per-kilometer transport emissions comparison factored against live outdoor
            particulate levels.
          </p>
        </div>
        <Badge tone="emerald">DEFRA / EPA Factors</Badge>
      </div>

      {aqiData && <DataProvenanceBar provenance={aqiData.provenance} />}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Route className="w-5 h-5 text-[var(--accent-primary)]" />
            <CardTitle>Trip Mode-Shift &amp; Emissions Comparator</CardTitle>
          </div>
          <CardDescription>
            Requires explicit trip distance and baseline mode before computing CO₂e savings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                One-Way Trip Distance (km)
              </span>
              <input
                type="number"
                min="0.1"
                step="0.5"
                value={distanceInput}
                onChange={(e) => setDistanceInput(e.target.value)}
                placeholder="e.g. 8"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-primary)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Baseline Mode
              </span>
              <select
                value={baselineMode}
                onChange={(e) => setBaselineMode(e.target.value as TransportMode)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-primary)]"
              >
                {Object.values(TRANSPORT_MODE_SPECS).map((spec) => (
                  <option key={spec.id} value={spec.id}>
                    {spec.label} ({spec.kgCo2ePerKm} kg CO₂e/km)
                  </option>
                ))}
              </select>
            </label>
          </div>

          {comparison.status === 'unavailable' ? (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-300">
              {comparison.reason}
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-xl border flex items-start gap-3 text-xs ${
                  comparison.activeTravelAdvised
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                }`}
              >
                {comparison.activeTravelAdvised ? (
                  <Leaf className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{comparison.airQualityNote}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {comparison.rows.map((row) => (
                  <div
                    key={row.mode}
                    className={`p-3.5 rounded-xl border space-y-1.5 ${
                      row.mode === comparison.baselineMode
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/5'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {row.label}
                      </span>
                      {row.mode === comparison.baselineMode && <Badge tone="teal">Baseline</Badge>}
                    </div>
                    <div className="text-lg font-bold text-[var(--text-primary)]">
                      {row.tripCo2eKg.toFixed(2)} kg CO₂e
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {row.savingsVsBaselineKg > 0
                        ? `Saves ${row.savingsVsBaselineKg.toFixed(2)} kg vs baseline`
                        : row.savingsVsBaselineKg < 0
                          ? `+${Math.abs(row.savingsVsBaselineKg).toFixed(2)} kg vs baseline`
                          : 'Reference baseline'}
                    </div>
                    {row.activeTravelCaution && (
                      <p className="text-[11px] text-amber-400 pt-1">{row.activeTravelCaution}</p>
                    )}
                  </div>
                ))}
              </div>

              <p className="text-xs text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-3">
                {comparison.methodologyDisclaimer}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
