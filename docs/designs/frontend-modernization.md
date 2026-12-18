# Technical Design Specification: Zero-Build Frontend Modernization (`AI4SDGs`)

- **Author:** `DevHuang1`
- **Status:** Approved Draft Under Review (`egm-review`)
- **Concept Brief:** `concepts_brief.md` (design note, not in this repository)
- **Audit Baseline:** `frontend_audit_report.md` (design note, not in this repository), [frontend/README.md](../../frontend/README.md), [frontend/monitor/README.md](../../frontend/monitor/README.md)

> **Scope note (December 2026):** the shipped web interface is English, Malay
> and Mandarin, and the country selector covers Singapore, Malaysia and the
> Philippines. Sections below that specify five-language parity (`en`, `fil`,
> `my`, `ms`, `th`) are a target design, not current behaviour; Mandarin (`zh`)
> shipped after this document was written.

---

## 1. Overview & Goals

### Problem Statement
The `AI4SDGs` web frontend (`frontend/`) runs as a zero-build static suite served by Axum (`ServeDir::new("frontend")` in [src/main.rs](../../src/main.rs)) with offline Service Worker support ([sw.js](../../frontend/sw.js)). While functionally rich, six structural defects degrade security, assistive-technology correctness, multilingual legibility, and offline reliability:
1. **Security & CSP exposure**: Four dynamic link/navigation sinks (`app.js:renderAlerts`, `app.js:renderClaimResult`, `app.js:handleA2uiAction` `open_url`, and `admin.js:renderRecords`) bypass `safeExternalUrl()`, `escapeHtml()` omits `'`, `fileToBase64Jpeg()` can upload unvalidated raw image blobs on error, and six inline `<script>`/`<style>` blocks plus two `onclick` handlers and inline `style=` prevent enforcing a strict `'self'` Content Security Policy.
2. **Broken accessibility semantics & top-layer overlay collisions**: `.bottom-nav` misuses `role="tablist"`/`role="tab"` and is placed after screens in DOM order; `#alerts-panel` uses a custom `<aside>` + backdrop lacking `inert` and focus management; converting it to `<dialog>` exposes a top-layer collision where `#toast` / `#admin-toast` render behind `::backdrop`; live regions toggle `display: none` or collide with `.focus()`; Monitor's `#mm-method-pop` drops focus on internal close and lacks table `scope` attributes.
3. **Theme & stylesheet cascade fragmentation**: Unconditional `dataset.theme = prefs.dark ? "dark" : "light"` masks OS `prefers-color-scheme: dark` for first-time users; dark rules target `body.dark-mode` in `styles.css`, `:root[data-theme="dark"]` with duplicate `--status-*` hex tokens in `status.css`, and a separate `recallradar_admin_dark` key in `admin.js`; trailing overrides in `styles.css` (`L1760-1901`) and `suite.css` fight earlier rules without CSS `@layer`.
4. **Monolithic coupling, version drift & offline storage risks**: `app.js` bundles 2,353 lines with incomplete `my`/`ms`/`th` translations and missing English fallback in `applyTranslations()`, duplicates helpers across `admin.js` and `monitor.js`, writes `/api/recalls` synchronously into `localStorage`, blocks up to 10s on `#startup-loading` even when cached records exist, fires `2N` serial `/api/match` calls in `checkCabinetAll()`, and relies on mismatched `?v=web-11` query strings alongside error-swallowing `sw.js` `install` logic.
5. **Multilingual typography, form hygiene & Monitor transitions**: Fixed `46px` input heights and `100vh` rules clip Burmese/Thai diacritics at `125%` scale and collide with mobile browser chrome; `.bnav.active` relies on `box-shadow` (invisible in Forced Colors Mode); `.analysis h2` assigns `view-transition-name: panel-hero` to multiple simultaneous headings in `#malaysia`, cancelling Monitor View Transitions.
6. **Zero automated frontend test coverage**: `cargo test` verifies Rust logic only; HTML semantics, CSP compliance, `CORE_ASSETS` parity, 5-language key completeness, and pure client helpers have no automated gate.

### Target Users & Context
- **ASEAN Citizens (`index.html`, `recall.html`, `status/*`)**: Multilingual users (`en`, `fil`, `my`, `ms`, `th`) often on mid/low-tier Android devices, variable mobile bandwidth, offline environments, screen readers, or enlarged text (`125%`).
- **Public Health & Market Analysts (`/monitor/`)**: Reviewing observed Malaysian flood-market prices and modeled RTFP estimates.
- **Registry Operators (`admin.html`)**: Reviewing citizen record reports and managing delistings via live `/api/admin/*` routes.

### Design Goals
1. **Modular Zero-Build Architecture**: Extract shared pure utilities into `/js/shared/*`, decompose `app.js` into a coarse, acyclic ES module graph (`boot`, `i18n`, `views/*`, `api/*`) with precached per-locale dictionaries, and standardize all stylesheets (`tokens.css`, `styles.css`, `admin.css`, `status/status.css`, `suite.css`) onto an explicit CSS `@layer` stack.
2. **Strict CSP & Complete XSS Mitigation**: Route all external URLs through `safeExternalUrl()`, escape `'`, harden upload limits before encoding, and remove all inline `<script>`, `<style>`, `on*=` handlers, and `style=` attributes in favor of precached external scripts and CSS classes.
3. **Standards-Compliant Semantics, Top-Layer Overlays & Theme Unification**: Fix landmark/navigation semantics, focus flow, live-region mounting, top-layer toast presentation, Monitor View Transitions and table semantics, tri-state `:root` theme + `color-scheme` system inheritance (`recallradar_prefs_v1` / legacy compatibility), and ASEAN script responsive sizing.
4. **Offline Resilience & Request Discipline**: Eliminate `?v=web-11` drift via canonical URLs and monotonic `CACHE_NAME` updates, verify non-API shell precache success during SW `install`, keep `admin.*` network-only out of citizen precache (or reconcile in Section 2), eliminate duplicate `2N` polling and `localStorage` quota bottlenecks, and unblock cached startup immediately.
5. **Deterministic Zero-Build Verification**: Deliver automated `cargo test` HTTP/static/CSP/manifest tests, `node --test` pure-ESM unit tests, and repeatable headless browser checks.

### Non-Goals
- **No Chrome extension** (explicitly excluded by the user).
- **No Node bundler, transpiler, CSS preprocessor, or third-party runtime framework**.
- **No breaking changes to Rust `/api/*` endpoints, JSON schemas, or `x-admin-token` auth semantics**.
- **No dark-mode redesign of Monitor (`index.html` / `/monitor/`, `suite.css`)**: Monitor retains its warm paper (`--paper: #faf8f2`) light-only editorial palette.
- **No un-guarded dependency on experimental APIs** (`focusgroup`, unpolyfilled `closedby="any"`, `light-dark()` without fallbacks).

