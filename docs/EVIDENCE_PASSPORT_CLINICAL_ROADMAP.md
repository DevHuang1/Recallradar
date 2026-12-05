# Evidence Passport: Clinical-Setting Technical Implementation Roadmap and Pilot Gates

**Project:** RecallRadar ASEAN / AI4SDGs
**Date:** 5 December 2026
**Status:** Proposed roadmap. Evidence Passport is not currently approved for clinical use, and this document does not establish regulatory clearance, clinical efficacy, or patient-safety readiness.

## 1. Clinical deployment boundary

The first clinical deployment should be a **non-diagnostic information and handoff pilot**. It would help a patient, caregiver, nurse, pharmacist, community health worker, or clinician carry a source-linked product-recall check from one interaction to another. It would not diagnose, prescribe, select treatment, triage an emergency, determine product authenticity, decide whether a patient should continue or stop a medicine, or replace a clinician’s judgment.

That boundary must be documented as an intended-use statement and reviewed by the host institution and the applicable national regulator. A software function can change regulatory status when its intended use changes. FDA’s 2026 clinical decision support guidance distinguishes certain non-device decision-support functions from device functions and notes that policies continue to apply to software functions that meet the device definition, including functions intended for patients or caregivers.[1] The FDA guidance is not ASEAN law, so it should be used as a classification prompt, not as a clearance decision.

If the clinical partner wants Evidence Passport to recommend treatment, prioritize a patient, interpret a clinical measurement, determine a diagnosis, or drive clinical management, this roadmap is no longer sufficient. The project would need a new intended-use statement, jurisdiction-specific regulatory assessment, clinical-risk classification, quality-system review, and appropriate clinical evidence. The IMDRF clinical-evaluation framework describes separate needs for valid clinical association, analytical/technical validation, and clinical validation for software with a medical purpose.[2]

The safe initial claim is narrower: **Evidence Passport preserves and communicates the evidence and limitations of an official product-recall lookup so that an authorized human can verify it and decide what to do under the clinic’s existing procedures.**

## 2. Target clinical workflow

The initial workflow should be limited to a small number of approved sites and product categories. A possible workflow is:

1. A staff member or trained community worker receives a product-recall question from a patient or caregiver.
2. The worker checks the product identifier against the pilot’s authorized source set using RecallRadar.
3. The system displays the authority, jurisdiction, source URL, publication/update time, retrieval time, matched fields, source freshness, and result limitations.
4. The worker creates a redacted Evidence Passport after reviewing the field-level preview.
5. The patient or caregiver receives the passport through an approved clinic channel or a local non-revocable packet. A managed capsule should not be used until its access and revocation gates are passed.
6. The recipient verifies the source and presents the passport to the responsible clinician, pharmacist, or authorized public-health contact.
7. The clinician or authorized professional makes any medical or operational decision using existing clinical policy and records that decision in the clinic’s normal system, not in the Evidence Passport AI layer.
8. Any correction, source conflict, unsafe output, or suspected product issue is routed to the named clinic and source-operations owners.

The passport should not silently enter the patient’s clinical record during the first pilot. If the clinic wants to store it in an electronic health record, the integration must be separately approved for data minimization, record retention, provenance, correction, access, and audit. The initial clinical pilot can instead use a controlled research or operational workspace with a defined retention period.

WHO states that AI used in health should place ethics and human rights at the centre of design, deployment, and use, with accountability to healthcare workers and the communities and individuals affected by its use.[3] That principle supports keeping the passport as an inspectable communication artifact and keeping final clinical responsibility with the authorized professional.

## 3. Technical target architecture

### 3.1 Components that are authoritative

The following components must remain deterministic or human-controlled:

- source authorization and source registry;
- source ingestion, timestamps, versioning, correction, and withdrawal state;
- product-identifier normalization and deterministic matching;
- jurisdiction and product-category checks;
- result-state semantics, including no match, not searched, unsupported, stale, and unavailable;
- provenance rendering;
- clinical escalation and source-correction decisions;
- access policy, expiry, revocation, retention, and deletion.

AI must not override these components. A generated summary may explain an approved result, but it cannot convert a possible match into a confirmed match or a no-match into a safety conclusion.

