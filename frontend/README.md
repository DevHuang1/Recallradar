# Frontend — clean-room build

This UI was rebuilt from scratch. No page, style or component from the
previous interface is reused; the only carried asset is the logo.

## Structure

| Path | Role |
|---|---|
| `recall.html` + `js/app.js` (ES module) | **App shell** — Scan (camera-first), Community, Profile. Tabs route by hash; scans save on-device. First run asks for privacy choices before any count is shared. |
| `css/app.css` | Shell layout (mobile tab bar / desktop rail), viewfinder, result and profile styles. |
| `css/tokens.css` | The single source of truth: type scale, 4px space scale, radius roles, green ramp, semantic colours, motion, layout. |
| `css/base.css` | Reset, typography defaults, focus, reduced motion. |
| `css/components.css` | Buttons, fields, search, chips, verdict seal, lists, tabs/rail, sheet, feedback, page sketches, scroll motion. All interactive states defined. |
| `js/motion.js` | Scroll motion: `[data-parallax]` drifts sketches, `[data-reveal]` enters/leaves cards. Skipped under reduced motion. |
| `js/i18n.js` + `js/i18n-{ms,th,zh,fil}.js` | Language loader: English is the source-string fallback; the active locale dictionary loads on demand (`RRi18n.register`) and re-applies on arrival. Locale files are runtime-cached by the SW, not precached. |
| `js/app-storage.mjs` | Frozen `localStorage` keys and shapes shared by the shell and lazy modules. Tested in `tests/app-modules.test.mjs`. |
| `js/app-prefs.mjs` | Pure preference defaults, validation/normalization, load/save and category-label helpers. |
| `js/app-format.mjs` | Pure `fmt()` template helper and freshness age/tier helpers (`fresh`/`aging`/`stale`/`demo`). |
| `js/app-api.mjs` | `fetchWithTimeout` and runtime response validators for `/api/meta`, `/api/match`, `/api/passports`; `scripts/check-api-contract.mjs` checks the samples in `benchmarks/run.sh`. |
| `js/app-speech.mjs` | Pure speech locale mapping and text cleanup shared by read-aloud and microphone input. |
| `suggest-model.mjs` | Pure adaptive-suggestion model imported on demand: recency-weighted For You ranking, typo-tolerant search suggestions, verdict-aware assistant prompt selection. Tested in `tests/suggest-model.test.mjs`. |
| `js/tour.js` | First-visit spotlight tour for the secondary pages (`about`, `sources`, `passport`): per-page steps, Skip/Next, auto-advance on the highlighted control, Escape to close, remembered per page. The main `recall.html` tour lives in `app.js` and starts only after the privacy sheet closes. |
| `js/app-{community,assistant,warning,demo}.js` | Lazy feature modules split out of `app.js`, loaded on first use (Community tab, assistant/warning buttons, demo profile) via `ensureModule()`; shared state/helpers pass through `window.RRappCtx`, exports register on `window.RRappModules`. |
| Photo quality gate | On-device check before OCR (small, dark, glare, blur) with specific retake guidance and an “use anyway” escape hatch plus manual entry. |
| Guided check + easy read | First-run three-step guide card with read-aloud and one-tap sample; `Easy read` (in Settings) enlarges text/buttons (`html.large-text`), persisted in `recallradar_app_v1.easyRead`. |
| `Share alert + evidence` | RED verdict action bundling the official notice, matched fields, evidence manifest and evidence passport link in one forwardable message. |
| `assets/icons.svg` | One original 24px icon sprite (1.75 stroke). |
| `assets/sketches.svg` | Pencil-style page motifs (camera, label, people, shelf, document, lab, magnifier). Use with `.page-art` at 13%. |
| `assets/logo.png` | Brand mark (the only asset carried over). |
| `about.html` | About, privacy, terms, artwork, and contact page with read-aloud and on-demand language switching. |
| `status/*.html` | Offline, not-found, server-error pages (server-referenced paths). |
| `index.html` | Redirect to `/recall.html`. |
| `tests/`, `heat/`, `*.mjs` | Non-UI logic modules kept only so `./benchmarks/run.sh` stays green. |

## Rules

- Every value in a component comes from `tokens.css`.
- One font family: the platform sans. No webfont downloads.
- Green is identity; red and amber exist only for recall states.
- Green is **never** used for “safe”. The neutral tick means “not on the
  synced lists we hold”.
- Cards are separated by hairlines and canvas tints, not shadows.
  Shadows belong to sheets and popovers only.
- All interactive elements define rest, hover, active, focus-visible,
  disabled. Reduced motion is honoured globally.

## Ease of use

- Header **Help** button opens large actions: photo, type name, sample, replay
  3-step guide/tour, language, bigger text, listen to steps, all settings.
- **Text size** (`normal`/`large`/`xlarge`) and **High contrast** settings work
  alongside the existing **Easy read** toggle; all are persisted in
  `recallradar_app_v1`.
- **Easy read** adds a plain-language verdict/action panel with big Official
  notice, Alert my family and Check another buttons.
- Microphone buttons on Product name, Registration and Batch fields fill them
  live while speaking; read-aloud speed Slow/Normal and auto-read for RED/AMBER
  results are in Settings. About, Source health, guide card and share sheets
  can also be read aloud.

## Offline tiers

The service worker precaches only the boot shell and five pure app modules;
lazy modules, locale dictionaries and secondary pages cache on demand.
`/api/meta`, `/api/recalls` and `/api/community/trending` are network-first,
while `/api/match` and `/api/passports` are online-only (a failed offline match
is retried once on the `online` event). See
[../docs/OFFLINE_TIERS.md](../docs/OFFLINE_TIERS.md) for the matrix and the
stale-manifest badge behaviour.

## Data + privacy

- First run opens **Your privacy choices** with two opt-ins: personalisation +
  anonymous counts, and assistant memory. “Not now” keeps everything local and
  sends no counts; Settings → Privacy choices can change either later.
- `recallradar_app_v1` holds country, language, alerts and the consent record
  (`{version, counts, chat, at}`).
- `recallradar_scans_v1` (recent/most-scanned), `recallradar_alerts_v1` and
  `recallradar_shares_v1` (products you alerted most) stay on-device.
- `recallradar_chat_v1` keeps at most 40 assistant turns on-device. Clearing
  chat or turning memory off removes it; the server sees only the current
  message.
- `recallradar_assistant_memory_v1` stores topic counts and the last category
  only — no raw chat — and is sent with assistant requests only when memory
  consent is on.
- OCR never auto-submits. Extracted fields are shown for review and the user
  taps Check; empty extraction falls back to the form.
- Consented counts go to `POST /api/community/scan` and
  `POST /api/community/alert` as `record + country` counters. There is no
  device ID, profile or per-user server record. Community’s **Most alerted**
  tab reads `GET /api/community/trending?sort=alerts`.
- Search suggestions combine recent on-device checks (only with counts
  consent) and anonymous trending products for the selected country/category.
- Clear all data removes scans, alerts, chat and local share counts.

## Demo profile

- Settings → **Demo profile → Load** seeds real official records with sample
  scans, alerts, share history, chat and settings. Profile shows a
  **Demo profile** banner; **Remove demo** clears it.
- The demo only writes `localStorage`; it does not post counts. Community
  stays whatever the server already holds.
- To populate Community for a walkthrough, run
  `python3 scripts/seed_demo_community.py --base-url http://localhost:8080`
  against a demo server. Counts are illustrative; each run adds to them.
  Reset by stopping the server, setting `data/community_scans.json` to
  `{"counts": {}}`, and restarting.
