import { Clock, Database, Info } from 'lucide-react';
import type { DataProvenance } from '@/types';
import { formatTimestampLabel } from '@/lib/provenance';
import { Badge, type BadgeTone } from './Badge';

export interface DataProvenanceBarProps {
  provenance: DataProvenance;
  missingFields?: string[];
}

const KIND_LABELS: Record<DataProvenance['kind'], { label: string; tone: BadgeTone }> = {
  live: { label: 'Current Model Snapshot', tone: 'emerald' },
  forecast: { label: 'Forecast', tone: 'teal' },
  estimate: { label: 'Deterministic Estimate', tone: 'amber' },
  unavailable: { label: 'Data Unavailable', tone: 'slate' },
};

const FRESHNESS_TONES: Record<DataProvenance['freshness'], BadgeTone> = {
  fresh: 'emerald',
  aging: 'amber',
  stale: 'rose',
  unavailable: 'slate',
};

export function DataProvenanceBar({ provenance, missingFields = [] }: DataProvenanceBarProps) {
  const kindMeta = KIND_LABELS[provenance.kind];

  return (
    <div
      aria-label="Data provenance"
      className="surface-elevated rounded-xl px-4 py-3 text-xs text-slate-600 dark:text-slate-400 space-y-2"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={kindMeta.tone}>{kindMeta.label}</Badge>
          <Badge tone={FRESHNESS_TONES[provenance.freshness]}>
            Freshness: {provenance.freshness}
          </Badge>
          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
            <Database className="h-3.5 w-3.5 text-teal-500" aria-hidden="true" />
            <span>{provenance.source}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Updated: {formatTimestampLabel(provenance.fetchedAt)}</span>
          </span>
          {provenance.resolutionNote ? (
            <span className="inline-flex items-center gap-1">
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{provenance.resolutionNote}</span>
            </span>
          ) : null}
        </div>
      </div>

      {missingFields.length > 0 ? (
        <p className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Missing fields: {missingFields.join(', ')}</span>
        </p>
      ) : null}
    </div>
  );
}