### 3.2 Evidence Passport data contract

Freeze a versioned JSON schema before any clinical data is accepted. The schema should include:

- `schema_version` and `passport_id`;
- `purpose` set to product-recall information handoff;
- `source_authority`, `jurisdiction`, `source_url`, and source category;
- source publication, update, retrieval, and local creation timestamps;
- `source_snapshot_id` or equivalent version reference;
- the minimum product fields used for matching;
- result state and matched-field list;
- freshness and coverage limitations;
- original language and translation metadata;
- evidence-class labels for each field;
- safe-action or escalation text from an approved template;
- local versus managed sharing mode;
- expiry and revocation state where applicable;
- audit and deletion metadata that does not expose unnecessary clinical detail.

Do not serialize a rendered screen as the primary record. The renderer should use allowlisted templates and escape all source and user-provided text. It must not accept arbitrary HTML, scripts, remote images, or executable content from an imported passport.

### 3.3 Clinical identity and access

The first pilot should avoid adding patient identity to the passport. A product recall can often be checked without a patient name, medical record number, diagnosis, or symptoms. If a clinic needs to associate a passport with a patient, that association should remain in the clinic’s approved system, with the passport carrying a local reference rather than the patient’s direct identifiers.

Every managed read, revoke, or export operation must be authorized server-side. The design should deny by default, use least privilege, separate sender, recipient, reviewer, and administrator permissions, and test object-level access. OWASP recommends least privilege, deny-by-default controls, and permission validation on every request.[4]

A clinic deployment must decide whether the sender is a staff member, an authenticated patient, a caregiver, or an anonymous user. Anonymous bearer links are not identity-bound clinical communication. They may be acceptable only for low-sensitivity, redacted source evidence with short expiry and explicit disclosure. They are not appropriate for private clinical context.

### 3.4 Local and managed modes

**Local mode** is the recommended clinical prototype. It creates a redacted, source-linked packet that is explicitly labelled non-revocable after copying. It can be shared through an approved clinic channel or device share sheet. It does not promise remote deletion, access logging, recipient authentication, or current status after the copy leaves the application.

**Managed mode** should be deferred until the clinic approves the data flow and the system supports server-side expiry, revocation, object-level authorization, audit minimization, and incident response. A managed capability should be opaque and high-entropy. It must not put product identifiers, patient identifiers, symptoms, or free-text clinical details in the URL. Session and capability expiry must be enforced on the server; deleting a local token does not invalidate a stolen copy.[5]

The managed mode should require online validation before showing a current-action control. An offline cached copy may be displayed only as an explicitly stale historical copy with creation and retrieval times. It must not imply that revocation, source withdrawal, or current authority has been checked.

### 3.5 AI boundary

AI should be disabled by default in the first clinical workflow unless a specific use case is approved. The core passport does not need AI to create, authorize, revoke, sign, or render evidence.

If the partner approves AI translation or plain-language adaptation, it should operate only on the structured, approved evidence object. The output must preserve qualifiers, show the original source, identify AI assistance, and fall back to the structured source view when the language is unsupported or confidence is inadequate. OCR may propose candidate identifiers but must require human confirmation before matching.

No AI output should be written automatically into the patient record. A clinician may copy a verified source link or approved result into the normal record under local policy, but the record should identify the source and retrieval time. The system must not imply that AI grounding eliminates error.

### 3.6 Integration with clinical systems

The first pilot should use a low-integration pattern: a secure link or controlled export opened by an authorized worker, with manual verification against the source. Direct EHR integration should be a later gate because it introduces patient matching, record retention, correction, access auditing, downtime, and interoperability risks.

Before an interface is built, define the clinical data exchange contract, data owner, minimum fields, authentication, audit events, downtime behavior, and correction semantics. Do not treat an undocumented endpoint or a screen scrape as a stable clinical integration. If a passport is imported into the EHR, the record should preserve its source, version, retrieval time, and status as an external information artifact rather than silently presenting it as a clinician-authored conclusion.

## 4. Technical implementation roadmap

### Phase 0 — Intended-use and clinical governance decision

**Objective:** Decide whether the first pilot is an information handoff or clinical decision support.

