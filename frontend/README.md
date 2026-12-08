# Frontend Blueprint

## System Overview
Zero-build static web frontend served from `/` by the Rust Axum server (`ServeDir::new("frontend")`). It hosts a shared PWA entry chooser ([index.html](./index.html)) linking three public tools: **RecallRadar** ([recall.html](./recall.html), [app.js](./app.js), [a2ui.js](./a2ui.js)), **Heat & haze** ([heat/index.html](./heat/index.html), [heat/heat.js](./heat/heat.js)), and **Food prices & floods** ([monitor/README.md](./monitor/README.md)), plus the public **Evidence Passport** ([passport.html](./passport.html), [passport.js](./passport.js)) and **Source Health Observatory** ([sources/index.html](./sources/index.html), [sources/sources.js](./sources/sources.js)), the protected ops console ([admin.html](./admin.html), [admin.js](./admin.js)), shared service worker ([sw.js](./sw.js)), web manifest ([manifest.json](./manifest.json)), and fallback status pages ([status/not-found.html](./status/not-found.html), [status/offline.html](./status/offline.html), [status/server-error.html](./status/server-error.html)).

## Local Interface & Invariants

### Entry, Shell, and Offline Cache
- [index.html:home-grid](./index.html): Task-first home with three tool cards, a compact “Read → evidence checks → you act” strip, and direct demo links into RecallRadar; loads [suite.css](./suite.css), [ui.css](./ui.css), and [manifest.json](./manifest.json).
- [ui.css](./ui.css): Shared token layer and modern UI primitives for the task-first home, extracted-field panel, trust ribbon, focus states, reduced motion, and dark-mode tokens. Kept separate from the legacy stylesheets so the zero-build app can adopt changes incrementally.
- [manifest.json:start_url](./manifest.json#L8-L34): Defines standalone PWA metadata (`id: "/"`, `start_url: "/"`, `scope: "/"`) and `192x192`, `512x512`, and `maskable` icons under `./icons/`.
- [sw.js:fetch](./sw.js#L133-L149): Service worker (`CACHE_NAME = "recallradar-asean-v44"`) precaching 58 `CORE_ASSETS` on install (including `/heat/`, escalation and translation modules, `/sources/`, the shared `ui.css` layer and the Evidence Passport shell), purging older `recallradar-asean-*` caches on activate, bypassing `/api/admin/*`, caching `/api/meta`, `/api/sources`, `/api/passports/:code`, and unfiltered `/api/recalls` via `networkFirst()` (stamping `X-RecallRadar-Cache: 1` on offline cache hits), and handling `navigate()` requests with `/status/not-found.html` (404), `/status/server-error.html` (>= 500), cached home/passport/source-health/heat shells, or `/status/offline.html` (503).
- [status/offline.html](./status/offline.html), [status/not-found.html](./status/not-found.html), [status/server-error.html](./status/server-error.html): Static fallback documents reading `localStorage["recallradar_prefs_v1"]` before paint to sync `dataset.theme` (`"dark"`/`"light"`) and `html.large-text`.

### RecallRadar Citizen App (`recall.html`, `app.js`, `a2ui.js`)
- [recall.html:#tab-scanner](./recall.html#L73-L166): Five-screen single-page shell (`#tab-scanner`, `#tab-helper`, `#tab-rumor`, `#tab-cabinet`, `#tab-sources`), top bar (`#freshness-badge`, `#lang-select`, `#text-size-toggle`, `#theme-toggle`, `#alerts-toggle`), `#alerts-panel` drawer (`role="dialog"`), and native `<dialog>` modals (`#profile-dialog`, `#record-report-dialog`).
- [a2ui.js:renderA2uiSurface](./a2ui.js#L19-L126): Shared A2UI v0.8 renderer; renders `beginRendering`, `dataModelUpdate`, and `surfaceUpdate` messages into `div.a2ui-surface` (`Column`, `Row`, `Card`, `Text`, `Badge`, `Divider`, `Button`) using `textContent`/`createTextNode` only (zero `innerHTML`, recursion capped at `depth > 20`). The Heat & haze module also has pure ES module exports in `heat/heat-model.mjs`.
- [app.js:runDeterministicMatch](./app.js#L1486-L1521) & [app.js:offlineMatch](./app.js#L1204-L1257): Product verification calling `POST /api/match` (with local `offlineMatch` fallback when `cachedRecalls.length > 0`) and rendering `#verdict-view` via `showVerdict()`, guarded by `productCheckBusy` and empty-input validation.
- [app.js:camera-input](./recall.html): Scales label images via `fileToBase64Jpeg(file, 1280)` (`0.82` JPEG), posts to `POST /api/label-fields`, populates `LABEL_FIELDS` (`#input-name`, `#input-reg`, `#input-batch`), and enters `reviewingLabel` review mode.
- [app.js:loadSampleLabel](./app.js): Builds a sample label from the active registry, sends it through the real `POST /api/label-fields` OCR path, marks the result as `photo` provenance, and exposes the extracted-field panel without requiring a camera.
- [app.js:renderAiRead](./app.js) & [app.js:renderTrustRibbon](./app.js): Render the visible “Extracted fields” panel and the `From photo / Deterministic check / agency / snapshot` trust ribbon on the result screen.
- [recall.html:result-tabs](./recall.html): Result cockpit with Overview, Extracted, Evidence, and Action panels instead of one long result stack; keyboard tabs use `aria-selected` and roving `tabIndex`.
- [app.js:explainResult](./app.js): Grounded “Why this answer” dialog calling `POST /api/explain`; shows `Model explanation · model` or `Rule-based explanation` and never changes the verdict.
- [app.js:sendA2uiChat](./app.js#L1721-L1830): Calls `POST /api/a2ui/chat` with `chatHistory.slice(-8)` and `currentProfileRole()`, renders surfaces via `renderA2uiSurface(..., handleA2uiAction)`, caps `chatHistory` at 16 turns, and integrates hold-to-talk `SpeechRecognition` (`startVoiceInput`) and `speechSynthesis` (`speakText`).
- [app.js:runClaimCheck](./app.js#L1915-L1965) & [app.js:renderClaimResult](./app.js#L1844-L1914): Posts text and/or `fileToBase64Jpeg(file, 1600)` screenshots to `POST /api/verify-claim` and displays `VERIFIED`, `PARTIAL`, `UNVERIFIED`, or `NOT_A_RECALL_CLAIM` results.
- [app.js:saveToCabinet](./app.js#L1575-L1596), [app.js:checkWatchlistAlerts](./app.js#L967-L1018), [app.js:setAutomaticAlertsEnabled](./app.js#L1020-L1044): Manages case-insensitively deduplicated local Cabinet items, alert inbox (`alerts.slice(0, 60)`), and 10-minute automatic checks (enabled only when `automaticChecksReady()` is true: `dataMeta.data_mode === "live"` and at least one `source_coverage` entry has `status === "ok"`).
- [app.js:loadRegistry](./app.js#L2038-L2114), [app.js:loadMeta](./app.js#L1180-L1190), [app.js:submitRecordReport](./app.js#L1143-L1178): Syncs `GET /api/recalls` and `GET /api/meta` (6,000 ms `AbortSignal.timeout`), treats `X-RecallRadar-Cache` as offline-cached on `/api/meta`, and submits citizen record reports via `POST /api/record-reports`.

### Ops Console (`admin.html`, `admin.js`, `admin.css`)
- [admin.js:adminFetch](./admin.js#L65-L82): Sends `x-admin-token` to `GET /api/admin/state`, `POST /api/admin/records/:id/delist`, `POST /api/admin/records/:id/approve`, `POST /api/admin/records/:id/signoff`, `POST /api/admin/records/:id/corrections`, `GET /api/admin/corrections`, `POST /api/admin/corrections/:id/resolve`, `POST /api/admin/corrections/:id/publish`, `POST /api/admin/reports/:id/status`, and `POST /api/admin/reload`; clears `sessionStorage["recallradar_admin_token"]` on `401`/error and falls back to `#admin-login`.
- [admin.js:renderCorrections](./admin.js): Renders proposal status, field changes, reasons, official supporting URLs, publication state, resulting manifest, and resolution history. Approved proposals expose a publish action; published and rejected proposals are terminal.
- [admin.js:publishCorrection](./admin.js): Confirms official-source review, posts to `POST /api/admin/corrections/:id/publish`, and reports the resulting manifest ID.
- [admin.js:openCorrectionDialog](./admin.js): Opens `#correction-dialog` for one record and submits a single allowed field change with a reason, official URL, and submitting reviewer.
- [admin.js:changeDelisted](./admin.js#L261-L306): Serializes mutations (`changeDelisted`, `updateReportStatus`, `reloadData`) with `state.loading` guard.

## Subdirectories & System Boundaries
- **Monitor**: [./monitor/README.md](./monitor/README.md) — Observed Malaysia flood-market price comparison and 6-country World Bank RTFP modeled estimates (`/monitor/`).
- **Heat & haze**: [./heat/index.html](./heat/index.html) — Offline heat-index/PM2.5 screening and profile-aware action cards (`/heat/`); pure calculations live in [heat-model.mjs](./heat/heat-model.mjs) and are covered by `node --test frontend/tests/heat.test.mjs`.
- **Source Health**: [./sources/index.html](./sources/index.html) — Public observatory generated from `/api/sources`; links to official sources and shows stale/unconfigured status (`/sources`).
- **Evidence Passport**: [./passport.html](./passport.html) — Read-only replay surface for a recorded answer (`/p/:code`); it does not re-run the matcher.
- **Status pages (static assets, no JS module)**: [./status/offline.html](./status/offline.html), [./status/not-found.html](./status/not-found.html), [./status/server-error.html](./status/server-error.html), [./status/status.css](./status/status.css).
- **PWA icons (static PNGs)**: `./icons/icon-192.png`, `./icons/icon-512.png`, `./icons/icon-maskable-512.png`, `./icons/apple-touch-icon.png`, `./icons/favicon-32.png`.

## Global Invariants
- [recall.html:script](./recall.html#L17-L22): Sets `html[data-startup="loading"]` until `loadRegistry()` resolves and removes it, or falls back to `"failed"` after 10,000 ms.
- [sw.js:isAdminApi](./sw.js#L67-L77): `/api/admin/*` routes are never cached by the service worker; `GET /api/meta`, `/api/sources`, `/api/passports/:code`, and unfiltered `GET /api/recalls` are cached.
- [app.js:UI_STRINGS](./app.js#L11-L476) & [recall.html:#lang-select](./recall.html#L53-L59): Citizen UI supports `"en"`, `"fil"`, `"my"`, `"ms"`, and `"th"`; `EXTRA_STRINGS` covers `"en"`, `"my"`, `"ms"`, `"th"`, `"fil"` (with partial keys in `"my"`, `"ms"`, `"th"` falling back to English).
- [app.js:safeExternalUrl](./app.js#L1084-L1091): External source links in `renderCoverage()`, `showVerdict()`, `renderAlerts()`, `renderClaimResult()`, `handleA2uiAction()` `open_url`, and `admin.js:renderRecords()` are filtered to `http:` / `https:`.
- [app.js:escapeHtml](./app.js#L525-L531) & [admin.js:escapeHtml](./admin.js#L14-L20): Escapes `&`, `<`, `>`, `"`, and `'` before HTML template interpolation; `a2ui.js` avoids `innerHTML` completely.
- [recall.html:btn-passport](./recall.html), [passport.html](./passport.html), [passport.js](./passport.js): Creates a manifest-bound Evidence Passport via `POST /api/passports`, stores only hashes and derived record evidence, and reopens it at `/p/:code` or `GET /api/passports/:code`.
- [escalation-model.mjs](./escalation-model.mjs), [escalation.js](./escalation.js): Local-only operational state machine for `detected → user_acknowledged → action_started → family_notified/report_submitted → resolved`; stores history on-device and never sends the checklist to an agency.
- [translation-status.mjs](./translation-status.mjs): Resolves `official`, `human_reviewed`, `machine_translated`, `fallback`, and `not_available` labels/notices from a record's optional `translation_metadata`; missing non-English metadata defaults to `not_available`.
- [sources/index.html](./sources/index.html), [sources/sources.js](./sources/sources.js): Public source-health observatory reading `GET /api/sources`; shows manifest, freshness, SLA, parser version, record count, errors, and coverage limitations without hiding stale or unconfigured sources.

## Global Side Effects
- [sw.js:install](./sw.js#L35-L65): Populates and prunes browser Cache Storage (`recallradar-asean-v44`), claims clients immediately, and intercepts same-origin `GET` requests across `/`, `/recall.html`, `/monitor/`, `/heat/`, `/sources`, `/p/:code`, and `/admin.html`.
- [app.js:CABINET_KEY](./app.js#L478-L485): Persists user preferences, cabinet watchlist, cached recall registry, household profiles, alert inbox, auto-alert toggle, and impact stats in `localStorage` (`recallradar_*` keys); `admin.js` stores admin token in `sessionStorage` and admin theme in `localStorage`.
- [escalation.js](./escalation.js): Persists local escalation state and history under `recallradar_escalation_v1`; no server sync.
- [app.js:initialPrefs](./app.js#L2384-L2440): On startup, registers `/sw.js`, fires `/api/meta`, `/api/recalls`, and `/api/a2ui/chat` (`"help"`), schedules a 10-minute `setInterval(runAutomaticAlertCycle, 600000)`, and optionally triggers `Notification.requestPermission()` / `SpeechRecognition` / `speechSynthesis`.

## System Verification
- Run: `cargo test`, `node --test frontend/tests/heat.test.mjs frontend/tests/escalation.test.mjs frontend/tests/translation-status.test.mjs frontend/tests/heat-official-links.test.mjs`, `python3 scripts/test_audit_bundle_flow.py`, `./benchmarks/run.sh`
- Replay scope: [docs/REPLAY.md](../docs/REPLAY.md)

### Heat official alert links
- [heat/official-alerts.json](./heat/official-alerts.json): country-specific official agency routes for Malaysia, Singapore, Thailand, the Philippines, Indonesia, Myanmar, and the ASEAN Specialised Meteorological Centre. The Heat page renders these in the “Check the official alert” panel; the screening calculation remains unchanged.
- `node --test frontend/tests/heat-official-links.test.mjs` validates coverage, HTTPS URLs, required agency/label fields, and uniqueness.
