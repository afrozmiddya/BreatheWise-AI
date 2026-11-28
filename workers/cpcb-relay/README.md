# BreatheWise AI — Cloudflare CPCB Relay

Dedicated Cloudflare Worker relaying only official CPCB (`api.data.gov.in`) requests for BreatheWise AI.

## Endpoints

- `GET /api/stations` — CPCB station discovery for Indian coordinates (`StationDiscoveryResponse` contract, 300s edge cache TTL when `dataCompleteness === 'complete'`).
- `GET /api/cpcb-air-quality` — CPCB observation retrieval (`CpcbResponse` contract, 180s edge cache TTL when `dataCompleteness === 'complete'`).
- `GET /health` — Minimal liveness check.

## Security & Abuse Protection

- `CPCB_API_KEY` must be configured exclusively as a Cloudflare Worker secret (`npx wrangler secret put CPCB_API_KEY`) or in local `.dev.vars` (gitignored).
- CORS is strictly restricted to `https://breathewiseaii.netlify.app` and `http://localhost:5175`.
- The Worker includes best-effort per-isolate rate limiting (`60 req/min`), **which is not sufficient alone in production** because isolates do not share memory globally. In production, configure **Cloudflare WAF / Rate Limiting Rules** at the zone edge (e.g., 60 requests / minute / IP on `/api/*`).