**Work:** Write the intended-use statement; define users, sites, product categories, source authorities, languages, and exclusions; assess medical-device and health-information obligations in the deployment jurisdiction; appoint a clinical sponsor; appoint safety, privacy, security, source, accessibility, localization, and evaluation owners; and submit the protocol to the host institution’s ethics or governance process where required.

**Deliverables:** signed intended-use statement; clinical risk classification memo; site and partner letters; responsibility matrix; draft protocol; draft incident and escalation plan; and a decision that the first release will not diagnose, treat, triage, or change clinical management.

**Timebox:** approximately 2–4 weeks after a clinical partner is identified.

### Phase 1 — Workflow and hazard analysis

**Objective:** Model the real clinic workflow before coding a clinical variant.

**Work:** Observe the existing recall-information process; identify where screenshots, phone calls, paper notes, or forwarded messages lose provenance; map trust boundaries and data flows; perform a clinical FMEA or equivalent hazard analysis; define failure severity; and identify vulnerable users, language needs, shared-device risks, and downtime procedures.

**Deliverables:** current-state and future-state workflow; data-flow diagram; hazard register; misuse and abuse cases; clinical escalation map; source register; data inventory; retention proposal; and a human-factors test plan.

**Timebox:** approximately 3–5 weeks.

### Phase 2 — Evidence contract and local prototype

**Objective:** Build a non-revocable, redacted local passport without patient identity.

**Work:** Freeze the schema and evidence classes; implement allowlisted rendering; add field-level preview and removal; preserve authority, jurisdiction, source, matched fields, timestamps, and freshness; add explicit clinical boundary copy; implement export/share in web and Expo clients; and add offline/stale behavior.

**Required technical tests:** schema validation; source-field escaping; malicious HTML/URL handling; deterministic evidence preservation; field-removal verification; no-match language; locale fallback; large text and screen-reader behavior; local deletion; service-worker and mobile-cache inspection; and export payload inspection.

**Deliverables:** versioned schema; sample fixture set; local prototype; test report; accessibility report; data-flow update; and a signed statement that the packet is non-revocable after copying.

**Timebox:** approximately 4–6 weeks.

### Phase 3 — Offline, security, and clinical usability validation

**Objective:** Establish that the local packet does not create unacceptable misunderstanding or leakage.

**Work:** Test cold start, stale data, failed refresh, reconnect, storage quota, device loss, shared devices, screenshots, browser history, clipboard, notification previews, and app-switcher images. Test mobile permission denial and manual fallback. Run object-level and input-validation tests even though the local packet has no managed access. Conduct task-based sessions with staff, caregivers, older adults, people with disabilities, and language reviewers.

**Measures:** correct identification of source authority; correct interpretation of retrieval time; correct understanding of no match and possible match; correct selection of escalation action; task completion; time; abandonment; accidental inclusion of unnecessary data; accessibility defects; translation errors; and false reassurance.

**Deliverables:** clinical usability report; privacy/security test report; localization review; accessibility evidence; updated hazard controls; and a list of unresolved risks.

**Timebox:** approximately 4–6 weeks.

### Phase 4 — Managed-capsule design and synthetic security pilot

**Objective:** Validate expiry and revocation without real patient data.

**Work:** Decide whether staff authentication, patient authentication, two-channel codes, or device-held revocation is appropriate. Implement opaque capabilities, server-side expiry, revocation, object-level authorization, rate limits, cache controls, redacted logs, source-version checks, and deletion/retention jobs. Use synthetic sources and test accounts only.

**Required tests:** guessed and neighboring identifiers; cross-user reads; unauthorized revoke; replay; concurrent access; expiry boundary and clock skew; proxy/CDN caching; link preview fetches; deep-link hijacking; malformed parameters; log redaction; restore from backup; service outage; source withdrawal; and mobile/web parity.

**Deliverables:** managed threat model; cryptographic and key-ownership decision; access-control test suite; audit/log policy; retention/deletion evidence; incident runbook; rollback plan; and synthetic pilot report.

**Timebox:** approximately 6–8 weeks.

### Phase 5 — Shadow-mode clinical pilot

**Objective:** Observe the workflow without allowing the passport to drive care decisions.

