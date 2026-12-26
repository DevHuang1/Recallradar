# DeepSeek Coding Prompt — ASEAN Public Tools Auditability Review

You are a senior Rust/Axum, Python, and public-sector auditability engineer. Review and improve the repository in the current working directory. Do not invent files, APIs, or test results. Work directly from the existing code and preserve current behavior unless a change is required for correctness, security, auditability, or testability.

## Repository objective

This repository implements ASEAN Public Tools / RecallRadar ASEAN: an offline-capable public recall-verification service with a Rust/Axum backend, immutable source snapshots, deterministic matching, provenance replay, append-only audit events, and a regulator review console.

The main auditability requirement is:

1. The Rust server must resolve `data/live/active_manifest.json` when present.
2. It must fall back safely to the existing legacy registry when no active manifest exists.
3. Matching responses must expose the active `manifest_id` and evidence record IDs.
4. Matching and review actions must emit append-only JSONL audit events.
5. Regulator sign-offs must persist atomically and reference the active manifest.
6. An offline audit bundle must be exportable and independently verifiable.
7. Automated tests must exercise the entire flow without network calls or secrets.

## Files to inspect first

Read these files before proposing changes:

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
- `docs/ARCHITECTURE.md`
- `docs/sources/SOURCE_REGISTRY_AND_SNAPSHOTS_SPEC.md`
- `README.md`

## Current implementation claims to verify

Verify each claim against the actual code. Do not assume the claims are correct.

- `RecallRegistry::load_active_or_fallback` resolves the active manifest and referenced JSON/JSONL records.
- The resolver rejects missing or malformed active snapshot files instead of silently using stale data.
- `MatchResponse` includes optional `manifest_id` and `evidence_record_ids`.
- `/api/match`, `/api/parse-text`, `/api/scan-json`, and multipart `/api/scan` emit audit events.
- Audit events contain event ID, event type, actor type, input hash, output hash, dataset manifest, record IDs, rule/model version, human-review state, and timestamp.
- Audit events are appended safely and serialized with a lock when multiple requests are concurrent.
- `POST /api/admin/records/:id/signoff` validates reviewer, decision, and note.
- Sign-offs are atomically persisted and returned by `GET /api/admin/state`.
- The admin UI exposes the active manifest and sign-off history.
- `scripts/audit_bundle.py` copies and verifies all manifest-referenced files and relevant audit artifacts.
- `scripts/test_audit_bundle_flow.py` performs a fully offline end-to-end verification.

## Required review areas

### 1. Rust correctness

Check for:

- compile errors and warnings that indicate real defects
- incorrect Axum extractor ordering or route registration
- lock scope and possible deadlocks
- races between registry reload, matching, sign-off persistence, and audit logging
- path handling when the server runs from a different working directory
- JSON versus JSONL parsing correctness
- malformed manifest behavior
- stable and collision-resistant event/sign-off IDs
- serialization compatibility for old records without provenance
- response fields that may accidentally expose mutable or unverified evidence

### 2. Audit integrity

Check whether:

- the input and output hashes are deterministic and meaningful
- canonical JSON serialization is used where needed
- the audit log is truly append-only from the application perspective
- failed audit writes are handled according to a defensible policy
- sign-offs cannot reference a record outside the active manifest
- sign-offs cannot silently attach to a changed manifest
- audit events contain enough information for offline replay
- timestamps and IDs are suitable for chronological reconstruction

Recommend improvements that are practical for this repository. Avoid claiming cryptographic immutability if the implementation only provides append-only file writes; clearly distinguish append-only behavior from tamper-evident storage.

### 3. Offline bundle verification

Check whether the bundle exporter and verifier:

- include the active manifest
- include every manifest-referenced snapshot file
- include the source registry, schemas, benchmark fixtures, audit events, and sign-offs when present
- verify artifact hashes
- verify manifest file hashes again inside the bundle
- detect missing files and changed files
- work from a clean temporary directory
- avoid network calls and secrets

### 4. Automated test quality

Review the test for:

- deterministic fixtures
- isolated temporary data roots
- isolated port selection
- reliable server startup and shutdown
- no dependency on production mutable data
- assertions on manifest IDs, evidence IDs, audit events, and sign-off records
- useful diagnostics when the server exits early
- portability on macOS and Linux

Add tests for important missing edge cases, especially:

- malformed active manifest
- missing referenced snapshot
- legacy fallback
- unmatched product with no evidence IDs
- rejected or needs-changes sign-off
- bundle tampering detection
- concurrent audit appends if practical

## Implementation rules

1. First provide a concise findings list ranked Critical / High / Medium / Low.
2. Then implement the smallest safe set of fixes directly in the repository.
3. Do not rewrite unrelated frontend, scraper, or business logic.
4. Preserve the existing JSON schemas unless a schema change is justified.
5. Keep the system offline-capable and deterministic.
6. Do not add network calls, telemetry, secrets, or external services.
7. Do not use fake test output. Run the commands and report their real output.
8. Do not weaken verification just to make tests pass.
9. Keep public uncertainty language accurate: a manifest proves which dataset was used, not that the underlying source is truthful.
10. If a requirement is ambiguous, choose the safer auditable behavior and document it.

## Required validation commands

Run all applicable commands after changes:

```bash
cargo fmt --check
cargo test --locked
python3 -m py_compile scripts/audit_bundle.py scripts/test_audit_bundle_flow.py
python3 scripts/test_audit_bundle_flow.py
./benchmarks/run.sh
```

If local TCP binding is restricted in your environment, explain that limitation and run the test with the minimum permission needed. Do not skip the HTTP integration test silently.

## Required final response

Return:

1. Findings, ranked by severity.
2. Files changed and why.
3. Exact commands executed.
4. Actual test results.
5. Remaining risks or limitations.
6. A short recommendation on whether the current implementation is ready for a public demo, a regulator pilot, or production deployment.

Be precise, skeptical, and code-first. Do not praise the implementation without evidence.
