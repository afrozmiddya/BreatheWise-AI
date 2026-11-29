# BreatheWise AI — Repository Cleanup & Dead Code Audit

**Audit Date:** 2026-11-29  
**Repository:** `afrozmiddya/BreatheWise-AI` (`main`)

---

## 1. File Count Summary

- **Initial Project Files (excluding `node_modules/`, `.git/`, `dist/`, `.netlify/`, `.wrangler/`):** `136` files (`132` git-tracked + `4` local untracked/gitignored files: `.env`, `.env.local`, `tsconfig.app.tsbuildinfo`, `tsconfig.node.tsbuildinfo`).
- **Files Deleted:** `4` files.
- **Files Created (Deliverable Docs):** `2` files (`docs/REPOSITORY_CLEANUP_AUDIT.md`, `docs/FINAL_REPOSITORY_STRUCTURE.md`).
- **Final Project Files (excluding `node_modules/`, `.git/`, `dist/`, `.netlify/`, `.wrangler/`):** `134` files (`130` git-tracked + `4` local untracked/gitignored files).

---

## 2. Classification of Cleanup Candidates

| Candidate | Classification | Action Taken | Rationale |
|---|---|---|---|
| `architecture.zip` | **SAFE TO DELETE** | Deleted | Unused 78.6 KB binary archive; no script, CI, or runtime reference. |
| `BreatheWise_Hack2Skill_Submission_2_Package.zip` | **SAFE TO DELETE** | Deleted | Unused 20.1 KB binary archive; submission Markdown documents are retained directly in the repo. |
| `vercel.json` | **SAFE TO DELETE** | Deleted | Obsolete Vercel config; production architecture uses Netlify (`netlify.toml`, `netlify/server/index.ts`) and Cloudflare Workers (`workers/cpcb-relay`). |
| `src/components/ui/ModuleFoundationView.tsx` | **SAFE TO DELETE** | Deleted | Orphaned 108-line placeholder component with zero imports in `src/`, `api/`, `e2e/`, or `workers/`. |
| `src/services/index.ts` | **RETAIN** | Retained | Clean barrel re-exporting all 7 typed service modules (`http`, `geocoding`, `air-quality`, `weather`, `cpcb`, `stations`, `assistant`). |
| `src/lib/env.ts` | **RETAIN** | Retained | Used by `src/lib/storage.ts` to validate `VITE_APP_NAME`, `VITE_APP_ENV`, and `VITE_DEFAULT_AQI_SCALE` via Zod. |
| `architecture.md` | **UPDATE DOCUMENTATION** | Updated | Removed stale references to `vercel.json`, `Recharts`, `Leaflet`, `@google/genai`, `src/features/onboarding/`, and `tests/e2e/`; aligned with actual Netlify + Cloudflare + Gemini REST architecture. |
| `implementation-roadmap.md`, `SUBMISSION_2_PROJECT_AUDIT.md`, `HACK2SKILL_*` | **RETAIN** | Retained | Historical submission and phase audit documentation. |

---

## 3. Dependency Audit (`package.json`)

All declared `dependencies` and `devDependencies` were verified against actual imports and scripts:
- **Production `dependencies` (all actively used):** `@netlify/server`, `@tanstack/react-query`, `lucide-react`, `react`, `react-dom`, `react-router-dom`, `zod`.
- **Development `devDependencies` (all actively used):** `@tailwindcss/vite`, `tailwindcss`, `@vitejs/plugin-react`, `vite`, `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@testing-library/jest-dom`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, `vitest`, `playwright` (used by `e2e/smoke.spec.ts`).
- **Dependencies Removed:** `0` (zero unused packages).

---

## 4. Modularization & Code Quality Review

- `api/lib/http.ts`: Consolidated `requiredCoord`, `optionalCoord`, `calculateFreshness`, `guardRequest`, and `readJsonBody` across all 6 API endpoints.
- `src/calculations/family-exposure/` (`types.ts`, `alerts.ts`) and `src/calculations/smartday/` (`types.ts`, `intervals.ts`): Cleanly separate domain types, interval utilities, and alert generation while preserving barrel exports.
- `src/lib/locations.ts`: Eliminated duplicated `PRESET_CITIES` and `isIndianCoordinates` across `OverviewPage.tsx`, `AirQualityPage.tsx`, and `SmartDayPage.tsx`.
- `src/features/air-quality/airQualityHelpers.tsx`: Extracted helper functions and skeleton UI out of `AirQualityPage.tsx`.
