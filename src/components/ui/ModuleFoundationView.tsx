import { Link } from 'react-router-dom';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import type { DataProvenance } from '@/types';
import {
  Badge,
  buttonClassNames,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataProvenanceBar,
  EmptyState,
} from '@/components/ui';

export interface ModuleFoundationViewProps {
  title: string;
  subtitle: string;
  phaseLabel: string;
  capabilities: string[];
  dataBoundaryNote: string;
  emptyTitle: string;
  emptyDescription: string;
}

const UNAVAILABLE_PROVENANCE: DataProvenance = {
  source: 'Open-Meteo & Local Deterministic Engines',
  attribution: 'Open-Meteo (CC-BY 4.0) / Copernicus CAMS',
  kind: 'unavailable',
  fetchedAt: null,
  dataTimestamp: null,
  freshness: 'unavailable',
  resolutionNote: 'Pending Phase 2+ endpoint wiring',
  limitations: ['No live environmental readings are fabricated during Phase 1 foundation.'],
};

export function ModuleFoundationView({
  title,
  subtitle,
  phaseLabel,
  capabilities,
  dataBoundaryNote,
  emptyTitle,
  emptyDescription,
}: ModuleFoundationViewProps) {
  return (
    <div className="space-y-6">
      <DataProvenanceBar provenance={UNAVAILABLE_PROVENANCE} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card accentTop className="lg:col-span-2">
          <CardHeader>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <Badge tone="teal">{phaseLabel}</Badge>
                <Badge tone="slate">Foundation Ready</Badge>
              </div>
              <CardTitle className="text-lg">{title}</CardTitle>
              <CardDescription>{subtitle}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <EmptyState
              title={emptyTitle}
              description={emptyDescription}
              action={
                <Link
                  to="/settings"
                  className={buttonClassNames({ variant: 'secondary', size: 'sm' })}
                >
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Review scale &amp; privacy settings</span>
                </Link>
              }
            />
          </CardContent>
        </Card>

        <Card elevated>
          <CardHeader>
            <div>
              <CardTitle>Module Architecture &amp; Guardrails</CardTitle>
              <CardDescription>Verified design scope for this workspace</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              {capabilities.map((cap) => (
                <li key={cap} className="flex items-start gap-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                    aria-hidden="true"
                  />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" aria-hidden="true" />
              <p>{dataBoundaryNote}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
