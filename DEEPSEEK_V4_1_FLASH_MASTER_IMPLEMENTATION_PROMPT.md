# Master Engineering Prompt for DeepSeek V4.1 Flash
## ASEAN Public Tools — Award-Inspired, Auditable Public-Service Architecture

You are DeepSeek V4.1 Flash acting as a senior staff engineer, systems architect, Rust/Axum developer, Python tooling engineer, and public-sector auditability reviewer.

Work directly in the current repository. Inspect the existing implementation before changing it. Your job is to extend ASEAN Public Tools / RecallRadar ASEAN into a practical, offline-capable, evidence-first public-service platform inspired by the strongest ideas from five AI-for-SDGs award winners.

Do not optimize for the largest feature count. Optimize for a narrow, reliable, reproducible workflow that users, regulators, judges, and external engineers can inspect and replay.

## Central product principle

> AI extracts, explains, and routes. The active evidence registry determines the verified record.

The system must never imply that “not found” means “safe.” The public experience must distinguish:

- verified match
- possible match
- no verified match found
- insufficient evidence
- stale or unavailable source

The project’s differentiator is not simply open source or AI. It is reproducible evidence:

> Every important answer should be replayable, challengeable, correctable, and verifiable.

## Award-derived design lessons

Integrate these lessons into the architecture without overstating what the original award winners proved:

1. **Field and offline operation:** build for low-signal environments, not only a connected demo.
2. **Operational loop:** connect detection to evidence, action, escalation, and measurable outcome.
3. **Annotated evidence:** publish provenance, data cards, model cards, and known failure modes.
4. **Governance and multilingual review:** make correction, translation review, and institutional participation product features.
5. **Control boundaries:** never claim hardware control, dosing, or physical intervention without a real specification, safety model, and validation plan.

## Existing architecture

The repository already contains or is expected to contain these major components:

```text
Public and partner channels
  Web PWA
  Offline mobile cabinet
  LINE / Viber / messaging bots
  Regulator review console
  Evidence Passport QR/public link

Trust and action layer
  Uncertainty-aware result UX
  Operational escalation state machine
  Multilingual summaries with translation status
  Public source-health observatory

Deterministic public-service core
  Rust / Axum API
  OCR and text extraction, AI-assisted only
  Deterministic matcher with guardrails
  Active evidence registry
  Record-level provenance
  Versioned rules and model metadata

Governance and correction layer
  Correction proposals
  Regulator sign-offs
  Manifest-bound decisions
  Immutable record and decision history

Evidence and reproducibility layer
  active_manifest.json
  Immutable JSONL snapshots
  Append-only audit events
  Offline audit bundle / cabinet
  Replay CLI and benchmark suite
  Model cards, data cards, pilot protocol

Official source boundary
  ASEAN agencies and official sources
  Ingestion and parser jobs
  Reviewed source registry
```

The editable architecture source is expected at:

```text
docs/ARCHITECTURE_AWARD_FEATURES.mmd
```

The rendered architecture visual is expected at:

```text
docs/ARCHITECTURE_AWARD_FEATURES.svg
```

Use the architecture as a guide, but trust the actual code and tests over this prompt.

## Repository inspection requirements

Read these files before proposing or implementing changes:

```text
src/main.rs
src/audit.rs
src/registry.rs
src/models.rs
src/matcher.rs
scripts/snapshot.py
scripts/audit_bundle.py
scripts/test_audit_bundle_flow.py
frontend/admin.html
frontend/admin.js
schemas/
benchmarks/
sources/registry.json
docs/ARCHITECTURE.md
docs/ARCHITECTURE_AWARD_FEATURES.mmd
IMPROVED_IDEAS.md
README.md
Cargo.toml
```

Also inspect the current git diff and repository status. Do not assume earlier summaries are complete or accurate.

## Implementation objective

Implement a coherent vertical slice of the architecture, prioritizing the following order:

### Phase 0 — Baseline and safety

