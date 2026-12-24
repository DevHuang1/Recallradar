# System Architecture — ASEAN Public Tools

**Status:** Working architecture with implemented manifest verification, provenance scaffolding, Evidence Passport, source-health API, append-only audit events, regulator sign-offs, and offline recorded-decision replay.
**Scope:** the shipped RecallRadar web PWA, shared A2UI/assistant server, backend market-query and admin APIs, and the provenance layer they rely on. The earlier Heat & haze, Food prices & floods, Impact and ops console web pages were archived with the clean-room frontend rebuild and are not served; pure logic modules retained for tests live under `frontend/heat/` and `frontend/*.mjs`.

## 1. What the system must do

The system answers two classes of question with inspectable evidence:

- **Household:** “Can I safely use or share this product?” and “What should I do in heat or haze?”
- **Planner:** “What should we do when risk data is incomplete?”

Every answer must be traceable to an official source, a snapshot, a parser version, a rule version, and a human next action.

## 2. Context

```text
 Citizens, migrants, elderly users ─┐
 Community health workers ──────────┼──> ASEAN Public Tools (web PWA, bots)
 Local planners and NGOs ───────────┘              │
                                                   │ reads
 Regulators (MM FDA, MY NPRA, PH FDA, SG HSA) ─────┤
 Price sources (PriceCatcher, ADINet, World Bank) ─┘
```

Regulators and statistical agencies are upstream **sources**, not runtime dependencies. The system must remain useful when they are unreachable, and must say so when they are.

## 3. Containers

| Container | Responsibility | Current implementation |
|---|---|---|
| Web PWA | RecallRadar flows: Scan, Community, Profile, About, Source health, Evidence Passport | `frontend/` clean-room vanilla JS + `sw.js` |
| Heat & haze logic | Pure heat-index/PM2.5 model retained for tests/benchmarks; no shipped page | `frontend/heat/heat-model.mjs` |
| Escalation logic | Pure local next-action state model retained for tests; not wired into the current UI | `frontend/escalation-model.mjs` |
| API server | Matching, price queries, A2UI chat, claims, admin | Rust + Axum (`src/`) |
| Source adapters | Fetch, parse and normalize agency data | Python (`scrapers/`) |
| Snapshot builder | Immutable snapshots, manifests, activation | Python (`scripts/snapshot.py`) |
| Audit bundle | Offline export, cabinet metadata, and hash verification | Python (`scripts/audit_bundle.py`) |
| Replay CLI | Recorded-decision verification from a bundle | Python (`scripts/replay.py`) |
| Benchmark harness | Contract and metric verification, offline | Python (`benchmarks/`) |
| Admin API | Record review, delist, sync status, sign-offs, citizen reports, moderation | `src/main.rs` `/api/admin/*` with `X-Admin-Token` (no web console page shipped) |
| Source health | Public observatory generated from registry, manifest, sync status | `GET /api/sources`, `frontend/sources/` |
| Evidence Passport | Immutable, manifest-bound public proof of one answer | `POST /api/passports`, `/p/:code` |
| Correction workflow | Versioned regulator proposals; approved proposals can publish a new immutable snapshot and manifest | `src/corrections.rs`, `src/publish.rs`, `docs/CORRECTIONS.md` |

Mobile apps (iPhone, Android, iOS) are out of scope for now; `mobile/` is retained as an inactive Expo prototype and is not part of the active container set.

## 4. Components inside the API server

```text
src/main.rs        routing, state, static hosting
src/models.rs      RecallRecord, price models, API payloads
src/matcher.rs     deterministic matching and confidence
src/registry.rs    dataset load, reload, delist state
src/groq.rs        OCR extraction, grounded chat, summaries
src/a2ui.rs        declarative UI payloads (v0.8)
src/passport.rs    manifest-bound Evidence Passport and deterministic codes
src/sources.rs     source-health classification and ISO timestamp parsing
src/corrections.rs correction proposal validation and transition policy
src/publish.rs     immutable corrected snapshot and manifest publication
src/bots.rs        LINE and Viber adapters
```

The boundary rule: `groq.rs` may **propose** fields; `matcher.rs` and `registry.rs` decide. No model output is written into a recall record without passing deterministic validation.

