# Frontend (fresh rebuild)

Zero-build static pages served by the Rust server from `frontend/`.
The previous UI is archived locally in `archive/frontend-2026-12-12/` (not shipped).

| File | Role |
|---|---|
| `recall.html` + `app.js` | Check a product (label photo, name/registration/batch), verdict, official-recall registry browse |
| `style.css` | Shared design: warm paper, Georgia headings, flat borders, unified topbar |
| `ui.js` | Shared freshness line (`/api/meta`) + service-worker registration |
| `about.html` | About, privacy, terms |
| `sources/index.html` | Source health from `/api/meta` coverage |
| `passport.html` | Evidence Passport from `/api/passports/:code` |
| `status/*.html` | Offline / not-found / server-error pages (server references) |
| `heat/index.html`, `monitor/index.html`, `admin.html` | Dormant placeholders while tools are rebuilt |
| `sw.js` | Offline shell (`CACHE_NAME = "recallradar-asean-v107"`) |
| `manifest.json`, `icons/` | PWA manifest and icons (incl. `icons/logo.png`, the mascot logo) |
| `escalation-model.mjs`, `translation-status.mjs`, `heat/heat-model.mjs`, `heat/official-alerts.json`, `tests/` | Logic modules kept for the benchmark gate (`./benchmarks/run.sh`) |

API contracts used: `POST /api/match`, `POST /api/label-fields`,
`GET /api/recalls?q&agency&category&limit&offset`, `GET /api/meta`,
`GET /api/passports/:code`.
