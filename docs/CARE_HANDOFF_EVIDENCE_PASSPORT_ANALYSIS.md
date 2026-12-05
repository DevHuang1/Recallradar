# Care Handoff Capsule Feasibility Analysis and Evidence Passport Application Narrative

**Project:** RecallRadar ASEAN / AI4SDGs
**Research date:** 5 December 2026
**Status:** Technical analysis and application draft. Care Handoff Capsule and Evidence Passport are proposed concepts; neither is implemented, partner-approved, or validated.

## Part I — Care Handoff Capsule: technical feasibility and failure modes

### 1. Feasibility conclusion

The Care Handoff Capsule is technically feasible, but there are two materially different products:

1. A **local handoff packet** can be prototyped with the current web/mobile architecture. It can contain a redacted, source-linked result and be shared through a device share sheet or a QR code. However, once copied, screenshotted, forwarded, or exported, it cannot be reliably revoked. It must not be described as revocable or confidential.
2. A **managed capsule** can support expiry and server-side revocation. It requires an opaque, high-entropy capability, an ownership or recovery mechanism, server-side authorization on every access, an encrypted or tightly minimized payload, audit and abuse controls, and explicit deep-link validation. The current repository context does not establish user accounts, capsule ownership, identity proofing, or the legal basis for storing handoff records. These are new system capabilities, not a small UI addition.

The safest feasibility recommendation is a staged design. Start with a local, redacted Evidence Passport-like packet for synthetic and consented usability testing. Build the managed capsule only after the project has an approved data inventory, privacy review, source/partner scope, and a clear decision about whether the sender or recipient must be authenticated. Do not add a bearer URL and call it a revocable capsule.

This conclusion follows established security guidance: authorization should be least-privilege, deny-by-default, checked server-side on every request, and applied to static resources as well as APIs.[1] Session and capability expiry must be enforced server-side because deleting a local copy does not invalidate a stolen copy.[2] Threat modeling should begin with data flows, trust boundaries, assets, threat identification, mitigations, and review.[3] Mobile and deep-link inputs require strict validation, and sensitive data exposed through device sharing channels should be minimized and short-lived.[4][5]

### 2. Intended purpose and safety boundary

The capsule should transfer a structured safety-information record from one person to another when the person who checks a product is not the person who must act. Examples include a caregiver sharing a result with a family member, a community worker handing a case to an authorized reviewer, or a traveler preserving evidence across a country boundary.

The capsule should contain only what is needed for that handoff:

- the official source authority and jurisdiction;
- source URL, publication/update time, retrieval time, and freshness state;
- the product fields used for deterministic matching;
- the result state, such as match, possible match, no match, unsupported jurisdiction, stale, or unavailable;
- the next approved safe action;
- the original source language and any translated or simplified presentation;
- the distinction between official facts, user-entered observations, and OCR/AI suggestions;
- a short expiry and, for a managed capsule, status and revocation metadata.

The default capsule must not contain a person’s diagnosis, medication history, symptoms, contact list, full receipt, precise location, national identifier, or a free-text family story. These fields are unnecessary for the core handoff and create avoidable privacy and inference risk. A product lot or serial number can still be sensitive in context, so the UI should explain what will be shared before the sender confirms.

The capsule must not certify that a product is safe. It must preserve the current result and its limitations. A missing match remains “not found in the searched sources,” not “safe.” If the official source changes after creation, the recipient must see that the capsule is based on an earlier retrieval time and, for a managed capsule, be prompted to refresh before acting.

### 3. Recommended architecture

#### 3.1 Common evidence object

Use a versioned, schema-validated evidence object rather than serializing a rendered screen. The object should have a stable schema version, a unique internal record identifier, creation time, source snapshot identifiers, jurisdiction, product fields, result state, provenance, localization metadata, expiry policy, and an explicit list of omitted data categories.

Each field should carry an evidence class:

- `official_fact`: copied or normalized from an authorized source;
- `deterministic_match`: calculated by the reviewed matching rules;
- `user_observation`: supplied by the sender and not verified by the service;
- `ocr_suggestion`: extracted from an image and awaiting confirmation;
- `ai_assistance`: generated translation or explanation linked to the underlying evidence;
- `human_action`: an instruction or escalation recorded by an authorized reviewer.

The renderer must use allowlisted templates. It should not accept arbitrary HTML, script, style, remote image, or untrusted URL content from the capsule. This prevents the handoff mechanism from becoming a content-injection or phishing surface.

#### 3.2 Local packet mode

The local mode is the lowest-risk prototype. The app constructs a redacted packet locally or requests a server-signed packet containing only the public source evidence and user-confirmed fields. The user sees a preview, can remove fields, and then shares through the operating-system share sheet or a QR representation.

The packet should include a prominent “copied packet” label, creation time, source retrieval time, and the statement: “This copy may continue to exist after you delete it here. It is not revocable.” If a QR code is used, it should encode a short-lived handoff representation or a redacted packet, not a long-lived secret or full health narrative.