**Work:** Deploy to one or two approved sites in shadow mode. Staff may create and review passports, but the passport does not make clinical recommendations and is not the sole basis for patient action. The existing clinic workflow remains the source of truth. Use synthetic or de-identified test cases first, then a narrowly approved real-source workflow if privacy and governance gates pass.

**Monitoring:** source freshness and failures; passport creation errors; source-link failures; stale/offline displays; access and revocation errors; correction requests; unsafe wording; staff workarounds; privacy incidents; near misses; and participant complaints. The evaluation owner should review events at least weekly during the initial period.

**Deliverables:** site training record; approved standard operating procedure; weekly safety review; incident and near-miss log; usability results; and a decision memo.

**Timebox:** approximately 4–8 weeks, depending on site volume and governance approval.

### Phase 6 — Limited clinical pilot

**Objective:** Test whether the passport improves source-linked communication without increasing clinical or privacy risk.

**Work:** Expand only to the approved sites, sources, categories, roles, and languages. Keep AI translation off or optional until the deterministic/localized path passes its own gate. Require human verification before any clinical action. Maintain a direct official-source verification path and an escalation route to the clinic’s responsible professional or competent authority.

**Evaluation:** compare the passport workflow with the baseline screenshot/forwarding workflow or use a prospective stepped rollout if approved. Measure comprehension, source verification, handoff completion, appropriate escalation, time, errors, privacy exposure, and near misses. Do not claim reduced illness or improved clinical outcomes unless the study is specifically designed, approved, and powered to evaluate them.

**Deliverables:** interim evaluation; subgroup analysis; negative-result report; updated safety case; and scale, modify, pause, or terminate decision.

### Phase 7 — Controlled expansion or termination

**Objective:** Make an evidence-based decision rather than treating successful deployment as proof of scale readiness.

**Expansion options:** add a language, source, site, or product category one at a time; integrate with an approved clinical record; or introduce a managed capsule for a limited role.

**Termination or redesign options:** disable sharing; revert to local-only packets; disable AI translation; remove a source; pause a site; or withdraw the workflow if the risk, burden, or misunderstanding exceeds the approved threshold.

Every expansion must repeat the intended-use, source, privacy, safety, accessibility, localization, clinical governance, and evaluation review for the new scope.

## 5. Pilot gates and go/no-go criteria

### Gate 0 — Intended use and regulatory classification

**Go only if:** the clinical sponsor signs an intended-use statement; the product is explicitly limited to source-linked information handoff; the host institution documents whether ethics review, privacy review, medical-device assessment, or other approvals are required; and the protocol names what the product must never do.

**No-go if:** the partner expects the passport to diagnose, recommend treatment, triage, authenticate products, or alter clinical management without a new regulatory and clinical-evidence pathway.

### Gate 1 — Partner, source, and accountability readiness

**Go only if:** each source has an owner, authorized URL/feed, jurisdiction, category scope, update expectation, failure behavior, and correction route; each clinic has a named clinical sponsor and operational owner; and safety, privacy, security, accessibility, localization, and evaluation owners are named.

**No-go if:** the project cannot identify who corrects a source, handles a harmful result, responds to a patient complaint, or disables the workflow.

### Gate 2 — Data protection and minimum necessary data

**Go only if:** the data inventory distinguishes product evidence from patient identity and clinical data; the default flow excludes diagnosis, symptoms, national identifiers, and unnecessary free text; retention and deletion are approved; device, browser, log, backup, and vendor paths are documented; and the clinic approves the communication channel.

**No-go if:** the passport stores patient identifiers without an approved purpose, sends private clinical context to an AI provider, or relies on an unknown messaging or file-sharing channel for sensitive data.

NIST describes its Privacy Framework as a tool for identifying and managing privacy risk while protecting individuals, and the project should use that type of risk-management approach rather than treating a consent checkbox as the whole privacy control.[6]

### Gate 3 — Evidence integrity and deterministic correctness

**Go only if:** the schema is versioned; source authority, jurisdiction, source version, timestamps, matched fields, and limitations are preserved; the renderer is allowlisted; altered packets are rejected or visibly unverified; and the deterministic matcher passes a representative, versioned test set for every approved source/category/language.

