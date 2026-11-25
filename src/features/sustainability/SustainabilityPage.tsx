import { ModuleFoundationView } from '@/components/ui/ModuleFoundationView';

export function SustainabilityPage() {
  return (
    <ModuleFoundationView
      title="Sustainable Choices"
      subtitle="Context-aware transport comparisons with transparent per-kilometer emissions estimation."
      phaseLabel="Phase 4 Target"
      emptyTitle="Transport comparator scheduled for Phase 4"
      emptyDescription="Compare solo driving against walking, cycling, public transit, or carpooling with documented emission factors—computed only when trip distance and mode inputs are provided."
      capabilities={[
        'Mode comparison factoring in outdoor AQI safety before recommending active travel',
        'Transparent CO₂e delta formula requiring explicit distance and baseline vehicle inputs',
        'Clear methodology breakdown for every estimate',
      ]}
      dataBoundaryNote="Individual trip shifts reduce personal emissions and local tailpipe exhaust, but BreatheWise AI never claims one trip measurably changes city-wide AQI."
    />
  );
}