### Preserved System Invariants
- Axum `ServeDir::new("frontend")` static serving and `browser_error_page` fallback routing for 404 / 5xx HTML navigations.
- All existing `localStorage` / `sessionStorage` data compatibility for returning citizen users (`recallradar_home_cabinet_v1`, `recallradar_cached_recalls_v1`, `recallradar_prefs_v1`, `recallradar_profiles_v1`, `recallradar_active_profile_v1`, `recallradar_alerts_v1`, `recallradar_auto_alerts_v1`, `recallradar_impact_v1`, `recallradar_admin_token`).
- `sw.js` `X-RecallRadar-Cache: 1` header stamping on cached `/api/meta` and unfiltered `/api/recalls` responses, and `/api/admin/*` non-caching.

---

## 2. Technical Plan & Architecture Choices

### 2.1 Zero-Build ES Module DAG & Inline Elimination (`/js/`)

To decompose the 2,353-line `app.js` monolith and eliminate every inline script without introducing a build step or circular imports, modules follow a strict **directed acyclic graph (DAG)** served from root-absolute paths without `?v=web-11` query strings:

```
recall.html ──▶ /js/boot.js (sync pre-paint classic script)
            ──▶ /js/recall.js ──▶ /js/app/state.js (pub-sub + navigation bus)
                               ──▶ /js/views/{scanner,helper,rumor,cabinet,sources,alerts}.js
                               ──▶ /js/api/recall-api.js + /js/matcher-offline.js + /a2ui.js
                               ──▶ /js/i18n/index.js ──▶ /js/i18n/{en,fil,my,ms,th}.js
                               ──▶ /js/shared/{dom,storage,theme,feedback,speech,media}.js
admin.html  ──▶ /js/boot.js
            ──▶ /admin.js ────────▶ /js/shared/{dom,storage,theme,feedback}.js
index.html  ──▶ /js/chooser.js
monitor/    ──▶ /monitor/monitor.js ──▶ /js/shared/{dom,feedback}.js
status/*    ──▶ /js/boot.js + /status/status.js
```

Key architectural rules:
- **Zero circular dependencies**: View modules under `/js/views/*` never import each other. Cross-screen triggers (`alerts` -> `scanner`, `registry` -> `scanner`, `verdict` -> `helper`, `a2ui` `open_tab` / `run_match`) dispatch events or invoke registered handlers through `/js/app/state.js`.
- **Pre-paint `/js/boot.js` (classic render-blocking script)**: Replaces inline `<head>` scripts in `recall.html` and `status/*.html`, and adds pre-paint dark/text-size initialization to `admin.html`. Detects RecallRadar shell pages via `document.documentElement.dataset.app === "recall"` to arm `dataset.startup = "loading"` with the 10-second timeout fallback and global `error`/`unhandledrejection` diagnostic banner hook—requiring zero inline `<script>`.
- **Dedicated tiny entry scripts**: `/js/chooser.js` replaces the inline script in `index.html`; `/status/status.js` binds `[data-action="reload"]` click listeners in `status/*.html` so all inline `on*=` attributes are removed.
- **Bounded cold-boot network depth**: `recall.html` includes `<link rel="modulepreload">` for `/js/recall.js`, `/js/app/state.js`, `/js/shared/dom.js`, and `/js/i18n/index.js`. On startup, `recall.js` awaits the active locale dictionary before calling `applyTranslations()` and unhides `.shell` immediately when local/cached registry data (`localStorage` or SW Cache Storage) is available rather than blocking behind a 10-second splash on slow networks. `sendA2uiChat("help")` is deferred until the user opens `#tab-helper` (or switches `#lang-select` after Helper has opened).

### 2.2 Security, URL Sanitization & Upload Hardening (`/js/shared/dom.js`, `/js/shared/media.js`)

- **`safeExternalUrl(value)`**: Allow strictly `http:` and `https:` protocols; return `""` for all invalid, relative, `javascript:`, or `data:` URLs. Used identically across:
  1. `alerts.js` (`renderAlerts` — sanitizing pre-existing items stored in `recallradar_alerts_v1`)
  2. `rumor.js` (`renderClaimResult`)
  3. `helper.js` (`handleA2uiAction` `case "open_url"`, guarding `window.open`)
  4. `sources.js` (`renderCoverage`, `loadRegistry`) and `scanner.js` (`showVerdict`)
  5. `admin.js` (`renderRecords`) and `monitor/monitor.js` (`meta.catalog` link)
- **`escapeHtml(value)`**: Extend shared helper to escape `&`, `<`, `>`, `"`, and `'` (`&#39;`), while migrating dynamic list builders (`profiles`, `alerts`, `cabinet`, `registry`, `admin-records`) cleanly toward `createEl(...)` / `textContent` DOM nodes (matching `a2ui.js`) paired with event delegation.
- **`fileToBase64Jpeg(file, maxEdge)`**: Reject non-`image/*` MIME types cleanly, check `canvas.getContext("2d")` for `null`, and enforce an 8 MB encoded payload bound on fallback reads before hitting Axum's 12 MB `DefaultBodyLimit`.

### 2.3 Unified CSS `@layer` Stack & `:root` Theme System (`/styles/`)

All stylesheets declare an identical deterministic layer order (`@layer reset, tokens, base, layout, components, views, overrides, utilities;`) loaded via parallel `<link rel="stylesheet">` tags (zero `@import` stalls):
- **`/styles/tokens.css`** (shared by `recall.html`, `admin.html`, `status/*`):
  - Sets `:root { color-scheme: light dark; }` plus matching semantic tokens for light default and dark overrides via **both** `:root[data-theme="dark"]` (preserving `color-scheme: dark`) and `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ... } }`.
  - Unifies `status/status.css` onto `--bg`, `--text`, `--muted`, `--accent`, `--accent-ink`, and `--secondary` (retiring duplicate `--status-*` hex tokens), removes `body.dark-mode`, and migrates legacy `recallradar_prefs_v1.dark` (`boolean | undefined`) + `recallradar_admin_dark` (`"true"` | `"false"` | null) into tri-state `"system" | "light" | "dark"`. Omitting `data-theme` when `"system"` lets OS dark mode apply automatically from first paint.
  - Moves away from global `* { animation-duration: 0.01ms !important }` (`styles.css#L102-107`) in favor of targeted reduced-motion rules so interactive progress cues behave predictably without breaking transition completion events.