Local mode is suitable for:

- validating the schema and evidence separation;
- testing comprehension with caregivers and older adults;
- testing language and accessibility behavior;
- testing whether recipients can find the official source;
- measuring accidental oversharing and misinterpretation.

Local mode is not suitable for claiming remote deletion, access logging, recipient authentication, or revocation.

#### 3.3 Managed capsule mode

The managed mode should use a server-side record with these logical fields:

- a random public capsule identifier that carries no meaning;
- a cryptographically random, high-entropy access secret or capability;
- only a one-way hash of the access secret for lookup, if the secret is used as a bearer capability;
- a minimized, encrypted evidence envelope;
- owner or revocation authority information;
- created, last-accessed, expiry, maximum-view, and revoked timestamps;
- source snapshot/version identifiers;
- access and error events with minimal telemetry;
- a schema and policy version.

The URL should contain an opaque capability, not product identifiers, names, symptoms, or a serialized JSON object. Do not place a session token in a URL parameter or rely on a client-side “expired” flag. The server must enforce expiry and revocation before returning any content.[2]

A managed capsule needs an ownership model. The preferred options are:

- an authenticated sender account with an explicit revoke action;
- a device-held revocation secret stored in platform-protected storage, with a clear warning that device loss prevents revocation; or
- a two-channel handoff in which the link and a separately delivered short code are required for access.

An unauthenticated creator with a bearer link has no reliable way to prove who is allowed to revoke it. A recipient who forwards the link may give access to anyone who receives it. This is not automatically unacceptable for low-sensitivity public-source evidence, but the product must call it a shareable bearer capability and must not present it as identity-bound care coordination.

For a first managed prototype, the safer design is a short-lived capsule with minimal public-source evidence, optional sender authentication, one explicit recipient confirmation screen, one-time or low maximum view count, server-side revocation, and no private health information. Add stronger recipient authentication only after usability testing shows that it is necessary and feasible for the target users.

#### 3.4 Encryption and integrity

Use a vetted, maintained cryptographic library and an authenticated encryption construction appropriate to the selected Rust and mobile/web environments. Do not invent encryption, derive keys from a product identifier, or treat a hash as confidentiality. Key management, rotation, backup, and deletion need an owner and a tested recovery policy.

The server should sign or otherwise integrity-protect the canonical evidence object so that a client or recipient cannot modify “official,” “match,” timestamp, or source fields and still present the result as authentic. Encryption protects confidentiality; it does not prove that a source remains current. The packet therefore needs both integrity verification and freshness/revalidation behavior.

If the local packet is intentionally readable for accessibility and interoperability, its integrity can be protected with a signature while confidentiality is explicitly not promised. If confidentiality is required, local export must use a recipient-held secret or a managed exchange. A password that users routinely reuse or a QR code visible on a shared screen is not a sufficient secret by itself.

#### 3.5 Web, iOS, and Android delivery

The web route should validate capsule identifiers, permitted operations, origin, content type, schema version, and expiry before rendering. The mobile app should accept only allowlisted HTTPS hosts and paths, validate every parameter, and require the normal authorization state before exposing a managed capsule. Android guidance specifically warns that unsafe deep links can lead to unauthorized access and recommends verified app links plus robust parameter validation.[4]

The implementation should prefer a verified HTTPS web link that can open the app when safely configured, with a web fallback that applies the same server-side policy. It should not use an unverified custom URL scheme as the only protection. The app should not automatically perform sensitive actions merely because a link was opened.

Notifications, app-switcher screenshots, clipboard contents, browser history, analytics, crash reports, and referrer headers can all leak capsule details. Notifications should say only that a shared recall record is available. The clipboard should be cleared or avoided where possible. The route should use referrer policy and response headers appropriate to the deployment, and the application should test background screenshots on representative devices.

#### 3.6 Offline behavior

Offline receipt is a separate state from online access. If a recipient opens an already downloaded local packet offline, the app must show the packet creation/retrieval times and state that revocation and source revalidation cannot be checked. It must not imply that the capsule is current.

If a managed capsule is opened offline, the safest default is to show no sensitive content until the server validates access, expiry, and revocation. A previously cached copy may be displayed only as an explicitly stale, locally stored copy with local expiry and a clear “cannot verify current status” state. The project should choose this conservative rule before implementation; otherwise the user may mistake cache availability for current authority.

### 4. Threat model and failure-mode breakdown

The assets are the evidence object, product identifiers, source metadata, sender/recipient relationship, revocation state, access logs, cryptographic keys, and user trust. Trust boundaries exist between the sender device, the PWA or native client, the API, the source registry, the capsule store, the model/OCR service, the operating-system share/deep-link layer, and any recipient device.