**No-go if:** the system can silently turn a no match into safe, a possible match into confirmed, a stale record into current, or user-entered/OCR text into an official fact.

### Gate 4 — Clinical human factors and accessibility

**Go only if:** staff and target recipients can identify the authority, source time, result state, uncertainty, and next action; the workflow does not add unsafe ambiguity; screen-reader, large-text, contrast, keyboard, touch, and language tests pass for the approved scope; and staff training is documented.

The web surface should adopt a stated WCAG 2.2 target, preferably AA if feasible, while recognizing that conformance applies to complete pages and processes rather than a single component.[7] Native mobile testing must include VoiceOver/TalkBack or equivalent assistive technologies.

**No-go if:** any target group consistently interprets the passport as a product-safety certificate, cannot access the source or uncertainty, or cannot complete the handoff without unsafe assistance.

### Gate 5 — Security, access control, and managed-sharing safety

**Go for local mode only if:** the packet is clearly non-revocable, redacted, locally deletable where technically possible, and tested for leakage through share sheets, screenshots, caches, logs, notifications, browser history, and backups.

**Go for managed mode only if:** server-side authorization, expiry, revocation, replay handling, capability entropy, rate limits, cache controls, deep-link validation, log redaction, and incident response have passed synthetic tests. Android guidance warns that unsafe deep links can expose sensitive data or functions and recommends verified app links and robust input validation.[8]

**No-go if:** a local deletion action is described as remote revocation, an unverified custom URL scheme protects the workflow, a bearer link exposes private clinical information, or access control is enforced only in the client.

### Gate 6 — Downtime, source change, and incident response

**Go only if:** the clinic has a downtime procedure; online and offline states are distinguishable; stale copies show retrieval time and cannot imply current status; source correction/withdrawal is tested; and staff know how to verify directly with the responsible authority.

**No-go if:** the system displays a cached managed capsule as current without revalidation, cannot identify the source version, or has no owner for a privacy incident, unsafe explanation, source conflict, or service outage.

### Gate 7 — Shadow-mode safety and operational performance

**Go only if:** shadow-mode monitoring shows no unresolved high-severity hazard; source freshness, error, access, correction, and near-miss measures are reviewed; staff can complete the workflow within an acceptable time; and the baseline workflow is documented.

**No-go if:** staff bypass the passport because it is confusing or slow, the workflow creates duplicate or conflicting records, unsafe workarounds appear, or incident reporting is incomplete.

### Gate 8 — Limited clinical pilot decision

**Go only if:** the approved protocol is followed; patient/caregiver and staff feedback is acceptable; no high-severity unresolved incident remains; evidence and privacy controls pass; source coverage and language limitations are visible; and the evaluation owner approves the analysis plan.

**No-go if:** the passport becomes a de facto clinical decision tool, any team member markets it as a safety certification or medical device without authorization, or the data does not support the planned claims.

### Gate 9 — Expansion decision

**Go only if:** the team can show measurable improvement over baseline in source identification, uncertainty comprehension, or safe handoff completion without an unacceptable increase in time, privacy exposure, false reassurance, or near misses. Expansion must be approved for each new country, source, category, language, role, and integration.

**No-go if:** the evidence supports only technical availability but not safe use, equitable access, clinical workflow fit, or accountable operations.

## 6. Metrics and evidence package

The pilot should predefine the denominator, owner, reporting frequency, and decision threshold for each measure. Recommended measures include:

- source coverage by approved authority, category, language, and site;
- time from source update to usable display;
- provenance completeness and source-link success;
- deterministic match precision, false-negative rate, ambiguity rate, and wrong-jurisdiction rate;
- OCR field accuracy and correction rate, if OCR is enabled;
- translation or simplification error rate, if AI assistance is enabled;
- correct identification of authority, date, status, uncertainty, and next action;
- handoff completion time and abandonment;
- accessibility defects and task completion by approved user groups;
- stale/offline display rate and source-revalidation success;
- unauthorized access attempts, replay attempts, and revocation/expiry failures;
- privacy incidents, unnecessary-data inclusions, complaints, and deletion requests;
- safety incidents, near misses, unsafe reassurance, and time to detection and resolution;
- staff workload, workarounds, and support requests;
- adoption and repeat use, reported separately from safety and comprehension.