- **`/styles/base.css`**: Shared reset, focus-visible ring, `.topbar`, `.btn-green`, `.btn-outline`, top-layer `.toast[popover]`, `.working-status`, `.visually-hidden`, and `[hidden]` utility extracted from `styles.css`. Allows `admin.html` to drop its dependency on the full citizen `styles.css`.
- **`/styles.css` & `/admin.css`**: Consolidates the duplicated Duolingo vs. trailing override pass (`styles.css:1760-1901`) cleanly inside `@layer components, views`. Replaces fixed `height: 46px` and `100vh` with `min-height: max(46px, 2.875rem)`, `100dvh` (`100vh` fallback), `env(safe-area-inset-bottom)` nav clearance, `border-top` indicators on `.bnav.active` (visible under `@media (forced-colors: active)`), `>= 44x44px` hit areas (using expanded touch targets / gap adaptation so `320px–390px` headers do not overflow), and `content-visibility: auto; contain-intrinsic-block-size: auto 96px;` on `.item-row` and `.admin-record`. Inline styles (`recall.html:13` `.apps-back`, `app.js:1544` cabinet actions) move into stylesheet classes.
- **`/suite.css` (`index.html`, `/monitor/`)**: Retains its isolated light-only warm paper tokens (`color-scheme: light`), fixes the duplicate `view-transition-name: panel-hero` error on `.analysis h2`, and adds `@media (prefers-reduced-motion: reduce)` guards on `::view-transition-*`.

### 2.4 Semantic HTML, Top-Layer Overlays, Live Regions & Monitor Fixes

- **Landmarks & navigation**: Keep outer `<div class="shell">` container (preserving `.startup` sibling gating), place `<nav class="bottom-nav" aria-label="Main navigation">` **before** `<main id="main-content">` in DOM order (fixing desktop tab order naturally without CSS `order` hacks), replace `role="tablist"` / `role="tab"` / `aria-controls` / `aria-selected` on `.bnav` buttons with `aria-current="page"`, and wrap `#registry-list` and `#admin-records` search/filter toolbars in `<search>`.
- **Top-layer `#alerts-panel` `<dialog>` & toast stacking**: Convert `#alerts-panel` + `#alerts-backdrop` to `<dialog id="alerts-panel" class="alerts-dialog">` opened via `.showModal()` with an inner padded `.alerts-sheet` wrapper (keeping `<dialog>` `padding: 0; margin: 0 0 0 auto;` flush right so clicking backdrop outside `.alerts-sheet` hits `e.target === dialog` for reliable fallback dismissal alongside `closedby="any"`). Promote `#toast` and `#admin-toast` to `popover="manual"` (calling `.showPopover()` safely with fallback) so notifications stack in the Top Layer *above* open modals (`#record-report-dialog`, `#profile-dialog`, `#alerts-panel`), and add `overscroll-behavior: contain` + `html:has(dialog:modal[open]) { overflow: hidden; }`. Passing `close("navigate")` when clicking `Check product` routes focus cleanly to `#verdict-title` instead of returning to `#alerts-toggle`.
- **Live regions, headings, voice & OCR focus**: Keep `#toast` / `#admin-toast` mounted without `display: none` toggling (or pair `#toast` visual display with a persistent `#sr-announcer` live region); remove `aria-live="polite"` from `.focus()`ed `#claim-result`; align `guideAttention()` with actual moved focus after OCR; include unread count in `#alerts-toggle`'s accessible name and `aria-pressed` on `#theme-toggle`; convert `#btn-voice-in` hold-to-talk (`pointerleave` bug) to tap-to-toggle with `aria-pressed`; fix `<small>` nesting outside `<label>` with explicit `for=` bindings on `#match-form`.
- **5-language parity & offline matching**: Move dictionaries to `/js/i18n/{en,fil,my,ms,th}.js` with complete key parity across all 5 languages (adding missing `my`, `ms`, `th` strings and localized runtime verdict/toast/error copy), guarantee `UI_STRINGS.en` fallback in `t()`, tag English-fallback summaries with `lang="en"` and matching TTS locale, deduplicate `checkCabinetAll()` -> `checkWatchlistAlerts()` into a single `POST /api/match` pass per cabinet item, add 150ms debounce + `AbortController` to `#filter-q`, and add `AbortSignal.timeout` to `adminFetch()`.
- **Monitor fixes (`/monitor/`)**: Remove `.analysis h2 { view-transition-name: panel-hero; }`, guard `startViewTransition` overlap (`activeTransition?.skipTransition()`), keep focus on `<select id="country">` when switching countries, unwrap `<label for="ask">` from `<h2>`, change `aria-label="Quick judge demo presets"` to `"Example country views"`, add `scope="col"` / `<th scope="row">` to all Monitor tables, and convert `#mm-method-pop` focus return on close (via `beforetoggle`/`toggle` focus capture or `<dialog>`).

### 2.5 Service Worker & Storage Contract (`/sw.js`)

- Bump `CACHE_NAME` (`recallradar-asean-v19+`), eliminate `?v=web-11` query strings from HTML/JS/CSS references, set `{ updateViaCache: "none" }` on every `/sw.js` call (`index.html`, `/js/recall.js`, `monitor/monitor.js`), list every static module, locale dictionary, stylesheet, and `/status/status.js` in `CORE_ASSETS`, fail SW `install` if any static shell asset fails to fetch (preserving prior working cache rather than silently deleting caches on broken deploy), keep `/api/meta` and unfiltered `/api/recalls` caching + `X-RecallRadar-Cache: 1` header intact, use Cache Storage (`/api/recalls`) cleanly when `localStorage["recallradar_cached_recalls_v1"]` hits quota, and use cache-first / stale-while-revalidate for immutable `/monitor/*.json` country snapshots.

---

### 2.6 Resolved Policy Choices

Following author direction to apply the highest-reliability option across the three open policies:
- **A. Inactive Screen Visibility — Plain boolean `hidden`**: Inactive `.screen` views (`#tab-helper`..`#tab-sources`), `#verdict-view`/`#scanner-home` alternation, and `.startup`/`.shell` alternation use standard boolean `hidden` (`[hidden] { display: none !important; }`). Every browser cleanly removes inactive `<h1>`s and off-screen widgets from the accessibility tree without Chromium-only `beforematch` drift.
- **B. Citizen Form Errors — `novalidate` + 5-Language Inline Errors**: Citizen forms (`#match-form`, `#claim-form`, `#chat-form`, `#record-report-form`) and `#admin-login-form` use `novalidate` paired with persistent inline `<p class="form-error" role="alert">` feedback and `aria-invalid="true"` + `aria-describedby` + `form.reset()` on dialog reopen. Validation messages always match the user's selected `#lang-select` language and handle disjunctive (`any-of-N`) search inputs cleanly.
- **C. Ops Precache & Rust Security Headers — Citizen-only `sw.js` `CORE_ASSETS` + `src/main.rs` HTML Security Middleware**: Citizen devices do not precache `/admin.html`, `/admin.css`, or `/admin.js` (keeping `/api/admin/*` bypassed, while ops pages still benefit from cached `/js/boot.js`, `/js/shared/*`, `/styles/tokens.css`, `/styles/base.css` via `networkFirst()`). Non-`/api/` static responses from Axum receive `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Content-Security-Policy` on HTML pages without modifying any `/api/*` endpoint contract.