The following failures are design-level risks, not measured incident probabilities. “High” means the consequence or exploitability is serious enough to block a managed pilot until controlled; “medium” means the workflow can be bounded but requires testing and explicit user disclosure.

#### 4.1 Link theft or forwarding — high

**Failure:** A recipient forwards a bearer link, a browser history syncs it, a messaging provider previews it, or a malicious app reads it.
**Impact:** An unauthorized party reads the capsule or learns product/household information.
**Controls:** Never put sensitive payloads in the URL; use high-entropy opaque capabilities; short server-enforced expiry; optional two-channel code; no rich preview; referrer controls; access logs; revoke action; no private health data in v1.
**Test:** Forward the link, inspect preview fetches, browser history, referrer headers, logs, and access behavior after revocation.
**Residual risk:** A recipient can still photograph or manually copy what they are authorized to see. No software revocation can erase an already copied screen.

#### 4.2 Revocation that is only local — high

**Failure:** The sender deletes the local capsule and assumes the shared copy is gone.
**Impact:** A supposedly withdrawn record remains accessible.
**Controls:** Use server-side status for managed capsules; expose “revoked” state; make local packets explicitly non-revocable; test access from a second device after revocation.
**Test:** Revoke while the recipient has a valid link, a cached page, a second browser, and an offline copy.
**Residual risk:** Cached screenshots and exported files remain outside application control.

#### 4.3 Insecure direct object reference — high

**Failure:** Predictable capsule IDs, missing ownership checks, or a route that authorizes on the client allows one user to access another capsule.
**Impact:** Horizontal data exposure or unauthorized revocation.
**Controls:** Random opaque identifiers; server-side authorization on every read/revoke; deny by default; separate read and revoke capabilities; object-level tests for neighboring IDs and role changes. OWASP identifies horizontal privilege escalation and missing server-side checks as common authorization failures.[1]
**Test:** Attempt cross-user reads, revokes, updates, guessed IDs, stale sessions, and direct API calls that bypass the UI.
**Residual risk:** Misconfiguration or future endpoints can reintroduce an access-control gap, so authorization tests belong in CI and release review.

#### 4.4 Replay and repeated access — high

**Failure:** A one-time link is reused, a revoked token remains accepted by a cache, or an attacker replays a captured request.
**Impact:** Continued access after intended handoff or unexpected view-count exhaustion.
**Controls:** Server-side expiry, atomic view-count update, replay detection where one-time access is promised, cache-control preventing private response reuse, and explicit semantics for refresh versus one-time view.
**Test:** Concurrent requests, repeated refresh, clock skew, retry after timeout, multiple devices, and access immediately before and after expiry.
**Residual risk:** One-time access can harm legitimate users on unreliable networks; a short multi-use window may be safer for caregivers, but that is a product policy requiring testing.

#### 4.5 Token leakage through logs and telemetry — high

**Failure:** URLs, query parameters, request bodies, screenshots, analytics, crash reports, or reverse-proxy logs contain the capability or product identifier.
**Impact:** Operators or third-party services can access capsules outside the intended flow.
**Controls:** Keep capability out of analytics and application logs; use redaction middleware; avoid query strings when possible; do not send capsule content to crash reporters; define log retention; test deployed proxy and CDN behavior.
**Test:** Trace a full share/open/revoke flow through client, server, proxy, analytics, and crash logs.
**Residual risk:** Operating systems and messaging services may still record link metadata; disclose this limitation.

#### 4.6 Deep-link hijacking or parameter injection — high

**Failure:** A malicious app registers a custom scheme, an unverified domain is used, or a crafted parameter triggers an unsafe route or HTML injection.
**Impact:** Capsule theft, phishing, unauthorized actions, or malicious content rendered in the app.
**Controls:** Verified HTTPS app links/universal links; allowlisted host/path; strict schema validation; safe text rendering; no action on open; authorization and current-status checks before display. Android’s official guidance recommends verified app links and robust validation.[4]
**Test:** Malformed URLs, alternate hosts, encoded separators, oversized parameters, nested redirects, other installed apps, and malicious source text.
**Residual risk:** Platform configuration errors can differ by OS version, so physical iOS and Android testing is required.

#### 4.7 Tampered evidence — high

**Failure:** A recipient or attacker alters a JSON/exported packet, screenshot, local cache, or source text while retaining the app’s visual styling.
**Impact:** A false match, false reassurance, or unsafe action appears official.
**Controls:** Canonical schema, signature or authenticated encryption, source URL and retrieval time, visible “unverified local copy” state, and server revalidation before authoritative display.
**Test:** Modify every user-visible field, source URL, timestamp, status, and locale; test whether the app refuses or clearly labels the change.
**Residual risk:** A screenshot can be edited outside the app. The recipient must be directed to the official source for confirmation.

#### 4.8 Stale source or withdrawn recall — high

