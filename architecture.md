# BreatheWise AI — System Architecture

**Competition:** PromptWars Virtual — Challenge 06: Urban Air Quality Assistant  
**Target:** Competition-grade environmental intelligence application for navigating severe winter smog and urban air pollution.

---

## 1. Architectural Philosophy & Core Principles

BreatheWise AI is built as a **provenance-first environmental decision system**, not a generic chatbot or static AQI widget. Every piece of information displayed in the UI falls into one of four explicitly labeled categories:

1. **Observed / Current Model Snapshot (`live`)**: Current-hour grid readings retrieved from Open-Meteo APIs with explicit model domain, grid coordinates, and retrieval timestamp.
2. **Forecast (`forecast`)**: Hourly and daily forward projections (up to 5 days for air quality, up to 16 days for weather) with explicit model horizon and freshness decay.
3. **Deterministic Estimate (`estimate`)**: Pure TypeScript calculations (SmartDay window scores, CADR/ACH purifier sizing, transport CO₂e savings) executed in tested application code—never delegated to an LLM—with all assumptions exposed in the UI.
4. **Unavailable (`unavailable`)**: Missing pollutant metrics, unsupported regional variables (e.g., pollen outside Europe), or offline/degraded upstream APIs, surfaced explicitly with zero fallback fabrication.

---

## 2. Technology Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **UI Framework** | React 19 + TypeScript + Vite | Fast HMR, strict type safety, modern concurrent rendering, static bundle output |
| **Styling & Design System** | Tailwind CSS v4 (`@tailwindcss/vite`) | Zero-runtime CSS custom properties, dark-first navy/emerald tokens, reduced-motion support |
| **Routing** | React Router (`react-router-dom`) | Clean client-side navigation across all 9 product modules + deep linking |
| **Server State & Caching** | TanStack Query (`@tanstack/react-query`) | Stale-while-revalidate caching, explicit `dataUpdatedAt` freshness tracking, graceful retry/error states |
| **Validation** | Zod | Runtime schema validation at every boundary: user input, upstream API responses, serverless requests, and Gemini JSON outputs |
| **Charts & Maps** *(Phase 2+)* | Recharts + Leaflet (OpenStreetMap) | Accessible, responsive pollutant timelines and spatial grid context without paid map keys |
| **Backend** | Node handlers (`api/*.ts`) served by Netlify Server or Vercel Functions | Server-side credential isolation, request validation, rate limiting |
| **GenAI** *(Phase 4)* | `@google/genai` SDK | Official current Gemini SDK with structured JSON schema outputs (`responseMimeType: "application/json"`) |
| **Testing** | Vitest + React Testing Library + Playwright | Fast unit/component testing for deterministic logic + end-to-end journey verification |

### Netlify deployment

Netlify publishes the Vite output from `dist` and serves `/api/*` through `netlify/server/index.ts`. The CPCB proxy reads `CPCB_API_KEY` on the server. Scope provider credentials to Functions when configuring Netlify environment variables, and never prefix them with `VITE_`. The Gemini assistant remains a planned integration and does not need a key to deploy the current app.

Netlify's exact-value scan ignores only `RATE_LIMIT_WINDOW_MS`: it is a non-sensitive duration that can also appear in source and examples. API keys are not excluded, and smart detection remains enabled.

---

## 3. Directory Structure & Separation of Concerns

```text
breathewise-ai/
├── api/                        # Vercel Serverless Functions (Node/Web Standard Request/Response)
│   ├── air-quality.ts          # Proxy + Zod validation + caching headers for Open-Meteo AQ
│   ├── weather.ts              # Proxy + Zod validation for Open-Meteo Weather
│   ├── geocode.ts              # Proxy + sanitization for Open-Meteo Geocoding
│   └── assistant.ts            # Server-only Gemini @google/genai endpoint with rate limiting
├── public/                     # Static assets & favicon
├── src/
│   ├── app/                    # App shell wiring, Router, QueryClient, Theme & Household providers
│   ├── components/
│   │   ├── layout/             # AppShell, Sidebar, MobileNav, TopContextBar
│   │   └── ui/                 # Card, Button, Badge, LoadingState, EmptyState, ErrorState, ProvenanceBanner
│   ├── features/               # 9 domain views + Onboarding
│   │   ├── onboarding/
│   │   ├── overview/           # (mapped from dashboard)
│   │   ├── air-quality/
│   │   ├── smartday/
│   │   ├── family/
│   │   ├── indoor-air/
│   │   ├── sustainability/
│   │   ├── assistant/
│   │   ├── community/
│   │   └── settings/
│   ├── services/               # Typed frontend API clients calling /api/*
│   │   ├── air-quality/
│   │   ├── weather/
│   │   ├── geocoding/
│   │   └── ai/
│   ├── calculations/           # Pure deterministic engines (AQI scales, SmartDay, Indoor Lab, CO2e)
│   ├── hooks/                  # Custom hooks (useGeolocation, useMediaQuery, useLocalStorageConsent)
│   ├── lib/                    # Constants, queryKeys, formatting, provenance helpers
│   ├── types/                  # Shared TypeScript interfaces & Zod schemas
│   ├── styles/                 # Tailwind v4 @import + @theme tokens (dark/light themes)
│   └── tests/                  # Vitest setup + unit/integration test suites
├── tests/e2e/                  # Playwright end-to-end tests (Phase 5)
├── architecture.md
├── implementation-roadmap.md
├── .env.example
└── vercel.json                 # Security headers, SPA rewrites, API routing
```

