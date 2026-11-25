import { ModuleFoundationView } from '@/components/ui/ModuleFoundationView';

export function FamilyPage() {
  return (
    <ModuleFoundationView
      title="Family Exposure Planner"
      subtitle="Role-tailored environmental precautions for commuters, children, elderly residents, and outdoor workers."
      phaseLabel="Phase 3 Target"
      emptyTitle="Household exposure guidance awaiting environmental context"
      emptyDescription="Combines your optional household profile with current pollutant drivers to generate practical daily precautions without making medical claims."
      capabilities={[
        'Tailored guidance by role: children, elderly, commuters, outdoor workers',
        'Commute timing and mask-fit reminders during severe particulate episodes',
        'Clear separation between general environmental guidance and medical advice',
      ]}
      dataBoundaryNote="BreatheWise AI never diagnoses conditions or predicts individual medical outcomes."
    />
  );
}