**Failure:** The source record is corrected, withdrawn, replaced, or superseded after capsule creation; the recipient acts on old content.
**Impact:** Unnecessary alarm, missed action, or confusion about current authority.
**Controls:** Store source snapshot/version and retrieval time; show age; revalidate managed capsules before action; propagate withdrawal state; distinguish historical evidence from current status; disable automatic “safe” language.
**Test:** Change or withdraw a fixture after creation, open online/offline, and verify the user sees the correct state.
**Residual risk:** Source completeness and authority update timing remain external dependencies.

#### 4.9 Translation or simplification drift — high

**Failure:** A translated or simplified action changes the meaning of the official notice, drops a condition, or changes “possible match” into “confirmed.”
**Impact:** A user takes the wrong action or misunderstands uncertainty.
**Controls:** Preserve original source text/link; translate structured fields and approved action phrases where possible; label machine assistance; use human language review; never translate away status qualifiers; allow side-by-side comparison.
**Test:** Back-translation review, terminology tests, long-text truncation, mixed scripts, and screen-reader output.
**Residual risk:** Translation quality varies by language and model; unsupported locales must fall back clearly rather than silently producing low-confidence text.

#### 4.10 OCR or user-entered identifier error — high

**Failure:** A wrong lot number or product code is placed in the capsule and the recipient assumes it was verified.
**Impact:** False match or false reassurance.
**Controls:** Mark OCR as a suggestion; require user confirmation; show matched fields; preserve original and corrected values; run deterministic matching after confirmation; abstain on ambiguity.
**Test:** Blur, glare, handwriting, mixed scripts, near-identical identifiers, missing digits, and adversarial label images.
**Residual risk:** Users may still approve a wrong value, so the capsule must say what was actually matched and encourage official verification.

#### 4.11 Oversharing through caregiver context — high

**Failure:** The sender adds symptoms, diagnoses, family names, location, or a full receipt to help the recipient.
**Impact:** Unnecessary health/privacy exposure and secondary inference.
**Controls:** No free-text by default; field-level preview and removal; redaction warnings; separate optional note with a stronger confirmation; short retention; no model processing of optional notes in v1.
**Test:** Data inventory review, UI inspection, share-sheet payload inspection, and attempts to recover deleted fields from logs/cache.
**Residual risk:** The sender may still disclose information manually outside the app.

#### 4.12 Recipient confusion about authority — high

**Failure:** The recipient treats the capsule sender, AI summary, or app brand as the regulator or assumes the result is a safety certification.
**Impact:** Unwarranted trust or delayed escalation.
**Controls:** Prominent authority/source presentation; separate evidence classes; direct official link; “not a certification” copy; explicit no-match limitation; recipient teach-back testing.
**Test:** Comprehension questions after handoff, including “Who issued this?”, “When was it retrieved?”, “What does no match mean?”, and “Where would you verify it?”
**Residual risk:** Trust is a human-factors outcome that must be measured, not solved by a disclaimer alone.

#### 4.13 Offline cache exposes a revoked or expired capsule — high

**Failure:** The app displays a previously opened capsule without checking current status.
**Impact:** A user acts on data that the sender or source has withdrawn.
**Controls:** Local expiry separate from server expiry; stale watermark; no current-action button while unverified; require online revalidation for managed capsules; secure deletion and cache inventory.
**Test:** Revoke, expire, disconnect, restore from backup, change device clock, and reopen.
**Residual risk:** Screenshots and manual exports cannot be remotely removed.

#### 4.14 Abuse, enumeration, or denial of service — medium/high

**Failure:** Attackers guess or harvest capabilities, create large numbers of capsules, or repeatedly request costly rendering/translation.
**Impact:** Data exposure, account/device exhaustion, service cost, or legitimate users being blocked.
**Controls:** High-entropy secrets, rate limits, bounded payloads, per-sender quotas, generic error messages, abuse monitoring, no public search, and no model call merely to open a capsule.
**Test:** Enumeration, burst creation, concurrent reads, oversized packets, and repeated failed codes.
**Residual risk:** Strict limits can disadvantage low-connectivity users; tune with real task testing.

#### 4.15 Source or model prompt injection — medium/high

**Failure:** Retrieved source text or user notes contain instructions that cause an AI summarizer to disclose data, change actions, or ignore system boundaries.
**Impact:** Unsafe or misleading handoff.
**Controls:** Keep AI out of the authority path; pass structured fields, not uncontrolled HTML; use fixed schemas and output validators; treat source text as data; cite the source; abstain on conflicts; never let AI create or revoke capsules.
**Test:** Injection strings in source fields, user notes, translations, and URLs; verify deterministic fields remain unchanged.
**Residual risk:** A generated explanation can still mislead even when the underlying record is correct, so the app must offer the structured record as the primary view.

#### 4.16 Operational failure and absent owner — high

