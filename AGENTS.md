# AGENTS.md — ASEAN Public Tools (AI4SDGs)

Operational guide for OpenCode and other coding agents working in this repo.
`README.md` is the human/reviewer entry point; this file is the one to read first
when editing code. If you change commands or architecture, update both.

## 1. What this is

A public-good civic suite for ASEAN, submitted to the **UNDP & Tencent Youth
AI4SDGs Impact Challenge** (deadline 31 Dec 2026). Three active deployables, one
repo:

- `frontend/` — zero-build static PWA served by the Rust server. Ships the
  clean-room RecallRadar UI (Scan, Community, Profile) plus About, Source
  Health and Evidence Passport. The earlier Heat & haze, Food prices & floods,
  Impact and ops console pages were archived and are not served; their backend
  endpoints remain.
- `src/` — Rust + Axum JSON API, static host, A2UI v0.8 server, deterministic
  matching, passports, corrections, bots.
- `scrapers/` + `scripts/` — Python ingestion, immutable snapshots, manifests,
  replay, audit bundles.
- `android/` — native Android app (Kotlin + Jetpack Compose, package
  `site.recallradar.app`) targeting the live API. Scope: Check (manual fields +
  label photo field extraction via `/api/label-fields`), Ask (`/api/assistant`
  with the server's scope/safety guardrails), Sources (`/api/meta`), and
  on-device Saved history. Keep it a thin API client: no accounts, no
  analytics, no server secrets, no Room/Retrofit.

Product thesis: every citizen-facing answer must trace to an official source, a
snapshot, a parser version and a manifest hash — and must still work offline.

## 2. Non-negotiables

**Data integrity**

1. `src/groq.rs` may *propose* fields; `src/matcher.rs` and `src/registry.rs`
   decide. Never let model output reach a stored recall record without
   deterministic validation.
2. Snapshots and manifests are immutable. A correction publishes a **new**
   snapshot with parent lineage (`src/publish.rs`); nothing is overwritten in
   place.
3. Never weaken or bypass manifest hash verification. A missing or tampered
   snapshot must refuse to load, loudly — never silently fall back to older
   bytes. Tests assert this; keep them passing.
4. If a decision cannot be replayed from an audit bundle, it is not done.

**Citizen safety**

5. Demo mode (`DATA_MODE=demo`, no keys, no network) is the reviewer path and
   must always work. Degrade to deterministic routing, never to invented answers.
6. No database, no accounts, no server-side user profiles. Checks, cabinet,
   alerts and impact counts stay on-device.
7. Never invent a recall, hazard, dosage or health instruction. Restate what a
   regulator published, with its URL.
8. All external URLs go through `safeExternalUrl()`. All interpolated HTML goes
   through `escapeHtml()`; never inject untrusted HTML with `innerHTML`.
9. Do not add third-party analytics, trackers or CDNs. The privacy claim is
   load-bearing.

**Architecture**

10. `frontend/` stays **zero-build**: no bundler, framework, TypeScript step or
    CSS preprocessor. Vanilla ES modules and plain CSS only.
11. Storage stays file-based under `data/`. Do not introduce Postgres, Prisma or
    Redis "for convenience" — the audit story depends on inspectable files and
    hashes.
12. Preserve `localStorage` / `sessionStorage` keys and their shapes. Returning
    users' cabinets must survive a deploy.

**Repo hygiene**

13. Never read, print, copy or commit `.env`. Runtime state stays local:
    `data/passports.json`, `data/record_reports.json`, `data/admin_state.json`,
    `data/audit_events.jsonl`, `data/snapshots/`, `data/manifests/`, `data/live/`.
14. Treat uncommitted changes as the user's work. Do not `git checkout`, stash
    or revert files you did not change.
15. Do not commit generated artifacts (`target/`, `__pycache__/`, snapshot and
    manifest output, npm caches).

## 3. Fast start

```bash
cp .env.example .env      # optional: GROQ_API_KEY enables OCR, chat, summaries
cargo test --locked       # 91 Rust tests, no network or keys
cargo run                 # http://localhost:8080
                          # admin API: /api/admin/* with X-Admin-Token (no web ops console)
```

Python tooling (CI uses 3.12; `benchmarks/run.sh` prefers `.venv/bin/python`):

```bash
python3 -m venv .venv && .venv/bin/pip install jsonschema
./benchmarks/run.sh                       # offline contract + snapshot + replay gate
node --test frontend/tests/*.test.mjs     # pure frontend models + i18n
```

## 4. Repo map

| Path | Role |
|---|---|
| `src/main.rs` | router, handlers, static hosting, tests |
| `src/state.rs` | `AppState`, registry watch/reload helpers |
| `src/http.rs` | middleware: cache headers, rate limit, security headers, timeouts, compression errors |
| `src/admin.rs` | admin token auth and `/api/admin/*` handlers |
| `src/journal.rs` | hash-chained audit journal (`data/audit_journal.jsonl`), startup recovery hooks |
| `src/matcher.rs` | deterministic match + confidence; never says "safe" on no match |
| `src/registry.rs` | dataset load, manifest verification, delist state |
| `src/groq.rs` | OCR, grounded chat, summaries — proposal only |
| `src/a2ui.rs` | declarative A2UI v0.8 payloads |
| `src/passport.rs` | manifest-bound Evidence Passport, deterministic codes |
| `src/corrections.rs`, `src/publish.rs` | proposal policy; new snapshot + manifest |
| `src/sources.rs`, `src/bots.rs` | source-health classification; LINE/Viber |
| `frontend/js/app.js` | RecallRadar app shell (ES module; imports the pure app modules below) |
| `frontend/js/app-{storage,prefs,format,api,speech}.mjs` | pure storage keys, prefs, formatting/freshness, fetch + API response validators, speech helpers |
| `frontend/js/app-*.js` | lazy modules: community, assistant, warning, demo |
| `frontend/js/i18n*.js` | locale dictionaries (`en` source, `ms`, `zh`, `fil`; `th` dormant) |
| `frontend/sources/`, `frontend/passport.html`, `frontend/about.html` | Source health, Evidence Passport, About |
| `frontend/*.mjs` | pure logic modules (`suggest-model`, `translation-status`) used by the app and tests |
| `frontend/sw.js` | offline shell, `CACHE`, `ASSETS` |
| `src/main.rs` `/api/admin/*` | admin API, `X-Admin-Token`, network-only (no UI console shipped) |
| `android/` | native Kotlin + Jetpack Compose app: Check, Ask, Sources, Saved; JUnit tests under `android/app/src/test/` |
| `scrapers/` | per-agency fetch/parse, `sync_status.json` |
| `scripts/snapshot.py` | build/verify immutable snapshots and manifests |
| `scripts/audit_bundle.py`, `scripts/replay.py` | offline export/verify and replay (re-executes `--replay-match`) |
| `scripts/check-api-contract.mjs` | runtime validator contract check run by `benchmarks/run.sh` |
| `schemas/` | JSON contracts — change with fixtures and validator |
| `benchmarks/` | offline cases + `run.sh` gate |
| `docs/` | architecture, corrections, replay, source spec, offline tiers, frontend design |

## 5. Verification matrix

| You changed | Run before claiming done |
|---|---|
| `src/**`, `Cargo.toml` | `cargo test --locked` |
| `src/groq.rs`, provider fixtures | `python3 scripts/capture_provider_evaluation.py` (offline snapshot verify) |
| `schemas/**`, `benchmarks/**`, fixtures | `./benchmarks/run.sh` |
| snapshot / publish / passport flow | `python3 scripts/snapshot.py build … --activate` then `verify`, plus `scripts/test_audit_bundle_flow.py` (needs `cargo build` first) |
| `scrapers/**` | `.venv/bin/python -m unittest discover -s scrapers -p "test_*.py"` and `python3 scrapers/sync_recalls.py --dry-run --verbose` |
| `frontend/**/*.js` (citizen flows) | no automated coverage for `app.js`: run the server and smoke-test `/`, `/recall.html`, `/sources`, `/about.html`, `/p/:code` |
| `frontend/**/*.mjs`, `frontend/tests/**` | `node --test frontend/tests/*.test.mjs` |
| `frontend/sw.js` or shell assets | bump `CACHE` monotonically, update `ASSETS`, hard-reload test |
| `frontend/*.html` | check metadata, relative links, and a mobile-width render |
| `android/**` | `cd android && ./gradlew :app:testDebugUnitTest` (and `:app:assembleDebug` for manifest/resource changes) |
| `docs/**`, `README.md` | relative links only; no absolute local paths |

CI runs five jobs: `rust`, `contracts-and-benchmarks`, `offline-demo`,
`offline-audit-flow`, `android` (`.github/workflows/auditability.yml`). Pushing a
`v*` tag runs `.github/workflows/release-android.yml` to attach the APK to a
GitHub Release (signed with repository secrets when configured, otherwise a
labeled debug-test build). Match it locally.

## 6. Conventions

- **Rust** — Axum 0.7, Tokio, serde. One concern per module (table above). Keep
  handlers typed and error paths explicit. `cargo fmt` before committing;
  clippy is not CI-gated but do not add new warnings.
- **Python** — stdlib first; `jsonschema` is only needed by
  `benchmarks/validate.py`. argparse CLIs exit non-zero on failure. Write
  canonical JSON with sorted keys — snapshot IDs depend on byte-exact output.
- **Frontend** — `frontend/README.md` is the file-by-file contract for the
  clean-room build; prefer canonical asset URLs and `CACHE` bumps over `?v=` drift.
- **Android** — Kotlin + Jetpack Compose under `android/`; JSON via
  kotlinx.serialization, HTTP via OkHttp. Only the public JSON API; base URL
  comes from the `recallradar.apiBaseUrl` Gradle property. History stays in
  app-private SharedPreferences; never add analytics, tracking, or provider
  keys. Release networking is HTTPS-only (debug-only local cleartext), external
  URLs go through `isSafeHttpUrl()`, inputs are length-capped, and assistant
  saved-check context stays opt-in (off by default).
- **Data** — `schemas/` are contracts. Schema, fixtures, validator and docs move
  together.
- **Docs** — `docs/ARCHITECTURE.md` explains boundaries. Keep the README endpoint
  table current when routes change.

## 7. Frontend quality bar

- **Mobile-first.** Design at 360 px; desktop is the secondary layout.
- **Answer first.** Verdict, product, batch, agency and next action fit on one
  screen before metadata.
- **Provenance is visible.** Source name, URL, last sync and passport link sit
  next to the claim, not in a drawer.
- **Speed is a feature.** Keep initial transfer small (~35 KB gzipped JS today);
  no new runtime dependencies; defer non-critical work.
- **Accessible by default.** Large text, dark mode, screen readers, focus
  management, no colour-only signals.
- **English, Malay, Mandarin and Tagalog interface, English fallback.** `en` is
  the source dictionary; `ms`, `zh` and `fil` are active (`th` stays in code,
  dormant). Record summaries may carry Burmese and Thai. Never ship a missing
  key without a fallback.
- **Plain language.** Short sentences, no jargon, no hedging that hides a hazard.
- **Shareable.** Any page a user forwards should stand alone and preview
  correctly — the forward is the distribution channel.

## 8. Known gaps (Dec 2026)

- Android app is v0.1: Check, Ask, Sources and local Saved history; no iOS app,
  no Play Store listing, and no instrumented/device UI tests (JVM unit tests only).
- `frontend/js/app.js` is a single ~144 KB file with no automated coverage.
- Field piloting is deferred; no field results are claimed.
- Legacy Heat & haze, Food prices & floods, Impact and ops console pages are
  archived (local only) and not served; only RecallRadar ships in `frontend/`.
- Recall source snapshots are retained-snapshot mode for some agencies while
  live scraping is disabled by source policy; freshness status reflects age.

## 9. Where to read more

- `docs/ARCHITECTURE.md` — containers, boundaries, request flow.
- `docs/CORRECTIONS.md`, `docs/REPLAY.md` — correction and replay scope.
- `docs/OFFLINE_TIERS.md` — service-worker cache tiers, stale badge, online retry.
- `docs/sources/SOURCE_REGISTRY_AND_SNAPSHOTS_SPEC.md` — provenance spec.
- `frontend/README.md` — clean-room frontend contract.
- `submission/README.md` — reviewer walkthrough and evidence.
- `DEPLOY.md` — shared VPS, Docker, reverse proxy.
