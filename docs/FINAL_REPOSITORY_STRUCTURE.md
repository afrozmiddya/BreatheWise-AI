# BreatheWise AI — Final Repository Structure

```text
BreatheWise-AI/
├── api/
│   ├── lib/
│   │   ├── cors.ts
│   │   ├── cpcb-core.ts
│   │   ├── geo.ts
│   │   ├── http.ts
│   │   ├── rateLimiter.ts
│   │   ├── routes.ts
│   │   ├── station-identity.ts
│   │   └── uk-air.ts
│   ├── air-quality.ts
│   ├── assistant.ts
│   ├── cpcb-air-quality.ts
│   ├── geocode.ts
│   ├── stations.ts
│   └── weather.ts
├── netlify/
│   └── server/
│       └── index.ts
├── workers/
│   └── cpcb-relay/
│       ├── src/index.ts
│       ├── package.json
│       ├── tsconfig.json
│       ├── wrangler.jsonc
│       └── README.md
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── ErrorBoundary.tsx
│   │   └── providers/AppContext.tsx
│   ├── calculations/
│   │   ├── family-exposure/
│   │   │   ├── alerts.ts
│   │   │   └── types.ts
│   │   ├── smartday/
│   │   │   ├── intervals.ts
│   │   │   └── types.ts
│   │   ├── aqi-scales.ts
│   │   ├── cpcb-aqi.ts
│   │   ├── family-exposure.ts
│   │   ├── indoor-air.ts
│   │   ├── smartday-optimizer.ts
│   │   └── sustainability.ts
│   ├── components/
│   │   ├── layout/AppShell.tsx
│   │   └── ui/ (Badge, Button, Card, DataProvenanceBar, EmptyState, ErrorState, LoadingState, index.ts)
│   ├── features/
│   │   ├── air-quality/ (AirQualityPage.tsx, airQualityHelpers.tsx)
│   │   ├── assistant/AssistantPage.tsx
│   │   ├── community/CommunityPage.tsx
│   │   ├── family/ (FamilyAlertsPanel.tsx, FamilyPage.tsx, HouseholdMemberManager.tsx)
│   │   ├── indoor-air/IndoorAirPage.tsx
│   │   ├── overview/OverviewPage.tsx
│   │   ├── settings/SettingsPage.tsx
│   │   ├── smartday/SmartDayPage.tsx
│   │   └── sustainability/SustainabilityPage.tsx
│   ├── lib/ (constants.ts, env.ts, locations.ts, provenance.ts, storage.ts)
│   ├── services/ (http.ts, index.ts, queryKeys.ts, ai/, air-quality/, cpcb/, geocoding/, stations/, weather/)
│   ├── styles/index.css
│   ├── tests/ (22 Vitest + React Testing Library test files + setup.ts)
│   ├── types/ (air-quality, assistant, family, geocoding, household, index, monitoring, provenance, weather)
│   ├── main.tsx
│   └── vite-env.d.ts
├── e2e/
│   └── smoke.spec.ts
├── docs/
│   ├── FINAL_CODE_QUALITY_AUDIT.md
│   ├── FINAL_PRODUCTION_READINESS_REPORT.md
│   ├── FINAL_REPOSITORY_STRUCTURE.md
│   └── REPOSITORY_CLEANUP_AUDIT.md
├── .env.example
├── .gitignore
├── index.html
├── netlify.toml
├── package.json
├── package-lock.json
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vite.config.ts
├── vitest.config.ts
├── architecture.md
└── README.md
```