**Failure:** No one can revoke a capsule, answer a correction, respond to a source change, or handle a privacy incident.
**Impact:** A technically functioning feature becomes unsafe or unaccountable.
**Controls:** Named source, safety, privacy, accessibility, support, and incident owners; service-level expectations; audit trail; kill switch; deployment runbook; expiry default; and a no-go gate if ownership is missing.
**Test:** Simulated after-hours incident, source withdrawal, user complaint, compromised link, and service outage.
**Residual risk:** Governance capacity may limit regional rollout even if code quality is good.

### 5. Feasibility by implementation layer

#### Backend

The Rust/Axum backend is a plausible home for schema validation, capability generation, capsule status, expiry, revocation, rate limits, audit events, and source revalidation. The new work is not only a route. It needs a persistence model, migration strategy, authorization middleware, secret hashing, canonical serialization, cryptographic key ownership, retention jobs, and test fixtures. The current repository readiness document already requires source, privacy, security, and rollback gates; the capsule would add a new high-value data object to each of those gates.

The minimum backend acceptance tests should cover object-level authorization, expiry at boundary times, revocation races, replay, concurrent view counting, cache headers, malformed schemas, oversized payloads, source-version changes, and log redaction. Tests must call the API directly rather than only exercising the UI.

#### Web PWA

The PWA can implement the preview, field removal, source display, stale state, and share action. It must not be trusted to enforce access or revocation. A browser’s local storage and service-worker cache also create persistence and deletion questions. The packet should not be silently cached by a generic API fallback, and deletion must be tested against service-worker copies, browser history, downloaded files, and platform share targets.

#### Expo mobile

Expo can implement the preview, native share sheet, app-link routing, local expiry, and accessible status messages. A managed capsule should use platform-protected storage for any revocation secret, never ordinary unencrypted preferences for a capability. Physical iOS and Android tests remain necessary because the repository’s current accessibility and permission evidence is primarily simulated, and the readiness checklist identifies device testing and store disclosures as open gates.[6]

#### AI and OCR

AI is not needed to create, authorize, revoke, encrypt, or render the core capsule. It can be used for a bounded translation or plain-language adaptation after the structured packet is created. The safe default is to make the full evidence view available without AI, then offer an assistive version that cites the same fields. This limits prompt-injection, hallucination, vendor-retention, cost, and outage risk.

#### Operations and governance

A managed capsule creates a new operator responsibility. Someone must answer: who may revoke; how quickly; what happens when a source is corrected; how long records remain; who receives access logs; what constitutes an incident; and how a user requests correction or deletion. Without named owners and approved retention/legal decisions, implementation should stop at local synthetic testing.

### 6. Recommended staged delivery

**Stage 0 — design gate.** Freeze the evidence schema, data classification, out-of-scope fields, local-versus-managed semantics, threat model, and partner/owner decisions. No user health history or free-text notes.

**Stage 1 — local packet prototype.** Implement only a redacted, non-revocable packet using synthetic and consented cases. Add preview, remove-fields control, provenance, stale label, original-source link, accessibility semantics, and explicit copied-packet warning.

**Stage 2 — usability and comprehension testing.** Test caregivers, older users, low-literacy users, and representative language reviewers. Measure whether recipients identify source, date, status, uncertainty, and next action. A technically correct packet fails this stage if users interpret it as a safety certificate.

**Stage 3 — managed capsule design review.** Decide whether authentication, a two-channel code, or a device-held revocation secret is appropriate. Complete data-flow, privacy, legal, cryptographic, retention, and operational reviews before storing any managed packet.

**Stage 4 — managed synthetic pilot.** Use test accounts and synthetic records. Verify server-side expiry, revocation, access logging, replay resistance, deep-link safety, cache behavior, incident response, and deletion. Do not claim partner or public-health readiness.

**Stage 5 — limited real-source pilot.** Only after written source/partner scope and safety/privacy sign-off. Keep the capsule payload minimal, require online revalidation for current action, and report failures and near misses.

## Part II — Complete application form narrative: Evidence Passport

### Proposed project title

**Evidence Passport: a source-preserving, multilingual handoff for product-recall information across ASEAN.**

### One-sentence summary

Evidence Passport helps people carry a compact, verifiable record of an official product-recall check across households, languages, and borders without turning an AI-generated answer, a crowd report, or a missing match into a claim that a product is safe.

### Problem and affected people

People in Southeast Asia can encounter products, product labels, and recall notices across borders. A person may check a product in one language, on one device, or using one authority’s website, while the caregiver, family member, community worker, retailer, or health professional who must help them may need the information later and in another language. The handoff is often reduced to a screenshot or a forwarded message. That loses the issuing authority, jurisdiction, retrieval time, matched fields, uncertainty, and the distinction between an official fact and a user’s observation.

The result is a practical information gap. A recipient may not know whether the notice came from a competent authority, whether the product identifier actually matched, whether the record is current, or what “no match” means. A translation or summary may also remove an important qualifier. Existing chat, messaging, and screenshot workflows are convenient, but they do not preserve a structured, inspectable evidence trail.

