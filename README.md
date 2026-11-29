# BreatheWise AI

**Provenance-first urban air-quality intelligence, ground-station discovery, and deterministic daily exposure planning.**

BreatheWise AI is a web-based environmental decision-support application built for **Hack2Skill PromptWars Virtual — Challenge 06: Urban Air Quality Assistant**. It brings together official ground-station observations, regional atmospheric-model estimates, weather context, and deterministic planning tools while keeping each data source clearly identified.

<p align="center">
  <a href="https://breathewiseaii.netlify.app/">Live application</a> ·
  <a href="https://github.com/afrozmiddya/BreatheWise-AI">Source code</a> ·
  <a href="https://breathewise-cpcb-relay.afrozmiddya573.workers.dev/health">CPCB relay health</a>
</p>

## At a glance

- **India:** CPCB CAAQMS ground-station discovery and observations through data.gov.in.
- **United Kingdom:** DEFRA UK-AIR / AURN ground-station discovery and raw pollutant observations.
- **Regional forecasts:** Open-Meteo Air Quality data powered by Copernicus CAMS, displayed separately from station measurements.
- **Daily planning:** A deterministic TypeScript SmartDay optimizer for flexible outdoor activities and protected commitments.
- **Household guidance:** Family Protection profiles, role-oriented environmental precautions, alerts, and consent-controlled persistence.
- **Trust controls:** AQI-scale separation, source attribution, freshness indicators, validation, and server-side API credentials.

## Product capabilities

### Implemented and audited

| Route | Capability |
|---|---|
| `/` | **Overview Command Center** — selected-location summary, model snapshot, nearest ground-station context, and data provenance. |
| `/air-quality` | **Air Quality Intelligence** — station discovery, station selection, pollutant observations, CAMS forecasts, and weather context. |
| `/smartday` | **SmartDay Planner** — deterministic ranking of relatively more favourable outdoor activity windows while preserving fixed commitments. |
| `/family` | **Family Protection** — household roles, role-oriented precautions, exposure guidance, CPCB/CAMS divergence alerts, alert history, and consent-gated persistence. |
| `/indoor-air` | **Indoor Air Lab** — room-volume & target-ACH CADR sizing (`m³/h` & `CFM`), single/dual-purifier achieved-ACH calculator, and live PM2.5 window-ventilation guidance. |
| `/sustainability` | **Sustainable Choices** — DEFRA/EPA per-km CO₂e transport mode comparator with active-travel PM2.5 caution and city-wide AQI disclaimer. |
| `/community` | **Community Action Hub** — neighborhood smog-reduction playbooks and Zod-validated local unverified observation schema preview (local draft only; no crowd persistence backend). |
| `/assistant` | **Grounded AI Assistant** — server-side Gemini 2.5 Flash structured reasoning (`/api/assistant`) with deterministic grounded fallback when `GEMINI_API_KEY` is unconfigured. |
| `/settings` | **Settings & Trust Controls** — city search, geolocation, AQI standard preference, theme, and privacy/persistence controls. |

## Data sources and provenance

BreatheWise AI deliberately distinguishes measurements from model estimates. They are not interchangeable.

| Provider | Use in the application | Important distinction |
|---|---|---|
| **CPCB / data.gov.in CAAQMS** | Indian government ground-monitoring station discovery and pollutant observations. | A short-period observation is not automatically an official 24-hour CPCB NAQI. The application withholds an official index when the applicable historical-data and pollutant-coverage requirements are not met. |
| **UK DEFRA UK-AIR / AURN** | UK ground-station discovery and pollutant concentrations. | The application presents source pollutant concentrations and attribution; it does not invent a UK DAQI when the provider does not supply one. |
| **Open-Meteo Air Quality / Copernicus CAMS** | Regional air-quality model estimates and forecasts. | These are gridded atmospheric-model outputs, not readings from a nearby physical monitoring station. Model resolution varies by region. |
| **Open-Meteo Weather** | Weather and atmospheric-dispersion context used by the application and SmartDay. | Weather context supports planning logic; it is not a direct measurement of pollutant concentration. |
| **Open-Meteo Geocoding** | City and location search. | Used to resolve a selected location for data requests. |

### AQI and missing-data rules

