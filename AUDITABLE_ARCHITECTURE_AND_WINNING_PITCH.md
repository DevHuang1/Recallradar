# Auditable Architecture and Winning Pitch Blueprint

## Strategic position

The strongest positioning is not “we are better because other winners are closed.” It is:

> **We make every important claim inspectable.**

The prior-winner investigation found strong public products and promising deployments, but generally not a complete public chain from source data to model version to evaluation result to user action. ASEAN Public Tools can make that chain its central innovation.

Use careful language in the pitch: **“In our public review, we could not verify public benchmark packages for the previous winners.”** Do not claim that their teams did not evaluate their systems internally.

## 1. Recommended system architecture

### A. Source registry and provenance layer

Create a canonical source registry instead of letting each feature fetch data independently.

```text
sources/
  agencies.yaml
  source_contract.schema.json
  snapshots/
  manifests/
  adapters/
```

Each imported record should carry:

```json
{
  "record_id": "rec_my_fda_2026_000123",
  "source_id": "myanmar_fda",
  "source_url": "https://...",
  "source_published_at": "2026-11-28T08:00:00Z",
  "retrieved_at": "2026-12-07T02:00:00Z",
  "snapshot_sha256": "...",
  "parser_version": "myanmar-fda@1.4.0",
  "normalization_version": "recall-schema@2.1.0",
  "license_or_access_note": "..."
}
```

For food prices, use the same pattern for `PriceCatcher`, ADINet and World Bank files. A reviewer should be able to answer: “Which exact source snapshot produced this number?”

### B. Immutable data snapshots

Never overwrite the active dataset without preserving a versioned snapshot.

```text
data/
  snapshots/
    recalls-2026-12-07.jsonl
    prices-2025-10.sha256
    myanmar-rtfp-2026-12-07.json
  manifests/
    manifest-2026-12-07.json
  live/
    active_manifest.json
```

The manifest should include file hashes, row counts, source URLs, import timestamps, failed adapters, and schema versions. The active application reads a manifest, not a loose filename.

### C. Deterministic decision engine

Separate the system into three visibly independent layers:

1. **Extraction:** OCR or language-model extraction of candidate fields.
2. **Decision:** deterministic matching, price calculation, triage rules, and confidence calculation.
3. **Communication:** translation, summarization, voice, warning cards, and A2UI rendering.

Every API response should expose which layer produced each field:

```json
{
  "answer": "Possible recall match",
  "decision": {
    "engine": "deterministic_matcher",
    "rule_version": "match-rules@3.0.0",
    "evidence_record_ids": ["rec_my_fda_2026_000123"],
    "confidence": 0.94
  },
  "language_layer": {
    "engine": "template_translation",
    "model": null,
    "human_review_required": false
  }
}
```

The model may propose fields or route a question. It must never silently become the source of truth.

### D. Claim-level evidence graph

Add a small evidence ledger for every user-visible answer.

```text
claims/
  claim.schema.json
  evidence.schema.json
  validators/
```

A claim should contain:

- claim ID;
- text shown to the user;
- evidence record IDs;
- source URLs;
- data snapshot hash;
- rule/model version;
- confidence and uncertainty;
- created timestamp;
- reviewer status;
- correction history.

The UI should include a “Why am I seeing this?” control that opens the evidence chain in plain language.

### E. Append-only audit events

Create an event stream for important decisions. Store event JSONL locally or in a server-side append-only table.

```json
{
  "event_id": "evt_01J...",
  "event_type": "recall_match_completed",
  "actor_type": "citizen",
  "session_id_hash": "...",
  "input_hash": "...",
  "output_hash": "...",
  "dataset_manifest": "manifest-2026-12-07",
  "rule_version": "match-rules@3.0.0",
  "model_version": null,
  "human_review": "not_required",
  "created_at": "2026-12-07T02:00:00Z"
}
```

Do not log raw health information, personal names, or original label images by default. Use salted hashes, retention limits, and explicit consent for any image retention.

### F. Human escalation and correction loop

Every high-risk result must have an explicit next action:

- possible recall → stop using, check official source, contact pharmacist or regulator;
- suspected counterfeit → do not use, preserve packaging, escalate;
- low-confidence OCR → edit fields and re-check;
- broken source or mismatch → submit a record issue report;
- flood-price comparison → inspect missing observations and non-causation caveat.

