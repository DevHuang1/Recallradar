# ASEAN public tools

The web entry point opens **RecallRadar** directly (`GET /` redirects to `/recall.html`) for product checks. **Heat & haze** (`/heat/`, offline heat-index/PM2.5 screening and profile-aware action cards) and **Food prices & floods** (`/monitor/`, two documented October 2025 events, four markets in Kedah and 239 observed prices, plus the Myanmar panel for a 24-month snapshot of modeled monthly estimates) remain in the codebase and reachable by direct URL, but are dormant: they are no longer linked from the main views. The remaining five country entries link to World Bank price estimates. Malaysia has the first matched event comparison.

In the Rust web app, **Ask AI** maps a market question to a supported event, staple, market pair and metric. The chart and answer use the same recorded observations. Configure the server-side `GROQ_API_KEY` for the live AI demo. Offline users can operate the filters directly.

For the reviewer walkthrough and evidence, see [the submission brief](submission/README.md). An offline-friendly [Impact, evidence & safeguards page](frontend/impact.html) makes the theory of change, evidence limits, responsible-AI controls, pilot metrics, and scale pathway visible. For a shared server, use [the VPS deployment guide](DEPLOY.md).

### Auditability layer

Official records now resolve through a reviewed source registry and immutable snapshots, so every answer can name its source, parser version and manifest. The Rust server verifies every file hash in `data/live/active_manifest.json` before using it; a missing or tampered snapshot refuses to load instead of silently serving stale bytes.

```bash
# Build an immutable snapshot and activate it
python3 scripts/snapshot.py build \
  --records data/asean_recalls.json \
  --source-id malaysia_npra \
  --parser-version malaysia-npra@1.0.0 \
  --activate

# Verify every file hash offline
python3 scripts/snapshot.py verify --manifest data/live/active_manifest.json

# Replay a recorded decision from an offline audit bundle
python3 scripts/replay.py \
  --bundle fixtures/replay/bundle \
  --input fixtures/replay/sample-label.json \
  --expected fixtures/replay/sample-expected.json

# Run the public benchmark suite (no network, no keys)
./benchmarks/run.sh
```

The builder maps each recall record to its reviewed source by country code, so a mixed demo file produces a multi-source manifest with per-record provenance rather than stamping every row as one agency.

Regulator correction proposals are versioned and audit-logged. An **approved** proposal can be published with `POST /api/admin/corrections/:id/publish` after an explicit official-source confirmation. Publication creates a new immutable snapshot and manifest with parent lineage, keeps the previous snapshot and passports replayable, and reloads the active registry. It never overwrites the old record in place. Agency and country changes are rejected at publication because they require a new source adapter and snapshot.

- Registry: [`sources/registry.json`](sources/registry.json)
- Contracts: [`schemas/`](schemas)
- Implementation spec: [`docs/sources/SOURCE_REGISTRY_AND_SNAPSHOTS_SPEC.md`](docs/sources/SOURCE_REGISTRY_AND_SNAPSHOTS_SPEC.md)
- System architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- CI gate: [`.github/workflows/auditability.yml`](.github/workflows/auditability.yml)
- Public source health: `/sources` (`GET /api/sources`)
- Evidence Passport: `/p/:code` (`POST /api/passports`, `GET /api/passports/:code`)
- Offline cabinet: `python3 scripts/audit_bundle.py export --root . --out /tmp/asean-bundle`, then `sh /tmp/asean-bundle/verify.sh`
- Correction workflow scope: [`docs/CORRECTIONS.md`](docs/CORRECTIONS.md)
- Replay scope: [`docs/REPLAY.md`](docs/REPLAY.md)
- Evidence index: [`docs/EVIDENCE_INDEX.md`](docs/EVIDENCE_INDEX.md)
- Pilot protocol: [`docs/pilot/PROTOCOL.md`](docs/pilot/PROTOCOL.md)
- Model and data cards: [`docs/model-cards/`](docs/model-cards/), [`docs/data-cards/`](docs/data-cards/)
- Provider-path evaluation: [`docs/evidence/provider-evaluation-2026-12-08.md`](docs/evidence/provider-evaluation-2026-12-08.md)

### Heat & haze

`/heat/` is an offline screening tool for heat stress and fine-particle pollution. It estimates heat index from temperature and humidity, screens PM2.5 against WHO 24-hour guideline bands, and generates profile-aware action cards for general adults, children, older adults, pregnant people, and outdoor workers.

- It does **not** forecast weather, read a live AQI/PSI, diagnose illness, or replace official warnings.
- National agencies may use different thresholds; the page links to ASMC, WHO, METMalaysia, and Malaysia DOE.
- Translation review for the module is pending; the current screen is plain-language English.
- Pure calculations live in `frontend/heat/heat-model.mjs` and are tested with:

```bash
node --test frontend/tests/heat.test.mjs
```

### Myanmar price snapshot

`frontend/monitor/myanmar.json` is a compact 24-month snapshot (301 markets in the source, 205 with estimates, six staples) generated from the World Bank Microdata Library's open `MMR_2021_RTFP_v02_M` release. Rebuild it with:

```bash
python3 scripts/build_myanmar_snapshot.py
```

The script downloads the latest open bulk file, or accepts `--csv` for a local extract. Metadata and DDI documentation are in `data/myanmar/`. These are modeled monthly estimates, not observed retail quotes.

### RecallRadar

Lightweight, memory-safe **Rust** backend + minimalist, all-ages **Web PWA** (`frontend/`) + cross-platform **React Native (Expo)** app (`mobile/`) for both **Android & iOS**, powered by a shared **[A2UI v0.8](https://github.com/google/A2UI/blob/main/specification/v0_8/docs/a2ui_protocol.md)** declarative server.

Built for the **UNDP & Tencent Youth AI4SDGs Impact Challenge** (Deadline: December 31, 2026).

## Citizen-First Features (Built for Real ASEAN Needs)

1. **Cross-Border Migrant Mode**: Scan a label and check Malaysia NPRA, Philippines FDA, and Singapore HSA at once — with interface and voice support for English, Filipino, Burmese, Malay, and Thai. Recall summaries without a reviewed Filipino translation are clearly shown in English.
2. **1-Tap "Warn My Family" Card**: Generates a verified, rumor-proof alert (product, batch, hazard, official FDA link) ready to share straight to Viber, WhatsApp, Messenger, or Line.
3. **"Already Used It?" 2-Tap Guided A2UI Triage**: Interactive A2UI decision flow (`triage_used` vs. `triage_unused`) giving hazard-specific health steps (e.g., steroid tapering warnings for undeclared Dexamethasone, infant Cronobacter red flags) or safe disposal & FDA reporting steps.
4. **Offline-First "Home Cabinet" Watchlist**: Caches the official recall list locally (`sw.js` + `localStorage` on web; `AsyncStorage` on iOS/Android) with zero login so families can re-check household items in low-signal areas.
5. **Voice-In + Visual-Card A2UI**: Zero-typing category buttons and browser voice input (`SpeechRecognition`) plus `A+` larger-text and `Light / Dark` toggles for elderly and low-literacy users.
6. **Grounded Ask Helper Chat**: Free-form questions get plain-language answers from `GROQ_MODEL`, but only with the synced official recall list as context. The deterministic router handles product checks, triage, and category menus, so the app still works with no API key.
7. **Laptop-Ready Layout**: The PWA uses a responsive wide dashboard on laptops/tablets while keeping the one-thumb, phone-first layout on small screens.
8. **Forwarded-Message / Screenshot Checker**: On web and mobile, paste a Viber or WhatsApp warning, or upload a screenshot. The claim is checked against the loaded registry and classified as matching, partial, unverified, or not a recall claim — with a ready-to-forward correction.
9. **Watchlist Alert Inbox**: Saved Cabinet items can be checked manually or automatically every 10 minutes while the app is open and online. New matches are saved locally and may trigger browser notifications when permission is granted; the native app shows an in-app alert.
10. **Match Explainability + OCR Review**: Results show the exact registration, name, and batch fields used for the match, with confidence percentages. Users can edit fields and re-check a label in seconds.
11. **Household Profiles + Voice-First Reading**: Choose a general, child, pregnancy, or older-adult profile on web and mobile for extra triage guidance. Auto-read, adjustable speech speed, and hold-to-talk make the app usable for low-literacy and elderly users.
12. **Ops Console + Bot Adapters**: `/admin.html` reviews records, delists entries, reloads the registry, inspects per-agency sync status, and triages citizen reports about record quality. Optional LINE and Viber webhooks expose checks and family warnings inside messaging apps.
13. **Privacy-Preserving Impact Dashboard**: Local counts of checks, recalls caught, family warnings, checked messages, alerts, and offline checks — nothing leaves the device.
14. **Source Coverage View**: Shows the record count, sync state, last successful update, available source link, and reported errors for each supported agency.
15. **Record Issue Reports**: People can flag a broken source, mismatch, or missing detail from recall results. Reports are stored on the server for review and do not ask for contact or health information.
16. **Heat & Haze Screening**: The `/heat/` module estimates heat index, screens PM2.5 against WHO guideline bands, and generates action cards for children, older adults, pregnant people, and outdoor workers without sending location or health data.
17. **Local Escalation Tracker**: For a matched recall, a small on-device state machine records `detected → acknowledged → action started → family notified/report submitted → resolved`, with history and no agency submission.
18. **Translation Provenance**: Recall summaries carry optional per-language metadata (`official`, `human_reviewed`, `machine_translated`, `fallback`, `not_available`) and the UI labels unreviewed or missing translations instead of presenting them as official.

## Quickstart — 1. Rust Backend + Web PWA

```bash
cp .env.example .env
# Optional: add GROQ_API_KEY in .env for live photo OCR, grounded helper chat, and plain-language summaries
cargo test
cargo run
```

Open `http://localhost:8080` in your browser.

### Data freshness
- `DATA_MODE=demo` (default) falls back to `data/asean_recalls.json` when no active manifest exists. `DATA_MODE=live` falls back to `data/live_recalls.json`. In either mode, a valid `data/live/active_manifest.json` takes precedence and its referenced snapshot is hash-verified before use. A malformed or tampered active manifest stops startup instead of silently falling back.
- `DATA_SOURCE_LABEL` controls the trust label.
- `GET /api/meta` returns the active record count, manifest ID/status, registry file update time, source label, agencies, and per-agency coverage metadata. Per-agency successful update times and errors are read from `data/sync_status.json` when supplied.
- `GET /api/sources` returns the public source-health view generated from the source registry, active manifest, and sync status.
- Delists are stored in `data/admin_state.json`. Reloads and delists leave the registry files intact.
- Evidence passports are stored in `data/passports.json`; they contain hashes and matched record evidence, not raw label images or user details.
- Automatic Cabinet checks require `DATA_MODE=live` and at least one agency marked `ok` in `data/sync_status.json`. They run only while the web page or native app is open and online. Browser notifications are optional; the native app saves an in-app alert. This prototype does not run background checks when closed.
- Citizen reports are stored in `data/record_reports.json` (ignored by git) and reviewed in the ops console. Reports validate against the active in-memory registry, so they work in manifest-only deployments.

### Installable offline PWA
`frontend/sw.js` precaches the app shell and the `/api/recalls` + `/api/meta` snapshots, with a cached shell fallback for offline navigation. Local icons live in `frontend/icons/` and are referenced by `frontend/manifest.json` (192, 512, maskable, Apple touch, favicon). `/api/admin/*` is always network-only and is never written to the cache.

### Live data ingestion
The scraper pipeline fetches Malaysia NPRA, Philippines FDA, and Singapore HSA notices into `data/live_recalls.json` and records coverage in `data/sync_status.json`. A failed source retains its last imported records. Each importer covers the notices available from its configured pages or feed, so use the Sources view to inspect coverage.

```bash
# Safe preview: fetch and parse without writing anything
python3 scrapers/sync_recalls.py --dry-run --verbose

# Full run (installs the optional certifi trust store first)
python3 -m pip install -r scrapers/requirements.txt
python3 scrapers/sync_recalls.py

# Parser/unit tests
python3 -m unittest discover -s scrapers -p "test_*.py"
```

See [`scrapers/README.md`](scrapers/README.md) for the per-source behavior, `--only`, `--dry-run`, and the sync-status contract.

After an import succeeds, set `DATA_MODE=live` and `DATA_SOURCE_LABEL=Official recall sources` in `.env` and start the Rust server. After subsequent imports, use the ops console to reload the active registry.

### Ops console
Open `http://localhost:8080/admin.html` and enter `ADMIN_TOKEN` (default: `dev-admin`).

- Review all records and official source URLs.
- Delist a record from matching, then approve it again later.
- Reload the active demo or live registry without restarting the server.
- Inspect scraper status by adding `data/sync_status.json`, for example:
  ```json
  {
    "status": "ok",
    "last_run_unix": 1795440000,
    "errors": [],
    "sources": {
      "Malaysia NPRA": { "status": "ok", "last_success_unix": 1795440000, "source_url": "https://agency.example/alerts", "errors": [] },
      "Philippines FDA": { "status": "ok", "last_success_unix": 1795440000, "source_url": "https://agency.example/alerts", "errors": [] },
      "Singapore HSA": { "status": "ok", "last_success_unix": 1795440000, "source_url": "https://agency.example/alerts", "errors": [] }
    }
  }
  ```
  Replace example URLs with the agencies' real source pages. Missing per-agency entries show as **not configured**. `DATA_MODE=demo` always labels each source as demo, even if a sync file exists.

### LINE / Viber bots (optional)
Set the credentials from `.env.example`, expose the server over HTTPS, and register:

- LINE webhook: `https://your-host/api/bots/line`
- Viber webhook: `https://your-host/api/bots/viber`

Test replies locally without credentials:

```bash
curl -X POST http://localhost:8080/api/bots/preview \
  -H 'Content-Type: application/json' \
  -d '{"text":"GlowPure Whitening Night Cream"}'
```

The bots return official recall matches, possible-match warnings, grounded answers to questions, and the public app link.

### Useful API endpoints
| Endpoint | Purpose |
|---|---|
| `GET /api/meta` | Data freshness and record count |
| `GET /healthz` | Liveness probe for load balancers |
| `GET /api/health` | Service and registry status |
| `GET /api/readiness` | Deployment preflight checks |
| `POST /api/match` | Deterministic product match |
| `POST /api/scan-json` | Label OCR + match |
| `POST /api/a2ui/chat` | A2UI helper chat (profile-aware) |
| `POST /api/verify-claim` | Forwarded-message / screenshot verification |
| `POST /api/record-reports` | Submit a citizen report about a recall record |
| `POST /api/community/scan` | Record an anonymous, consented scan count for a product and country |
| `POST /api/community/alert` | Record an anonymous, consented alert-share count |
| `GET /api/community/trending` | Anonymous trends by country/category; `sort=alerts` ranks most-shared alerts |
| `GET /api/community-flags` | List community counterfeit flags with vote counts and official-list status (unverified signals) |
| `POST /api/community-flags` | Share a suspected-counterfeit scan (product name/registration/batch + reason) |
| `POST /api/community-flags/:id/votes` | Vote counterfeit / saw the same / looks genuine on a community flag |
| `GET /api/admin/community-flags` | Ops list of community flags including hidden ones (token required) |
| `POST /api/admin/community-flags/:id/status` | Mark a community flag active/reviewed/hidden (token required) |
| `POST /api/passports` | Create a manifest-bound Evidence Passport |
| `GET /api/passports/:code` | Retrieve a stored Evidence Passport |
| `GET /p/:code` | Public read-only Evidence Passport page |
| `GET /api/sources` | Public source-health observatory data |
| `GET /sources` | Public source-health page |
| `GET /api/admin/state` | Ops records and sync status (token required) |
| `POST /api/admin/records/:id/signoff` | Record a regulator sign-off (token required) |
| `POST /api/admin/records/:id/corrections` | Propose a regulator correction (token required) |
| `GET /api/admin/corrections` | List correction proposals (token required) |
| `POST /api/admin/corrections/:id/resolve` | Resolve a correction proposal (token required) |
| `POST /api/admin/corrections/:id/publish` | Publish an approved correction as a new immutable snapshot (token required) |
| `GET /api/records/:id/history` | Public minimal correction history for a record |
| `POST /api/admin/reports/:id/status` | Update a report's review status (token required) |
| `POST /api/bots/preview` | Local bot reply preview |

## Deploy to a VPS (production)

The production setup targets a shared VPS (e.g. z.com) where an existing
reverse proxy already owns ports 80/443. The app runs in Docker on
`127.0.0.1:8080`; the host proxy terminates TLS for the subdomain.

- Guide: [`DEPLOY.md`](DEPLOY.md)
- Compose file: `docker-compose.prod.yml` (do **not** use `docker-compose.yml`
  on a shared VPS — its Caddy would conflict with the existing proxy)
- Upload helper: `bash scripts/upload-to-vps.sh root@YOUR_VPS_IPV4`
- Preflight helper: `bash scripts/vps-preflight.sh` (run on the VPS)
- Proxy snippets: `deploy/` (Caddy, nginx, Apache, Traefik)

Production URL: pending final deployment.

## Quickstart — 2. React Native Mobile App (Android & iOS)

The mobile client mirrors the three tools plus the trust flows: **Check** (RecallRadar, label photo, Evidence Passport, local next steps), **Heat** (rule-based heat/haze action card with official alert links), **Food** (recorded price comparison), **Helper**, **Rumor**, **Cabinet**, **List**, and **Sources**.

```bash
cd mobile
npm install
npm run typecheck
npm test
npx expo start
```

- Use `adb reverse tcp:8080 tcp:8080` (and `tcp:8081` for Metro) when running on an Android emulator against a local API.

- Scan the QR code with **Expo Go** on iOS or Android (or press `i` for iOS Simulator / `a` for Android Emulator).
- On a physical phone, tap **Server** in the top bar and enter your computer's LAN URL (e.g., `http://192.168.1.x:8080`) so the mobile app talks directly to your Rust A2UI backend.
