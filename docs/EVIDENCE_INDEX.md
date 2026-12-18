# Evidence Index — ASEAN Public Tools
- **Build date:** 2026-12-08
- **Status:** Implementation, deterministic, and synthetic provider-path evidence. Pilot field sessions and reviewer-backed translation review are deferred; mobile apps (iPhone/Android/iOS) are out of scope for now, so mobile rows below are historical evidence only; no field or translation-accuracy results are claimed.

## 1. What this index is for

A reviewer should be able to answer:

- What was built?
- Which sources and versions does it use?
- Can the decision be replayed offline?
- What was measured, and what is still only a target?
- What are the known limitations?

## 2. Reproducible checks

| Check | Command | Last result |
|---|---|---|
| Rust tests | `cargo test --locked` | 24 passed |
| Deterministic evaluation | `cargo test --locked deterministic_evaluation_report -- --nocapture` | extraction 4/5 reg, 4/5 batch, 5/5 product; claim 5/5; matcher 7/7; explanation 5/5; market guard 9/9 |
| Provider-path evaluation | `python3 scripts/capture_provider_evaluation.py` | synthetic: extraction 15/15, claim 5/5, explanation 4/4, market 4/4, OCR 3/3; real food-pack OCR 3/3 product names, 0 invented reg/batch |
| Data-card counts | `python3 scripts/measure_data_card.py` | 8 records, 4 agencies, 8/8 complete required fields |
| Heat/haze model | `node --test frontend/tests/heat.test.mjs` | 7 passed |
| Official heat/haze links | `node --test frontend/tests/heat-official-links.test.mjs` | 3 passed |
| Escalation model | `node --test frontend/tests/escalation.test.mjs` | 6 passed |
| Translation status | `node --test frontend/tests/translation-status.test.mjs` | 4 passed |
| Mobile models + source health | `cd mobile && npm test` | 17 passed |
| Mobile typecheck | `cd mobile && npm run typecheck` | pass |
| Mobile Sources smoke (Android emulator) | Expo Go + adb/UIAutomator, see `docs/evidence/mobile-sources-tab-2026-12-08.md` | PASS |
| Mobile full-suite smoke (Android emulator) | Expo Go + adb/UIAutomator, see `docs/evidence/mobile-full-suite-2026-12-08.md` | PASS |
| Benchmarks, snapshot, replay | `./benchmarks/run.sh` | pass |
| Manifest/passport/sign-off/correction flow | `python3 scripts/test_audit_bundle_flow.py` | pass |
| Formatting | `cargo fmt --check` | pass |
| Python compile | `python3 -m py_compile scripts/*.py` | pass |

## 3. Evidence artifacts

- Source catalog: `sources/registry.json`
- Snapshot builder/verifier: `scripts/snapshot.py`
- Active manifest: `data/live/active_manifest.json` when activated
- Audit events: `data/audit_events.jsonl` — match, claim verification, A2UI chat, explanation, passport, sign-off, admin, and correction publication
  - `claim_verification_completed`
  - `a2ui_chat_completed`
  - `verdict_explained`
- Local escalation history: `recallradar_escalation_v1` in browser storage
- The offline integration test asserts claim, A2UI, explanation, correction, passport, sign-off, and admin audit events.
- Evidence Passport: `/p/:code`, `data/passports.json`
- Source health: `/api/sources`, `/sources`
- Offline bundle: `scripts/audit_bundle.py export`, `cabinet.json`, `verify.sh`
- Recorded-decision replay: `scripts/replay.py`
- Correction publication: `docs/CORRECTIONS.md`
- Translation fixture: `fixtures/translations/record-with-statuses.json`
- Deterministic evaluation fixtures: `fixtures/evaluation/`
- Provider evaluation cases: `fixtures/evaluation/provider-cases.json`
- Provider-output snapshot: `fixtures/evaluation/provider-output/2026-12-08.json`
- Real food-pack OCR fixtures: `fixtures/evaluation/real-labels/` (Open Food Facts, CC BY-SA 3.0)
- Official heat/haze alert links: `frontend/heat/official-alerts.json`
- Source policy: `scrapers/README.md` — live ingestion limited to official APIs, RSS, bulk downloads, or written permission; HTML/PDF parsers are fixture/manual-import only
- Provider evaluation evidence: `docs/evidence/provider-evaluation-2026-12-08.md`
- Provider capture/verifier: `scripts/capture_provider_evaluation.py`
- Accuracy evidence pack (per-language/per-field OCR, matcher): `docs/evidence/accuracy-evidence-2026-12-18.md`, `docs/evidence/accuracy-evidence-2026-12-18.json`, `submission/ACCURACY_EVIDENCE.md` (builder: `scripts/build_accuracy_evidence.py`)
- Deterministic evaluation report: `docs/evidence/deterministic-evaluation-2026-12-18.json`
- AI grounding retrieval evaluation: `docs/evidence/retrieval-evaluation-2026-12-18.json` (fixture: `fixtures/evaluation/retrieval-cases.json`; 13/25 → 25/25 top-1)
- Data-card measurement: `scripts/measure_data_card.py`
- Mobile Sources smoke evidence: `docs/evidence/mobile-sources-tab-2026-12-08.md`
- Mobile full-suite smoke evidence: `docs/evidence/mobile-full-suite-2026-12-08.md`
- Mobile Sources smoke driver: `scripts/smoke_mobile_sources.py`
- Pilot protocol: `docs/pilot/PROTOCOL.md`
- Model cards: `docs/model-cards/`
- Data cards: `docs/data-cards/`

