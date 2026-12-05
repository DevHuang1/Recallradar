# AI4SDG Pilot Readiness Checklist

This checklist defines readiness for an explicitly tested pilot scope. Passing it does not establish national or global coverage, clinical efficacy, emergency response capability, or SDG impact.

## Current bounded scope

- Supported product: RecallRadar ASEAN web PWA and Expo iOS/Android client.
- Public use: recall lookup, source inspection, label review, household Cabinet, and optional citizen issue reports.
- Safety boundary: a missing match is not proof that a product is safe; results depend on the sources and timestamps shown in the app.
- Out of scope: diagnosis, treatment instructions, emergency dispatch, official regulatory certification, and closed-app background monitoring promises.

## Release checklist

### Source and data integrity

- [ ] Every pilot source has an owner, canonical HTTPS URL, agency/country metadata, coverage statement, last-success timestamp, and tested failure state.
- [ ] Parser, schema, duplicate-ID, required-field, and non-HTTPS-source anomalies fail closed before publication and retain the last known-good snapshot.
- [ ] The versioned pilot API contract is validated as JSON and checked against representative Rust, web, and mobile payloads; undocumented endpoints are not treated as stable partner interfaces.
- [ ] Deployment preflight checks are recorded from `/api/readiness`; blocked live checks return HTTP 503, while `preflight_checks_pass` is necessary but not sufficient for pilot release and never substitutes for safety, privacy, accessibility, partner, or field evidence.
- [ ] API responses are marked `no-store` unless a narrower reviewed cache policy is explicitly introduced, so source timestamps and user-submitted states are not silently served from an intermediary cache.
- [ ] The UI distinguishes live, demo, stale, offline, and unavailable states without calling a missing match safe.
- [ ] The reviewed [change log](../frontend/changelog.html) is reachable from the web chooser and mobile source screen, and separates app changes from source freshness and safety evidence.
- [ ] Freshness labels use the documented coarse policy: fresh means under 24 hours old, aging means 24 hours to under 7 days, stale means 7 days or older, and unavailable/unknown means no usable successful-sync timestamp or a failed source. These labels describe data recency only; they are not safety, completeness, or efficacy guarantees.
- [ ] Matched records preserve the official source URL and the fields used for comparison.
- [ ] The authenticated admin console exposes separate freshness, completeness, and HTTPS source-link validity dimensions; no composite quality score is presented as a safety or completeness guarantee.

### Safety and privacy

- [ ] Safety boundary copy appears on result, share, offline, helper, and report paths.
- [ ] A qualified safety reviewer approves hazard wording, escalation language, and translations for the pilot locales.
- [ ] A privacy reviewer confirms data inventory, retention, deletion, redaction, and local-storage behavior.
- [ ] The current threat model in [AI4SDG_THREAT_MODEL.md](AI4SDG_THREAT_MODEL.md) is reviewed against the deployed topology, with findings assigned owners, severity, mitigations, and due dates; unresolved high-severity findings block expansion.
- [ ] No privileged secret is bundled into web or mobile assets.
- [ ] Live mode rejects the development admin-token placeholder and missing admin credentials; rotation and storage are handled outside web/mobile bundles.
- [ ] Production responses include reviewed browser security headers, and deployment verification confirms they remain present after proxy/CDN changes.
- [ ] Live cross-origin access is disabled unless an explicitly reviewed `CORS_ORIGIN` is configured; same-origin web and native mobile requests remain supported.
- [ ] Public health responses expose only service and data-freshness metadata needed by clients; integration capability and secret-presence details remain out of the public endpoint.
- [ ] Public bot health responses expose only liveness metadata; channel configuration, deployment URLs, and default-language settings remain server-side.
- [ ] API completion logs record only method, path, status, and duration; deployment-level dashboards, alerts, retention, access control, and named on-call ownership remain separate operational gates.
- [ ] Text, match, AI, report, and bot-preview routes have endpoint-specific request-size limits, while expensive scan, AI, report, and bot-preview routes also have bounded concurrency; these are abuse-control layers and do not replace rate-limit, authentication, or monitoring review.
- [ ] Rate limits and abuse controls protect image, AI, report, and admin-sensitive endpoints.

### Accessibility and localization