---

## 3. Alternatives Considered

| Decision | Chosen Approach | Alternative(s) Rejected | Rationale & Failure-Mode Avoided |
| :--- | :--- | :--- | :--- |
| **JS Modularity** | Coarse zero-build ES module DAG (`/js/shared/*`, `/js/i18n/*`, `/js/api/*`, `/js/app/state.js`, `/js/views/*`, `/js/recall.js`) with `<link rel="modulepreload">` | Keep 2,353-line monolithic `/app.js`, or split into 25+ micro-files | Monolith mixes 9 concerns and couples `admin.js`/`monitor.js` by copy-paste; micro-files inflate HTTP/1.1 cold-boot latency. Coarse DAG (~16 JS files total, 5 precached locale modules) keeps unit testing clean (`node --test`) and boot bounded. |
| **CSS Architecture** | Extract `/styles/tokens.css` & `/styles/base.css`; apply `@layer reset, tokens, base, layout, components, views, overrides, utilities;` uniformly across **all** stylesheets | Add `@layer` only to `styles.css`, or patch trailing overrides in place | Layering only `styles.css` causes unlayered `admin.css`/`status.css` to override layered tokens/utilities. Uniform `@layer` across all sheets resolves the Duolingo-vs-trailing conflict (`L1760-1901`) cleanly and frees `admin.html` from downloading citizen CSS. |
| **Navigation Semantics** | `<nav aria-label="Main navigation">` moved above `<main>` in DOM order + `<button aria-current="page">` | Retain `role="tablist"` + add `role="tabpanel"` + Chromium-only `focusgroup` | `.bottom-nav` navigates between independent app views and cross-tab links (`#freshness-badge`, `#btn-already-used`), not compact tab panes. `focusgroup` fails in Safari/Firefox; DOM reordering fixes desktop tab order without CSS `order` hacks. |
| **Screen Visibility** | Standard boolean `hidden` (`#startup` toggling + single visible `.screen`) | `hidden="until-found"` + `beforematch` | `beforematch` only works in Chromium and collides with `[hidden] { display: none !important }` if mis-scoped; standard `hidden` guarantees 1 visible `<h1>` across all WebViews. |
| **Dialog & Toast Top Layer** | `<dialog id="alerts-panel" class="alerts-dialog">` with inner `.alerts-sheet` + `#toast`/`#admin-toast` `popover="manual"` + `beforetoggle`/`toggle` focus capture on `#mm-method-pop` | Keep `<aside>` + `#alerts-backdrop` or leave `#toast` inside `.shell` | Native `.showModal()` provides Top Layer + background `inert`; inner wrapper preserves `e.target === dialog` fallback alongside `closedby="any"`; `popover="manual"` lifts `#toast` above modal `::backdrop` so dialog errors stay visible. |
| **Offline Storage & Polling** | Primary offline lookup from SW Cache Storage (`/api/recalls`) with bounded `try/catch` `localStorage` mirror; single-pass `checkCabinetAll()`; lazy `sendA2uiChat("help")` | Eager boot chat fetch, `2N` `checkCabinetAll()` -> `checkWatchlistAlerts()`, uncaught `localStorage` | Prevents startup stall when `localStorage` ~5 MB quota fills, removes redundant serial `/api/match` rounds on mobile radios, and eliminates wasted cold-boot LLM calls. |

---

## 4. Detailed Implementation & Verification Plan

### 4.1 Complete File-by-File Specification

#### Stylesheets (`/styles/*`, `/styles.css`, `/admin.css`, `/status/status.css`, `/suite.css`)
- **Layer contract header** at top of every stylesheet:
  `@layer reset, tokens, base, layout, components, views, overrides, utilities;`
- **New `frontend/styles/tokens.css`** (`@layer tokens`):
  - Sets `:root { color-scheme: light dark; ... }` with exact existing light palette (`--bg: #f7f6f1`, `--surface: #ffffff`, `--surface-sub: #f7f7f7`, `--border: #d9ddd2`, `--text: #242a25`, `--muted: #546157`, `--accent: #2e6047`, `--accent-ink: #ffffff`, `--secondary: #704d64`, `--secondary-soft: #f3eaf0`, `--danger-text: #a22d3c`, `--warning-text: #754e08`, `--success-text: #2b5f43`, `--cardinal: #ff4b4b`, `--cardinal-soft: #ffdfe0`, `--bee: #ffc800`, `--bee-soft: #fff5cc`, `--owl: #58cc02`, `--owl-soft: #d7ffb8`, `--ease: cubic-bezier(0.22, 1, 0.36, 1)`).
  - Applies dark overrides (`color-scheme: dark`, `--bg: #131f24`, `--surface: #1b2b34`, `--surface-sub: #20333e`, `--border: #37464f`, `--text: #f7f9fa`, `--muted: #afafaf`, `--accent: #acd6b5`, `--accent-ink: #122b1c`, `--secondary: #e2b8d2`, `--secondary-soft: #382d38`, `--danger-text: #ffadb7`, `--warning-text: #f4cf89`, `--success-text: #acd6b5`, `--cardinal-soft: #2b1a1d`, `--bee-soft: #292214`, `--owl-soft: #1b3312`) identically inside **both** `:root[data-theme="dark"]` and `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ... } }`. Explicit `:root[data-theme="light"]` sets `color-scheme: light`.
  - Sets `html { font-size: 100%; }` and `html.large-text { font-size: 125%; }`.
  - Removes global `* { animation-duration: 0.01ms !important }` in favor of scoped motion reductions inside `@media (prefers-reduced-motion: reduce)` (disabling `.screen` enter animations, `.eq-bars`, `.startup-progress`, and `::view-transition-*` while keeping layout/focus transitions functional).