A correction must create a new version, not mutate history. Show the original result, correction reason, reviewer status, and affected dataset version.

### G. Reproducible evaluation harness

Create a public test suite that runs without secrets and without external network access.

```text
benchmarks/
  recall_matching/
    cases.jsonl
    expected.jsonl
    README.md
  forwarded_claims/
    cases.jsonl
  ocr_fields/
    redacted_images/
    labels.jsonl
  price_monitor/
    fixtures/
    expected_calculations.json
  offline_sync/
    scenarios/
  metrics.py
  run_benchmarks.sh
```

Minimum metrics:

- deterministic match precision, recall and false-positive rate;
- OCR field exact-match and partial-match accuracy;
- forwarded-message classification accuracy by class;
- confidence calibration and abstention rate;
- time-to-verify in a controlled user test;
- offline read success, sync conflict rate and stale-data visibility;
- price-calculation reproducibility and missing-data detection;
- source freshness and adapter failure detection;
- translation review accuracy for each supported language.

Publish the cases, expected outputs, metric definitions, and known limitations. Keep sensitive real-world records out of the repository; publish synthetic or permissioned fixtures with the same schema.

### H. Model cards and decision cards

For every AI component, publish:

- purpose and non-purpose;
- input and output schema;
- model/provider/version;
- language and geography coverage;
- training or reference-data description;
- evaluation results;
- known failure cases;
- privacy and retention behavior;
- human-review requirement;
- rollback procedure.

For every deterministic rule engine, publish an equivalent **Decision Card** with rule logic, examples, exclusions, and version history.

### I. Supply-chain security and release attestations

Make the repository trustworthy at build time:

- pinned dependencies and lockfiles;
- SBOM generation;
- signed release tags;
- container image digests;
- reproducible Docker build instructions;
- secret scanning and dependency scanning in CI;
- migration checks for schema changes;
- test results attached to every release;
- a `SECURITY.md` and responsible disclosure process.

A reviewer should be able to clone the repository, run the offline demo, run the benchmarks, and reproduce the release checks without an API key.

## 2. Suggested repository structure

```text
ai4sdgs/
  apps/
    web-pwa/
    mobile-expo/
    ops-console/
  crates/
    recall-domain/
    price-domain/
    provenance/
    audit-events/
    policy-engine/
  adapters/
    myanmar-fda/
    malaysia-npra/
    philippines-fda/
    singapore-hsa/
    pricecatcher/
    adinet/
    world-bank-rtfp/
  schemas/
    recall-record.schema.json
    price-observation.schema.json
    evidence.schema.json
    audit-event.schema.json
    alert.schema.json
  benchmarks/
  docs/
    architecture.md
    responsible-ai.md
    data-provenance.md
    country-launch-kit.md
    threat-model.md
  data/
    fixtures/
    manifests/
  infra/
    docker-compose.yml
    sbom/
  .github/workflows/
    test.yml
    benchmark.yml
    release-attestation.yml
  README.md
  LICENSE
  SECURITY.md
  CITATION.cff
```

## 3. Demo design that proves auditability

Do not demonstrate only the happy path. Use a five-minute “evidence replay” demo:

1. Enter a seeded product or upload a sample label.
2. Show OCR fields and allow the user to edit one field.
3. Show the deterministic match and exact evidence records.
4. Open the provenance drawer and show source URL, snapshot date, record hash, rule version and confidence.
5. Switch the app offline and repeat the check from the cached registry.
6. Submit a citizen issue report and show the correction workflow.
7. Open the audit replay page and reproduce the exact answer from the saved manifest.
8. Run the public benchmark command and display the same metric shown in the pitch.

For Food prices & floods:

1. Ask the supported onion question.
2. Show the structured parameters selected from the question.
3. Show the raw observations, baseline window, follow-up window, missing dates and calculation formula.
4. Change one observation in a test fixture and show the answer hash/version change.
5. Show the non-causation and modeled-versus-observed caveats.

The strongest moment is not the chatbot answer. It is the ability to press **Replay evidence** and reproduce the answer from the same source snapshot.

## 4. Winning pitch structure

### Slide 1 — The trust problem

“People receive health and disaster information faster than institutions can verify it. The cost of an incorrect forward is paid by families, patients and local planners.”

Show one household warning and one planner data gap.

