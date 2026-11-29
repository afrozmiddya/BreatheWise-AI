# BreatheWise AI — System Architecture

**Competition:** PromptWars Virtual — Challenge 06: Urban Air Quality Assistant  
**Target:** Provenance-first environmental decision-support application for navigating urban air pollution and winter smog.

---

## 1. Architectural Philosophy & Core Principles

BreatheWise AI is built as a **provenance-first environmental decision system**. Every piece of information displayed in the UI falls into one of four explicitly labeled categories:

1. **Observed / Current Model Snapshot (`live`)**: Ground-station observations (India CPCB CAAQMS, UK DEFRA UK-AIR) or current-hour Open-Meteo Copernicus CAMS grid estimates with explicit timestamps and freshness indicators.
2. **Forecast (`forecast`)**: Hourly and daily forward projections with explicit model horizon and freshness decay.
3. **Deterministic Estimate (`estimate`)**: Pure TypeScript calculations (SmartDay window scores, Family Exposure guidance, Indoor Air CADR/ACH sizing, Transport CO₂e deltas) executed in tested application code—never delegated to an LLM—with all assumptions exposed in the UI.
4. **Unavailable (`unavailable`)**: Missing pollutant metrics, unsupported regional ground-station providers (`no_provider`), or offline/degraded upstream APIs, surfaced explicitly with zero fallback fabrication.

---

## 2. Technology Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **UI Framework** | React 19 + TypeScript + Vite | Fast HMR, strict type safety (`strict`, `noUnusedLocals`, `noUnusedParameters`), code-split static bundle |
| **Styling & Design System** | Tailwind CSS v4 (`@tailwindcss/vite`) | CSS custom properties, dark/light theme tokens, reduced-motion support |
| **Routing** | React Router (`react-router-dom`) | Client-side navigation across all 9 product modules |
| **Server State & Caching** | TanStack Query (`@tanstack/react-query`) | Stale-while-revalidate caching, explicit `dataUpdatedAt` freshness tracking, graceful retry/error states |
| **Validation** | Zod | Runtime schema validation across user inputs, upstream API responses, serverless requests, and Gemini JSON outputs |
| **Backend** | Node.js handlers (`api/*.ts`) served by Netlify Server (`netlify/server/index.ts`) | Server-side credential isolation, Zod validation, rate limiting, and sanitized error responses |
| **CPCB Edge Relay** | Cloudflare Workers (`workers/cpcb-relay`) | Edge caching, bounded retries, and `CPCB_API_KEY` secret isolation for Indian CPCB requests |
| **GenAI** | Server-side Gemini 2.5 Flash REST integration (`api/assistant.ts`) | Structured JSON schema outputs with deterministic grounded fallback when `GEMINI_API_KEY` is unconfigured |
| **Testing** | Vitest + React Testing Library + jsdom + Playwright | Unit/component testing for deterministic logic, API handlers, and E2E smoke specification |

### Deployment Architecture

- **Netlify** publishes the Vite output from `dist/` and serves `/api/*` through `netlify/server/index.ts` (`netlify.toml`).
- **Cloudflare Workers** (`workers/cpcb-relay/`) hosts the dedicated CPCB edge relay when `VITE_CPCB_RELAY_URL` is configured, with Netlify `/api/cpcb-air-quality` and `/api/stations` as fallback.
- Server-only secrets (`CPCB_API_KEY`, `GEMINI_API_KEY`) are never prefixed with `VITE_` and never bundled into `dist/`.

---

## 3. Directory Structure & Separation of Concerns

```text
BreatheWise-AI/
├── api/                        # Node.js API handlers served by Netlify Server
│   ├── lib/                    # cors.ts, cpcb-core.ts, geo.ts, http.ts, rateLimiter.ts, routes.ts, station-identity.ts, uk-air.ts
│   ├── air-quality.ts          # Open-Meteo CAMS air quality proxy + Zod validation
│   ├── assistant.ts            # Server-only Gemini 2.5 Flash endpoint + deterministic fallback
│   ├── cpcb-air-quality.ts     # CPCB observations proxy
│   ├── geocode.ts              # Open-Meteo Geocoding proxy
│   ├── stations.ts             # Provider-aware station discovery (CPCB, UK-AIR, no_provider)
│   └── weather.ts              # Open-Meteo Weather forecast proxy
├── netlify/
│   └── server/index.ts         # Netlify Server entrypoint routing /api/*
├── workers/
│   └── cpcb-relay/             # Cloudflare Worker CPCB edge relay + wrangler.jsonc
├── src/
│   ├── app/                    # App.tsx, ErrorBoundary.tsx, providers/AppContext.tsx
│   ├── components/
│   │   ├── layout/             # AppShell.tsx (single H1, sidebar, mobile drawer & quick bar)
│   │   └── ui/                 # Badge, Button, Card, DataProvenanceBar, EmptyState, ErrorState, LoadingState
│   ├── calculations/           # Pure deterministic engines (aqi-scales, cpcb-aqi, family-exposure/, smartday/, indoor-air, sustainability)
│   ├── features/               # 9 domain views (overview, air-quality, smartday, family, indoor-air, sustainability, community, assistant, settings)
│   ├── lib/                    # constants.ts, env.ts, locations.ts, provenance.ts, storage.ts
│   ├── services/               # Typed frontend API clients calling /api/* + queryKeys.ts
│   ├── styles/                 # Tailwind v4 design tokens
│   ├── tests/                  # Vitest + React Testing Library test suites
│   └── types/                  # Shared TypeScript interfaces & Zod schemas
├── e2e/                        # Playwright smoke suite (smoke.spec.ts)
├── docs/                       # Final audit, cleanup, and production readiness reports
├── .env.example
├── .gitignore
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

---

## 4. Scientific & Data Provenance Rules

1. **Scale Isolation:** Indian CPCB NAQI (`indian_cpcb`), US EPA AQI (`us_aqi`), and European EEA AQI (`european_aqi`) are stored in separate typed fields and never silently averaged or converted.
2. **Ground Stations vs. Model Estimates:** CPCB and UK-AIR ground-station readings are visually and structurally separated from Open-Meteo Copernicus CAMS gridded model estimates.
3. **Null Preservation:** Missing pollutant fields remain `null` and are never coerced to `0`.
4. **CPCB & UK-AIR Integrity:** Hourly CPCB snapshots are never labeled as official 24-hour CPCB NAQI when 16-hour/pollutant coverage requirements are unmet, and UK-AIR never invents a synthetic UK DAQI.
