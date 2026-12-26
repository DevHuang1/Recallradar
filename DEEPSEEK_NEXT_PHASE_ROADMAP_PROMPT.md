# DeepSeek Implementation Prompt — ASEAN Public Tools Next Phase

You are a senior product architect and implementation engineer helping extend ASEAN Public Tools / RecallRadar ASEAN. The repository already contains a Rust/Axum backend, immutable source snapshots, active-manifest resolution, provenance-aware match responses, append-only audit events, regulator sign-offs, offline audit-bundle export, public benchmark fixtures, and an admin review console.

Your job is to turn the next-phase roadmap below into a practical, auditable implementation plan and then implement the smallest high-value slice directly in the repository.

Do not add features blindly. Inspect the current repository first, preserve existing behavior, and use the existing architecture wherever possible. Do not invent test results, external partnerships, official coverage, or impact claims.

## Strategic direction

The five award-winning ideas suggest that the project should not compete by adding the most AI features. It should combine a narrow public-health workflow with reproducible evidence, offline operation, governance, and measurable outcomes.

The product positioning is:

> The winners demonstrated why these problems matter. ASEAN Public Tools demonstrates that every answer can be replayed, challenged, corrected, and verified.

The central architectural principle is:

> AI extracts, explains, and routes. The active evidence registry determines the verified record.

Do not present an unmatched item as safe. Clearly distinguish verified matches, possible matches, no match found, insufficient evidence, and unavailable or stale sources.

## Existing repository areas to inspect first

Read and understand these files before changing anything:

- `src/main.rs`
- `src/audit.rs`
- `src/registry.rs`
- `src/models.rs`
- `src/matcher.rs`
- `scripts/snapshot.py`
- `scripts/audit_bundle.py`
- `scripts/test_audit_bundle_flow.py`
- `frontend/admin.html`
- `frontend/admin.js`
- `schemas/`
- `benchmarks/`
- `sources/registry.json`
- `docs/ARCHITECTURE.md`
- `docs/sources/SOURCE_REGISTRY_AND_SNAPSHOTS_SPEC.md`
- `IMPROVED_IDEAS.md`
- `README.md`

## Roadmap to implement and evaluate

### 1. Evidence Passport

Every match should produce a short public passport identifier and QR-compatible URL that reopens the exact answer without exposing personal data.

A passport should preserve:

- original input hash
- result or verdict
- active manifest ID
- matched evidence record IDs
- source agency
- official source URL
- rule version
- timestamp
- uncertainty and limitations
- regulator sign-off status when available

Suggested API surface:

```text
POST /api/passports
GET  /api/passports/:code
GET  /p/:code
```

The passport must be immutable or versioned. It must never silently change when a new manifest becomes active. If the same question is evaluated again under a different manifest, it must produce a new passport or clearly identify the new version.

A passport should be safe to forward in a family chat or messaging bot. Do not store names, phone numbers, addresses, or other personal information by default.

### 2. Public Source Health Observatory

Create a public source-health view generated from manifests and sync-status data rather than hand-written claims.

For each source, expose:

- agency and country
- current status
- last successful retrieval
- freshness relative to a declared SLA
- record count
- latest snapshot ID
- parser version
- failure history
- source URL
- known coverage limitations

Suggested API surface:

```text
GET /api/sources
GET /sources
```

A source that is stale or unavailable must be visibly marked as such. Do not imply equal coverage across ASEAN countries.

### 3. User-facing Evidence and Uncertainty Drawer

The web experience should explain why a result was returned in clear language.

For a positive match, show:

- exact or approximate field matches
- matched registration number and batch number
- source agency
- official source URL
- active snapshot or manifest ID
- retrieval time
- confidence limitations

For no match, show:

```text
No verified match found.
This does not prove the product is safe.
The active registry may be incomplete or outdated.
```

Do not expose raw internal scores without explanation. Preserve uncertainty and avoid binary safe/unsafe wording.

### 4. Regulator Correction Workflow

Extend the current sign-off functionality into a versioned correction workflow.

A regulator should be able to:

1. View records attributed to its agency.
2. Propose a correction.
3. Attach a reason and official URL.
4. Approve, reject, or request changes.
5. Sign the resolution.
6. Trigger a new immutable snapshot.
7. Preserve the previous record and review history.

Never overwrite a historical record in place. Model the history as:

```text
record version 1
  -> correction proposal
  -> regulator decision
  -> record version 2
  -> new immutable manifest
```

Suggested API surface:

```text
POST /api/admin/records/:id/corrections
GET  /api/admin/corrections
POST /api/admin/corrections/:id/resolve
GET  /api/records/:id/history
```

If full correction publishing is too large for this iteration, implement the data model, proposal endpoint, audit event, and test fixture without pretending that the new record is already official.

### 5. Signed Offline Cabinet

Extend the current audit-bundle exporter into a portable offline cabinet for clinics, pharmacies, border checkpoints, and community workers.

A cabinet should include:

```text
offline-cabinet/
├── active_manifest.json
├── records.jsonl
├── source_registry.json
├── audit-policy.json
├── benchmark-report.json
├── verify.sh
├── cabinet.json
└── README.md
```

The cabinet metadata should contain:

- bundle version
- creation time
- optional expiry time
- supported countries
- maximum data age
- source health status
- manifest hash
- optional digital signature metadata
- clear stale-data warnings

Do not claim digital signatures if the repository only verifies hashes. Clearly distinguish hash verification from cryptographic signing. A local verification command must work without network access.

The offline UI should show:

```text
Offline data
Snapshot: <manifest ID>
Retrieved: <timestamp>
Freshness: <age>
```

### 6. Multilingual Review and Translation Provenance