- The application keeps **Indian CPCB NAQI**, **US EPA AQI**, and **European EEA AQI** as distinct standards. Values are not silently averaged or converted between standards.
- CPCB indicative short-period calculations are kept separate from the official 24-hour CPCB index. When required historical hours or pollutant coverage are insufficient, the official value remains unavailable rather than being fabricated.
- UK-AIR raw pollutant concentrations are not converted into a made-up UK DAQI.
- Missing values and provider sentinel values are represented as unavailable/null; they are not replaced with zero.
- Station readings, regional model estimates, timestamps, source attribution, and freshness status are kept distinguishable in the UI.

## SmartDay: deterministic planning

SmartDay uses application-side TypeScript logic rather than an LLM to evaluate forecast intervals and rank flexible activity windows. The planner considers environmental and weather context, checks forecast coverage across an activity, and preserves fixed work, school, or other commitments.

The resulting ranking is **heuristic decision support**, not a clinically validated safety score and not a guarantee that outdoor air is safe. Users should follow local public-health guidance and official alerts.

## Family Protection and privacy

Family Protection supports household profiles such as adults, children, elderly residents, commuters, and outdoor workers. It generates general, role-oriented environmental precautions and can surface divergence between local ground-station observations and regional model estimates.

Household information is session-only by default. Browser persistence is available only after the user explicitly enables it. The Settings experience includes persistence and clear-data controls. Family Protection provides general environmental guidance only; it does not diagnose conditions or predict individual medical outcomes.

## System architecture

```text
Browser — React application (deployed on Netlify)
  |
  +-- Indian CPCB station discovery / observations
  |     |
  |     +--> Cloudflare Workers CPCB relay (when configured)
  |     |       +--> Edge cache
  |     |       +--> Bounded retry
  |     |       +--> CPCB_API_KEY stored as a Worker secret
  |     |       +--> Official data.gov.in CPCB CAAQMS API
  |     |
  |     +--> Netlify server route as fallback
  |
  +-- Netlify server routes
        +--> UK DEFRA UK-AIR SOS API (UK station discovery)
        +--> Open-Meteo Air Quality / Copernicus CAMS
        +--> Open-Meteo Weather
        +--> Open-Meteo Geocoding
```

The Cloudflare Worker is the CPCB relay; it is **not** a proxy for UK-AIR or every Open-Meteo request. UK-AIR and the non-CPCB services use the Netlify server routes in the audited architecture.

### API routes

| Route | Responsibility |
|---|---|
| `/api/stations` | Provider-aware ground-station discovery (CPCB in India, UK-AIR in the UK, or `no_provider` where no ground-station provider is supported). |
| `/api/cpcb-air-quality` | CPCB station observations and related metadata. |
| `/api/air-quality` | Open-Meteo / CAMS air-quality model data. |
| `/api/weather` | Open-Meteo weather data. |
| `/api/geocode` | Open-Meteo location search. |
| `/api/assistant` | Server-side Gemini 2.5 Flash grounded environmental reasoning (`POST`) with Zod validation, rate limiting, and deterministic fallback when `GEMINI_API_KEY` is absent. |
| Cloudflare `/health` | CPCB relay liveness endpoint. |

## Technology stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Lucide icons, and Recharts.
- **Validation and API contracts:** Zod.
- **Server-side APIs:** Node.js handlers and Netlify Server.
- **CPCB edge relay:** Cloudflare Workers and Wrangler.
- **Testing:** Vitest, React Testing Library, and jsdom.

## Run locally

### Prerequisites

- Node.js and npm versions compatible with the versions declared in `package.json`.
- Git.
- Provider credentials for CPCB development/testing where required.

### Install and start

```bash
git clone https://github.com/afrozmiddya/BreatheWise-AI.git
cd BreatheWise-AI
npm install
npm run dev
```

Open the local URL printed by the development server.

### Environment configuration

Use the repository's `.env.example` as the source of truth for the environment-variable names required by the current code. Copy it to `.env.local` for local development, then supply only the values needed for the services you are running.

Important security rules:

- `CPCB_API_KEY` is a **server/Worker secret**. Configure it in the relevant Netlify server environment and/or Cloudflare Worker secret store as required by the deployment path.
- Never prefix `CPCB_API_KEY` with `VITE_`; Vite-exposed variables are available to browser code.
- `VITE_CPCB_RELAY_URL`, when used, is the public relay base URL, not a secret.
- Never commit `.env.local`, provider keys, tokens, or other credentials.

