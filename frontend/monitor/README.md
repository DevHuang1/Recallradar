# Food Prices & Floods Monitor

## Overview
Client-side market price explorer under `/monitor/` comparing daily Malaysian retail price extracts around October 2025 flood reports against 24-month modeled World Bank Real Time Food Prices (RTFP) estimates across six ASEAN and Asia-Pacific snapshots (`Cambodia`, `Indonesia`, `Lao PDR`, `Myanmar`, `Philippines`, and `Timor-Leste`).

## Interface
- [index.html:country](index.html#L7) (`<select id="country">`): Country switcher for `Malaysia` and the six RTFP snapshot countries.
- [index.html:data-preset](index.html#L6) (`[data-preset]`): Quick preset buttons for `MY`, `ID`, `PH`, and `MM` handled by [monitor.js:presets](monitor.js#L625-L649).
- [index.html:settings](index.html#L8-L9): Malaysia filter controls `#event` (`"23"` or `"4"`), `#item`, `#market`, and `#compare`.
- [index.html:ask-form](index.html#L13-L16): Natural-language query form (`#ask`, `#ask-submit`, `#ask-answer`) calling `POST /api/monitor/query` with `{question, current: {event, item, market, compare}}` and a 25,000 ms `AbortSignal.timeout`.
- [index.html:malaysia](index.html#L12-L19) & [monitor.js:render](monitor.js#L146-L186): Observed Malaysia view rendering `#averages`, `#duration`, `#chart` (`drawChart`), `#days`, `#report` ADINet link, and `#my-copy` planner brief button.
- [index.html:myanmar](index.html#L11) & [monitor.js:renderMyanmar](monitor.js#L476-L557): Modeled RTFP view (`#mm-region`, `#mm-market`, `#mm-item`, `#mm-kpis`, `#mm-finding`, `#mm-trust`, `#mm-copy`, `#mm-speak`, `#mm-method-pop` with `popover="auto"`, `#mm-chart`, `#mm-shocks`, `#mm-table`, `#mm-months`, and `#mm-catalog`).
- [monitor.js:start](monitor.js#L559-L591), [monitor.js:applyCountryState](monitor.js#L69-L88), [monitor.js:showCountry](monitor.js#L90-L97), [monitor.js:loadRtfp](monitor.js#L359-L380), [monitor.js:populateMyanmar](monitor.js#L309-L357): Module-internal lifecycle and data loaders fetching `/monitor/prices.json` and per-country snapshots (`/monitor/cambodia.json`, `/monitor/indonesia.json`, `/monitor/lao-pdr.json`, `/monitor/myanmar.json`, `/monitor/philippines.json`, `/monitor/timor-leste.json`). No ES module symbols are exported.

## Invariants
- [index.html:ask](index.html#L15) enforces `required` and `maxlength="400"` on AI query input.
- [monitor.js:requestId](monitor.js#L18-L63): Monotonic `requestId` incremented on `#ask-form` submit and in `clearAnswer()` discards stale `/api/monitor/query` responses and suppresses stale error/`finally` updates.
- [monitor.js:applyCountryState](monitor.js#L75-L86): Asynchronous `loadRtfp(selectedCountry)` callbacks and `presets.MM` verify `country.value` still matches before mutating `mmData` or DOM nodes.
- [monitor.js:refreshComparisonOptions](monitor.js#L137-L144): Excludes the active `market.value` from `#compare` so a market is never compared against itself.
- [monitor.js:settings](monitor.js#L72): Malaysia filter block `#settings` remains `hidden` unless `country.value === "Malaysia"` and `data` has loaded.
- [monitor.js:render](monitor.js#L149-L165): Malaysia analysis window is fixed at 11 days (`eventDay - 3` through `eventDay + 7`), using indices `0..2` as pre-report baseline, indices `4..10` as post-report week, and counting days above baseline only when `value - means[0][0] > 0.00001`.
- [monitor.js:drawChart](monitor.js#L111-L113) & [monitor.js:drawMonthlyChart](monitor.js#L217-L235): Clamp daily chart upper bound to at least `low + 1` and width `>= 275`, clamp monthly `yMin >= 0` with zero-span fallback, and display `"No estimate in this window"` when no finite values exist.
- [monitor.js:loadRtfp](monitor.js#L359-L380): Deduplicates concurrent country fetches in `rtfpPromises`, caches resolved snapshots in `rtfpCache`, and removes failed entries from `rtfpPromises` to allow retries.
- [monitor.js:mmObserverAttached](monitor.js#L347-L356): Attaches at most one `ResizeObserver` to `#mm-chart.parentElement` across country switches.
- [monitor.js:priorEstimateIndex](monitor.js#L396-L403): Compares the latest RTFP value against `latest - 12` (12-month lag) if finite, else the earliest finite prior observation.
- [monitor.js:renderShocks](monitor.js#L441-L474): Ranks at most the top 5 markets in the active region where `ratio > 0` above finite `national[idx] > 0`.
- [monitor.js:renderMyanmar](monitor.js#L492-L494): Labels `selected.confidence < 0.6` as `"(low confidence)"` and `>= 0.6` as `"(high confidence)"`.
- [monitor.js:start](monitor.js#L569) & [monitor.js:presets](monitor.js#L625-L645): Expect market ID `"2678"` in `/monitor/prices.json`, event `"23"` and an `"onion"` option for `presets.MY`, and region `"Chin"` in `/monitor/myanmar.json`.
- [monitor.js:showCountry](monitor.js#L90-L96): Skips `document.startViewTransition` when `(prefers-reduced-motion: reduce)` matches.

## Side Effects
- [monitor.js:applyCountryState](monitor.js#L98), [monitor.js:start](monitor.js#L591), [monitor.js:serviceWorker](monitor.js#L662), [monitor.js:mm-speak](monitor.js#L651-L660): On module load, toggles view visibility, fetches `/monitor/prices.json`, registers `/sw.js`, attaches `ResizeObserver` and event listeners, and reveals `#mm-speak` if `speechSynthesis` is available.
- [monitor.js:loadRtfp](monitor.js#L364): Executes `GET /monitor/*.json` fetches and caches payloads in `rtfpCache` / `rtfpPromises`.
- [monitor.js:ask-form](monitor.js#L30-L64): Sends `POST /api/monitor/query`, mutates filter selectors (`#event`, `#item`, `#market`, `#compare`), and re-renders charts/tables.
- [monitor.js:showCountry](monitor.js#L95): Triggers `document.startViewTransition` when supported and not reduced-motion.
- [monitor.js:copyBrief](monitor.js#L593-L600) & [monitor.js:mm-speak](monitor.js#L655-L659): Writes planner briefs to `navigator.clipboard` with an 1,800 ms button-label reset, or invokes `window.speechSynthesis.cancel()` / `speak()` (`en-US`).
- [monitor.js:start](monitor.js#L585-L587): Error retry button calls `location.reload()` when `/monitor/prices.json` fails to load.

## Verification
- Run: `cargo test`
