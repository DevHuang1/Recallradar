# VoiceOver and TalkBack audit — RecallRadar ASEAN mobile

**Audit date:** 2026-12-05
**Scope:** Expo iOS/Android core screens and shared controls in `mobile/App.tsx` and `mobile/src/components/TactileButton.tsx`.
**Evidence type:** static accessibility audit plus test plan. A physical VoiceOver/TalkBack run was not possible in this Linux sandbox because no iOS/Android device, simulator, signed build, or accessibility event trace is available.

This report therefore does not claim VoiceOver or TalkBack conformance. It records what the source currently exposes, the likely assistive-technology behavior, and the device evidence still required.

## Screen-by-screen findings

| Surface | Static evidence | Finding | Status before device test |
|---|---|---|---|
| Global header and settings | Large-text and theme controls have button roles, labels, and checked state. Language controls have radio roles and selected state. Profile opener has label and expanded state. | Core names/states are explicit. Verify reading order, whether the language row is understandable when horizontally crowded, and whether large text reflows without clipping. | Partial pass |
| Server URL panel | URL field has a visible label and Save button; production URL validation is HTTPS-only. | Confirm the field is announced as an editable URL and validation/error text is reachable after Save. | Partial pass |
| Tab navigation | Check, Helper, and Rumor remain visible; Cabinet, recall list, and Sources are grouped under an accessible More tab with labels, expanded state, and selected state. | Verify VoiceOver/TalkBack announces the More menu and moves focus to the new panel after a tab change. | Partial pass |
| Check / label entry | Camera, Gallery, Check Product, Save, Read Aloud, family share, triage, issue report, and Evidence Passport controls use the shared button role. Label fields have accessible labels. | Camera/photo denial has a manual-entry explanation. Verify focus order from result summary to source link and actions, and verify animated result entry does not strand focus. | Partial pass |
| Match result and Evidence Passport | Provenance block has summary role. Passport share button has explicit label and hint stating it is unsigned/local-only and opens the share sheet. | Verify the summary role is supported consistently on both platforms, that verdict/uncertainty text is read before actions, and that the native share sheet returns focus to the initiating control. | Partial pass |
| Helper | Chat input has an explicit label/hint and Ask button; A2UI content is rendered dynamically. | Dynamic A2UI messages still need device verification for announcement and logical discovery without repeated reading. | Partial pass |
| Rumor / forwarded-message check | Text input now has an explicit label/hint, screenshot picker, checking status, and correction share controls. | Verify image-picker denial/error announcements and ensure the checking status is spoken once rather than repeatedly. | Partial pass |
| Home Cabinet | Check All uses shared button; the automatic-check `Switch` now has label, hint, and checked state; cached/private-data explanation is visible. | Verify the switch state and the “while open and online” limitation are announced together. | Partial pass |
| Recall list | Recall cards expose source, product, hazard, identifiers, official-source Pressable, Check, Warn Family, and Report Issue. | Source Pressables rely on visible text rather than explicit link labels/roles. Verify every card’s reading order and that long identifiers do not make actions difficult to reach. | Partial pass |
| Sources | Refresh and change-log buttons use shared button semantics; source links are visible Pressables; freshness and coverage text are visible. | Verify source status/freshness changes are announced after refresh. Add explicit link labels if platform output is ambiguous. | Partial pass |
| Profile modal | Modal now sets `accessibilityViewIsModal`; profile rows expose radio roles, labels, and selected state. | Focus-to-heading and focus restoration still require device verification. | Partial pass |
| Report modal | Modal now sets `accessibilityViewIsModal`; issue categories expose radio roles/selected state and the report field has a label/privacy hint. | Focus-to-heading and focus restoration still require device verification. | Partial pass |

## Cross-cutting audit results

The shared `TactileButton` provides a native button role, a label, a minimum 52-pixel visual height, and an optional hint. This is a useful baseline, but visual size is not proof of a 44-point/44-density-independent-pixel hit target after platform scaling. Device measurement remains required.

The app has a large-text toggle and uses a font scale in many visible text styles. The audit must still test maximum text sizes, modal scrolling, horizontal tab scrolling, source cards, long product names, translated strings, and whether any safety wording is clipped or truncated.

The app uses spring animations for button presses and a result reveal. No reduced-motion preference handling was found in the reviewed source. This is an accessibility risk to evaluate; a release should either provide a reduced-motion path or document why the animation is safe and nonessential.

Dynamic status messages such as checking, offline, refresh failure, report sending, and new recall alerts are rendered as ordinary text or native alerts. There is no repository-level VoiceOver/TalkBack event trace proving that status changes are announced. Test these flows with speech output enabled and add live-status semantics or focus movement where users otherwise miss the result.

Color is not the only status channel in the result/source UI because verdict, status, freshness, and guardrail text are also rendered as words. Contrast, grayscale, high-contrast mode, and large-text evidence still require representative-device screenshots or an accessibility test report.

## Required physical-device test script

On one supported iOS device with VoiceOver and one supported Android device with TalkBack, start from a fresh install and perform these tasks without sighted assistance after the first launch: change language, enable large text, configure a valid server URL, deny camera access and complete a manual product check, open a matched result and locate the official source, read the Evidence Passport unsigned warning, share and return from the native share sheet, save a Cabinet item, toggle automatic checks, mark an alert read, open a source link, submit and close a report modal, delete local data, and recover from offline mode.

Record for every task the first announced label, role, state, focus destination, whether status/error text is announced, whether focus returns after a modal/share sheet, and whether any data or safety warning is skipped. Repeat at maximum supported text size and in each release locale that has been approved for distribution.

## Release disposition

The static audit has addressed the initial navigation overload, terminology context, missing Helper/Rumor field labels, Cabinet switch semantics, and modal selection/isolation semantics. Remaining risks are dynamic announcements, focus movement/restoration, reduced-motion behavior, maximum-text/localization layout, and physical VoiceOver/TalkBack evidence. The physical audit is **blocked** in this environment. Do not mark the mobile accessibility release gate complete until the device script is executed, findings are recorded by an accessibility reviewer, and remediation or accepted-risk decisions are attached to the release record.
