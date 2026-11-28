# BreatheWise AI — Submission 2 Video Narration Script

**Total Spoken Runtime:** ~2 minutes 35 seconds (at a calm, clear ~135–145 WPM pace)  
**Tone:** Technical, clear, trustworthy, free of hype or exaggerated claims.

---

### Scene 1 — Opening & Problem (0:00–0:15)
> "During severe winter smog, checking a single AQI number isn't enough. Most consumer apps blend coarse satellite or model grids with ground sensors—or invent official AQI scores from incomplete data. BreatheWise AI takes a provenance-first approach."

### Scene 2 — Live Overview & Delhi CPCB (0:15–0:35)
> "This is BreatheWise AI, running live in production at breathewiseaii.netlify.app. With Delhi selected, the Overview Command Center separates real government ground telemetry from regional model estimates—discovering 58 live CPCB monitoring stations, led by Chandni Chowk just 0.7 kilometers away."

### Scene 3 — Air Quality Intelligence (India CPCB) (0:35–0:55)
> "In the Air Quality Intelligence view, users can inspect individual monitoring stations, live hourly pollutant readings, and exact distances. Notice the methodology guardrail: BreatheWise never labels a one-hour snapshot as an official 24-hour CPCB AQI, clearly stating that 16 continuous hourly records are required."

### Scene 4 — International UK-AIR Integration (0:55–1:15)
> "New in Submission 2 is global ground-station discovery. Switching to London automatically routes station discovery to the UK DEFRA UK-AIR network—returning 31 active stations with Open Government Licence attribution, raw microgram-per-cubic-meter readings, and zero synthetic UK DAQI."

### Scene 5 — CAMS Model Separation (1:15–1:30)
> "Below ground telemetry, Copernicus CAMS regional model forecasts are displayed in their own dedicated section with explicit grid resolution and freshness badges—so model estimates are never confused with physical station measurements."

### Scene 6 — SmartDay Deterministic Planner (1:30–1:50)
> "To help turn data into daily action, SmartDay uses a deterministic TypeScript optimizer—not a language model—to preserve fixed commitments like work or school while ranking relatively cleaner windows for outdoor walks or errands using hourly forecasts and wind dispersion."

### Scene 7 — Family Protection (New in Submission 2) (1:50–2:15)
> "Also built since Submission 1 is Family Protection. Households can configure non-medical profiles for children, elderly residents, commuters, and outdoor workers. BreatheWise surfaces role-tailored precautions, flags divergence between local CPCB sensors and regional CAMS models, and keeps all personal data session-only unless persistence consent is enabled."

### Scene 8 — Architecture & Reliability (2:15–2:30)
> "Under the hood, a dedicated Cloudflare Workers CPCB relay with edge caching and retry resilience solves regional upstream connectivity blocks while keeping Netlify as our frontend and non-CPCB API host—backed by 115 passing automated tests."

### Scene 9 — Honest Roadmap & Closing (2:30–2:40)
> "Next on our roadmap are the Phase 4 Indoor Air and Sustainability calculators and the Phase 5 server-side Gemini Assistant. Explore BreatheWise AI live today."
