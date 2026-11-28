# BreatheWise AI — Submission 2 Demo Video Production Plan

## A. Video Concept
- **Target Duration:** 2 minutes 40 seconds (160 seconds)
- **Format:** 16:9 Landscape, `1920×1080` (`30` or `60` fps, MP4 H.264)
- **Central Message:** BreatheWise AI turns fragmented urban air quality feeds into trustworthy, provenance-verified daily decisions—combining live Indian CPCB and UK DEFRA ground stations, Copernicus CAMS forecasts, deterministic SmartDay scheduling, and consent-first Family Protection.
- **Target Audience:** Hack2Skill judges, technical reviewers, and urban environmental health stakeholders.
- **Storytelling Approach:** Problem → Live Production Walkthrough (India CPCB → UK-AIR → CAMS Separation → SmartDay → Family Protection) → Engineering Architecture Upgrade since Submission 1 → Honest Roadmap & Closing.
- **Visual Direction:** Screen recordings of the live production site `https://breathewiseaii.netlify.app` (dark theme default for high contrast), crisp zoom callouts on key badges (`data.gov.in · CAAQMS`, `UK-AIR SOS v1 · OGL`, `Deterministic Estimate`, `Not Official 24h AQI`), and clean lower-third captions.

---

## B. Scene-by-Scene Storyboard (160 Seconds Total)

| Scene | Duration | Screen / Action | Narration Summary | On-Screen Text / Callout | Editing Instructions |
|---|---:|---|---|---|---|
| **1. Opening & Problem** | 0:00–0:15 (15s) | Title card + quick montage of Delhi smog context / Overview hero | Severe winter smog leaves citizens guessing when to commute or let kids outdoors—most apps mix model grids with ground sensors. | `BreatheWise AI — Submission 2` / `Provenance-First Air Quality Intelligence` | Dark navy gradient intro card (3s), smooth cross-dissolve into live app. |
| **2. Live Overview & Delhi CPCB** | 0:15–0:35 (20s) | Open `https://breathewiseaii.netlify.app/` with **Delhi** active; highlight `58 CPCB Ground Stations`, `Chandni Chowk (0.7 km)`, and CAMS card | BreatheWise AI separates ground telemetry from atmospheric models. In Delhi, it discovers 58 live CPCB stations via our new Cloudflare relay. | `Live Production: breathewiseaii.netlify.app` / `58 CPCB Stations Discovered` | Subtle 115% zoom onto the CPCB Ground Station badge and CAMS card. |
| **3. Air Quality Intelligence (India)** | 0:35–0:55 (20s) | Navigate to `/air-quality` (Delhi), click between station pills (`Chandni Chowk`, `ITO`), hover pollutant cards & 16h disclaimer | Each station shows real hourly pollutant concentrations, Haversine distance, and an explicit note that official 24-hour CPCB AQI requires 16+ hourly records. | `data.gov.in · CAAQMS` / `1-hr Snapshot ≠ Official 24h AQI` | Smooth cursor highlight on station selector pills and methodology note. |
| **4. International UK-AIR (London)** | 0:55–1:15 (20s) | Switch to **London** via `/settings` → `/air-quality`; show `31 UK-AIR Stations` (`London Bloomsbury`, `1.5 km`), `UK-AIR SOS v1 · OGL` | Submission 2 adds global station discovery: in London, BreatheWise routes to UK DEFRA UK-AIR, surfacing 31 stations with raw µg/m³ readings and zero invented UK DAQI. | `New in Submission 2: UK DEFRA UK-AIR` / `31 London Stations · OGL` | Split-caption callout showing `No Synthetic UK DAQI`. |
| **5. CAMS Model Separation** | 1:15–1:30 (15s) | Scroll down `/air-quality` to `Regional Atmospheric Model Estimate` (`Copernicus CAMS ~11 km`) & hourly chart | Ground observations are never merged with Copernicus CAMS forecasts—every card displays its exact source, resolution, and freshness. | `Strict Data Provenance` / `Ground Stations vs. Copernicus CAMS` | Gentle scroll + highlight box around `Deterministic Estimate` badge. |
| **6. SmartDay Deterministic Planner** | 1:30–1:50 (20s) | Open `/smartday` (Delhi); show fixed work block (`09:00–17:00`), ranked outdoor slots, and `Deterministic Engine · No LLM` | SmartDay ranks cleaner outdoor windows around fixed commitments using pure TypeScript heuristics—never an LLM guessing safety. | `SmartDay Optimizer` / `Deterministic Engine · No LLM` | Zoom onto Original vs. Optimized window scores and CPCB banner. |
| **7. Family Protection (New)** | 1:50–2:15 (25s) | Open `/family` (Delhi); show `Aarav (Child)` precaution card, CPCB vs. CAMS divergence alert, and `Persistence Enabled` consent control | Built since Submission 1, Family Protection tailors practical precautions by household role while keeping storage consent-gated. | `New: Family Protection` / `Consent-Gated Privacy · Zero Medical Claims` | Highlight member card (`Child · High Caution`) and divergence banner. |
| **8. Architecture & Quality** | 2:15–2:30 (15s) | Clean architecture slide (Netlify Frontend + Cloudflare Workers CPCB Relay + UK-AIR + Open-Meteo) + `115/115 Tests Passing` | Under the hood, a Cloudflare Worker relay solves Netlify US-East CPCB blocks with edge caching, backed by 115 passing automated tests. | `Cloudflare CPCB Relay + Netlify` / `19 Test Suites · 115/115 Passed` | Clean static graphic overlay with subtle fade-in bullets. |
| **9. Honest Roadmap & Closing** | 2:30–2:40 (10s) | Quick glance at `/assistant` placeholder (`Phase 5 Target`) → end card with GitHub & live URL | Indoor Air Lab, Sustainability, and server-side Gemini Assistant are next on the roadmap. Try BreatheWise AI live today. | `github.com/afrozmiddya/BreatheWise-AI` / `breathewiseaii.netlify.app` | Fade out background music cleanly over final 2 seconds. |