## 5. Provenance layer (new)

```text
sources/registry.json            reviewed catalog: agency, URL, parser, SLA, licence
schemas/*.schema.json            contracts for registry, manifest, record, benchmarks
scripts/snapshot.py              build + verify immutable snapshots
data/snapshots/<snapshot_id>/    records.jsonl (canonical JSON, sorted keys)
data/manifests/<manifest_id>.json file hashes, counts, source results, lineage
data/live/active_manifest.json   atomic pointer the app reads
data/passports.json              manifest-bound Evidence Passport store
data/audit_events.jsonl          append-only application audit events
data/regulator_signoffs.json     manifest-bound review decisions
benchmarks/                      public cases, expected outputs, runner
.github/workflows/auditability.yml  CI gate
```

### Build sequence

```text
load registry → validate source id
      ↓
normalize records + per-record SHA-256
      ↓
derive snapshot_id from canonical record bytes
      ↓
write records.jsonl into a new snapshot directory (atomic file write)
      ↓
write manifest with file hash, row count, source result, parent manifest
      ↓
if --activate: atomic replace of data/live/active_manifest.json
```

Identical input bytes and metadata produce an identical `snapshot_id` and hash, which is what makes replay meaningful.

### Verification

```bash
python3 scripts/snapshot.py verify --manifest data/live/active_manifest.json
```

Checks file existence, SHA-256 and row counts. It exits non-zero on any mismatch. This runs in CI on every push.

## 6. Request flow — product check

```text
label image / typed text / forwarded message
      ↓
extraction (OCR or paste parse)      → proposed fields + confidence per field
      ↓
user confirmation (editable fields)  → corrected fields
      ↓
deterministic match against active manifest
      ↓
response: record IDs, match type, confidence, evidence, next action, manifest ID
      ↓
optional: warn family card, triage flow, citizen report
```

If field confidence is below threshold, the system abstains and asks the user to correct the field rather than asserting a high-risk match.

### Evidence Passport

```text
completed deterministic match
      ↓
store passport keyed by hash(manifest, input, output, rule version)
      ↓
public /p/<code> page + GET /api/passports/<code>
      ↓
passport preserves the manifest, evidence record IDs, hashes, verdict,
uncertainty and regulator sign-off status observed at creation
```

A passport is idempotent for the same answer and manifest. A new manifest or a
changed answer produces a new code; the old passport is never rewritten. The
page is read-only and does not re-run the matcher. `POST /api/passports` accepts
already-extracted label fields, so its `model_version` is `null`; the model that
proposed those fields is outside this deterministic record.

### Regulator correction proposals

```text
record in active registry
      ↓
proposal: field change + reason + official URL + submitting reviewer
      ↓
status and append-only resolution history
      ↓
approved proposal + official-source confirmation
      ↓
new immutable record version + snapshot + manifest
      ↓
atomic active-manifest activation; old snapshot/passports remain replayable
```

The resolve slice never mutates the active snapshot. Publication is a separate, explicit
operation that requires an approved proposal, the same active manifest that was reviewed, and
`official_source_checked: true`. `agency` and `country_code` changes are rejected at publication
because they require a new source adapter and snapshot. See `docs/CORRECTIONS.md`.

### Operational escalation

The result view exposes a local-only state machine:

```text
detected
  -> user_acknowledged
  -> action_started
  -> family_notified | report_submitted
  -> resolved
```

The policy is pure and tested in `frontend/escalation-model.mjs`; it is retained
as a model module and is not currently wired into the shipped RecallRadar UI.

## 7. Request flow — price and flood question

```text
natural-language question
      ↓
parameter extraction (event, staple, market pair, metric)
      ↓
observation lookup in the active snapshot
      ↓
deterministic calculation (baseline, follow-up, formula, missing days)
      ↓
answer + chart + caveat (observed vs modeled, non-causation)
```

The language layer never computes the number. It selects parameters; the calculation is reproducible from the fixture.

## 8. Deployment topology