- **New `frontend/styles/base.css`** (`@layer reset, base, components, utilities`):
  - `* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }` (`reset`).
  - `body`, `:focus-visible`, `.visually-hidden`, `.topbar`, `.brand-block`, `.brand`, `.top-controls`, `.icon-pill`, `.btn-green`, `.btn-outline`, `.muted-note`, `.working-status`, `.form-error`, and `[hidden] { display: none !important; }` (`utilities`).
  - **Top-layer Toast (`popover="manual"`)**: `.toast[popover]` resets UA popover border/inset defaults, pins cleanly near top center (`position: fixed; inset: auto; top: 16px; left: 50%; transform: translateX(-50%); width: min(540px, calc(100vw - 32px)); margin: 0;`), and styles empty/non-popover fallback cleanly (`display` only controlled safely without killing persistent `#sr-announcer`).
  - **Scroll Lock & Dialog Safety**: `dialog:modal, dialog::backdrop { overscroll-behavior: contain; }`, `html:has(dialog:modal[open]) { overflow: hidden; scrollbar-gutter: stable; }`.
- **Update `frontend/styles.css`** (`@layer layout, components, views, overrides`):
  - Consolidate Duolingo vs. clean border styling (lines `1–1759` merged cleanly with lines `1760–1901`) eliminating redundant conflicting border/background declarations.
  - `.shell`: `min-height: 100vh; min-height: 100dvh; padding-bottom: calc(84px + env(safe-area-inset-bottom));`.
  - Move `.apps-back` rule here (`recall.html:13` inline `<style>` deleted) and `.cab-item-actions` (`display: flex; align-items: center; gap: 8px;`, replacing inline `style=` from `app.js:1544`).
  - `.bottom-nav`: DOM order already precedes `<main>`, so desktop `@media (min-width: 760px)` drops CSS `order: 0/1/2` hacks. Mobile nav uses `min-height: 66px; height: auto; padding-bottom: env(safe-area-inset-bottom);` and `.bnav.active` uses `border-top: 3px solid var(--accent);` on mobile / `border-bottom: 3px solid var(--accent);` on desktop (`@media (forced-colors: active) { border-color: Highlight; color: HighlightText / LinkText; }`).
  - Header controls (`.lang-select`, `.icon-pill`, `.sample-chip`, `.back-link`): use `min-height: 44px; min-width: 44px;` cleanly or compact `padding: 0 10px` + `position: relative` / flex-wrap cleanly at `<= 390px` (wrapping header actions smoothly cleanly on `320px` instead of overflowing horizontally).
  - Form inputs (`.type-card input`, `.filter-bar input`, `.filter-bar select`, `.chat-bar input`, `.profile-add input`, `.profile-add select`): `min-height: max(46px, 2.875rem); height: auto;` so `125%` `html.large-text` never clips Burmese/Thai vowel stacks. Add explicit error styling `.field-invalid, [aria-invalid="true"] { border-color: var(--danger-text); }`.
  - Long-list containment: `.item-row { content-visibility: auto; contain-intrinsic-block-size: auto 96px; }`.
  - Alerts `<dialog>`: `dialog.alerts-dialog { border: 0; padding: 0; margin: 0 0 0 auto; max-width: none; max-height: none; width: min(440px, 100vw); height: 100vh; height: 100dvh; background: transparent; color: var(--text); }` + `dialog.alerts-dialog[open] { display: flex; }` + `.alerts-sheet { width: 100%; height: 100%; overflow-y: auto; background: var(--surface); border-left: 1px solid var(--border); padding: 18px 18px calc(18px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 12px; }` — ensuring clicks on `::backdrop` hit `e.target === dialog`! `.app-dialog` uses `max-height: calc(100dvh - 40px); padding: 0;` or inner wrapper cleanly with `closedby="any"` + fallback.
- **Update `frontend/admin.css`** (`@layer layout, views, overrides`):
  - Loads cleanly on top of `/styles/tokens.css` & `/styles/base.css` (without citizen `styles.css`). Uses `min-height: 100dvh`, `content-visibility: auto; contain-intrinsic-block-size: auto 130px;` on `.admin-record`, `min-height: 44px` on `.admin-record-actions` links/buttons, and removes hardcoded overrides of citizen `.toast`.
- **Update `frontend/status/status.css`** (`@layer views, overrides`):
  - Consumes `--bg`, `--text`, `--muted`, `--accent`, `--accent-ink`, `--secondary`, `--border` directly from `/styles/tokens.css` (eliminating duplicate `--status-*` hex tokens), updates `.startup` rules so `.shell`, `dialog`, `.toast` behave cleanly while `data-startup` is active, and keeps `:root:not([data-theme="light"])` `@media (prefers-color-scheme: dark)` parity.
- **Update `frontend/suite.css`** (`@layer reset, base, components, views`):
  - Preserves light-only `--paper: #faf8f2` editorial palette (`color-scheme: light`), deletes `.analysis h2 { view-transition-name: panel-hero; }`, adds `.visually-hidden` (for CSP-safe clipboard textarea fallback), adds `"Noto Sans Myanmar", "Noto Sans Thai"` to `font` stack for clean fallback glyphs, adds `@media (prefers-reduced-motion: reduce) { ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; } }`, and cleans up duplicate `@media (max-width: 46rem)` blocks.

