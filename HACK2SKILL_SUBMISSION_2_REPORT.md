# BreatheWise AI — Hack2Skill Submission 2 Technical Report

## 1. Project Title
**BreatheWise AI**

## 2. Short Tagline
*Provenance-first urban air quality intelligence, global ground-station discovery, and deterministic daily exposure planning.*

## 3. Executive Summary
BreatheWise AI is a web-based environmental decision-support application built for navigating severe urban air pollution and winter smog episodes. Unlike generic AQI widgets that blend modelled estimates with sensor readings or fabricate missing indices, BreatheWise AI enforces strict data provenance across every view—separating live government ground-monitoring stations (India CPCB and UK DEFRA UK-AIR) from Copernicus CAMS atmospheric model grids and pure TypeScript deterministic planning engines.

For Submission 2, BreatheWise AI has been substantially expanded and production-hardened:
- **Family Exposure Protection** moved from a Phase 3 placeholder to a fully implemented, consent-gated household protection module.
- **Global Station Discovery (`/api/stations`)** resolved city-alias and pagination truncation bugs across Indian CPCB networks and added UK DEFRA UK-AIR ground monitoring.
- **Cloudflare Workers CPCB Relay** solved production `api.data.gov.in` reachability failures from Netlify's US-East (`cmh`) servers while preserving Netlify as the frontend and non-CPCB API host.
- **19 test files (115 tests)** pass alongside clean TypeScript typechecks and production builds.

## 4. Problem Statement
Urban residents—especially children, elderly family members, commuters, and outdoor workers—need actionable daily timing and exposure guidance during high-pollution episodes. Existing consumer apps often:
1. Confuse ~45 km atmospheric model grid estimates with street-level ground monitoring stations.
2. Mix incompatible AQI scales (US EPA, European EEA, Indian CPCB NAQI) or present 1-hour snapshots as official 24-hour regulatory AQI.
3. Fail silently or drop stations due to city-name mismatches (`New Delhi` vs `Delhi`), 100-record API pagination caps, or regional hosting blocks.

## 5. Target Users
- **Urban Households & Caregivers:** Parents and caregivers managing exposure for children and elderly residents.
- **Daily Commuters & Outdoor Workers:** Individuals planning outdoor travel, errands, or exercise around cleaner atmospheric windows.
- **Data-Conscious Citizens & Researchers:** Users in India, the UK, and globally who want transparent provenance and raw pollutant concentrations.

## 6. Proposed Solution
A provenance-first React + TypeScript application backed by serverless API proxies (Netlify Server + Cloudflare Workers CPCB Relay) that:
1. Retrieves real-time ground-station telemetry (CPCB India, UK DEFRA UK-AIR) alongside Open-Meteo Copernicus CAMS forecasts.
2. Runs deterministic TypeScript algorithms for SmartDay window ranking, Family exposure guidance, and CPCB indicative sub-index math—without delegating safety-critical calculations to an LLM.
3. Isolates API credentials strictly on the server/edge and gates personal household persistence behind explicit user consent.

## 7. Key Features Actually Implemented
- **Overview Command Center (`/`):** Active city AQI summary with strict scale isolation (`US EPA`, `European EEA`, `Indian CPCB`), nearest ground-station callout, and current CAMS pollutant/weather snapshot.
- **Air Quality Intelligence (`/air-quality`):** Multi-station ground-telemetry explorer (`6` Kolkata, `58` Delhi, `23` Mumbai, `8` Bengaluru, `7` Chennai, `14` Hyderabad, `31` London stations verified live), pollutant cards, Recharts hourly forecasts, weather dispersion context, and `Partial Coverage` indicators.
- **SmartDay Planner (`/smartday`):** Deterministic hourly activity optimizer that preserves fixed work/school blocks and ranks cleaner outdoor windows using CAMS forecasts + weather dispersion, with CPCB ground-station context.
- **Family Protection (`/family`):** Household member manager (`Adult`, `Child`, `Elderly Resident`, `Outdoor Worker`, `Commuter`), role-tailored precautions, CPCB vs. CAMS divergence detection, alert history, and consent-gated `localStorage` persistence with session-only fallback.
- **Settings & Trust Controls (`/settings`):** Open-Meteo geocoding search, browser geolocation, AQI scale switcher, dark/light theme, and explicit persistence consent / clear-data controls.