### Slide 2 — The decision, not the dashboard

Frame the two decisions:

- “Can I safely use or share this product?”
- “What should our community do when risk data is incomplete?”

Explain that the product is designed around action, not information display.

### Slide 3 — Product walkthrough

Show RecallRadar from scan → match → evidence → action. Then show Food prices & floods from question → parameters → observations → caveat → decision.

### Slide 4 — The architecture boundary

Use a clear diagram:

```text
AI extracts / translates / routes
              ↓
Official snapshots + deterministic rules
              ↓
Evidence-backed answer + human escalation
```

Say: “AI can help us understand the question. It cannot invent the record.”

### Slide 5 — The auditability advantage

Contrast carefully:

> “Our review of comparable award-winning projects found strong product stories and deployment claims, but generally no public package that lets an outsider reproduce the full path from input to benchmark to outcome. We are building that package into the product.”

Show the evidence drawer, manifest, rule version and replay page—not a negative comparison table attacking specific teams.

### Slide 6 — Open-source proof

Show the repository tree, license, Docker one-command start, benchmark command, schema files and CI status.

A strong claim is:

> “A reviewer can run the offline system without credentials, inspect the fixture data, reproduce the metrics and trace every user-visible answer to a versioned source.”

Only say this after it is actually true.

### Slide 7 — Field pilot evidence

Show the pilot design, not inflated reach:

- household verification time;
- forwarded-rumor correction rate;
- offline success rate;
- low-confidence escalation rate;
- planner time saved;
- source-error corrections;
- number of partner workflows completed.

Include sample size, dates, protocol and limitations.

### Slide 8 — Regional scale mechanism

Show the Country Launch Kit:

```text
source adapter → schema validation → language pack → offline bundle → local partner → benchmark report
```

Explain how Malaysia, Myanmar and a third country can use the same core engine without copying private data.

### Slide 9 — Responsible impact

Map to SDGs only after showing the mechanism:

- SDG 3: safer medicine and product decisions;
- SDG 2: food-price visibility and food-security planning;
- SDG 11: resilient local response;
- SDG 16: transparent, accountable public information.

Include a non-causation statement for price comparisons and a human-review statement for health risks.

### Slide 10 — The ask

Ask for a specific pilot, not generic funding:

> “We are seeking two regulator/NGO partners, one pharmacy or community-health partner, and a 90-day pilot across two ASEAN language communities. The output will be a verified public demo, a reproducible benchmark, and a country-launch kit.”

State exactly what the grant buys: partner fieldwork, data licensing or cleaning, translation review, device testing, security review, and independent evaluation.

## 5. Claims discipline

Use a three-level label in the pitch and repository:

- **Verified:** directly reproduced from a public source or test.
- **Self-reported:** stated by a partner or project team but not independently evaluated.
- **Target:** what the pilot intends to measure.

Never say “our competitors have no benchmarks.” Say:

> “Public benchmark artifacts were not available for us to independently reproduce in the comparable projects we reviewed. We are publishing ours.”

Never say “our AI is accurate” without the metric, dataset, split, confidence interval, geography, and failure cases.

## 6. Priority order for implementation

### First 30 days

1. Add source manifests and record provenance.
2. Split extraction, deterministic decision, and communication layers.
3. Add evidence IDs and a provenance drawer to the UI.
4. Create a secret-free fixture benchmark.
5. Add audit events with privacy-preserving hashes.
6. Make the offline demo reproducible from a clean clone.

### Days 31–60

1. Add claim-level evidence and replay.
2. Publish model cards and decision cards.
3. Add correction history and human escalation.
4. Run household and planner usability tests.
5. Add CI benchmark reports and release attestations.
6. Publish the country-adapter schema and first adapter guide.

### Days 61–90

1. Run a named partner pilot.
2. Publish anonymized results and limitations.
3. Add the Community Resilience Brief.
4. Validate the live public hostname and uptime monitoring.
5. Complete a security and privacy review.
6. Record the evidence-replay demo and submit the pitch.

## Success test

ASEAN Public Tools will have a genuinely differentiated story when an evaluator can clone the repository, run one command, view a source-backed result offline, inspect the exact evidence and rule versions, replay the decision, run the benchmark, see failure cases, and understand what a human must do next.

That is a stronger and more defensible advantage than claiming to have more AI features than previous winners.