#### HTML Entry Points
- **`frontend/index.html`**: Keep light paper chooser layout, remove inline `<script>`, add `<script type="module" src="/js/chooser.js"></script>`.
- **`frontend/recall.html`**:
  - `<html lang="en" data-app="recall">`, `<meta name="color-scheme" content="light dark">`.
  - Remove `?v=web-11`, `<style>.apps-back...`, and inline `<script>`.
  - Stylesheets: `/styles/tokens.css`, `/styles/base.css`, `/styles.css`, `/status/status.css`.
  - Modulepreloads: `/js/recall.js`, `/js/app/state.js`, `/js/shared/dom.js`, `/js/i18n/index.js`.
  - Sync head script: `<script src="/js/boot.js"></script>`.
  - Startup block `.startup`: change `#startup-loading` and `#startup-failure` `<h1>` to `<p class="status-heading">` (`data-i18n` supported when i18n ready). Add `.startup-detail` subtle text if script load error occurs.
  - `.shell`:
    - Add `<span id="sr-announcer" class="visually-hidden" role="status" aria-live="polite" aria-atomic="true"></span>` permanently mounted in DOM (never `display: none`).
    - `#toast` gets `popover="manual" role="status"` (no `.hidden`).
    - `#theme-toggle` gets `aria-pressed="false"`, `#alerts-toggle` drops static `aria-label="Recall alerts"` so inner localized label + `#alerts-count` are read natively (paired with localized dynamic `aria-label` when unread count changes cleanly).
    - Move `<nav class="bottom-nav" aria-label="Main navigation">` (plain `<button type="button" class="bnav" data-tab="..." aria-current="page|false">`) BEFORE `<main id="main-content">`.
    - Inside `<main id="main-content">`: `<section id="tab-scanner" class="screen">` (visible) and `#tab-helper`, `#tab-rumor`, `#tab-cabinet`, `#tab-sources` with boolean `hidden`. `#verdict-view` starts `hidden`, toggling mutually with `#scanner-home` (`hidden`).
    - Forms: `novalidate` on `#match-form`, `#chat-form`, `#claim-form`, `#record-report-form`; explicit `<label for="...">` + `<small id="input-*-missing">` sibling *outside* `<label>`; `autocorrect="off" autocapitalize="none" spellcheck="false"` on `#input-reg` and `#input-batch`; localized `<p id="*-error" class="form-error" role="alert" hidden>` inside each form; `<search class="filter-bar">` with `<label for="filter-q" class="visually-hidden">` in `#tab-cabinet`.
    - `#claim-result`: remove `aria-live="polite"`; keep focused heading inside `#claim-result` (`#claim-result-heading tabindex="-1"`).
    - `#btn-voice-in`: add `aria-pressed="false"`.
    - Overlays outside `<main>`: remove `#alerts-backdrop`; convert `#alerts-panel` to `<dialog id="alerts-panel" class="alerts-dialog" closedby="any" aria-labelledby="alerts-panel-title"><div class="alerts-sheet">...</div></dialog>`; update `#profile-dialog` (`aria-labelledby="profiles-dialog-title"`, `closedby="any"`, explicit `<label for="profile-name" class="visually-hidden">`, `#profile-error`); update `#record-report-dialog` (`aria-labelledby="report-dialog-title"`, `closedby="any"`, `#report-form-error`, `minlength="4"` preserved defensively alongside JS trimmed check).
  - Script: `<script type="module" src="/js/recall.js"></script>`.
- **`frontend/admin.html`**:
  - `<html lang="en" data-app="admin">`, `<meta name="color-scheme" content="light dark">`.
  - Load `/styles/tokens.css`, `/styles/base.css`, `/admin.css` (removing `/styles.css?v=web-11` and `?v=web-11`), `<script src="/js/boot.js"></script>`.
  - `#admin-theme` with `aria-pressed="false"`, `#admin-login-form` with `novalidate` + `#admin-token` `autocorrect="off" autocapitalize="none" spellcheck="false"`, `<search class="admin-toolbar">` with `<label for="admin-search" class="visually-hidden">` and `<label for="admin-filter" class="visually-hidden">`, `#admin-sr-announcer`, and `<div id="admin-toast" class="toast" popover="manual" role="status"></div>`.
- **`frontend/monitor/index.html`**:
  - Change `aria-label="Quick judge demo presets"` -> `"Example country views"`; move `<label for="ask">` outside `<h2>`; add `scope="col"` on `<thead>` cells across `#summary`, `#averages`, `#days`, `#mm-table`, `#mm-months`. Keep `#mm-method-pop` (`popover="auto"`) with focus return handled cleanly in `monitor.js`.
- **`frontend/status/{offline,not-found,server-error}.html`**:
  - Remove inline `<script>` and `onclick="location.reload()"`; remove `?v=web-11`; link `/styles/tokens.css`, `/styles/base.css`, `/status/status.css`; load `/js/boot.js` in `<head>` and `/status/status.js` (`data-action="reload"` buttons).

#### JavaScript Architecture (`/js/*`, `/admin.js`, `/monitor/monitor.js`, `/a2ui.js`, `/sw.js`)
- **`/js/boot.js`**: Pre-paint theme/font script (<50 lines). Reads `recallradar_prefs_v1` (if `data-app="admin"` and `prefs.theme` / `prefs.dark` absent, checks legacy `recallradar_admin_dark`). Applies `dataset.theme = "dark"|"light"` ONLY when explicitly chosen (`dark` / `light`), leaving unset on `"system"` so OS media query takes effect immediately. Toggles `html.large-text`. When `data-app="recall"`, sets `html.dataset.startup = "loading"`, arms 10,000 ms failure fallback, and attaches a global `error`/`unhandledrejection` listener to surface module-load diagnostics in `#startup-failure` instead of failing silently.
- **`/js/chooser.js`** & **`/status/status.js`**: Registers `/sw.js` with `{ updateViaCache: "none" }` and attaches `[data-action="reload"]` click listeners.
- **`/js/shared/dom.js`**:
  - `el(id)`
  - `escapeHtml(value)` (escaping `&`, `<`, `>`, `"`, `'`)
  - `safeExternalUrl(value)` (strictly `http:` / `https:`)
  - `createEl(tag, attrs, children)` (safe node builder, ignoring unsafe handlers / URLs cleanly)
  - `relativeTime(unixSeconds, dict)` (reused cleanly by Citizen & Admin)
- **`/js/shared/storage.js`**:
  - Exports legacy key constants (`CABINET_KEY`, `CACHE_RECALLS_KEY`, `PREFS_KEY`, `PROFILES_KEY`, `ACTIVE_PROFILE_KEY`, `ALERTS_KEY`, `AUTO_ALERTS_KEY`, `STATS_KEY`, `ADMIN_TOKEN_KEY`, `ADMIN_LEGACY_DARK_KEY`).
  - `readJson(key, fallback)` / `writeJson(key, value)` / `readString(key, fallback)` / `writeString(key, value)` — ALL wrapped cleanly in `try/catch` (returning boolean success so quota/private mode never aborts startup or flows).
- **`/js/shared/theme.js`**:
  - `resolveTheme(prefs, osDark, legacyAdminDark)` -> `{ mode: "system" | "light" | "dark", isDark: boolean }` (handles all 4 legacy `recallradar_prefs_v1` states `{}` / `{dark:true}` / `{dark:false}` / `{theme:"system"}` deterministically).
  - `applyTheme(mode)`, `toggleTheme(prefs, osDark)` switching cleanly between explicit light/dark while updating `:root[data-theme]`, toggle `aria-pressed`, and label.
- **`/js/shared/feedback.js`**:
  - `showToast(toastId, msg, srId)`: uses `toast.showPopover()` cleanly when supported (`typeof toast.showPopover === "function"`), clears via `hidePopover()` / `.textContent = ""` after 3,200 ms, and updates persistent `srId` (`#sr-announcer` / `#admin-sr-announcer`) cleanly even for repeated identical messages (zero `display: none` toggling!).
  - `copyToClipboard(text)` with `navigator.clipboard` + textarea fallback styled via `.visually-hidden` (zero inline `.style.*` mutation; shared across RecallRadar and Monitor!).
