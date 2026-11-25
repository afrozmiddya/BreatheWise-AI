import { ModuleFoundationView } from '@/components/ui/ModuleFoundationView';

export function IndoorAirPage() {
  return (
    <ModuleFoundationView
      title="Indoor Air Lab"
      subtitle="Deterministic room-volume calculator, purifier CADR sizing, window ventilation timing, and low-cost filtration interventions."
      phaseLabel="Phase 4 Target"
      emptyTitle="Indoor Air Lab calculators scheduled for Phase 4"
      emptyDescription="All CADR and Air Changes per Hour (ACH) formulas will run deterministically in tested TypeScript with explicit ceiling height, mixing, and filter-maintenance assumptions."
      capabilities={[
        'Room volume (L × W × H) and target ACH purifier CADR calculator',
        'Window-opening guidance comparing outdoor PM2.5 against indoor CO₂ tradeoffs',
        'Low-cost DIY box-fan filtration and source-control strategies',
      ]}
      dataBoundaryNote="Every indoor intervention will display practical limitations such as noise, energy draw, and lack of gas/CO₂ removal by particle-only filters."
    />
  );
}