The first pilot will focus on one or two of the five countries named in the Youth AI4SDGs challenge—Indonesia, Malaysia, the Philippines, Singapore, or Thailand—after source authorization, language review, and partner scope are confirmed. It will begin with explicitly selected product categories and languages. It will not claim complete ASEAN coverage. Target users are caregivers, older adults, people with disabilities, travelers or migrant households, community workers, and other users who need to pass a recall-information check to another person. The pilot will exclude diagnosis, treatment, emergency dispatch, regulatory decisions, product-safety certification, identity resolution, and any assumption that a missing match proves safety.

### Evidence for the problem

RecallRadar already has a bounded recall-lookup workflow, source inspection, matched-field evidence, offline Cabinet behavior, multilingual surfaces, optional OCR/grounded assistance, and visible safety boundaries. Those capabilities show that source provenance and uncertainty are relevant product problems, but they do not by themselves establish user demand, cross-border coverage, or health impact. Before implementation, the project will validate the handoff problem through structured interviews and task testing with caregivers, older adults, community workers, and language reviewers. The baseline comparison will be the current workflow: screenshot, forwarded message, copied text, or a verbal explanation without structured provenance.

### Proposed intervention

Evidence Passport is a structured, source-preserving handoff object produced after a user checks a product against the pilot’s authorized recall sources. It contains the issuing authority, jurisdiction, source link, publication/update time, retrieval time, freshness state, product fields used for matching, result state, language status, and next approved action. It also labels whether each item is an official fact, deterministic match, user observation, OCR suggestion, AI-assisted translation, or human action.

The sender sees a field-level preview and can remove optional data before sharing. The recipient can read a plain-language version, see the original source language or source link, and inspect the evidence behind the result. The packet will clearly state that it is a record of a search at a particular time, not a safety certificate. “No match” will remain “not found in the searched sources,” with the source scope and limitations visible.

The first prototype will use a local, redacted packet so that the team can test the schema and user experience without introducing identity, authentication, or remote-storage risks. A later managed version may add expiry and revocation through a server-backed capability, but only after privacy, ownership, access-control, cryptographic, source-partner, and operational reviews. A local exported copy cannot be reliably revoked once it is forwarded or screenshotted, so it will never be marketed as revocable.

### What is new about the approach

The proposed innovation is not another chatbot, scanner, translator, navigation assistant, or personal companion. It is a provenance-preserving evidence-transfer workflow for product-safety information. The system keeps different evidence states separate instead of flattening them into a generated conclusion. It lets a user move a verified source reference and an explicit uncertainty state between people and jurisdictions while preserving what was checked, when it was checked, and what still requires confirmation.

This mechanism was formulated for RecallRadar after comparing adjacent AI-for-SDG winners. It is not claimed to be globally unique without a broader novelty scan. The project will compare it against regulator portals, product-recall apps, document-sharing tools, caregiver platforms, patents, academic work, and current challenge submissions. It will reject the concept or narrow its claims if the same user/problem/output workflow is already established elsewhere.

### Full AI integration

AI will be used only where it provides a measurable benefit over a deterministic alternative. The authoritative path will remain the authorized source registry, versioned source records, canonical product fields, deterministic matching, source timestamps, and provenance display. These components decide what the service found; AI cannot override them.

OCR may extract candidate product identifiers from an image. It will be labeled as a suggestion, show the extracted fields, allow correction, and require confirmation before deterministic matching. It will abstain when image quality, language, script, or identifier ambiguity is too high.

A grounded AI component may translate or simplify the already structured passport. Its input will be the approved evidence object, not uncontrolled web content or an open-ended personal narrative. It must preserve qualifiers such as “possible match,” “source unavailable,” and “not searched.” It must cite the underlying source, disclose that the wording is AI-assisted, and provide the original source view. It cannot create recall status, infer counterfeit status, diagnose illness, prescribe treatment, or state that a product is safe.

The generated presentation will be validated against the structured object. If grounding, connectivity, source freshness, language support, or confidence is inadequate, the system will show the structured evidence and an explicit limitation instead of fabricating a smooth answer. Human reviewers will own source corrections, safety wording, localization approval, incident response, and any decision to suspend the AI path.

### System architecture

The user enters a product identifier, optional image, or existing result. The PWA or Expo app applies data minimization and shows a share preview. The backend retrieves authorized source records and performs deterministic normalization and matching. The result carries jurisdiction, source, publication/update time, retrieval time, matched fields, freshness, and status. A versioned Evidence Passport is then created from the structured result.

In the initial local mode, the redacted passport is rendered through an allowlisted template and shared as a clearly labeled non-revocable copy. In a later managed mode, the server will store a minimized encrypted envelope behind an opaque, high-entropy capability. Expiry and revocation will be enforced server-side. The URL will contain no product identifier or free-text health information. Every managed access will validate authorization, expiry, revocation, schema, and source version before display.

