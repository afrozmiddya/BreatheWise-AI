# BreatheWise AI — Submission 2 Evidence & Capture Checklist

Use this checklist before finalizing and submitting Hack2Skill Submission 2.

---

## 1. Automated Verification Evidence (Completed)
- [x] `npm run typecheck` (`0` errors across `tsconfig.app.json` and `tsconfig.node.json`)
- [x] `npm run build` (`1878` modules, built cleanly)
- [x] `npm test -- --run` (`22` test files, `131/131` tests passed)
- [x] Cloudflare CPCB Relay deployed at `https://breathewise-cpcb-relay.afrozmiddya573.workers.dev` (`Version ID: 142e868e-bfde-4fd3-b76a-a40619ba2337`)
- [x] Netlify Production deployed at `https://breathewiseaii.netlify.app` (`Deploy ID: 6b0add0bf2921648f821fc0d`, `VITE_CPCB_RELAY_URL` configured)
- [x] Live 7-city production verification completed (`Kolkata`, `Delhi`, `Mumbai`, `Bengaluru`, `Chennai`, `Hyderabad`, `London`)

---

## 2. Required Production Screenshots to Capture (For Report / Deck / Backup)
Capture at `1920×1080` on `https://breathewiseaii.netlify.app`:
- [ ] **Screenshot 1 — Overview (Delhi):** `/` showing `58 CPCB Ground Stations`, `Chandni Chowk (0.7 km)`, and separate `Copernicus CAMS` US EPA AQI card.
- [ ] **Screenshot 2 — Air Quality India (Delhi):** `/air-quality` showing CPCB station selector pills, live pollutant concentrations, and the 16-hour official CPCB AQI methodology note.
- [ ] **Screenshot 3 — Air Quality UK (London):** `/air-quality` showing `31 UK-AIR Stations`, `London Bloomsbury (1.5 km)`, `UK-AIR SOS v1 · OGL`, and no synthetic UK DAQI.
- [ ] **Screenshot 4 — SmartDay Planner (Delhi):** `/smartday` showing fixed work block preserved, ranked outdoor windows, and `Deterministic Engine · No LLM`.
- [ ] **Screenshot 5 — Family Protection (Delhi):** `/family` showing added household member (`Child`), CPCB vs. CAMS divergence alert, and consent-gated persistence controls.
- [ ] **Screenshot 6 — Test Suite Terminal Output:** Terminal screenshot showing `19 passed (19)` / `115 passed (115)` from `npm test -- --run`.

---

## 3. Demo Video Production Checklist (Pending)
- [ ] Record 16:9 `1920×1080` screen capture following `SUBMISSION_2_DEMO_VIDEO_STORYBOARD.md`.
- [ ] Record voiceover using `SUBMISSION_2_VIDEO_NARRATION.md`.
- [ ] Edit captions, subtle zooms, and transitions (`2:30–2:45` target runtime).
- [ ] Upload video (YouTube Unlisted or Google Drive public view link) and verify playback in an incognito window.
- [ ] Paste the verified video link into `HACK2SKILL_FORM_ANSWERS.md` and submit the Hack2Skill form.

---

## 4. Pre-Submit Final Checks
- [ ] Confirm `https://breathewiseaii.netlify.app` loads cleanly in an incognito browser.
- [ ] Confirm `https://breathewise-cpcb-relay.afrozmiddya573.workers.dev/health` returns HTTP `200`.
- [ ] Confirm GitHub repository `https://github.com/afrozmiddya/BreatheWise-AI` is public and includes these Submission 2 documentation files once you approve committing/pushing them.