Do not use app usage, number of passports, or self-reported satisfaction as evidence of clinical benefit. If the partner later wants to evaluate health outcomes, that requires a separate protocol, ethics review, appropriate sample size and follow-up, and a design capable of supporting attribution. The IMDRF framework similarly separates technical validation from clinical validation when software has a medical purpose.[2]

The evidence package for a limited pilot should contain:

- signed intended-use and classification memo;
- clinical workflow and responsibility map;
- source register and source-change procedure;
- versioned passport schema and API contract;
- data inventory, retention/deletion plan, and privacy review;
- threat model and clinical hazard/FMEA record;
- security, authorization, deep-link, cache, and log-redaction tests;
- deterministic matching and OCR/translation evaluation, if applicable;
- accessibility and localization evidence;
- staff training and standard operating procedure;
- incident, downtime, rollback, and kill-switch exercises;
- baseline and evaluation plan;
- pilot monitoring log and near-miss register;
- go/no-go decision signed by the clinical sponsor and responsible reviewers.

NIST’s Secure Software Development Framework recommends integrating secure development practices into the software lifecycle to reduce vulnerabilities and their impact.[9] For this pilot, that means versioned release artifacts, dependency and provider records, security tests, vulnerability handling, reproducible configuration, and a rollback path—not only a pre-launch checklist.

## 7. Stop conditions and rollback

The clinical sponsor may pause the workflow immediately for a suspected harmful output, wrong source, unauthorized access, privacy incident, unsafe translation, unexplained discrepancy, or inability to verify current status. The technical operator must be able to disable managed access and AI assistance separately while leaving the ordinary official-source lookup available if that path remains safe.

Rollback should revert to the last approved release and preserve the incident record without exposing passport content. If the source is corrected or withdrawn, the source operator should be able to mark affected passports as historical, stale, or invalid for current action. Staff should be instructed to verify the current official notice and use the clinic’s established escalation route.

The project should terminate or redesign the clinical pilot if any of the following persists after remediation: target users cannot distinguish evidence from interpretation; the workflow increases unsafe reassurance; the clinic cannot maintain source and incident ownership; the managed capsule cannot guarantee access-control behavior; the privacy review cannot approve the data flow; or the operational burden causes consistent use outside the approved protocol.

## 8. Recommended first clinical deployment

The recommended first deployment is a **small, staff-mediated, local-packet pilot** at one or two sites, limited to one or two authorized recall sources and a narrow product category. It should use synthetic cases first, then carefully approved real-source cases. It should not use patient identifiers, free-text health history, automatic EHR writing, AI-generated clinical advice, or public bearer links containing private data.

The first decision should not be “Can we launch this in a hospital?” It should be “Can a named clinical team use a source-preserving handoff without confusing it with a diagnosis, safety certification, or treatment instruction?” If the answer is yes and the evidence gates pass, a managed capsule can be evaluated separately. If not, the project should remain a local, redacted communication aid until the specific failure is corrected.

## References

[1]: https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software "FDA Clinical Decision Support Software Guidance for Industry and FDA Staff"

[2]: https://www.imdrf.org/sites/default/files/docs/imdrf/final/technical/imdrf-tech-170921-samd-n41-clinical-evaluation_1.pdf "IMDRF Software as a Medical Device Clinical Evaluation"

[3]: https://www.who.int/publications/i/item/9789240029200 "WHO Ethics and Governance of Artificial Intelligence for Health"

[4]: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html "OWASP Authorization Cheat Sheet"

[5]: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html "OWASP Session Management Cheat Sheet"

[6]: https://www.nist.gov/privacy-framework "NIST Privacy Framework"

[7]: https://www.w3.org/TR/WCAG22/ "W3C Web Content Accessibility Guidelines 2.2"

[8]: https://developer.android.com/privacy-and-security/risks/unsafe-use-of-deeplinks "Android Developers Unsafe Use of Deep Links"

[9]: https://csrc.nist.gov/pubs/sp/800/218/final "NIST Secure Software Development Framework Version 1.1"