## 8. New Improvements Since Submission 1
1. **Family Protection Module:** Full implementation of household exposure engine, alerts panel, member manager, and consent-gated storage migration.
2. **Global Station Discovery Architecture (`/api/stations`):** Provider-neutral `StationDiscoveryResponse` contract, CPCB alias normalization, 6-page bounded pagination, and coordinate-aware station identity (`api/lib/station-identity.ts`).
3. **UK DEFRA UK-AIR Integration:** Spatial `bbox` query returning up to 31 London ground stations with OGL attribution and `-99` sentinel filtering.
4. **Cloudflare Workers CPCB Relay:** Deployed at `https://breathewise-cpcb-relay.afrozmiddya573.workers.dev` with `caches.default` edge caching (`300s`/`180s`), 1-retry resilience on transient `521`/5xx errors, strict CORS allowlist, and automatic same-origin fallback.
5. **Phase 3.5 Reliability Hardening:** Strict `400` coordinate validation on `/api/air-quality` and `/api/weather`, sanitized error responses, and Netlify Server routing (`netlify/server/index.ts`).
6. **Expanded Test Suite:** Grew to `19` test files and `115` passing tests.

## 9. System Architecture
```text
Browser (React 19 + Vite + TanStack Query on Netlify)
  │
  ├── Indian /api/stations & /api/cpcb-air-quality (when VITE_CPCB_RELAY_URL set)
  │     └─► Cloudflare Worker Relay (breathewise-cpcb-relay.afrozmiddya573.workers.dev)
  │           ├── Edge Cache (caches.default: 300s discovery / 180s observations)
  │           ├── 1-Retry bounded resilience + CPCB_API_KEY Worker Secret
  │           └──► api.data.gov.in (Official CPCB CAAQMS)
  │           (Graceful fallback to Netlify /api/* if relay fails)
  │
  └── Non-CPCB /api/* & UK /api/stations
        └─► Netlify Server (netlify/server/index.ts -> api/lib/routes.ts)
              ├── /api/stations (UK) ──► uk-air.defra.gov.uk (SOS v1 bbox + fallback)
              ├── /api/air-quality   ──► Open-Meteo Copernicus CAMS API
              ├── /api/weather       ──► Open-Meteo Weather API
              └── /api/geocode       ──► Open-Meteo Geocoding API
```

## 10. Frontend & Backend Technologies
- **Frontend:** React 19, TypeScript (`~5.9.3`), Vite 7, Tailwind CSS v4, React Router v7, TanStack Query v5, Zod v4, Lucide icons.
- **Backend / Edge:** Node.js HTTP handlers (`api/*.ts`), Netlify Server (`@netlify/server`), Cloudflare Workers (`workers/cpcb-relay/`, `wrangler`).
- **Testing:** Vitest, React Testing Library, jsdom.

## 11. APIs & External Data Sources
- **Official CPCB / data.gov.in CAAQMS** (India ground stations, `Government Open Data License - India`)
- **UK DEFRA UK-AIR SOS API v1** (UK AURN ground stations, `Open Government Licence`)
- **Open-Meteo Air Quality API / Copernicus CAMS** (`CC-BY 4.0`, ~11 km Europe / ~45 km global)
- **Open-Meteo Weather & Geocoding APIs**

## 12. AI / ML Components & Actual Roles
- **Implemented Today:** All runtime calculations in the deployed app (CPCB NAQI sub-indices, US/EU AQI classification, SmartDay hourly window ranking, Family exposure guidance) are **100% deterministic TypeScript algorithms**—no LLM or ML model runs in the live app.
- **Planned (Phase 5):** The `/assistant` route (`AssistantPage.tsx`) renders a `ModuleFoundationView` placeholder for a future server-side `@google/genai` integration.
- **Development Workflow:** Google Antigravity and Gemini tooling were used during engineering, code auditing, and verification—explicitly distinguished from in-app runtime features.