```text
Internet
   │  TLS
   ▼
Host reverse proxy (Caddy/nginx/Apache/Traefik)   ← existing VPS proxy owns 80/443
   │  127.0.0.1:8080
   ▼
Docker container: recallradar-asean (Rust binary)
   ├── frontend/ (static PWA)
   ├── data/asean_recalls.json or active manifest
   └── data/record_reports.json (local, gitignored)
```

- `docker-compose.prod.yml` for the shared VPS (no bundled Caddy).
- `docker-compose.yml` for standalone local runs.
- The container is stateless except for mounted data; snapshots can be baked into the image or mounted read-only.
- Offline clients cache `/api/recalls` and `/api/meta` plus the app shell.

## 9. Failure modes and required behaviour

| Failure | Required behaviour |
|---|---|
| Upstream source down | Keep last good records; mark `error` or `retained_stale`; show age |
| Partial import | Activate with `partial` status; never hide the failed source |
| Parser change breaks layout | Fail the adapter; keep previous snapshot; alert in ops console |
| Corrupt or half-written snapshot | Atomic pointer swap prevents readers from seeing it |
| Manifest hash mismatch | Verification fails; the app refuses the snapshot |
| Low OCR confidence | Abstain and ask for correction |
| Model provider unavailable | Deterministic flows still work; chat degrades with a clear message |
| No network | Offline cabinet and cached registry continue to serve checks |

## 10. Security and privacy

- No login for citizens; no health data leaves the device by default.
- Citizen reports store no contact or health information.
- Audit events store SHA-256 hashes of match inputs and outputs. No salt is currently applied, so do not treat a hash of low-entropy input as anonymization.
- Label images are not retained by default.
- Upstream HTML/PDF is untrusted input; sanitize before rendering.
- Admin endpoints require a token; production tokens must not use the default.
- `SECURITY.md` and a disclosure process are part of the release gate.

### Audit failure policy

- Regulator sign-off fails closed: the request returns an error if the sign-off or audit event cannot be persisted atomically.
- Citizen matching, passport creation, claim verification, A2UI chat, and explanations continue if the audit append fails, but the server logs a warning. The public check must remain available on a full or read-only disk; the response does not claim that an audit record exists.
- Passport storage itself is atomic and is the durable record for a passport answer.
- Malformed passport or sign-off state files return an error instead of being silently replaced, so history is not lost on a parse failure.

## 11. Observability

- `/api/meta` exposes active manifest, per-source status, record counts, parser versions.
- `data/audit_events.jsonl` includes match, claim verification, A2UI chat, explanation, passport, sign-off, admin, and correction publication events.
- `GET /api/sources` and `/sources` expose per-source freshness, SLA, errors, snapshot, parser version, and coverage limitations.
- Ops console shows per-agency sync state and record review queue.
- Benchmark output is attached to CI runs.

## 12. Testing strategy

| Layer | Test |
|---|---|
| Contracts | JSON Schema validation of registry, manifest, records, benchmark cases |
| Snapshot | Deterministic rebuild, hash equality, tamper detection |
| Matching | Exact, partial, wrong batch, cross-country, low-confidence abstain |
| Pricing | Formula reproduction, modeled-label presence, missing data |
| Parsers | `unittest` fixtures per agency |
| Server | `cargo test` |
| Passport | Deterministic code, manifest binding, no-match language |
| Source health | SLA/staleness/failure classification |
| Corrections | Validation, transitions, terminal-state rejection, publication and old/new manifest replay |
| Replay | Positive recorded decision + tampered expected output |
| Heat & haze | Heat-index regression, PM2.5 bands, profile action cards (`node --test frontend/tests/heat.test.mjs`) |
| Escalation | Transition policy, history, terminal state (`node --test frontend/tests/escalation.test.mjs`) |
| Translation | Metadata status parsing, labels, fallback defaults (`node --test frontend/tests/translation-status.test.mjs`) |
| Deterministic evaluation | Extraction, claim grounding, matching, explanation guardrails, market allow-list (`cargo test --locked deterministic_evaluation_report -- --nocapture`) |
| Provider evaluation | Groq text/claim/explanation/market paths and synthetic OCR (`python3 scripts/capture_provider_evaluation.py`) |
| Offline | Service worker cache and replay from a pinned manifest |

## 13. Known gaps