- [x] Expo keeps Check, Helper, and Rumor visible and groups Cabinet, recall list, and Sources under an accessible More menu; key product terms have plain-language explanations and official-source authority is stated explicitly.
- [x] Expo Helper/Rumor inputs, automatic Cabinet checks, profile choices, issue categories, report input, and Evidence Passport share action expose explicit labels, hints, roles, and/or selected state; this is static evidence only.
- [ ] Keyboard-only web navigation reaches dialogs, tabs, forms, status messages, and result actions in a logical order.
- [ ] VoiceOver/TalkBack labels, roles, states, and live updates are checked on representative devices.
- [ ] Large text, reduced motion, high contrast, grayscale, and touch-target checks are recorded.
- [ ] Released strings have reviewed status or an explicit source-language fallback.
- [ ] Dates, numbers, TTS availability, and safety-critical terms are checked per locale.

### Offline and mobile release

- [ ] Offline tests cover cold start, stale cache, failed refresh, reconnect, duplicate retry, migration, deletion, and storage-quota failure.
- [x] `node scripts/offline-service-worker-smoke.mjs` deterministically checks same-origin routing, POST/admin/query-cache exclusions, live API fetches, and cached API fallback; device/browser matrix coverage and storage-quota testing remain open.
- [ ] Queued operations have visible pending/sent/failed states and cannot silently duplicate or disappear.
- [x] Web queued outcome retries carry a stable operation key and the server deduplicates matching persisted retries; this bounded guarantee does not promise delivery after the app is closed or provide background delivery.
- [x] Expo provides a confirmation-gated control to delete the device's cached recall list, Cabinet items, alerts, and check count; this does not delete server reports or guarantee deletion of operating-system backups.
- [x] The web Cabinet provides the same confirmation-gated scoped deletion for browser cache, service-worker API copies, Cabinet items, alerts, profiles, and private counters; submitted reports remain server-side and browser backup behavior is not controlled by the app.
- [x] When the web app falls back to its local recall copy, the UI shows the copy's saved-at age when available; this is a cache-age signal only and never a safety or completeness guarantee.
- [x] The Expo Sources screen shows the mobile recall cache's saved-at age when live source metadata is unavailable; this is a cache-age signal only and never a safety or completeness guarantee.
- [x] Expo matched-result screens provide a local-only Evidence Passport preview/share action gated on an HTTPS official source; exports are explicitly unsigned and contain no patient or clinical-history fields.
- [x] Expo has explicit development, preview, and production EAS profiles; preview and production builds fail closed instead of defaulting to localhost and accept only HTTPS server URLs.
- [x] The Expo TypeScript project check passes after aligning the shared ThemePalette contract with the properties used by the checked result UI; this is a static gate only and does not replace device or store testing.
- [x] `scripts/validate-mobile-release.mjs` checks release identifiers, permission purpose strings, EAS distribution profiles, Expo-compatible dependency versions, obvious secret absence, and the production HTTPS URL guard; signed builds and external environment review remain open.
- [x] Static app logic requires HTTPS for preview/production API URLs and has no production localhost fallback; actual EAS build and device evidence remain open.
- [x] Native camera/photo denial explains that access is optional and offers manual product, registration, and batch entry; representative iOS/Android denial testing remains open.
- [ ] iOS/Android device evidence confirms camera/photo denial leaves a working manual-entry path.
- [ ] iOS privacy manifest and Google Play Data Safety declarations match the actual data flows.
- [ ] Rollback and support ownership are documented before distribution.

## Risk-owner register

| Area | Required owner | Evidence before pilot expansion |
|---|---|---|
| Source operations | Named data operator | Feed health, parser alerts, last-known-good recovery |
| Safety wording | Qualified safety reviewer | Approved boundary, hazard, and escalation copy |
| Privacy/security | Named security/privacy reviewer | Threat model, data inventory, redaction and deletion checks |
| Accessibility | Named accessibility reviewer | Keyboard, screen-reader, large-text, contrast and motion results |
| Localization | Qualified language reviewer | Reviewed strings and representative-device layout checks |
| Mobile release | Release owner | Signed artifacts, permission tests, store disclosures, rollback |
| Partner/regulator workflows | Local written approver | Scope, ownership, escalation and content agreement |
| Impact claims | Evaluation owner | Baseline, denominator, missingness, subgroup coverage and harms |

## Go / no-go rule

Do not expand the pilot when a source integrity, safety-language, privacy/security, offline, accessibility, localization, partner, or release gate is incomplete. Record the blocker, assign an owner and date, and keep the affected workflow bounded or disabled.