### Architectural Refinements Over Generic Templates
- **Strict `calculations/` vs `services/` boundary**: Deterministic math (AQI scale classification, SmartDay scoring, CADR sizing, emission deltas) lives in pure functions under `src/calculations/` with zero React or network dependencies, enabling 100% deterministic unit testing.
- **Explicit `overview/` and `settings/` feature folders**: Aligns directory names directly with the 9-item navigation (`Overview`, `Air Quality`, `SmartDay Planner`, `Family Protection`, `Indoor Air Lab`, `Sustainable Choices`, `AI Assistant`, `Community`, `Settings`).
- **Backend Proxy for All External Data**: Even though Open-Meteo does not require an API key, routing `/api/air-quality`, `/api/weather`, and `/api/geocode` through Vercel serverless functions enables uniform Zod response validation, edge/CDN caching (`Cache-Control: s-maxage`), consistent provenance envelopes (`fetchedAt`, `upstreamUrl`, `freshness`), and eliminates client CORS surprises.

---

## 4. Verified External API Specifications & Limitations

### 4.1 Open-Meteo Air Quality API
- **Endpoint:** `GET https://air-quality-api.open-meteo.com/v1/air-quality`
- **Verified Parameters:** `latitude`, `longitude`, `current`, `hourly`, `domains` (`auto` | `cams_europe` | `cams_global`), `forecast_days` (0–7, default 5), `past_days`, `timezone` (`auto` or IANA tz).
- **Verified Variables:**
  - Particulates & gases: `pm2_5` (µg/m³), `pm10` (µg/m³), `nitrogen_dioxide` (µg/m³), `ozone` (µg/m³), `sulphur_dioxide` (µg/m³), `carbon_monoxide` (µg/m³), `ammonia`, `dust`, `uv_index`.
  - Indices: `european_aqi` (0–20 Good, 20–40 Fair, 40–60 Moderate, 60–80 Poor, 80–100 Very Poor, >100 Extremely Poor) and `us_aqi` (0–50 Good, 51–100 Moderate, 101–150 USG, 151–200 Unhealthy, 201–300 Very Unhealthy, 301–500+ Hazardous), plus per-pollutant sub-indices (e.g., `us_aqi_pm2_5`, `european_aqi_pm2_5`).
- **Scale Integrity Rule:** `european_aqi` and `us_aqi` use different breakpoints, averaging periods, and numeric bands. BreatheWise AI stores them in separate typed fields, displays the active scale badge everywhere an index appears, and **never** blends or converts between scales implicitly.

### 4.2 Open-Meteo Weather Forecast API
- **Endpoint:** `GET https://api.open-meteo.com/v1/forecast`
- **Verified Parameters:** `latitude`, `longitude`, `current`, `hourly`, `daily`, `timezone`, `forecast_days`, `models` (`best_match`).
- **Winter Smog Relevant Variables:** `temperature_2m`, `relative_humidity_2m`, `apparent_temperature`, `precipitation`, `wind_speed_10m`, `wind_direction_10m`, `wind_gusts_10m`, `surface_pressure`, `cloud_cover`, `weather_code`, `sunrise`, `sunset`.
- **Why Weather Matters for Smog:** Low wind speed (< 5 km/h), high surface pressure, and cold morning/evening temperature inversions trap PM2.5 near ground level—directly informing SmartDay window confidence and ventilation guidance.

