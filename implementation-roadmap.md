# BreatheWise AI — Implementation Roadmap & Acceptance Criteria

This roadmap breaks development into controlled, verifiable phases. Each phase has explicit deliverables, engineering checks, and measurable acceptance criteria before advancing.

---

## Phase 0 — Inspection & Planning *(Completed)*
- Inspect workspace and verify local toolchain (`Node v24.14.0`, `npm 11.9.0`, `git 2.54.0`).
- Verify official documentation for Open-Meteo (Air Quality, Weather, Geocoding), `@google/genai`, Tailwind CSS v4, and Vercel Serverless Functions.
- Produce [architecture.md](file:///c:/Users/afroz%20middya/OneDrive/Desktop/breathewise-ai/architecture.md) and [implementation-roadmap.md](file:///c:/Users/afroz%20middya/OneDrive/Desktop/breathewise-ai/implementation-roadmap.md).

---

## Phase 1 — Project Foundation *(Current Phase)*
**Goal:** Establish a clean, tested, responsive, production-buildable application shell with typed contracts and design tokens—without fabricated data.

### Deliverables
1. Vite + React + TypeScript project initialization (`package.json`, `tsconfig.json`, `vite.config.ts`).
2. Tailwind CSS v4 design system (`src/styles/index.css`) with dark navy/emerald default theme, light theme toggle, typography, and reduced-motion/focus styles.
3. Application routing (`react-router-dom`) covering all 9 navigation routes (`Overview`, `Air Quality`, `SmartDay Planner`, `Family Protection`, `Indoor Air Lab`, `Sustainable Choices`, `AI Assistant`, `Community`, `Settings`) + Onboarding flow.
4. Responsive `AppShell` (desktop collapsible sidebar, mobile bottom navigation + drawer, top context bar with location/scale/theme controls).
5. Reusable UI component library (`Card`, `Button`, `Badge`, `LoadingState`, `EmptyState`, `ErrorState`, `DataProvenanceBar`).
6. Core typed domain contracts & Zod schemas (`src/types/*`) and typed API client interfaces (`src/services/*`).
7. Deterministic AQI scale classification utility (`src/calculations/aqi-scales.ts`) supporting `us_aqi` and `european_aqi` strictly without mixing scales.
8. `.env.example`, `vercel.json` security headers, and `.gitignore`.
9. Vitest + React Testing Library setup and passing initial test suite.

### Phase 1 Acceptance Criteria
- `npm run build` completes with zero TypeScript or Vite bundling errors.
- `npm run test` passes 100% of unit and component tests (AQI scale boundaries, missing-data handling, AppShell navigation, mobile/desktop responsiveness helpers, UI state components).
- Live browser inspection shows zero console errors, clean responsive layout at mobile (375px) and desktop (1280px+), and working navigation across all 9 routes.

---

## Phase 2 — Environmental Data Pipeline, Onboarding & Air Quality Module
**Goal:** Connect real Open-Meteo APIs via Vercel serverless endpoints, implement location search/geolocation/household onboarding, and build the Air Quality Intelligence & Overview pages.

### Deliverables
- Dependencies added: `recharts`, `leaflet`, `@types/leaflet`.
- Serverless endpoints: `api/geocode.ts`, `api/air-quality.ts`, `api/weather.ts` with Zod validation, sanitized error responses, rate limiting, and provenance envelopes (`fetchedAt`, `modelDomain`, `freshness`).
- Location & Household Onboarding (`src/features/onboarding/`): city search, optional browser geolocation with explicit consent, household roles (adults, children, elderly, outdoor workers), schedule & lifestyle inputs, skippable steps, consent-gated `localStorage` persistence.
- Air Quality Intelligence (`src/features/air-quality/`) & Overview (`src/features/overview/`):
  - Current AQI with explicit `US EPA` or `European EEA` scale switcher (never silently combined).
  - Pollutant breakdown (`PM2.5`, `PM10`, `O3`, `NO2`, `SO2`, `CO`) with plain-language explanations and missing-data indicators.
  - 24–72h hourly forecast charts (Recharts) + weather context (wind speed, humidity, pressure, temperature inversion risk indicator).
  - Leaflet + OpenStreetMap location view showing resolved CAMS grid coordinates and regional resolution disclaimer.

### Phase 2 Acceptance Criteria
- Real queries return live Open-Meteo data for arbitrary cities; network failures render `ErrorState` with retry and never show synthetic fallback numbers.
- Unit tests verify Zod parsing for valid, partial/missing (`null`), and malformed API payloads.

---

## Phase 3 — SmartDay Optimizer & Family Exposure Planner
**Goal:** Build the signature deterministic SmartDay Optimizer and role-tailored Family Protection module.

### Deliverables
- `src/calculations/smartday.ts`:
  - Scores hourly forecast windows using pollutant concentrations (`pm2_5`, `pm10`, `o3`, `no2`) and weather dispersion factors (wind, precipitation).
  - Preserves fixed commitments (work, school) while finding relatively cleaner windows for flexible outdoor routines (walk, exercise, errands).
  - Never promises a "pollution-free" window; surfaces confidence score, assumptions, and timestamp.
  - Produces side-by-side Original vs. Optimized schedule comparison with estimated exposure reduction delta.
- `src/features/family/`:
  - Role-specific practical precautions for commuters, children, elderly residents, and outdoor workers.
  - Explicit banner separating general environmental guidance from medical advice; zero diagnosis or medical outcome predictions.

### Phase 3 Acceptance Criteria
- Deterministic tests verify fixed-block preservation, tie-breaking, missing-forecast degradation, and no "0 pollution / pollution-free" claims.
- Original vs. Optimized comparison renders accurately with clear rationale per slot.

---

## Phase 4 — Indoor Air Lab, Sustainable Choices & Community
**Goal:** Deliver deterministic indoor air engineering tools, transport sustainability comparisons, and an honest community action hub.

### Deliverables
- `src/calculations/indoor-air.ts` & `src/features/indoor-air/`:
  - Room volume calculator (`L × W × H`) and target Air Changes per Hour (ACH) purifier CADR sizing formula (`CADR = Volume × ACH / 60`, supporting m³/h and CFM with explicit ceiling-height & mixing assumptions).
  - Outdoor-vs-indoor ventilation guidance (e.g., advising against natural window ventilation when outdoor PM2.5 exceeds WHO/EPA thresholds, with caveats about indoor CO₂ buildup).
  - Low-cost interventions (DIY Corsi-Rosenthal box concepts, wet mopping, cooking exhaust) with transparent limitations.
- `src/calculations/sustainability.ts` & `src/features/sustainability/`:
  - Mode-shift comparison (solo petrol/diesel car vs walking, cycling, transit, carpooling) using documented per-km emission factors, requiring trip distance & mode inputs before computing savings.
  - Explicit disclaimer that individual trips do not measurably alter city-wide AQI.
- `src/features/community/`:
  - Practical community-level pollution reduction playbooks (school no-idling zones, neighborhood carpools, leaf/trash burning alternatives).
  - Future-ready TypeScript schema & submission preview structure for verified local reports—zero fabricated reports or fake community stats.

### Phase 4 Acceptance Criteria
- Unit tests cover CADR/ACH boundary inputs, invalid dimensions, and emission calculation prerequisites (returns `unavailable` when distance is missing).

---

## Phase 5 — Gemini AI Assistant (`@google/genai`) & Trust Audit
**Goal:** Integrate server-side Gemini environmental reasoning grounded strictly in retrieved API data and deterministic calculations.

### Deliverables
- Dependency added: `@google/genai` (server-side usage in `api/assistant.ts`).
- `api/assistant.ts`:
  - Validates user prompt, household summary, and retrieved environmental context via Zod.
  - Enforces rate limiting and 15s timeout.
  - Requests structured JSON (`responseMimeType: "application/json"`, `responseSchema`) separating `factualReadings`, `aiRecommendations`, `assumptions`, and `limitations`.
  - Graceful fallback response if `GEMINI_API_KEY` is missing or upstream fails.
- `src/features/assistant/`:
  - Conversational + quick-prompt UI visually distinguishing retrieved factual metrics from AI interpretation.
- Settings & Trust controls: data provenance inspector, scale preference, theme preference, consent & local storage management.

### Phase 5 Acceptance Criteria
- Automated tests verify Gemini response Zod validation, error sanitization, and prompt-injection/missing-key graceful handling.
- Zero `GEMINI_API_KEY` references in client bundle (`dist/`).

---

## Phase 6 — Full QA, E2E Playwright Verification & Deployment Readiness
**Goal:** Competition-grade verification across accessibility, security, responsiveness, and reliability.

### Deliverables
- Playwright E2E suite covering core user journeys (onboarding, location search, AQI scale switch, SmartDay optimization, Indoor Air Lab calculation, mobile nav).
- Security & bundle audit (no secrets in `dist/`, CSP & security headers verified, WCAG AA contrast & keyboard navigation check).
- Production deployment configuration verified for GitHub + Vercel.
