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
| Tab navigation | Six tabs expose `tab` role, labels, and selected state. | Verify VoiceOver/TalkBack announces the selected tab and moves focus to the new panel after a tab change. | Partial pass |
| Check / label entry | Camera, Gallery, Check Product, Save, Read Aloud, family share, triage, issue report, and Evidence Passport controls use the shared button role. Label fields have accessible labels. | Camera/photo denial has a manual-entry explanation. Verify focus order from result summary to source link and actions, and verify animated result entry does not strand focus. | Partial pass |
| Match result and Evidence Passport | Provenance block has summary role. Passport share button has explicit label and hint stating it is unsigned/local-only and opens the share sheet. | Verify the summary role is supported consistently on both platforms, that verdict/uncertainty text is read before actions, and that the native share sheet returns focus to the initiating control. | Partial pass |
| Helper | Chat input and Ask button are present; A2UI content is rendered dynamically. | Chat input relies mainly on its placeholder and dynamic A2UI messages have no documented live-region announcement. Verify new responses are announced or are discoverable in logical order without repeated reading. | Remediation likely required |
| Rumor / forwarded-message check | Text input, screenshot picker, check, and correction share controls are present. | The multiline text input does not have an explicit accessibility label in the current JSX. Add a label/hint and verify image-picker denial/error announcements. | Remediation required |
| Home Cabinet | Check All uses shared button; cached/private-data explanation is visible. | The automatic-check `Switch` has no explicit accessibility label, hint, or state description. Its adjacent text may not reliably name it as a control. Add an explicit label and verify on both platforms. | Remediation required |
| Recall list | Recall cards expose source, product, hazard, identifiers, official-source Pressable, Check, Warn Family, and Report Issue. | Source Pressables rely on visible text rather than explicit link labels/roles. Verify every card’s reading order and that long identifiers do not make actions difficult to reach. | Partial pass |
| Sources | Refresh and change-log buttons use shared button semantics; source links are visible Pressables; freshness and coverage text are visible. | Verify source status/freshness changes are announced after refresh. Add explicit link labels if platform output is ambiguous. | Partial pass |
| Profile modal | Modal has close control and selectable profile rows. | Modal does not set `accessibilityViewIsModal`, move focus to the heading, expose selected state on profile options, or provide an explicit label for each option beyond child text. Verify escape/back behavior and focus restoration. | Remediation required |
| Report modal | Modal has issue categories, multiline report input, privacy warning, Close, and Send Report. | Modal lacks explicit modal accessibility isolation/focus management. The multiline report input has no explicit accessibility label, and category rows do not expose selected state. Add semantics before release. | Remediation required |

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

The static audit identifies concrete remediation items in the Helper, Rumor, Cabinet switch, profile modal, report modal, dynamic status, and reduced-motion paths. The physical VoiceOver/TalkBack audit is **blocked** in this environment. Do not mark the mobile accessibility release gate complete until the device script is executed, findings are recorded by an accessibility reviewer, and remediation or accepted-risk decisions are attached to the release record.