- **`/js/shared/speech.js`**: `speakText(text, { lang, rate, onState })` + `stopSpeech()` (toggleable `#btn-speak`, honoring English fallback `lang: "en-US"` when displayed summary falls back to English!).
- **`/js/shared/media.js`**: `fileToBase64Jpeg(file, maxEdge)`: validates `file.type.startsWith("image/")`, checks `ctx`, enforces `< 8 * 1024 * 1024` encoded size limit cleanly.
- **`/js/i18n/{en,fil,my,ms,th}.js` + `/js/i18n/index.js`**:
  - Complete key parity across `en`, `fil`, `my`, `ms`, and `th` (all 5 locale modules precached in `sw.js` `CORE_ASSETS`).
  - Fixes every hardcoded English string noted in `concepts_brief.md` (including `nav_sources`, `coverage_*`, `report_*`, `auto_alerts_*`, `claim_needs_groq`, `claim_result`, `summary_english_fallback`, static scanner/help copy, `CLAIM_LABELS`, `profileCautionText`, validation errors, toast messages).
  - `t(key, vars)` strictly falls back to `en[key]`; `applyTranslations()` updates `[data-i18n]`, `[data-i18n-ph]`, `[data-i18n-aria]` on every language change cleanly without leaving stale strings from previous languages.
- **`/js/matcher-offline.js`**: Pure deterministic `offlineMatch(input, records, t)` function (zero DOM side effects, directly testable via `node --test`).
- **`/js/api/recall-api.js`**: Typed fetch wrappers (`/api/meta`, `/api/recalls` with `AbortController`, `/api/match`, `/api/label-fields`, `/api/a2ui/chat`, `/api/verify-claim`, `/api/record-reports`).
- **`/js/app/state.js`**: Shared state & navigation bus (`switchTab(tab, opts)`, `setInlineError(errorEl, inputEls, msg)`, `clearInlineError(...)`, registered cross-view actions). Ensures switching tabs updates `.bnav` `aria-current="page"`, toggles boolean `hidden` on `.screen`, resets `#verdict-view` / `#scanner-home` when switching to `scanner`, and places keyboard focus deterministically on destination heading (`tabindex="-1"`) or specified target (`#verdict-title`, `#input-name`, `#ocr-status`) cleanly without stealing focus on init.
- **`/js/views/{scanner,helper,rumor,cabinet,sources,alerts}.js` + `/js/recall.js`** (deprecating monolithic `/app.js`, deleted once replaced cleanly):
  - `alerts.js`: native `<dialog>.showModal()` + `"closedBy" in HTMLDialogElement.prototype` click-outside fallback + `"navigate"` close-reason when `data-alert-check` routes to `#verdict-view` (so focus lands on `#verdict-title`, not `#alerts-toggle`). Uses `safeExternalUrl(alert.source_url)`!
  - `cabinet.js`: single-pass deduplicated `checkCabinetAll()` updating alerts inline (`checkWatchlistAlerts` uses passed match results rather than repeating `N` serial POSTs); `<dialog id="profile-dialog">` backdrop fallback + `createEl` rendering + `.cab-item-actions` class.
  - `sources.js`: populates `#filter-agency` from `/api/meta` `source_coverage` cleanly while preserving initial 3 agencies when offline; `150ms` debounced + `AbortController` search on `#filter-q`; Cache Storage fallback via `/api/recalls` (`caches.match("/api/recalls")`) when `localStorage["recallradar_cached_recalls_v1"]` throws quota error; event delegation on `#registry-list`; `form.reset()` + trimmed `>= 4` validation inside `#record-report-dialog`.
  - `helper.js`: lazy initial `sendA2uiChat("help")` ONLY on first `#tab-helper` visit; `safeExternalUrl()` on `case "open_url"` (L1744 fix); tap-to-toggle `#btn-voice-in` (`aria-pressed`).
  - `scanner.js` & `rumor.js`: `novalidate` disjunctive form checks + localized inline error nodes; OCR `guideAttention()` aligned with actual focus target; `#claim-result` drops `aria-live="polite"` and moves focus cleanly to `#claim-result-heading`; `safeExternalUrl()` on `renderClaimResult()`.
  - `recall.js`: registers `/sw.js` (`{ updateViaCache: "none" }`), awaits `loadLocale(initialLang)` before initial `applyTranslations()`, immediately removes `data-startup` if `localStorage` or SW Cache Storage `/api/recalls` yields offline recalls (running live `loadMeta()` / `loadRegistry()` asynchronously with `#connection-status` update rather than blocking 10s!).
- **`/admin.js`**: Imports `/js/shared/{dom,storage,theme,feedback}.js`; adds `safeExternalUrl()` to `renderRecords()`; adds `AbortSignal.timeout(8000)` to `adminFetch()`; converts `#admin-login-form` to `novalidate` + inline error; `popover="manual"` `#admin-toast`; unifies dark toggle via `theme.js`.
- **`/monitor/monitor.js`**: Imports `safeExternalUrl` & `copyToClipboard` from `/js/shared/*`; removes `.analysis h2` `view-transition-name` dependency; guards `activeTransition?.skipTransition()` in `showCountry()` without moving focus from `<select id="country">`; renders `<th scope="row">` for first cells in `#averages`, `#days`, `#mm-table`, `#mm-months`; wires `beforetoggle`/`toggle` focus capture/restore on `#mm-method-pop` (when closing from internal close button); sanitizes `meta.catalog`; sets `{ updateViaCache: "none" }` on SW registration; fixes `#mm-speak` error safety.
- **`/sw.js`**:
  - `CACHE_NAME = "recallradar-asean-v19"`.
  - `SHELL_ASSETS`: explicit list of all citizen HTML (`"/"`, `"/index.html"`, `"/recall.html"`, `"/monitor/"`), stylesheets (`"/styles/tokens.css"`, `"/styles/base.css"`, `"/styles.css"`, `"/status/status.css"`, `"/suite.css"`), scripts (`"/js/boot.js"`, `"/js/chooser.js"`, `"/js/recall.js"`, `"/js/matcher-offline.js"`, `"/js/app/state.js"`, `"/js/api/recall-api.js"`, `"/js/shared/dom.js"`, `"/js/shared/storage.js"`, `"/js/shared/theme.js"`, `"/js/shared/feedback.js"`, `"/js/shared/speech.js"`, `"/js/shared/media.js"`, `"/js/views/scanner.js"`, `"/js/views/helper.js"`, `"/js/views/rumor.js"`, `"/js/views/cabinet.js"`, `"/js/views/sources.js"`, `"/js/views/alerts.js"`, `"/js/i18n/index.js"`, `"/js/i18n/en.js"`, `"/js/i18n/fil.js"`, `"/js/i18n/my.js"`, `"/js/i18n/ms.js"`, `"/js/i18n/th.js"`, `"/a2ui.js"`, `"/monitor/monitor.js"`, `"/status/status.js"`), status HTMLs, `manifest.json`, icons (`5` PNGs), and Monitor JSON snapshots (`7` JSON files). Notice **NO** `/admin.html`, `/admin.css`, `/admin.js`.
  - `OPTIONAL_API_ASSETS`: `["/api/recalls", "/api/meta"]`.
  - `install`: throws if any `SHELL_ASSETS` fetch returns `!ok` or rejects (aborting broken SW install so previous active cache stays intact!); catches non-fatal offline errors ONLY on `OPTIONAL_API_ASSETS`.
  - `fetch`: `/api/admin/*` bypassed; `/api/meta` + unfiltered `/api/recalls` use `networkFirst` with `X-RecallRadar-Cache: 1` preserved; `/monitor/*.json` uses `staleWhileRevalidate` (cache hit first + background refresh); all `SHELL_ASSETS` use `networkFirst` with `{ cache: "no-cache" }` (bypassing browser HTTP cache cleanly on SW checks) and `ignoreVary: true`.
