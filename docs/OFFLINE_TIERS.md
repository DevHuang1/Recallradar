# Offline tiers

RecallRadar has three explicit data tiers. The service worker only precaches
the boot shell; everything else is cached on first use or remains online-only.

| Tier | What | Offline behaviour | Service worker |
|---|---|---|---|
| **Shell** (precached) | `recall.html`, four CSS files, `i18n.js`, `motion.js`, `app.js`, the five pure app modules (`app-storage`, `app-prefs`, `app-format`, `app-api`, `app-speech`), logo/sprites, offline page, small icons | App boots, navigation falls back to `/recall.html` / `/status/offline.html` | `ASSETS` + `cacheFirst` |
| **Cached reads** (network-first) | `/api/meta`, `/api/recalls`, `/api/community/trending` | Last successful JSON response is served from Cache Storage. `/api/meta` drives the header freshness badge (`fresh` < 1 day, `aging` < 7 days, `stale` ≥ 7 days, `demo`), so an old manifest stays visibly labelled with its age, record count, and manifest status. | `networkFirst` |
| **Lazy shell** (cached on demand) | `app-{community,assistant,warning,demo}.js`, locale dictionaries `i18n-{ms,zh,fil}.js`, secondary pages (`about`, `sources`, `passport`) and their scripts, large icons | Available offline only after they loaded once online. | `cacheFirst` |
| **Online-only** | `POST /api/match`, `POST /api/passports`, `/api/passports/:code`, assistant/community writes, `/api/admin/*` | Refuse/error offline. A failed match while the browser is offline is held in memory and retried once when the `online` event fires; users can also re-submit manually. Passports are created only after a successful online match, so no passport queue is needed. | Not cached (`/api/*` bypass except the three network-first reads); admin never cached |

## Stale-manifest UI

`loadMeta()` validates the `/api/meta` response, computes the age tier with
`freshnessState()` / `freshnessAge()` from `js/app-format.mjs`, and updates the
header badge (`[data-meta-freshness]`) with `freshness-{fresh,aging,stale,demo}`
classes. English and translated status labels come from `meta.state.*`.
`frontend/tests/offline-tiers.test.mjs` locks the tier boundaries, badge
wiring, precache allow-list, and online retry hook.

## Updating the shell

Bump `CACHE` in `frontend/sw.js` whenever a precached asset or the pure app
module list changes. Never add lazy feature modules, non-English locale files,
secondary pages, or the 512px icons back to `ASSETS`: `install` uses
`cache.addAll`, so one missing file would delay the whole offline shell.
