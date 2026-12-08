# Mobile Full-Suite Smoke Test — 2026-12-08

## Environment

- Android emulator AVD `embervale` (arm64, Android 34).
- Expo Go `2.32.20`, runtime `exposdk:52.0.0`.
- Rust API running locally on port `8080` with the 207-record live registry.
- `adb reverse tcp:8080 tcp:8080`; `adb reverse tcp:8081 tcp:8081`.

## Commands

```bash
cd mobile
npm run typecheck
npm test

npx expo start --localhost
adb shell am start -a android.intent.action.VIEW -d "exp://127.0.0.1:8081"
```

## Result

`PASS` — the Android emulator rendered and exercised all four mobile surfaces.

### Check, passport, escalation

- Matched `Glowing Night Treatment` to `SYNC-MY-34A5C1FE5E66` (Malaysia NPRA),
  verdict `RED · Official Recall Match`.
- **Next steps** advanced locally from `Recall detected` to `Action started`.
  The checklist stayed on-device; no agency request was made.
- **Evidence passport** returned a code, `Official Recall Match`, manifest
  status, sign-off status and the uncertainty statement. `Open passport page`
  and `Share passport` were present.
- The mobile UI uses neutral labels: “Next steps”, “Evidence passport”,
  “Rule-based”, “Extracted”, not “AI”.

### Heat & haze

- Default inputs `32 °C`, `70%`, `PM2.5 35 µg/m³` rendered a heat index of
  `40.4 °C` (`Extreme caution`) and `Moderate` PM2.5.
- The action card capped the plan at three actions and merged heat/haze advice.
- The WHO caveat rendered below the trust chips: PM2.5 bands are WHO 24-hour
  guideline values, not a national AQI/PSI.
- Country chips exposed official links for Malaysia (METMalaysia, DOE APIMS),
  Singapore, Thailand, the Philippines, Indonesia, Myanmar and the ASEAN
  regional source.

### Food prices & floods

- Loaded the packaged `prices.json` snapshot and computed the same before/after
  means as the web monitor.
- Imported onions, 23 October report, Alor Star vs Jitra:
  `Alor Star RM4.50 → RM4.29`, `Jitra RM4.50 → RM4.50`.
- `Find prices` sent the question to `/api/monitor/query`; the response selected
  Jitra as the reporting market and Alor Star as the comparison, and the screen
  showed “Selected filters from your question.”
- The observational caveat rendered: it does not establish flood exposure,
  causation, or affordability.

![Mobile home after safe-area fix](./mobile-full-suite-home.png)

## Automated checks

```text
npm run typecheck   exit 0
npm test            17 passed
```

`npm test` now covers the source-health formatter, heat/haze model and action
plan, food comparison model against the real snapshot, local escalation
transitions, and source parity with the web models.

## Scope limit

This is an Android emulator smoke test. iOS simulator/device rendering is still
unverified because only Command Line Tools are installed. The passport page and
web monitor links open the web build; they are not duplicated natively.