The Cloudflare Worker source and its deployment configuration are under `workers/cpcb-relay/`. Review that directory's configuration before running or deploying the Worker.

## Quality checks

The final verification dated **29 November 2026** recorded the following results:

| Check | Command | Recorded result |
|---|---|---|
| TypeScript (app + node) | `npm run typecheck` | Passed — 0 errors (`tsconfig.app.json` + `tsconfig.node.json`) |
| Automated tests | `npm test -- --run` | Passed — 22 test files, 131/131 tests |
| Production build | `npm run build` | Passed (`tsc -b && vite build`) |

Run the checks locally before making changes or preparing a deployment:

```bash
npm run typecheck
npm test -- --run --testTimeout=15000
npm run build
```

These are dated audit results, not a guarantee that every future change or provider request will pass. Re-run the commands against the exact commit you intend to publish.

## Deployment overview

- **Netlify** hosts the Vite frontend and the non-CPCB server routes.
- **Cloudflare Workers** hosts the CPCB relay.
- Configure server-side secrets in the deployment platform's environment/secret settings. Do not place provider credentials in client-side code or public build variables.
- The frontend uses `VITE_CPCB_RELAY_URL` when the relay is configured; the application has a Netlify server-route fallback for CPCB requests.

For deployment-specific settings, inspect `netlify.toml`, `netlify/server/`, `workers/cpcb-relay/`, and `.env.example` in this repository.

## Known limitations

- Ground-station provider coverage is currently implemented for India (CPCB) and the United Kingdom (UK-AIR). Other regions can return `no_provider`; CAMS model estimates may still be available separately.
- A cold or uncached CPCB upstream request can occasionally encounter a transient `521`/timeout condition. The relay retries once and the application can fall back to the Netlify server route; a retry may still be necessary.
- The `workers.dev` deployment has best-effort per-isolate rate limiting; it is not equivalent to a global Cloudflare WAF rate-limiting rule on a custom-domain Zone.
- `/community` validates local draft payloads via Zod without backend persistence or moderation infrastructure.
- `/api/assistant` uses `deterministic-fallback` unless `GEMINI_API_KEY` is configured in server environment variables.

## Responsible use

BreatheWise AI is an environmental information and decision-support tool. It is **not** a medical device and does not provide diagnosis, treatment advice, or individualized clinical predictions. SmartDay rankings are heuristic planning guidance, not guarantees of safe outdoor conditions. Always consider official local advisories and personal circumstances.

## Data attribution

- **CPCB / data.gov.in:** Government of India open-data source; observe the applicable Government Open Data License – India terms and source attribution.
- **UK DEFRA UK-AIR:** UK monitoring data is attributed under the applicable Open Government Licence terms.
- **Open-Meteo / Copernicus CAMS:** Air-quality data is attributed under the applicable CC BY 4.0 terms. Consult the provider documentation for current attribution requirements.

## Project documentation

The repository includes the detailed Hack2Skill Submission 2 materials:

- [`HACK2SKILL_SUBMISSION_2_REPORT.md`](HACK2SKILL_SUBMISSION_2_REPORT.md) — technical submission report.
- [`SUBMISSION_1_VS_2_COMPARISON.md`](SUBMISSION_1_VS_2_COMPARISON.md) — changes since Submission 1.
- [`SUBMISSION_2_PROJECT_AUDIT.md`](SUBMISSION_2_PROJECT_AUDIT.md) — project and production audit.
- [`SUBMISSION_2_DEMO_VIDEO_STORYBOARD.md`](SUBMISSION_2_DEMO_VIDEO_STORYBOARD.md) — demo storyboard and recording plan.
- [`SUBMISSION_2_VIDEO_NARRATION.md`](SUBMISSION_2_VIDEO_NARRATION.md) — narration script.
- [`SUBMISSION_2_EVIDENCE_CHECKLIST.md`](SUBMISSION_2_EVIDENCE_CHECKLIST.md) — evidence and verification checklist.
- [`docs/FINAL_CODE_QUALITY_AUDIT.md`](docs/FINAL_CODE_QUALITY_AUDIT.md) — final code quality audit and refactoring summary.
- [`docs/FINAL_PRODUCTION_READINESS_REPORT.md`](docs/FINAL_PRODUCTION_READINESS_REPORT.md) — final production readiness report.

## License

No open-source license is currently specified in this repository. Unless a license file is added, reuse and redistribution are not granted by default.
