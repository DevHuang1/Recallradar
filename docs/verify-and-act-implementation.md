# RecallRadar Verify-and-Act implementation

## Purpose

RecallRadar now presents a focused journey: **capture or enter a label → compare against synced official records → show matched-field evidence → provide a next action → offer an official or trusted-human path when uncertain**. The app is a bounded public-information pilot, not a diagnostic service, national registry, or proof of safety.

## Implemented steps

1. **Focused result action layer (web):** RED, AMBER, and SLATE_GRAY results now include a visible next-action panel. The panel links to the official notice when a verified source URL is available and otherwise directs the user to source coverage and record reporting.
2. **Trusted handoff:** the result view keeps the official notice, source-coverage, record-issue reporting, family-warning, and already-used triage actions together. Generic local emergency/health-service guidance is used; the app does not invent hotline, regulator, poison-control, or NGO contacts.
3. **Bounded AI explanation:** the web and Expo result views explain that AI may help read labels or route questions, while deterministic matching against synced official records is the authority for the displayed match. No diagnosis or safety certification is provided.
4. **Seeded judge/demo mode:** `Try a seeded demo` uses the first record from the existing official recall dataset. It first reuses the saved official API cache, so a previously synced installation can demonstrate the flow offline from a cold app screen. It does not fabricate a product or recall.
5. **Mobile parity:** the Expo result view groups the existing official notice, family warning, already-used triage, and report-issue actions with the new trusted-help and bounded-AI explanations. Controls continue to use the existing accessible tactile-button patterns.
6. **Anonymous measurement:** local counters now include demo starts, official-notice opens, and source-coverage opens in addition to existing checks, recalls, shares, claims, alerts, and offline checks. These counters remain local and are not presented as population impact.

## Pilot evidence plan

The first pilot should measure, by language and device class, task completion rather than claim benefit:

- percentage of participants who complete a check and can identify the official source;
- percentage who choose an appropriate next action for RED, AMBER, and SLATE_GRAY fixtures;
- official-source and trusted-help handoff completion;
- report-issue completion and offline queue delivery status;
- false-confidence findings, especially users interpreting “no match” as “safe”;
- accessibility completion with large text, screen reader, keyboard, and 320 CSS-pixel layouts;
- translation comprehension and terminology issues across English, Burmese, Malay, Thai, and Filipino.

Use seeded fixtures and consented usability sessions for the pilot. Do not infer national reach, health outcomes, or recall-prevention impact from local counters alone.

## Release gates

Before a wider rollout, each supported language needs reviewed strings and native-speaker comprehension testing; each official data source needs freshness, provenance, failure, and escalation checks; and Expo builds need physical VoiceOver/TalkBack verification. A release is blocked if an offline stale record looks current, an official link is untrusted, a missing match is framed as proof of safety, a high-risk result lacks a next action, or a touch target falls below 44 CSS pixels / the platform equivalent.

## Remaining limitations

The seeded demo still depends on one successful prior official sync or an available cached API response; it intentionally does not bundle a second copy of recall data into the UI. Local counters are not a research-grade analytics system. Contact details remain intentionally generic until a pilot jurisdiction supplies and verifies official escalation endpoints. Mobile translations remain less complete than the web dictionaries and require language-by-language review before release claims.
