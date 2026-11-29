import { useState } from 'react';
import { z } from 'zod';
import { CheckCircle2, ClipboardCheck, ShieldCheck, Users } from 'lucide-react';
import { useAppState } from '@/app/providers/AppContext';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui';

export const CommunityReportSchema = z.object({
  category: z.enum([
    'school_idling',
    'waste_burning',
    'construction_dust',
    'traffic_bottleneck',
  ]),
  neighborhood: z.string().trim().min(2, 'Enter a neighborhood or landmark').max(80),
  observationNote: z.string().trim().min(10, 'Provide at least 10 characters').max(280),
  observedAt: z.string().datetime(),
  verificationStatus: z.literal('unverified_local_draft'),
});

export type CommunityReportDraft = z.infer<typeof CommunityReportSchema>;

const COMMUNITY_PLAYBOOKS = [
  {
    id: 'school-no-idling',
    title: 'School Drop-Off No-Idling Zones',
    scope: 'Neighborhood / PTA',
    actions: [
      'Coordinate 3-minute engine-off reminders at school gates during morning and afternoon pickup.',
      'Shift student waiting areas at least 25 meters away from vehicle queuing lanes.',
    ],
  },
  {
    id: 'biomass-alternatives',
    title: 'Leaf & Waste Burning Alternatives',
    scope: 'Resident Welfare Associations',
    actions: [
      'Replace open leaf/garden waste burning with municipal mulching or community compost pits.',
      'Report recurring night-time open burning to local municipal pollution helplines.',
    ],
  },
  {
    id: 'construction-dust',
    title: 'Construction Dust Containment',
    scope: 'Civic & Ward Level',
    actions: [
      'Advocate for green mesh barriers, covered material trucks, and water misting during dry, low-wind days.',
      'Combine neighborhood carpools on high-smog mornings to reduce local corridor congestion.',
    ],
  },
] as const;

export function CommunityPage() {
  const { location } = useAppState();

  const [category, setCategory] = useState<CommunityReportDraft['category']>('school_idling');
  const [neighborhood, setNeighborhood] = useState(location?.name ?? '');
  const [observationNote, setObservationNote] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [previewPayload, setPreviewPayload] = useState<CommunityReportDraft | null>(null);

  const handlePreview = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = CommunityReportSchema.safeParse({
      category,
      neighborhood,
      observationNote,
      observedAt: new Date().toISOString(),
      verificationStatus: 'unverified_local_draft',
    });

    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Invalid report fields.');
      setPreviewPayload(null);
      return;
    }

    setValidationError(null);
    setPreviewPayload(parsed.data);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Community Action Hub
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Practical neighborhood smog-reduction playbooks and a transparent local schema preview
            for moderated community observations.
          </p>
        </div>
        <Badge tone="teal">Zero Fabricated Crowd Data</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Action Playbooks */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[var(--accent-primary)]" />
              <CardTitle>Neighborhood Smog-Reduction Playbooks</CardTitle>
            </div>
            <CardDescription>
              Practical, evidence-aligned collective actions that reduce hyper-local emissions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {COMMUNITY_PLAYBOOKS.map((playbook) => (
              <div
                key={playbook.id}
                className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {playbook.title}
                  </span>
                  <Badge tone="emerald">{playbook.scope}</Badge>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--text-secondary)]">
                  {playbook.actions.map((act) => (
                    <li key={act}>{act}</li>
                  ))}
                </ul>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Future-Ready Moderated Observation Schema Preview */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-[var(--accent-primary)]" />
              <CardTitle>Moderated Observation Schema Preview</CardTitle>
            </div>
            <CardDescription>
              Validates a local unverified observation payload using Zod without storing or
              fabricating crowd counts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handlePreview} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Category</span>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as CommunityReportDraft['category'])
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-primary)]"
                >
                  <option value="school_idling">School Gate Vehicle Idling</option>
                  <option value="waste_burning">Open Leaf / Waste Burning</option>
                  <option value="construction_dust">Unmitigated Construction Dust</option>
                  <option value="traffic_bottleneck">Persistent Traffic Bottleneck</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Neighborhood / Landmark
                </span>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="e.g. Ballygunge, Kolkata"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Observation Note
                </span>
                <textarea
                  rows={3}
                  value={observationNote}
                  onChange={(e) => setObservationNote(e.target.value)}
                  placeholder="Describe the observed local emission source..."
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm text-[var(--text-primary)]"
                />
              </label>

              {validationError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                  {validationError}
                </div>
              )}

              <Button type="submit" variant="primary" size="sm">
                Validate &amp; Preview Payload
              </Button>
            </form>

            {previewPayload && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  Schema Validated (Local Draft Only — Not Published)
                </div>
                <pre className="text-[11px] text-[var(--text-secondary)] overflow-x-auto">
                  {JSON.stringify(previewPayload, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex items-start gap-2 text-xs text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)]">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent-primary)]" />
              <span>
                BreatheWise AI never displays synthetic crowd pins or fake community counts. Live
                submissions require server moderation and explicit unverified-observation labeling.
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
