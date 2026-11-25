export interface NavItem {
  id: string;
  label: string;
  shortLabel: string;
  path: string;
  description: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    path: '/',
    description: 'Command center summarizing environmental status, active location, and daily decisions',
  },
  {
    id: 'air-quality',
    label: 'Air Quality',
    shortLabel: 'AQI',
    path: '/air-quality',
    description: 'Live model conditions, pollutant breakdown, hourly forecasts, and weather context',
  },
  {
    id: 'smartday',
    label: 'SmartDay Planner',
    shortLabel: 'SmartDay',
    path: '/smartday',
    description: 'Deterministic schedule optimizer identifying relatively cleaner outdoor windows',
  },
  {
    id: 'family',
    label: 'Family Protection',
    shortLabel: 'Family',
    path: '/family',
    description: 'Role-tailored environmental precautions for children, elderly, commuters, and outdoor workers',
  },
  {
    id: 'indoor-air',
    label: 'Indoor Air Lab',
    shortLabel: 'Indoor Lab',
    path: '/indoor-air',
    description: 'Room volume, CADR purifier sizing, ventilation timing, and low-cost interventions',
  },
  {
    id: 'sustainability',
    label: 'Sustainable Choices',
    shortLabel: 'Choices',
    path: '/sustainability',
    description: 'Transparent transport mode comparisons and methodology-backed emissions estimates',
  },
  {
    id: 'assistant',
    label: 'AI Assistant',
    shortLabel: 'Assistant',
    path: '/assistant',
    description: 'Grounded Gemini advisor citing retrieved measurements and stated assumptions',
  },
  {
    id: 'community',
    label: 'Community',
    shortLabel: 'Community',
    path: '/community',
    description: 'Neighborhood smog action playbooks and future-ready verified report architecture',
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    path: '/settings',
    description: 'AQI scale preference, theme, local storage consent, and data provenance controls',
  },
] as const;

export const DATA_ATTRIBUTION = {
  openMeteo: 'Weather & Air Quality data via Open-Meteo (CC-BY 4.0) powered by Copernicus CAMS.',
  openStreetMap: 'Map tiles © OpenStreetMap contributors.',
  medicalDisclaimer:
    'BreatheWise AI provides general environmental guidance only and does not offer medical diagnoses or clinical advice.',
} as const;