Translations must carry review metadata instead of appearing equally authoritative.

Use statuses such as:

```text
official
human_reviewed
machine_translated
fallback
not_available
```

A localized record may include:

```json
{
  "language": "my",
  "text": "...",
  "translation_status": "machine_translated",
  "reviewed_by": null,
  "reviewed_at": null
}
```

The UI should identify machine-translated summaries and preserve the official source language. Do not silently convert generated translations into official statements.

### 7. Structured Operational Escalation

A match should lead to an explicit next-action workflow instead of ending at a verdict.

Suggested states:

```text
detected
user_acknowledged
report_started
submitted_to_agency
agency_reviewing
resolved
```

For high-risk matches, provide a deterministic checklist such as:

1. Stop using the product.
2. Keep the package and receipt.
3. Contact the responsible agency.
4. Report an adverse reaction if applicable.
5. Share the evidence passport with the retailer or clinic.

Initially this may remain a local, offline-capable checklist. Do not add external submission integrations unless the repository already has a safe, tested connector.

### 8. Pre-registered Impact Pilot

Create a pilot protocol before claiming impact.

The protocol should define:

- target users
- countries and agencies
- test-case sample size
- baseline workflow
- matching accuracy
- false-positive and false-negative definitions
- time to evidence
- offline success rate
- language comprehension
- escalation completion
- regulator correction turnaround
- exclusion criteria
- known limitations

Publish the protocol with a version, date, and source commit hash before fieldwork. Results must include misses and denominators.

A results format could include:

```text
Cases tested: 500
Verified matches: 93
Possible matches: 21
Unmatched cases: 386
False positives: 4
False negatives: 2
Median response time: 1.2 seconds
Offline cases: 140
Offline success rate: 98.6%
```

Do not fabricate these values. Create a template or fixture if no real pilot data exists.

### 9. Reproducible Replay CLI

Add a replay command that verifies a decision against an audit bundle:

```bash
python3 scripts/replay.py \
  --bundle audit-bundle \
  --input fixtures/replay/sample-label.json \
  --expected fixtures/replay/sample-expected.json
```

The replay output should include:

- pass/fail status
- manifest ID
- output hash
- evidence record IDs
- relevant rule version
- differences when the result does not match

The strongest proof is:

> Do not trust our demo. Download the bundle and replay the decision.

Keep the replay deterministic and offline. If running the Rust matcher from Python is impractical, define a clear fixture-level verification mode and document exactly what is and is not replayed.

### 10. Model and Data Cards

Create cards for each AI-supported component, such as:

```text
docs/model-cards/ocr-extraction.md
docs/model-cards/text-field-extraction.md
docs/model-cards/market-query-planner.md
docs/model-cards/explanation-layer.md
```

Each card should document:

- intended use
- prohibited use
- languages tested
- input types
- known failure modes
- evaluation data
- model version
- fallback behavior
- whether the model can change a decision
- whether human review is required

## Priority and scope rules

Do not implement all ten areas at once. Use this priority order:

### First priority: visible proof

Implement these first if the current repository is stable:

1. Evidence Passport
2. Public Source Health API/page
3. Reproducible Replay CLI
4. User-facing evidence and uncertainty drawer
5. Offline cabinet metadata and verification improvements

These additions make the existing auditability work visible to users, judges, and regulators.

### Second priority: institutional governance

Then implement:

6. Regulator correction workflow
7. Translation provenance
8. Structured escalation states
9. Model and data cards

### Pilot priority

Finally implement:

10. Pre-registered pilot protocol
11. Offline field-test instrumentation
12. Regulator correction-turnaround metrics
13. Public limitations report

If a full item is too large, implement a vertical slice with a schema, API, UI representation, deterministic fixture, and test. Do not implement a fake or disconnected mock that cannot be extended.

## What not to add

Do not add these merely to appear more advanced:

- a general-purpose chatbot unrelated to the evidence workflow
- predictive recall forecasting without validated data
- broad ASEAN coverage without source health and provenance
- hardware control or dosing claims without hardware specifications and safety validation
- personal-data collection
- external submission integrations without explicit authorization and tests
- a “safe” verdict based only on absence from the registry
- cryptographic-signature claims when only hashes are implemented

## Required engineering process

1. Inspect the repository and summarize the current architecture.
2. Identify the smallest vertical slice with the highest public proof value.
3. Produce a short Critical / High / Medium / Low findings list.
4. Implement the selected slice directly in the repository.
5. Add or update schemas and fixtures before writing broad UI claims.
6. Add deterministic offline tests.
7. Preserve existing API compatibility where possible.
8. Use atomic writes for mutable state.
9. Preserve immutable history rather than overwriting records.
10. Document limitations and unimplemented portions honestly.

## Required validation commands

Run all relevant commands after implementation:

```bash
cargo fmt --check
cargo test --locked
python3 -m py_compile scripts/*.py
python3 scripts/test_audit_bundle_flow.py
./benchmarks/run.sh
```

If local TCP binding is restricted, use the minimum environment permission needed for the isolated test listener and explain the limitation. Do not silently skip HTTP integration tests.

## Required final report

Return a concise but evidence-based report containing:

1. Current-state architecture summary.
2. Findings ranked by severity.
3. Roadmap item selected for implementation and why.
4. Files changed and the purpose of each change.
5. New APIs, schemas, or CLI commands.
6. Exact commands executed.
7. Actual test output and pass/fail status.
8. Remaining risks and limitations.
9. Recommendation for demo readiness, regulator-pilot readiness, and production readiness separately.

Be skeptical and code-first. The objective is not to maximize feature count. The objective is to make one public-service workflow more useful, replayable, governable, and honest about uncertainty.