## 13. Data Processing & AQI Methodology
- **Strict Scale Isolation:** US EPA AQI, European EEA AQI, and Indian CPCB NAQI are never averaged or converted into one another.
- **16-Hour Official CPCB Rule:** 1-hour CPCB snapshots always report `officialAqi: null` (`insufficient_historical_hours`) alongside an `indicativeHourlyAqi` peak sub-index.
- **No Synthetic UK DAQI:** UK-AIR stations report raw pollutant concentrations (`µg/m³`, `mg/m³`) and `officialAqi: null` (`not_provided_by_network`).
- **Missing Values:** `null` or negative sentinel values (e.g., UK-AIR `-99`) remain `null`/`unavailable` and are never coerced to `0`.

## 14. Security & Privacy Considerations
- `CPCB_API_KEY` is stored strictly in Cloudflare Worker Secrets and Netlify server env vars—never prefixed with `VITE_` and never present in `dist/`.
- Strict Zod input validation, sanitized error responses (`api-key=[REDACTED]`), `no-store` headers on APIs/errors, and strict CORS allowlist (`https://breathewiseaii.netlify.app`, `http://localhost:5175`) on the Cloudflare relay.
- Household profiles default to **session-only** memory unless the user explicitly enables `localStorage` persistence consent (with full clear-data deletion).

## 15. Testing & Verification Results
- `npm run typecheck`: **0 errors**
- `npm run build`: **Passed** (`1870` modules, `8.91s`)
- `npm test -- --run --testTimeout=15000`: **19 test files, 115/115 tests passed**
- **Live Production Verification:** Verified across Kolkata, Delhi, Mumbai, Bengaluru, Chennai, Hyderabad, and London on `https://breathewiseaii.netlify.app`.

## 16. Deployment Architecture
- **Netlify (`breathewiseaii`):** Hosts static Vite `dist/` + Node API routes via `netlify/server/index.ts`, with `VITE_CPCB_RELAY_URL` configured for production builds.
- **Cloudflare Workers (`breathewise-cpcb-relay`):** Deployed on `workers.dev` with Smart Placement (`placement.mode = "smart"`), edge caching, and `CPCB_API_KEY` Worker Secret.

## 17. Screenshots & Evidence Required
See [SUBMISSION_2_EVIDENCE_CHECKLIST.md](file:///c:/Users/afroz%20middya/OneDrive/Desktop/breathewise-ai/SUBMISSION_2_EVIDENCE_CHECKLIST.md) for the exact screenshot and video capture checklist.

## 18. Current Limitations
- Indoor Air Lab, Sustainable Choices, Community Hub, and Gemini AI Assistant remain Phase 4/5 placeholders.
- `workers.dev` uses best-effort per-isolate rate limiting (`60 req/min`) without a custom-domain Zone WAF Rate Limiting Rule.
- Transient upstream `data.gov.in` `521`/timeout errors on cold uncached queries can occasionally trigger a fallback error requiring one click of `Retry`.
- Netlify's free-tier `"Powered by Netlify"` badge overlaps the bottom-right mobile navigation button on narrow viewports (`~444px`).

## 19. Future Roadmap
- **Phase 4:** Implement deterministic Indoor Air Lab (CADR/ACH calculator), Sustainable Choices (transport CO₂e comparator), and moderated Community Action Hub.
- **Phase 5:** Integrate server-side `@google/genai` `/api/assistant` endpoint with Zod-validated structured JSON output.
- **Phase 6:** Add Playwright E2E test suite, interactive Leaflet map layer, and Cloudflare custom-domain Zone WAF rate limiting.

## 20. Conclusion & Impact
BreatheWise AI Submission 2 delivers a production-verified, multi-country air-quality intelligence platform that combines real government ground telemetry (India & UK), Copernicus atmospheric forecasts, deterministic daily scheduling, and consent-first family protection—while maintaining rigorous scientific honesty and provenance transparency.