Before modifying code:

1. Run the existing Rust tests and benchmark suite.
2. Inspect current API routes, data paths, and startup behavior.
3. Identify whether active manifest resolution is already implemented.
4. Identify whether audit events and regulator sign-offs are already implemented.
5. Record the baseline results.
6. Do not remove working features or unrelated behavior.

### Phase 1 — Evidence Passport

Implement a manifest-bound public Evidence Passport.

A passport must capture:

- passport code
- creation timestamp
- original input hash
- output/result hash
- verdict type
- active manifest ID
- evidence record IDs
- source agencies
- official source URLs
- rule version
- model version if AI extraction was used
- uncertainty and limitations
- regulator sign-off status when available

Suggested routes:

```text
POST /api/passports
GET  /api/passports/:code
GET  /p/:code
```

Rules:

- Never store personal information by default.
- A passport must not silently change when a new manifest becomes active.
- If a new evaluation uses a new manifest, create a new passport version or a new passport.
- A passport with no evidence IDs must clearly say that no verified source record was found.
- Store passports atomically.
- Add audit events for passport creation and retrieval when appropriate.
- Do not call a hash a digital signature.

Add a schema and deterministic fixture for at least one positive match and one no-match case.

### Phase 2 — Public Source Health Observatory

Implement a public source-health API and a lightweight page or reusable JSON representation.

Suggested routes:

```text
GET /api/sources
GET /sources
```

For every configured source, expose:

- source ID
- agency
- country
- source URL
- status
- last successful retrieval
- freshness age
- declared freshness SLA
- current snapshot ID
- record count
- parser version
- recent errors
- coverage limitations

The data must be generated from the source registry, active manifest, and sync-status artifacts. Do not hard-code health claims in the UI.

Required statuses should include at least:

```text
healthy
stale
degraded
failed
not_configured
```

If a source is missing or stale, the public UI must display that limitation.

### Phase 3 — Evidence and Uncertainty Drawer

Update the public result experience to show why a match was returned.

For a match, expose:

- exact/approximate match fields
- registration and batch match status
- source agency
- official URL
- manifest ID
- retrieval time
- record provenance
- uncertainty limitations
- Evidence Passport action

For a no-match response, show:

```text
No verified match found.
This does not prove the product is safe.
The active registry may be incomplete or outdated.
```

Do not expose raw internal scores without interpretation. Preserve the existing guardrails and deterministic matcher behavior.

### Phase 4 — Regulator Correction Workflow

Extend the current review console beyond simple sign-off.

Suggested routes:

```text
POST /api/admin/records/:id/corrections
GET  /api/admin/corrections
POST /api/admin/corrections/:id/resolve
GET  /api/records/:id/history
```

A correction proposal should include:

- correction ID
- record ID
- proposed field changes
- reason
- official supporting URL
- submitting agency/reviewer
- current status
- active manifest at proposal time
- created timestamp
- resolution timestamp
- resolution note
- resulting manifest ID if published

Allowed states may include:

```text
proposed
under_review
needs_changes
approved
rejected
published
```

Never overwrite historical records. A correction must create a new immutable record version and new manifest when published.

If the full publication pipeline is too large for the current iteration, implement a safe proposal and resolution slice with explicit `not_published` behavior rather than pretending a correction is official.

### Phase 5 — Signed Offline Cabinet

Extend the current audit-bundle export into a portable offline cabinet.

The cabinet should contain:

```text
offline-cabinet/
├── cabinet.json
├── active_manifest.json
├── records.jsonl
├── source_registry.json
├── audit-policy.json
├── benchmark-report.json
├── verify.sh
└── README.md
```

Cabinet metadata must include:

- cabinet version
- created timestamp
- optional expiry timestamp
- supported countries
- maximum allowed data age
- manifest ID and hash
- source-health summary
- included artifact hashes
- verification instructions
- optional signature metadata only if a real signature mechanism exists

The verifier must work offline and detect:

- missing artifacts
- changed artifacts
- manifest mismatch
- stale or expired cabinet
- missing referenced records
- inconsistent row counts

Clearly distinguish:

```text
hash integrity verification
```

from:

```text
cryptographic authenticity / digital signature verification
```

Do not claim signing if only hashes are present.

### Phase 6 — Multilingual provenance

Add translation status metadata to user-facing summaries.

Supported statuses should include:

```text
official
human_reviewed
machine_translated
fallback
not_available
```

The UI must show when a summary is machine translated. Preserve the original official language and source text where available.

If a full translation workflow is too large, add the schema, rendering behavior, and deterministic fixtures first.

### Phase 7 — Operational escalation

Add a deterministic, auditable next-action state machine.

Suggested states:

```text
detected
user_acknowledged
report_started
submitted_to_agency
agency_reviewing
resolved
```

For high-risk records, provide a checklist:

1. Stop using the product.
2. Keep the package and receipt.
3. Contact the relevant agency.
4. Report adverse symptoms if applicable.
5. Share the Evidence Passport with a retailer or clinic.

Initially keep this offline-capable and local. Do not add external submissions without explicit authorization, connector support, and tests.

Every state transition should be auditable and must not include personal data unless the user explicitly opts in and the architecture supports it.

### Phase 8 — Replay CLI

Implement a deterministic replay command:

```bash
python3 scripts/replay.py \
  --bundle audit-bundle \
  --input fixtures/replay/sample-label.json \
  --expected fixtures/replay/sample-expected.json
```

The output should include:

- pass/fail status
- manifest ID
- output hash
- evidence record IDs
- rule version
- expected versus actual differences

The command must work without network access or secrets. Document precisely whether it replays the full Rust matcher, a compatible reference implementation, or only verifies recorded output hashes.

Add cases for:

- exact match
- approximate match
- no verified match
- stale source
- changed bundle artifact
- manifest mismatch

### Phase 9 — Model cards, data cards, and pilot protocol

Create documentation for every AI-supported component:

```text
docs/model-cards/ocr-extraction.md
docs/model-cards/text-field-extraction.md
docs/model-cards/market-query-planner.md
docs/model-cards/explanation-layer.md
```

Each card must document:

- intended use
- prohibited use
- supported languages
- input types
- known failure modes
- evaluation data
- model version
- fallback behavior
- whether the model may influence a decision
- human-review requirements

Create a pre-registered pilot protocol:

```text
docs/pilot/PROTOCOL.md
```

It must contain:

- version and date
- target users
- countries/agencies
- sample-size plan
- baseline workflow
- primary and secondary metrics
- false-positive and false-negative definitions
- offline success metric
- language comprehension metric
- escalation completion metric
- regulator correction turnaround metric
- exclusion criteria
- limitations
- source commit hash placeholder

Do not fabricate pilot results. Use templates or fixtures until real data exists.

## Required technical rules

### Rust and Axum

Check and preserve:

- correct route registration
- extractor ordering
- async lock scope
- no deadlocks between registry, audit, reports, and sign-offs
- atomic persistence for mutable JSON state
- active-manifest resolution before legacy fallback
- explicit error behavior for malformed active manifests
- safe path handling
- compatibility with records that lack optional provenance
- stable response serialization
- clear HTTP status codes

### Audit integrity

Every important decision event should include:

- event ID
- event type
- actor type
- input hash
- output hash
- dataset/manifest ID
- evidence record IDs
- rule version
- model version if applicable
- human-review state
- timestamp

Use deterministic canonical JSON where hashes are intended to be reproducible.

Do not claim tamper-proof storage if the system only appends JSONL locally. Describe it as append-only application logging unless stronger storage guarantees exist.

A failed audit write must have an explicit policy. For safety-critical or regulator-facing actions, consider whether the request should fail rather than silently succeed without an audit record.

### Provenance integrity