---

## C. Screen Recording Checklist

Pre-recording setup:
- Use `1920×1080` browser window at `100%` zoom, hide bookmarks bar, close unrelated tabs, set Dark Navy theme.
- Pre-warm Delhi and London once before recording so live caches are warm and transitions are snappy.

| Scene | Exact Route | City / Input | User Interaction | Expected Result |
|---|---|---|---|---|
| 2 | `https://breathewiseaii.netlify.app/` | `Delhi` | Load Overview page | `58 CPCB Ground Stations`, `Chandni Chowk (0.7 km)`, CAMS `US EPA AQI` card |
| 3 | `/air-quality` | `Delhi` | Click 2 station pills, scroll to note | Station telemetry updates; 16-hour CPCB note visible |
| 4 | `/settings` → `/air-quality` | Search `London` → Select | Switch to London, open Air Quality | `31 UK-AIR Stations`, `London Bloomsbury (1.5 km)`, `UK-AIR SOS v1 · OGL` |
| 5 | `/air-quality` | `London` | Scroll to CAMS Model section | `Regional Atmospheric Model Estimate (~11 km)` + forecast chart |
| 6 | `/smartday` | `Delhi` | Scroll through timeline & ranked gaps | Fixed `09:00–17:00` block preserved; outdoor windows ranked |
| 7 | `/family` | `Delhi` | Add `Aarav` (`Child`, `High Caution`) | Role-specific guidance + CPCB/CAMS divergence + consent badge |
| 9 | `/assistant` | `Delhi` | Open AI Assistant route | Honest `Phase 5 Target` placeholder card |

---

## D. Free Editing Tools & Export Settings
- **Recording:** OBS Studio (free, open-source) — Window/Display Capture at `1920×1080`, `30 fps` or `60 fps`, `MKV` remuxed to `MP4`.
- **Editing & Captions:** CapCut Desktop (free tier) or DaVinci Resolve Free / Kdenlive.
- **Typography & Captions:** `Inter` or `Roboto` Bold, white text (`#F8FAFC`) on translucent dark pill (`rgba(15, 23, 42, 0.82)`), bottom-center safe margin (`60 px`).
- **Transitions & Zoom:** `0.3s` cross-dissolve between scenes; subtle `1.0x → 1.15x` ease-in-out zoom on key UI badges (no jarring whip pans).
- **Audio / Music:** Voiceover recorded separately or via Audacity (free) with noise reduction; optional royalty-free ambient lo-fi/tech track (YouTube Audio Library / Pixabay) ducked to `-24 dB` under voiceover (`-6 dB` peak).
- **Export Settings:** `1920×1080`, H.264 (`.mp4`), `12–16 Mbps` CBR/VBR, AAC `192 kbps` `48 kHz` stereo audio.
