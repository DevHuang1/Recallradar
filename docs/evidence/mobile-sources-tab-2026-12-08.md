# Mobile Sources Smoke Test — 2026-12-08

> Source policy changed later on 2026-12-08: Myanmar FDA is quarantined, and
> Malaysia/Singapore live scraping is disabled with snapshots retained. The
> screen output below records the earlier run, not current statuses.

## Environment

- Android emulator AVD `embervale` (arm64, Android 34).
- Expo Go `2.32.20`, runtime `exposdk:52.0.0`.
- Node `20.20.2`.
- Rust API running locally on port `8080`.
- `adb reverse tcp:8080 tcp:8080` and `adb reverse tcp:8081 tcp:8081`.

## Commands

```bash
cd mobile
npx expo start --port 8081

adb shell am start -a android.intent.action.VIEW \
  -d "exp://127.0.0.1:8081" -p host.exp.exponent

python3 scripts/smoke_mobile_sources.py
```

The smoke driver dismisses the Expo Go developer overlay, scrolls the tab bar to
**Sources**, taps it, then reads the UIAutomator hierarchy.

## Result

`PASS: Sources tab rendered source status, freshness SLA, parser, and manifest`

Live API state at the time: `207 records`, six source-health entries, manifest
status `legacy`. Observed on screen:

```text
Source coverage
Official recall sources · 207 records · updated 11d ago
Manifest: legacy · generated just now
Refresh source status

Myanmar FDA safety alerts · MM                         FAILED
recall · 0 records · no successful retrieval recorded · SLA 72h
Snapshot: none · Parser: myanmar-fda@1.0.0
Could not fetch https://www.fda.gov.mm/: ... CERTIFICATE_VERIFY_FAILED ...
Coverage is limited to notices available from the configured source page or feed.

Malaysia NPRA safety information · MY                  STALE
recall · 198 records · 11d ago · SLA 72h
Snapshot: none · Parser: malaysia-npra@1.0.0
Coverage is limited to notices available from the configured source page or feed.
```

The view correctly showed failure and staleness rather than a false healthy
claim, and exposed the retrieval age, SLA, parser version, limitation, and
official-source link.

![Sources tab on the Android emulator](./mobile-sources-tab.png)

## Additional checks

- `npm run typecheck` (`tsc --noEmit`) → exit 0 after adding the missing mobile
  theme tokens (`blue`, `blueLip`, `borderLip`, `redBg`, `amberBg`, `gray`,
  `grayBg`, `grayLip`). Those tokens were previously referenced but absent, so
  several controls rendered with undefined colors.
- Metro Android bundle: HTTP 200, 5,444,535 bytes.
- `node --test mobile/tests/source-health.test.mjs` → 7 passed.

## Scope limit

This is an Android emulator smoke test. No iOS simulator is installed on this
machine (only Command Line Tools), so iOS device/simulator rendering is still
unverified.