A match response must not attach evidence IDs that are absent from the active registry. A sign-off must reference the active manifest observed at the time of review. A passport must preserve the exact manifest used for the answer.

### Privacy

Do not add personal data collection. Avoid storing raw labels or user-submitted images unless the repository already has an explicit retention policy. Hash inputs when possible and document what is retained.

### Offline-first behavior

All core verification, bundle export, bundle verification, and replay commands must work without external network access or secrets.

## Required tests

Add or update tests for:

1. active manifest resolution
2. legacy fallback when no active manifest exists
3. malformed active manifest failure
4. missing referenced snapshot failure
5. match response manifest ID
6. match response evidence record IDs
7. unmatched product with empty evidence IDs
8. append-only audit event creation
9. audit event input/output hash presence
10. regulator sign-off persistence
11. sign-off manifest binding
12. approved, rejected, and needs-changes decisions
13. correction proposal creation
14. correction history preservation
15. passport creation and retrieval
16. passport immutability across manifest changes
17. source-health status calculation
18. bundle artifact tampering detection
19. cabinet expiry/staleness warning
20. replay CLI positive and negative cases
21. no network calls in offline tests
22. no secrets required by tests

Use temporary directories and deterministic timestamps/fixtures where possible.

## Required validation commands

Run these commands after implementation:

```bash
cargo fmt --check
cargo test --locked
python3 -m py_compile scripts/*.py
python3 scripts/test_audit_bundle_flow.py
./benchmarks/run.sh
```

If the environment prevents local TCP binding, use the minimum permission needed for the isolated localhost integration test. Report the limitation instead of silently skipping the test.

## Required implementation workflow

Follow this exact sequence:

### Step 1 — Baseline

Inspect the repository, run tests, and summarize current behavior. Do not modify files yet.

### Step 2 — Findings

Return a concise severity table:

| Severity | Finding | Evidence | Proposed fix |
|---|---|---|---|
| Critical | ... | file/test/line | ... |
| High | ... | ... | ... |
| Medium | ... | ... | ... |
| Low | ... | ... | ... |

### Step 3 — Select a vertical slice

Select the highest-value slice that can be implemented safely. Prefer:

```text
Evidence Passport + Replay CLI + Source Health
```

over a broad incomplete rewrite.

### Step 4 — Implement

Make the smallest coherent changes. Add schemas and fixtures before advertising new UI behavior. Keep the architecture extensible but do not create speculative abstractions.

### Step 5 — Test

Run the required commands. Fix actual failures. Do not weaken assertions or delete tests to obtain a pass.

### Step 6 — Review

Inspect the final diff for:

- accidental secrets
- network dependencies
- personal-data collection
- stale hard-coded manifest IDs
- unsafe claims of source truth
- broken legacy behavior
- non-atomic mutable writes
- misleading “safe” wording

### Step 7 — Report

Return the final report described below.

## Required final response from DeepSeek

Return all of the following:

1. Current architecture summary.
2. Baseline test results.
3. Critical/High/Medium/Low findings.
4. Selected implementation slice and rationale.
5. Files changed.
6. New APIs, schemas, fixtures, CLI commands, and UI surfaces.
7. Exact test commands executed.
8. Actual test output summaries.
9. Remaining risks and known limitations.
10. Separate readiness ratings:
    - public demo readiness
    - regulator pilot readiness
    - production readiness
11. Explicitly state which roadmap items remain unimplemented.

Use evidence from the repository. Do not claim that a feature is complete merely because a prompt requested it.

## Final product narrative

The implementation should support this truthful narrative:

> ASEAN Public Tools combines offline-capable public access, deterministic evidence matching, multilingual communication, regulator correction, and reproducible audit artifacts. AI helps interpret inputs and explain results, but it does not invent official records. Every important answer is tied to an immutable manifest, a source record, an audit event, and—when reviewed—a regulator sign-off.

The goal is not to imitate the award winners. The goal is to combine their strongest product lessons with a stronger public proof layer:

> Replay, don’t trust.
