import { ModuleFoundationView } from '@/components/ui/ModuleFoundationView';

export function CommunityPage() {
  return (
    <ModuleFoundationView
      title="Community Action Hub"
      subtitle="Practical neighborhood smog-reduction playbooks and a transparent, future-ready schema for verified local reports."
      phaseLabel="Phase 4 Target"
      emptyTitle="No verified local community reports in Phase 1"
      emptyDescription="BreatheWise AI never displays fabricated crowd reports or invented neighborhood statistics. Phase 4 introduces actionable community playbooks and an inspected submission schema."
      capabilities={[
        'Evidence-based neighborhood actions (school no-idling zones, biomass burning alternatives)',
        'Future-ready Zod schema for moderated, timestamped local pollution observations',
        'Zero synthetic crowd pins or fake community counts',
      ]}
      dataBoundaryNote="Any future community reporting layer requires server moderation and explicit unverified-observation labeling."
    />
  );
}