## 4. Winner-lesson mapping

| Winner lesson | Implemented evidence |
|---|---|
| HUNU: field/offline operation | PWA service worker, offline cabinet, zero-build Heat module, pilot protocol |
| VRAI: scan → evidence → action → escalation → KPI | RecallRadar verdict, official source, family warning, triage, record report, passport, audit events |
| Green Leaf: narrow workflow + annotated evidence | Model cards, data cards, provider-output evaluation snapshot, source registry, parser versions, fixtures |
| Delibera: governance and multilingual review | Manifest-bound sign-offs, correction proposal/resolution/publication, translation-status labels and optional reviewer metadata |
| Macao: no unsupported hardware/dosing claims | Heat/haze module is explicitly screening guidance, not an official alert or diagnosis |

## 5. What is measured

- deterministic matcher behavior and confidence thresholds;
- deterministic text extraction and claim grounding, with measured misses recorded;
- Groq text extraction, claim grounding, explanation guardrails, and market-plan selection on synthetic fixtures;
- one synthetic clean-label vision case and three real food front-of-pack photos, testing product-name retrieval and reg/batch abstention only;
- deterministic explanation guardrails and market-plan allow-list rejection;
- demo data-card completeness and provenance/translation-metadata coverage;
- mobile source-health age/SLA/snapshot formatting against the shared fixture;
- Android emulator Sources tab end to end against the live `/api/sources` response;
- manifest hash/row-count verification;
- passport code and manifest binding;
- source-health classification;
- correction transition and publication flow;
- claim-verification, A2UI-chat, and explanation audit events;
- local escalation transitions and history;
- translation-status resolution, fallback labeling, and review invalidation on content correction;
- heat-index/PM2.5 category calculations;
- offline replay of a recorded decision.

## 6. What is not measured yet

- medicine/cosmetic recall-label OCR, including visible batch and registration codes;
- real-world OCR with blur, glare, rotation, crop, and non-Latin labels;
- translation fidelity for model-generated prose (reviewer-backed review deferred for now);
- human semantic review of model explanations beyond automated guardrails;
- provider latency and cost distributions;
- household time-to-verify and comprehension;
- live source coverage beyond the active manifest;
- planner decision quality in the field;
- language comprehension for Heat & haze;
- real regulator correction turnaround;
- live uptime and deployment health.

These are targets in `docs/pilot/PROTOCOL.md`; the field pilot is deferred, so they are not results.

## 7. Known limitations

- Limited source coverage; absence of a record does not prove safety. Myanmar FDA recall coverage was removed entirely on 2026-12-10 after its domain was found serving injected unrelated content, and the Philippines FDA direct feed can be WAF-blocked even though Firecrawl verified the official category feeds.
- Provider measurements use synthetic text, one clean generated OCR image, and three Open Food Facts food front-of-pack photos. Medicine/cosmetic recall labels, visible batch/registration extraction, and latency/cost still need review. Reviewer-backed translation review is deferred for now.
- The live 207-record registry made an earlier claim-verification provider call fall back; the controlled 6-record demo registry is what the provider evaluation measures.
- Mobile apps are out of scope for now. Historical mobile prototype evidence only: the Expo client covered RecallRadar, Heat & haze, Food prices & floods, the Evidence Passport, local escalation and source health; 17 Node tests covered shared models and source-health formatting, and the full-suite Android emulator smoke test passed. iOS simulator/device rendering was never verified.
- Heat & haze is English-only and uses screening bands, not national thresholds.
- Audit events are append-only application logs, not tamper-evident storage.
- The escalation tracker is local-only; it does not submit to a regulator or agency.
- Translation provenance is optional; most live/demo records lack it, so non-English UI defaults to `not_available` rather than claiming review.
- Correction publication/audit is not yet one durable transaction.
- Public source-health history remains incomplete.

## 8. Readiness

- **Public demo:** high, with the demo dataset and offline shell.
- **Regulator pilot:** medium; proposal/publication/sign-off/audit and deterministic/provider evaluation exist, but the field pilot is deferred and reviewer authorization plus transactional audit remain. No field results are claimed.
- **Production:** not yet; deployment verification, RBAC, monitoring, backups, and security review remain.
