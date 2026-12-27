# RecallRadar

[![CI checks](https://img.shields.io/github/actions/workflow/status/DevHuang1/Recallradar/auditability.yml?branch=main&label=CI%20checks)](https://github.com/DevHuang1/Recallradar/actions/workflows/auditability.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**RecallRadar helps households check food, medicine and cosmetic labels
against official recall notices from Malaysia NPRA, Philippines FDA and
Singapore HSA** — no account, no app store, works offline after first load.

*Built for the UNDP & Tencent Youth AI4SDGs Impact Challenge.*

> **▶ Live demo: <https://recallradar.site>** — try a scan, or check a seeded
> product such as *GlowPure Whitening Night Cream*. Source coverage, freshness
> and limitations are visible at [/sources](https://recallradar.site/sources).

<p align="center">
  <img src="docs/screenshots/recallradar-home.png" alt="RecallRadar scan screen on a phone" width="360">
</p>

## The problem

Official recall warnings are scattered across agency websites and PDFs, often
in one language, and they circulate on Viber, WhatsApp and LINE faster than
families can verify them. A shopper holding a tube or bottle needs one answer:

1. *Is this exact product — and this batch — on an official list?*
2. *Where did that claim come from, and what should I do next?*

RecallRadar answers both, in English, Malay, Mandarin or Tagalog, with the
official notice linked next to every result.

## Responsible AI, by design

- **AI proposes, deterministic code decides.** Optional AI extracts label
  fields (photo OCR), parses forwarded warnings, and routes helper questions.
  The match itself is deterministic against the official registry
  (`src/groq.rs` proposes; `src/matcher.rs` and `src/registry.rs` decide).
- **A non-match is never “safe.”** Results say *not on the synced lists we
  hold* and always point to the official notice for confirmation.
- **Provenance on every answer.** Source agency, official URL, snapshot and
  manifest are shown with each result; see Source health and Evidence
  Passports (`/p/:code`).
- **Private by default.** No accounts or server-side profiles. Scans, alerts
  and chat memory stay on-device in `localStorage`; anonymous counters are
  shared only with explicit consent.
- **Accuracy evidence is published, with limits.**
  [Accuracy evidence pack](submission/ACCURACY_EVIDENCE.md) reports extraction
  and grounding results (e.g. 15/15 text-extraction fields, 5/5 claim
  verdicts, 0 invented fields) and the provider-evaluation snapshot they came
  from. It supports reproducibility, not population-impact claims.

## Contents

- [Quickstart](#quickstart--rust-backend--web-pwa)
- [Features](#features)
- [Data sources, freshness and readiness](#data-freshness-and-readiness)
- [Auditability layer](#auditability-layer)
- [Offline PWA](#installable-offline-pwa)
- [Live data ingestion](#live-data-ingestion)
- [Admin API, bots and endpoints](#admin-api)
- [Deployment](#deploy-to-a-vps-production)
- [Android app](#android-app)
- [Roadmap and pilot status](#roadmap-and-pilot-status)
- [Contributing](#contributing)
- [License](#license)

Built for the **UNDP & Tencent Youth AI4SDGs Impact Challenge**. For the
reviewer walkthrough and evidence, see [the submission brief](submission/README.md).
For a shared server, use [the VPS deployment guide](DEPLOY.md).

## Quickstart — Rust backend + web PWA

```bash
cp .env.example .env      # optional: GROQ_API_KEY enables OCR, chat, summaries
cargo test --locked       # Rust tests, no network or keys
cargo run                 # http://localhost:8080
```

`DATA_MODE=demo` (the default) serves the six seeded records in
`data/asean_recalls.json` with no network or keys. A verified active manifest
(`data/live/active_manifest.json`) takes precedence over both demo and live
loose files.

### Tests and gates

```bash
cargo test --locked
./benchmarks/run.sh
node --test frontend/tests/*.test.mjs
python3 -m unittest discover -s scrapers -p "test_*.py"
```

## Auditability layer

Official records resolve through a reviewed source registry and immutable
snapshots, so every answer can name its source, parser version and manifest.
The Rust server verifies every file hash in `data/live/active_manifest.json`
before using it; a missing or tampered snapshot refuses to load instead of
silently serving stale bytes.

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
```

- Registry: [`sources/registry.json`](sources/registry.json)
- Contracts: [`schemas/`](schemas)
- Implementation spec: [`docs/sources/SOURCE_REGISTRY_AND_SNAPSHOTS_SPEC.md`](docs/sources/SOURCE_REGISTRY_AND_SNAPSHOTS_SPEC.md)
- System architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- CI gate: [`.github/workflows/auditability.yml`](.github/workflows/auditability.yml)
- Source health: `/sources` (`GET /api/sources`)
- Evidence Passport: `/p/:code` (`POST /api/passports`, `GET /api/passports/:code`)
- Offline cabinet: `python3 scripts/audit_bundle.py export --root . --out /tmp/asean-bundle`, then `sh /tmp/asean-bundle/verify.sh`
- Correction workflow scope: [`docs/CORRECTIONS.md`](docs/CORRECTIONS.md)
- Replay scope: [`docs/REPLAY.md`](docs/REPLAY.md)
- Evidence index: [`docs/EVIDENCE_INDEX.md`](docs/EVIDENCE_INDEX.md)
- Pilot protocol (deferred): [`docs/pilot/PROTOCOL.md`](docs/pilot/PROTOCOL.md)
- Model and data cards: [`docs/model-cards/`](docs/model-cards/), [`docs/data-cards/`](docs/data-cards/)
- Provider-path evaluation: [`docs/evidence/provider-evaluation-2026-12-08.md`](docs/evidence/provider-evaluation-2026-12-08.md)

Regulator correction proposals are versioned and audit-logged. An **approved**
proposal can be published with `POST /api/admin/corrections/:id/publish` after
an explicit official-source confirmation. Publication creates a new immutable
snapshot and manifest with parent lineage, keeps the previous snapshot and
passports replayable, and reloads the active registry. It never overwrites the
old record in place. Agency and country changes are rejected at publication
because they require a new source adapter and snapshot.

## Features

- **Camera-first scan**: on-device photo quality gate before OCR, extracted
  fields shown for review, manual entry fallback, deterministic match with
  matched-field evidence and confidence.
- **Forwarded-message / screenshot checker**: classifies a pasted or uploaded
  warning as matching, partial, unverified or not a recall claim, with a
  ready-to-forward correction.
- **Community**: consented anonymous scan and alert counters, trending products
  and suspected-counterfeit flags with vote counts and official-list status.
- **On-device history and alerts**: saved scans, alert shares, chat memory and
  privacy choices stay in `localStorage`; clear-all removes them. No accounts,
  no device ID and no server-side user profile.
- **Languages**: English, Malay, Mandarin and Tagalog dictionaries with English
  fallback; `th` remains dormant in code. Recall summaries carry translation
  provenance labels.
- **Voice search and read-aloud**: live microphone dictation fills the search
  field while speaking, and results can be read aloud. Speech recognition uses
  the browser/OS speech service (audio is not received or stored by RecallRadar);
  read-aloud uses the device speech voice. See `/about.html` for the disclosure.
- **Evidence Passport and Source health** pages show provenance, sync state and
  coverage limitations.
- **Demo profile**: Settings → Demo profile loads real official records with
  sample local state; it only writes `localStorage` and does not post counts.

Optional AI (`GROQ_API_KEY`) proposes label fields or routes a chat question.
Without a key the deterministic form, router and offline cache still work.
`src/groq.rs` may propose fields; `src/matcher.rs` and `src/registry.rs` decide.

## Data freshness and readiness

Current bundled snapshot (19 Dec 2026, verified manifest):

| Agency | Records | Status |
|---|---:|---|
| Malaysia NPRA | 370 | Retained snapshot — live scraping disabled by source policy |
| Philippines FDA | 23,096 | Retained snapshot — live scraping disabled by source policy |
| Singapore HSA | 230 | Retained snapshot — live scraping disabled by source policy |
| **Total** | **23,696** | Freshness is shown honestly in the app (`fresh` / `aging` / `stale`) |

See [/sources](https://recallradar.site/sources) or `GET /api/sources` for
live per-source timestamps, SLAs, parser versions and limitations.

- `DATA_MODE=demo` (default) falls back to `data/asean_recalls.json` when no
  active manifest exists. In either mode, a valid
  `data/live/active_manifest.json` takes precedence and its snapshot is
  hash-verified before use. A malformed or tampered active manifest stops
  startup instead of silently falling back.
- `GET /api/meta` returns the active record count, manifest ID/status, source
  label, agencies and manifest-aware per-agency coverage (record count, status,
  last sync time, source URL, errors).
- `GET /api/sources` returns the detailed source-health view with freshness
  age, SLA, snapshot, parser version, errors and limitations.
- `GET /api/readiness` is a deployment preflight signal. In live mode it passes
  when a verified active manifest **or** `data/live_recalls.json` is loaded with
  records, a usable `ADMIN_TOKEN` is set, and either the scraper
  `data/sync_status.json` is healthy or no sync file exists and a verified
  manifest supplies the source state. A present-but-unhealthy sync file still
  blocks with HTTP 503. Demo mode returns `bounded_demo` with HTTP 200.
- Sources marked `enabled: false` for live scraping still report their retained
  manifest snapshot (records, retrieval time, freshness status) instead of
  `not_configured`; policy notes appear as the source limitation, not as an
  ingestion error.
- `GET /api/recalls` is paginated: default limit 50, maximum 200, with optional
  `offset`, `agency`, `category` and `q` filters.
- Delists live in `data/admin_state.json`; passports in `data/passports.json`;
  citizen reports in `data/record_reports.json`; reloads and delists leave
  registry files intact.
- Citizen reports and community flags validate against the active in-memory
  registry, so they work in manifest-only deployments.

## Installable offline PWA

`frontend/sw.js` precaches only the boot shell and caches `/api/meta`,
`/api/recalls` and `/api/community/trending` network-first, with a cached shell
fallback for offline navigation. Lazy modules, locale dictionaries and secondary
pages cache on demand; match and passport requests are online-only. The header
freshness badge shows manifest age (`fresh`/`aging`/`stale`/`demo`). See
[docs/OFFLINE_TIERS.md](docs/OFFLINE_TIERS.md) for the full matrix. Local icons
live in `frontend/icons/` and are referenced by `frontend/manifest.json` (192,
512, maskable, Apple touch, favicon). `/api/admin/*` is always network-only and
is never written to the cache. Bump `CACHE` in `frontend/sw.js` when shell
assets or locale dictionaries change.

## Live data ingestion

The scraper pipeline fetches Malaysia NPRA, Philippines FDA and Singapore HSA
notices into `data/live_recalls.json` and records coverage in
`data/sync_status.json`. A failed source retains its last imported records.
Some recall sources are intentionally retained-snapshot only (`enabled: false`
in `sources/registry.json`) while live HTML scraping is disabled by source
policy; refresh those from permitted official APIs or offline imports and
rebuild the snapshot.

```bash
# Safe preview: fetch and parse without writing anything
python3 scrapers/sync_recalls.py --dry-run --verbose

# Full run (installs the optional certifi trust store first)
python3 -m pip install -r scrapers/requirements.txt
python3 scrapers/sync_recalls.py

# Parser/unit tests
python3 -m unittest discover -s scrapers -p "test_*.py"
```

See [`scrapers/README.md`](scrapers/README.md) for per-source behavior,
`--only`, `--dry-run` and the sync-status contract. For offline refreshes, use
`scripts/import_ph_workbook.py`, `scripts/import_my_sg_recalls.py` and
`scripts/import_ph_device_advisories.py`, then build and verify a new immutable
snapshot with `scripts/snapshot.py`.

## Admin API

There is no shipped web ops console. Admin actions use `/api/admin/*` with the
`X-Admin-Token` header matching `ADMIN_TOKEN` (never use `dev-admin` in live
mode). Start the server (`cargo run` or the production container) and call:

- `GET /api/admin/state` — records, delist state, reports, sign-offs, sync view.
- `POST /api/admin/records/:id/delist` and `/approve` — hide/restore a record.
- `POST /api/admin/reload` — reload the active registry without restarting.
- `POST /api/admin/records/:id/signoff` — record a regulator sign-off.
- `POST /api/admin/records/:id/corrections`, `GET /api/admin/corrections`,
  `POST /api/admin/corrections/:id/resolve` and `/publish` — correction flow.
- `POST /api/admin/reports/:id/status` — update a citizen report's status.
- `GET /api/admin/community-flags` and
  `POST /api/admin/community-flags/:id/status` — moderate community flags.

## LINE / Viber bots (optional)

Set the credentials from `.env.example`, expose the server over HTTPS, and
register:

- LINE webhook: `https://your-host/api/bots/line`
- Viber webhook: `https://your-host/api/bots/viber`

Test replies locally without credentials:

```bash
curl -X POST http://localhost:8080/api/bots/preview \
  -H 'Content-Type: application/json' \
  -d '{"text":"GlowPure Whitening Night Cream"}'
```

The bots return official recall matches, possible-match warnings, grounded
answers to questions and the public app link.

## Useful API endpoints

| Endpoint | Purpose |
|---|---|
| `GET /healthz` | Liveness probe for load balancers |
| `GET /api/health` | Service and registry status |
| `GET /api/readiness` | Deployment preflight checks (manifest- or sync-aware) |
| `GET /api/meta` | Data freshness, manifest state and coverage |
| `GET /api/sources` | Public source-health observatory data |
| `GET /sources` | Public source-health page |
| `GET /api/recalls` | Paginated records (`limit` default 50, max 200; `offset`, `agency`, `category`, `q`) |
| `POST /api/match` | Deterministic product match |
| `POST /api/parse-text` | Parse pasted label text into proposed fields |
| `POST /api/scan`, `/api/scan-json`, `/api/label-fields` | Image OCR proposal and field extraction |
| `POST /api/explain` | Plain-language explanation |
| `POST /api/verify-claim` | Forwarded-message / screenshot verification |
| `POST /api/a2ui/chat`, `/api/assistant` | Grounded helper chat |
| `POST /api/record-reports`, `/api/outcome-reports` | Submit citizen record / outcome reports |
| `POST /api/community/scan`, `/api/community/alert` | Consented anonymous counters |
| `GET /api/community/trending` | Anonymous trends by country/category |
| `GET /api/community-flags`, `POST /api/community-flags` | Community counterfeit flags |
| `POST /api/community-flags/:id/votes` | Vote on a community flag |
| `POST /api/passports`, `GET /api/passports/:code`, `GET /p/:code` | Evidence Passport create/read/page |
| `GET /api/records/:id/history` | Public minimal correction history |
| `GET /api/android/update`, `/api/android/stats` | Android app update metadata (version, versionCode, APK path, optional APK SHA-256), download stats and anonymous rating average/count |
| `POST /api/android/rating` | Submit an anonymous 1–5 star rating for the Android app page (aggregate counts; DB or `data/android_ratings.json` fallback) |
| `GET /downloads/recallradar-latest.apk`, `GET /android` | Latest Android APK download (same-origin proxy) and app page |
| `POST /api/bots/preview`, `/api/bots/line`, `/api/bots/viber`, `GET /api/bots/health` | Bot adapters |

## Deploy to a VPS (production)

The production setup targets a shared VPS where an existing reverse proxy
already owns ports 80/443. The app runs in Docker on `127.0.0.1:8080`; the host
proxy terminates TLS for <https://recallradar.site>.

- Guide: [`DEPLOY.md`](DEPLOY.md)
- Compose file: `docker-compose.prod.yml` (do **not** use `docker-compose.yml`
  on a shared VPS — its Caddy would conflict with the existing proxy)
- Upload helper: `bash scripts/upload-to-vps.sh root@YOUR_VPS_IPV4`
- Preflight helper: `bash scripts/vps-preflight.sh` (run on the VPS)
- Proxy snippets: `deploy/` (Caddy, nginx, Apache, Traefik)

The container activates the bundled snapshot in `deploy/bundled-snapshot/` when
it is newer than the server's active manifest, so a `git pull --ff-only` plus
`docker compose -f docker-compose.prod.yml up -d --build` updates code and
recall data together.

## Android app

A native Android client lives in [`android/`](android/README.md) (Kotlin +
Jetpack Compose, package `site.recallradar.app`). It is a thin client of the
same public API at `https://recallradar.site` with the same clean-room visual
design, tokens, logo, illustrations and icons as the web app: **Scan** (camera
and photo-picker label scans with quality gate, forwarded-warning check,
manual details with voice input, verdict card with share/listen/AI explanation/
evidence passport, Category popups, Official recalls and search sheets),
**Community** (trending lists, local For-you ranking, optional anonymous
counts), **Ask** (grounded assistant sheet), **Profile** (on-device history,
native in-app About, privacy & terms, notifications, Source health) and
**Settings** (country, language, easy read, text size, context/counts privacy
switches), first-run privacy choices, step-by-step tour popups and Help/area
help sheets. See [`docs/ANDROID_PARITY.md`](docs/ANDROID_PARITY.md) for the full
web-to-Android feature audit and [`docs/ANDROID_SECURITY.md`](docs/ANDROID_SECURITY.md)
for the security review. There are no accounts, analytics, or server
secrets in the app.

```bash
cd android
./gradlew :app:testDebugUnitTest
./gradlew :app:assembleDebug
```

Scan to download the latest Android APK (stable link):

<img src="docs/screenshots/recallradar-android-download-qr.png" alt="QR code for the latest RecallRadar Android APK download" width="200">

Android home screen (same design as the web app):

<img src="docs/screenshots/recallradar-android-home.png" alt="RecallRadar Android Scan tab matching the web design" width="240">

The app checks `GET /api/android/update` on launch (and from Settings → Check
for updates) and offers an in-app update when the advertised `version_code` is
higher than the installed build. It downloads the APK from the same origin,
verifies the optional SHA-256, package name, higher `version_code`, non-debug
build and signing certificate match against the installed app, then opens
Android's system installer (which still asks the user to confirm). Updates
only work across builds signed with the same stable release keystore, so the
first updater-capable build (v0.4.0) is a one-time manual install from v0.3.3.
When releasing, bump `versionCode`/`versionName` in
`android/app/build.gradle.kts` and the matching `ANDROID_APP_VERSION` /
`ANDROID_APP_VERSION_CODE` constants in `src/main.rs`; `cargo test` fails if
they drift.

The Android page (`/android`) includes an anonymous 5-star rating widget. Only
the selected 1–5 star value is posted to `POST /api/android/rating`; the server
stores aggregate per-star counts in Postgres when `DATABASE_URL` is set (see
`migrations/0002_android_ratings.sql`) or in `data/android_ratings.json` for
the file-based fallback, and exposes `rating_count` / `rating_average` through
`/api/android/stats`. The browser also keeps the visitor's own choice and a
soft "already sent" flag in `localStorage`; no account, device ID, or review
text is collected. The endpoint is rate-limited separately.

iOS is not built. See [`android/README.md`](android/README.md) for build
prerequisites, API base URL overrides, and current scope.

## Roadmap and pilot status

- **Current:** RecallRadar web PWA in live demo at
  <https://recallradar.site>, serving the verified retained snapshot above.
- **Next:** a limited pilot with fewer than 50 invited household testers
  (staged from 5–15), following the pre-registered
  [pilot protocol](docs/pilot/PROTOCOL.md); results will be logged in
  [RESULTS_TEMPLATE.md](docs/pilot/RESULTS_TEMPLATE.md). No field-impact
  claims are made until that evidence exists.
- **Data:** refresh snapshots through permitted official APIs/feeds or
  offline imports and rebuild immutable manifests (see
  [Live data ingestion](#live-data-ingestion)).
- **Later:** restore additional modules only if a partner confirms scope;
  government/community adoption paths are documented in
  [PARTNER_KIT.md](docs/pilot/PARTNER_KIT.md).

## Contributing

```bash
cargo test --locked
./benchmarks/run.sh
node --test frontend/tests/*.test.mjs
```

- `frontend/` stays zero-build: vanilla ES modules and plain CSS only.
- Never commit secrets or runtime state; snapshots and manifests are
  immutable — corrections publish a new snapshot with parent lineage.
- Preserve existing `localStorage` keys/shapes so returning users keep their
  cabinet across deploys.
- See [AGENTS.md](AGENTS.md) for the full contributor/agent guide and
  verification matrix.

## License

The **software in this repository is licensed under the MIT License** — see
[LICENSE](LICENSE).

This does **not** license third-party material:

- Official recall notices and records remain subject to each regulator's
  terms; always confirm against the linked agency notice.
- Agency names, logos and trademarks belong to their owners.
- Bundled snapshots are data for verification/demo purposes, not a grant of
  rights in the underlying notices.

**Policies and declarations:** [Privacy Policy](PRIVACY.md) ·
[Terms of Service](TERMS.md) ·
[Declaration of Originality](DECLARATION_OF_ORIGINALITY.md). The website
serves one combined translated page at `/about.html`
([source](frontend/about.html)); on Android, the Saved tab links to that same
page.