- **`/src/main.rs`**:
  - Extract `fn build_app(state: AppState) -> Router`.
  - Add `security_headers` middleware for non-`/api/` responses: adds `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and for `text/html` responses adds `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; form-action 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'` + `X-Frame-Options: DENY`. Zero `/api/*` endpoints altered!
  - Add Tier 1 `#[tokio::test]` integration checks in `mod tests`.
- **Tests (`src/main.rs` + `frontend/tests/*.test.mjs`)** & **Docs (`frontend/README.md`, `frontend/monitor/README.md`)**: updated to reflect new files cleanly.

---

### 4.2 Staged Implementation Sequence

1. **Stage 1 — Stylesheets & Boot Primitives**: Write `/styles/tokens.css`, `/styles/base.css`, `/js/boot.js`, `/js/chooser.js`, `/status/status.js`, and shared utilities `/js/shared/*` + `/js/matcher-offline.js`.
2. **Stage 2 — 5-Language i18n & Domain Views**: Create `/js/i18n/*`, `/js/api/recall-api.js`, `/js/app/state.js`, `/js/views/*`, `/js/recall.js`, updating `recall.html`, `index.html`, `status/*.html`, and deleting superseded `/app.js`.
3. **Stage 3 — Admin, Monitor, CSS Refactors & Service Worker**: Refactor `/styles.css`, `/admin.css`, `/status/status.css`, `/suite.css`, `admin.html`, `admin.js`, `monitor/index.html`, `monitor/monitor.js`, and `sw.js` (`v19`).
4. **Stage 4 — Rust Security Headers, Tier 1 & Tier 2 Verification Suites, Browser Checks & Doc Sync**: Update `src/main.rs` (`build_app`, HTML `security_headers`, Rust tests), add `frontend/tests/*.test.mjs`, run `cargo test` + `node --test` + live browser checks via `browser` subagent, and sync `frontend/README.md` + `frontend/monitor/README.md`.

---

### 4.3 Deterministic Three-Tier Verification Plan

| Tier | Command / Driver | Concrete Pass/Fail Checks |
| :--- | :--- | :--- |
| **Tier 1: Rust & Static Contract Suite** | `cargo test` (spawns `build_app` on `127.0.0.1:0` with `reqwest::Client`) | 1. Existing 7 unit tests still pass.<br>2. All HTML pages (`/`, `/recall.html`, `/admin.html`, `/monitor/`, `/status/*.html`) return HTTP `200`, emit `Content-Security-Policy` & `X-Content-Type-Options: nosniff`, contain `<meta name="color-scheme">` on themeable pages, `<main>`, `<nav aria-label>`, single top-level `<h1` check cleanly scoped, `<search>`, `autocorrect="off"` on ID/token inputs, `scope="col"` on Monitor `<thead>`s, zero `?v=web-11`, and **zero** inline `<script>`, `<style>`, `\son[a-z]+\s*=`, or `style=` attributes.<br>3. Every `<script src>`, `<link href>` (CSS), and JS `import` target across citizen HTML/JS resolves `200` on server, exists on disk, AND appears verbatim in `sw.js` `SHELL_ASSETS` (`1:1` parity check, with `/admin.*` asserted absent from citizen precache).<br>4. API regression hits `/api/health`, `/api/meta`, `/api/recalls`, `/api/match`, `/api/a2ui/chat`, `/api/verify-claim`, `/api/record-reports`, `/api/monitor/query`, and `/api/admin/state` (`no-store, private`) verifying unchanged HTTP status/JSON shapes. |
| **Tier 2: Pure ESM Unit Suite** | `node --test frontend/tests/*.test.mjs` | 1. `safeExternalUrl`: accepts `https:`/`http:`, rejects `javascript:`, `data:`, `vbscript:`, relative paths, and empty strings.<br>2. `escapeHtml`: escapes `& < > " '`.<br>3. `resolveTheme`: verifies all 4 legacy `recallradar_prefs_v1` states (`{}`, `{dark:true}`, `{dark:false}`, `{theme:"system"}`) + `recallradar_admin_dark` under OS light & dark states.<br>4. `i18n` parity: asserts exact key parity across `en`, `fil`, `my`, `ms`, `th` (no empty strings, missing keys fall back to `en`).<br>5. `offlineMatch`: reg exact match (`RED`), fuzzy name (`AMBER`), non-match (`SLATE_GRAY`), quota-safe cabinet normalization.<br>6. `a2ui.js`: zero `innerHTML` usage and recursion depth cap. |
| **Tier 3: Live Browser & Accessibility Check** | Localhost Axum server + `browser` subagent | 1. Zero console errors and zero `securitypolicyviolation` events across `/`, `/recall.html`, `/admin.html`, `/monitor/`.<br>2. Alerts `<dialog>`: opens as modal, `#toast` `popover="manual"` renders visually above open dialog backdrop, Esc/backdrop closes and returns focus to `#alerts-toggle`, `Check product` closes and moves focus to `#verdict-title`.<br>3. Monitor: `showCountry()` Malaysia -> Myanmar -> Philippines executes View Transition with zero console errors, `#country` retains focus, `#mm-method-pop` close returns focus to trigger button.<br>4. Viewport & theme: dark/light preference syncs across reload, switching all 5 languages updates labels cleanly, `320px` + `125%` large text shows no clipped inputs or horizontal overflow.<br>5. Offline navigation: SW installs, offline reload serves cached `/recall.html` & `/monitor/` cleanly, language switching works offline. |