### 4.3 Open-Meteo Geocoding API
- **Endpoint:** `GET https://geocoding-api.open-meteo.com/v1/search`
- **Verified Parameters:** `name` (min 2 chars), `count` (1–100), `language` (`en`), `format` (`json`).
- **Returns:** `results[]` with `id`, `name`, `latitude`, `longitude`, `elevation`, `country`, `country_code`, `admin1`, `timezone`, `population`. Note: `results` may be omitted when zero matches are found—Zod schema must handle `results: z.array(...).optional().default([])`.

### 4.4 Google Gemini API (`@google/genai`)
- **SDK:** `@google/genai` (`new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })`)
- **Invocation:** Server-only inside `api/assistant.ts`. Never imported or referenced in `src/`.
- **Structured Output:** Uses `config.responseMimeType = "application/json"` with `config.responseSchema` (or `responseJsonSchema`), validated again server-side and client-side with Zod before rendering.
- **Grounding Contract:** Prompts inject the exact retrieved Open-Meteo JSON snapshot, timestamps, and deterministic calculation outputs. System instructions prohibit inventing readings, medical diagnoses, or pollution-free promises.

### 4.5 Identified API Limitations, Terms & Risks

| Risk / Limitation | Source | Mitigation in BreatheWise AI |
| :--- | :--- | :--- |
| **Spatial grid resolution (~11 km Europe / ~45 km global)** | Open-Meteo CAMS | Label data as "Regional Atmospheric Model (CAMS)" and warn that street-level traffic/woodsmoke spikes may exceed grid values. |
| **Model update latency (12–24h CAMS cycles)** | Open-Meteo CAMS | Display `fetchedAt` and data timestamp; mark data stale if older than 90 minutes; never call model output "sensor measurement". |
| **Non-commercial free tier limits (<10,000 calls/day, 600/min)** | Open-Meteo Terms (CC-BY 4.0) | Attribution footer crediting Open-Meteo & Copernicus CAMS; TanStack Query `staleTime` (15 min) + serverless `Cache-Control` headers. |
| **Pollen variables Europe-only** | Open-Meteo AQ | Treat pollen as optional (`null` outside Europe) and render "Not available in this region" without errors. |
| **Gemini API quota / latency / malformed output** | Gemini Free Tier | Server-side timeout (15s), rate limiting per IP, Zod validation of response, and deterministic fallback guidance when AI is unavailable. |
| **OpenStreetMap tile usage limits** | OSM Tile Policy | Include OSM attribution, restrict unnecessary zoom/pan tile bursts, avoid heavy tile preloading. |

---

## 5. Security Architecture

1. **Zero Client Secrets:** `GEMINI_API_KEY` is read exclusively in `api/assistant.ts` via `process.env.GEMINI_API_KEY`. No `VITE_` prefix is ever used for secrets.
2. **Input & Output Validation:** Every serverless handler parses query/body payloads with strict Zod schemas (e.g., latitude `[-90, 90]`, longitude `[-180, 180]`, bounded string lengths).
3. **SSRF Prevention:** Backend routes construct upstream URLs from hardcoded base origins (`air-quality-api.open-meteo.com`, `api.open-meteo.com`, `geocoding-api.open-meteo.com`) and validated primitive parameters—never from user-supplied URLs.
4. **Rate Limiting & Error Sanitization:** In-memory sliding-window rate limiter (with clear HTTP `429` + `Retry-After`) on `/api/assistant` and `/api/*`; upstream errors are mapped to sanitized error codes without leaking stack traces or keys.
5. **Security Headers (`vercel.json`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and strict `Content-Security-Policy`.
6. **Consent-Gated Local Persistence:** Household profile and location preferences are stored in `localStorage` only with explicit user consent, with a one-click "Clear all local data" control in Settings.

---

## 6. Accessibility & Design System

- **Palette:** Deep Navy (`#0B1220`) and Charcoal (`#111927`) surfaces, Emerald (`#10B981`) and Teal (`#14B8A6`) accents, crisp white (`#F8FAFC`) and soft-grey (`#94A3B8`) typography, plus an accessible Light Mode (`#F8FAFC` / `#FFFFFF` surfaces) toggleable by the user.
- **WCAG AA Compliance:** Minimum 4.5:1 text contrast, semantic landmarks (`<header>`, `<nav>`, `<main>`, `<aside>`), skip-to-content link, visible `2px` focus rings, keyboard-operable navigation and dialogs, and `prefers-reduced-motion` support.
- **Non-Color Indicators:** Every AQI category and data-freshness badge pairs color with a text label and icon so status is never conveyed by color alone.
