import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Fan, ShieldAlert, Wind } from 'lucide-react';
import { useAppState } from '@/app/providers/AppContext';
import {
  calculateAchievedAch,
  calculatePurifierCadr,
  evaluateVentilationGuidance,
  type CadrUnit,
  type RoomDimensionUnit,
} from '@/calculations/indoor-air';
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

const LOW_COST_INTERVENTIONS = [
  {
    title: 'Corsi-Rosenthal DIY Box Fan Filter',
    impact: 'High particle reduction (PM2.5)',
    limitation:
      'Higher acoustic noise at max speed; does not capture CO₂ or gaseous pollutants (NO₂, VOCs).',
  },
  {
    title: 'Wet Mopping & Damp Dusting',
    impact: 'Reduces settled dust resuspension',
    limitation:
      'Addresses coarse settled particulates only; does not filter airborne combustion aerosols.',
  },
  {
    title: 'Kitchen Exhaust During Cooking',
    impact: 'Captures indoor PM2.5 & NO₂ spikes at source',
    limitation:
      'Requires ducted outdoor venting to remove gases; recirculating hoods only trap grease.',
  },
] as const;

export function IndoorAirPage() {
  const { location } = useAppState();

  const [lengthInput, setLengthInput] = useState('4.5');
  const [widthInput, setWidthInput] = useState('3.5');
  const [heightInput, setHeightInput] = useState('2.8');
  const [unit, setUnit] = useState<RoomDimensionUnit>('meters');
  const [targetAch, setTargetAch] = useState(5);
  const [purifierCadrInput, setPurifierCadrInput] = useState('250');
  const [cadrUnit, setCadrUnit] = useState<CadrUnit>('m3h');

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

  const parsedNumber = (val: string): number | null => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  };

  const sizing = useMemo(
    () =>
      calculatePurifierCadr({
        length: parsedNumber(lengthInput),
        width: parsedNumber(widthInput),
        height: parsedNumber(heightInput),
        unit,
        targetAch,
      }),
    [lengthInput, widthInput, heightInput, unit, targetAch]
  );

  const outdoorPm25 =
    aqiData?.pollutants.find((p) => p.key === 'pm2_5')?.value ?? null;
  const ventilation = useMemo(() => evaluateVentilationGuidance(outdoorPm25), [outdoorPm25]);
  const achievedAch = useMemo(
    () =>
      calculateAchievedAch(
        sizing.status === 'valid' ? sizing.volumeM3 : null,
        parsedNumber(purifierCadrInput),
        cadrUnit
      ),
    [sizing, purifierCadrInput, cadrUnit]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Indoor Air Lab
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Deterministic room-volume CADR purifier sizing, outdoor-vs-indoor ventilation timing,
            and practical filtration tradeoffs.
          </p>
        </div>
        <Badge tone="emerald">Deterministic Engineering</Badge>
      </div>

      {aqiData && <DataProvenanceBar provenance={aqiData.provenance} />}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Purifier CADR Sizing Calculator */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Fan className="w-5 h-5 text-[var(--accent-primary)]" />
              <CardTitle>Purifier CADR &amp; Room Volume Calculator</CardTitle>
            </div>
            <CardDescription>
              Computes required Clean Air Delivery Rate using CADR (m³/h) = Volume × ACH and CADR
              (CFM) = Volume (ft³) × ACH / 60.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Units:</span>
              {(['meters', 'feet'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    unit === u
                      ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  {u === 'meters' ? 'Meters (m)' : 'Feet (ft)'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Length ({unit === 'meters' ? 'm' : 'ft'})
                </span>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={lengthInput}
                  onChange={(e) => setLengthInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Width ({unit === 'meters' ? 'm' : 'ft'})
                </span>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={widthInput}
                  onChange={(e) => setWidthInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Height ({unit === 'meters' ? 'm' : 'ft'})
                </span>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs font-medium text-[var(--text-secondary)]">
                <span>Target Air Changes per Hour (ACH)</span>
                <span className="font-semibold text-[var(--text-primary)]">{targetAch} ACH</span>
              </div>
              <input
                type="range"
                min={2}
                max={8}
                step={1}
                value={targetAch}
                onChange={(e) => setTargetAch(Number(e.target.value))}
                className="w-full accent-[var(--accent-primary)]"
              />
            </label>

            {sizing.status === 'invalid' ? (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                {sizing.reason}
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <div className="text-xs text-[var(--text-secondary)]">Room Volume</div>
                    <div className="text-lg font-bold text-[var(--text-primary)]">
                      {sizing.volumeM3} m³
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {sizing.volumeFt3} ft³
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                    <div className="text-xs text-emerald-400">Required CADR</div>
                    <div className="text-lg font-bold text-emerald-300">
                      {sizing.requiredCadrM3h} m³/h
                    </div>
                    <div className="text-[11px] text-emerald-400/80">Metric rating</div>
                  </div>
                  <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30">
                    <div className="text-xs text-sky-400">Required CADR</div>
                    <div className="text-lg font-bold text-sky-300">
                      {sizing.requiredCadrCfm} CFM
                    </div>
                    <div className="text-[11px] text-sky-400/80">US / AHAM rating</div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Achieved ACH Check (Single vs. Dual Purifier)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      step="10"
                      aria-label="Purifier CADR rating"
                      value={purifierCadrInput}
                      onChange={(e) => setPurifierCadrInput(e.target.value)}
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                    />
                    <select
                      aria-label="Purifier CADR unit"
                      value={cadrUnit}
                      onChange={(e) => setCadrUnit(e.target.value as CadrUnit)}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                    >
                      <option value="m3h">m³/h</option>
                      <option value="cfm">CFM</option>
                    </select>
                    {achievedAch.status === 'valid' && (
                      <span className="text-xs text-[var(--text-secondary)]">
                        1 unit: <strong className="text-[var(--text-primary)]">{achievedAch.singleUnitAch} ACH</strong> · 2 units:{' '}
                        <strong className="text-[var(--text-primary)]">{achievedAch.dualUnitAch} ACH</strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5 text-xs text-[var(--text-secondary)]">
                  <div className="font-semibold text-[var(--text-primary)]">
                    Assumptions &amp; Limitations
                  </div>
                  <ul className="list-disc pl-4 space-y-1">
                    {sizing.assumptions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                    {sizing.limitations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Window Ventilation & Low-Cost Interventions */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wind className="w-5 h-5 text-[var(--accent-primary)]" />
                  <CardTitle>Window Ventilation Timing</CardTitle>
                </div>
                <Badge
                  tone={
                    ventilation.status === 'favorable'
                      ? 'emerald'
                      : ventilation.status === 'caution'
                        ? 'amber'
                        : ventilation.status === 'keep_closed'
                          ? 'rose'
                          : 'slate'
                  }
                >
                  {ventilation.outdoorPm25 !== null
                    ? `PM2.5: ${ventilation.outdoorPm25.toFixed(1)} µg/m³`
                    : 'No Live PM2.5'}
                </Badge>
              </div>
              <CardDescription>
                Compares outdoor PM2.5 infiltration risk against indoor CO₂ buildup.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                {ventilation.status === 'favorable' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : ventilation.status === 'keep_closed' ? (
                  <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-[var(--text-primary)]">{ventilation.title}</div>
                  <p className="text-[var(--text-secondary)]">{ventilation.recommendation}</p>
                  <p className="text-[var(--text-muted)] pt-1">{ventilation.co2TradeoffNote}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Low-Cost Indoor Interventions</CardTitle>
              <CardDescription>
                Practical exposure-reduction measures with transparent limitations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {LOW_COST_INTERVENTIONS.map((item) => (
                <div
                  key={item.title}
                  className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      {item.title}
                    </span>
                    <Badge tone="teal">{item.impact}</Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    <span className="font-medium text-[var(--text-primary)]">Limitation: </span>
                    {item.limitation}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