1. The Rust server resolves `data/live/active_manifest.json` and verifies all referenced file hashes before use. Remaining gap: a malformed manifest still stops startup rather than degrading to a read-only legacy mode; operators must repair or remove it explicitly.
2. Loose demo/live recall records do not carry a `provenance` block; the snapshot builder adds it on snapshot. Legacy records are shown as “no per-record provenance.”
3. Audit events are emitted for `/api/match`, `/api/parse-text`, `/api/scan-json`, multipart `/api/scan`, `/api/verify-claim`, `/api/a2ui/chat`, `/api/explain`, passport creation, regulator sign-offs, delist/approve, record-report status changes, registry reloads, and correction proposals/resolutions/publications. Failed admin attempts are not yet audited.
4. Real recall-label OCR still needs redacted medicine/cosmetic photos with visible batch/registration and non-Latin labels; synthetic clean-label and three real food-pack photos are measured.
5. Evidence Passport storage is a local JSON map with atomic replacement; passport creation and regulator sign-offs are recorded in the hash-chained `data/audit_journal.jsonl` (intent → commit, recovered on startup, and its head is anchored in new manifests when present) but the JSON map itself is not a database transaction.
6. `scripts/replay.py` re-executes the Rust matcher through the binary's `--replay-match` CLI and compares verdict, evidence IDs, manifest binding and rule version against the recorded event; tampered inputs fail the benchmark gate.
7. Correction publication is implemented for validated simple record fields. Agency/country changes require a new source adapter and snapshot and are rejected at publication. Publication uses a hash-chained journal intent/commit transaction around manifest activation, proposal state and the audit event; uncommitted intents are rolled back on startup. Snapshot record JSON is canonical compact sorted-key JSON in both `scripts/snapshot.py` and `src/publish.rs`, and optional `--source-status` overrides aggregate to `ok`/`partial`/`error` with per-source `stale`/`failed`/`retained_stale`; provenance is required on active-manifest records at load.
8. Translation-status metadata and UI labels are implemented, but live/demo records generally do not yet carry reviewed translations; missing non-English metadata defaults to `not_available`. Reviewer-backed translation review is deferred for now. The field pilot is also deferred by project decision; no field results are claimed.
9. Sign-off JSON, passport JSON and the audit JSONL are coordinated through the hash-chained journal; startup recovery completes uncommitted sign-off/passport intents and rolls back uncommitted publication intents, reporting `recovery` entries.
10. Runtime paths (`data/`, `sources/`, `frontend/`) are resolved relative to the process working directory. Run the binary from the repository root or the container `WORKDIR` (`/app`).
11. The snapshot builder emits `status: "ok"` by default and can aggregate explicit `--source-status` overrides into `partial`/`error` with `stale`/`failed`/`retained_stale` source states; it does not infer per-source freshness automatically from scraper runs yet.
12. The legacy Heat & haze UI is archived; only its pure model remains in `frontend/heat/heat-model.mjs` for tests/benchmarks. It was a screening guide, never a national AQI/PSI or official warning.

## 14. Integration roadmap

1. Add audit events for failed admin authentication and rate-limited requests.
2. Add field-level correction diff review, optional source re-fetch, and a durable publication/audit transaction around manifest activation.
3. If translation review is resumed, add reviewed translations for live records.
4. Expand the audit bundle into a full offline cabinet with expiry/staleness warnings.
5. If the field pilot is resumed, run the pre-registered protocol and publish real field results; add redacted medicine/cosmetic recall-label photos for the remaining vision evaluation.

## 15. Evidence package

- `docs/EVIDENCE_INDEX.md` — implementation evidence, reproducible checks, winner-lesson mapping, readiness.
- `docs/pilot/PROTOCOL.md` — pre-registered household, planner, and heat/haze pilot protocol; no fabricated results.
- `docs/pilot/PARTNER_KIT.md` and `RESULTS_TEMPLATE.md` — consent script, task cards, denominators, failure cases.
- `docs/model-cards/` — OCR, text extraction, market planner, and explanation boundaries.
- `docs/data-cards/` — recall sources, PriceCatcher/ADINet, and World Bank RTFP coverage and limitations.
- `frontend/README.md` — clean-room frontend file contract, privacy and demo profile.