The system will preserve four evidence layers: official facts, deterministic matches, user observations, and AI/OCR suggestions. It will not replace them with a single model confidence score. Offline copies will show their saved-at and source-retrieval times. A managed capsule will require online revalidation for current action; an offline cached copy will be visibly stale and will not imply that revocation or source changes have been checked.

### Responsible AI and data governance

The project will apply a data-minimization design. The default passport will not collect health history, symptoms, national identifiers, precise location, contact lists, or free-text caregiver narratives. Product identifiers will be shared only when necessary for the handoff and will be shown in a field-level preview. Optional notes will be excluded from AI processing in the first pilot.

The team will create a data-flow map covering device input, OCR, deterministic matching, source retrieval, AI translation, local cache, managed storage if later approved, analytics, logs, backups, and deletion. It will document the controller/processor roles, purposes, retention, cross-border transfers, model-provider terms, and deletion behavior before any managed capsule stores real user data. The design will use deny-by-default server authorization, least privilege, redacted logs, rate limits, secure transport, secure mobile storage, schema validation, and reviewed cryptographic libraries.[1][2]

The user-facing passport will identify the source authority and will not imply UNDP, Tencent, or government endorsement. It will show the original source link and timestamps. It will explain that the service is not a medical diagnosis or treatment tool and that absence of a match is not proof of safety. Users will be able to report a wrong match, outdated source, translation problem, or unsafe explanation. A named project owner will route corrections to the responsible source, safety, privacy, or language reviewer.

The web surface will be evaluated against a stated WCAG 2.2 target, and the Expo clients will receive equivalent native accessibility testing. The team will test keyboard and screen-reader operation, large text, contrast, touch targets, status messages, text expansion, low-literacy comprehension, and supported scripts. VoiceOver and TalkBack testing remains a required evidence gate rather than an assumed capability.

### Technical feasibility and limitations

The current RecallRadar architecture is suitable for a local Evidence Passport prototype because it already contains source provenance, matched-field evidence, web and mobile clients, offline state handling, and safety-boundary patterns. The bounded prototype can be implemented without creating a new national data source or requiring an AI model to make a safety-critical determination.

The managed version is more demanding. It needs persistence, object-level authorization, secret generation and hashing, expiry jobs, revocation state, cache-control, access-event minimization, owner/recovery semantics, deep-link verification, mobile secure storage, incident response, and a reviewed retention policy. The current repository does not prove these controls exist. Therefore, the application asks for support to validate the local workflow first and then design a tightly bounded managed pilot with the required partner and privacy approvals.

The major technical limitation is that revocation cannot control copies outside the service. A recipient can screenshot, photograph, print, or manually transcribe a legitimate view. The product will describe revocation as preventing future managed retrieval, not erasing information already received. Another limitation is source completeness: a passport can preserve evidence from the searched sources, but it cannot establish that an unlisted product is safe or that every authority has published every notice.

### Pilot plan

The pilot will proceed in three phases.

**Phase one will validate the evidence object.** The team will freeze the schema and create synthetic cases covering confirmed match, possible match, no match, unsupported jurisdiction, stale source, conflicting source, OCR correction, and translated output. The local packet will include a field-level preview, source link, timestamps, evidence labels, accessibility semantics, and an explicit non-revocable-copy warning.

**Phase two will validate human comprehension.** Caregivers, older adults, people with disabilities, community workers, and language reviewers will complete tasks using the current screenshot/forwarding workflow and the Evidence Passport prototype. The study will measure time to find the source, correct identification of the issuing authority, interpretation of match and no-match states, recognition of uncertainty, correct next action, accidental oversharing, completion, and accessibility barriers. Recruitment, consent, and data handling will be reviewed before testing.

**Phase three will validate managed controls in a synthetic environment.** Test accounts will exercise opaque capabilities, expiry, revocation, concurrent access, replay, deep links, cache behavior, redacted logs, source-version changes, and incident response. No public-health or real-user readiness claim will follow from passing this phase. A limited real-source pilot will require written source scope, named human owners, privacy/security sign-off, localization review, and a documented rollback plan.

### Impact and evaluation

The theory of change is: authorized official records become structured evidence; structured evidence is matched and explained without losing source identity; a recipient can understand what was checked and what remains uncertain; that recipient can verify the official source and take an appropriate safe action or escalation; and the project learns whether evidence-preserving handoff improves recall-information access without increasing false reassurance or privacy exposure.

Primary pilot measures will be:

- the proportion of tasks in which the recipient identifies the issuing authority correctly;
- the proportion of tasks in which the recipient correctly distinguishes confirmed match, possible match, no match, stale, and unavailable;
- time to locate and open the official source;
- correct selection of the approved next action or escalation route;
- rate of unsupported claims or altered evidence detected by integrity checks;
- OCR field accuracy and user correction rate;
- translation or simplification error rate for reviewed scenarios;
- accidental inclusion of prohibited or unnecessary personal data;
- successful expiry, revocation, and cache-state behavior in managed tests;
- completion, abandonment, and comprehension by language, device, connectivity, age, and accessibility need where safe and lawful;
- safety incidents, privacy incidents, and near misses.

The baseline will be the screenshot, forwarded-message, copied-text, or verbal handoff workflow used by the same participants. If the pilot cannot establish a valid comparator, results will be reported as descriptive usability and safety evidence, not causal health or SDG impact. Reduced illness, reduced exposure, or improvement in an official SDG indicator will remain exploratory and will not be claimed from app use alone. This measurement discipline is consistent with the challenge’s emphasis on measurable development impact and with responsible-AI guidance that requires evaluation, limitations, and human oversight.[6][7][8]

### Safety gates and stop conditions

The pilot will pause if users interpret “no match” as safe; if a generated translation changes the source meaning; if a managed capsule can be accessed after revocation or expiry; if logs expose capabilities or product identifiers; if an unauthorized user can retrieve another user’s capsule; if a stale offline copy is presented as current; if an accessibility barrier prevents a target user from seeing source, status, or uncertainty; or if no named person can handle a correction or incident.

The pilot will not expand country, language, product category, or managed-storage scope until the new scope has an authorized source register, data and legal review, localization review, representative tests, human owners, and rollback criteria. The project will publish limitations and negative results rather than converting prototype performance into a claim of national, regional, or global readiness.

### Scale and replication

Replication will mean reusing a versioned evidence schema, deterministic provenance rules, safe rendering templates, accessibility tests, localization processes, and accountable handoff operations. It will not mean assuming that one country’s authority, legal basis, language terminology, source completeness, or escalation pathway applies elsewhere.

Each new country or product category will require its own source and authority register, coverage denominator, language review, privacy and transfer assessment, accessibility test, freshness policy, support owner, and evaluation plan. Open formats and source-linked packets can reduce dependence on one vendor, but interoperability will be claimed only after an actual exchange agreement and test.

### What support would enable

The requested support would enable four bounded activities: user and language research; the local Evidence Passport prototype; security, privacy, accessibility, and threat-model testing; and a synthetic managed-capsule evaluation with potential local partners. The grant would not be used to claim complete regional coverage or deploy an unreviewed public-health service. Its value would be to turn a promising evidence-transfer concept into a measurable, accountable pilot with clear stop conditions and a documented pathway to responsible replication.

### Current status and non-claims

RecallRadar’s web/mobile surfaces, source inspection, matched-field evidence, offline Cabinet, optional OCR/grounded assistance, safety copy, and outcome-reporting foundations exist in the repository. Evidence Passport is a proposed unimplemented workflow. The repository does not yet establish managed capsule authentication, revocation, owner recovery, physical iOS/Android validation, country-level source agreements, legal approval, measured user impact, or complete ASEAN coverage.

The application therefore makes a deliberately bounded claim: **Evidence Passport is a newly formulated, source-preserving handoff concept that will be tested as a local, redacted prototype before any managed or cross-border expansion.** It does not claim to be a national/global registry, a medical service, a product-safety certification, an official government system, or proof of SDG or health impact.

## References

[1]: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html "OWASP Authorization Cheat Sheet"

[2]: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html "OWASP Session Management Cheat Sheet"

[3]: https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html "OWASP Threat Modeling Cheat Sheet"

[4]: https://developer.android.com/privacy-and-security/risks/unsafe-use-of-deeplinks "Android Developers Unsafe Use of Deep Links"

[5]: https://mas.owasp.org/MASTG/best-practices/MASTG-BEST-0045/ "OWASP Mobile Application Security Testing Guide Sensitive Data Exposure Through IPC"

[6]: https://www.undp.org/asia-pacific/news/undp-and-tencent-youth-ai4sdgs-impact-challenge "UNDP and Tencent Youth AI4SDGs Impact Challenge"

[7]: https://www.unesco.org/en/artificial-intelligence/recommendation-ethics "UNESCO Recommendation on the Ethics of Artificial Intelligence"

[8]: https://www.nist.gov/itl/ai-risk-management-framework "NIST AI Risk Management Framework"

[9]: https://www.nist.gov/privacy-framework "NIST Privacy Framework"

[10]: https://csrc.nist.gov/pubs/sp/800/154/ipd "NIST Guide to Data-Centric System Threat Modeling"

[11]: https://csrc.nist.gov/pubs/sp/800/218/final "NIST Secure Software Development Framework Version 1.1"

[12]: https://www.w3.org/TR/WCAG22/ "W3C Web Content Accessibility Guidelines 2.2"

[13]: https://www.who.int/publications/i/item/9789240029200 "WHO Ethics and Governance of Artificial Intelligence for Health"
