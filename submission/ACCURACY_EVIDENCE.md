# Accuracy evidence — RecallRadar

Reviewer summary generated from `docs/evidence/accuracy-evidence-2026-12-18.json` (`scripts/build_accuracy_evidence.py`). Full notes and limitations are in `docs/evidence/accuracy-evidence-2026-12-18.md`.

## Provenance

| Field | Value |
|---|---|
| Provider snapshot | `fixtures/evaluation/provider-output/2026-12-08.json` |
| Captured at | 2026-12-08T08:26:39.187987+00:00 |
| Data mode | demo |
| Registry records | 6 |
| Manifest id | none recorded (demo registry) |
| Model path | `groq:openai/gpt-oss-120b` |
| Deterministic report | `docs/evidence/deterministic-evaluation-2026-12-18.json` |

## Headline metrics

| Path | Metric | Result |
|---|---|---|
| Text extraction (all languages) | fields | **15/15** (100.0%) |
| Text extraction | invented fields | 0 |
| OCR — synthetic clean label | fields | **3/3** |
| OCR — real food packs | product name recall | **3/3** |
| OCR — real food packs | registration abstained | 3/3 |
| OCR — real food packs | batch abstained | 3/3 |
| Claim grounding | verdicts | **5/5** |
| Claim grounding | records | **5/5** |
| Claim grounding | false-positive records | 0 |
| Explanation guardrails | pass | **4/4** |
| Market query plan | plan accuracy | **4/4** |
| Deterministic matcher | verdict / record | **7/7 / 7/7** |
| Deterministic matcher | false RED on negatives | 0 |
| Deterministic extraction | product / registration / batch recall | 5/5 / 4/5 / 4/5 |
| AI grounding retrieval | top-1 / hit@5 (English/Malay/Thai/Chinese) | **25/25 / 25/25** (was 13/25 / 13/25) |

## Text extraction by language and field

| Language | Cases | Fields | Accuracy | Product name | Registration | Batch |
|---|---|---|---|---|---|---|
| English (en) | 1 | 3/3 | 100.0% | 1/1 | 1/1 | 1/1 |
| Malay (ms) | 1 | 3/3 | 100.0% | 1/1 | 1/1 | 1/1 |
| Thai (th) | 1 | 3/3 | 100.0% | 1/1 | 1/1 | 1/1 |
| Filipino (fil) | 1 | 3/3 | 100.0% | 1/1 | 1/1 | 1/1 |
| Unrelated text (abstain) | 1 | 3/3 | 100.0% | 1/1 | 1/1 | 1/1 |

## OCR by field

| Case | Product name | Registration | Batch | Note |
|---|---|---|---|---|
| Synthetic `synthetic_clean_label` | pass | pass | pass | Clean synthetic label, not a real-world OCR accuracy sample. |
| Real `real_milo_200ml` | pass (`Nestlé MILO`) | abstained | abstained | Front-of-pack food photo; no registration or batch code visible. |
| Real `real_milo_boost_up` | pass (`Nestlé MILO`) | abstained | abstained | Front-of-pack food photo; no registration or batch code visible. |
| Real `real_milo_classic` | pass (`MILO`) | abstained | abstained | Front-of-pack food photo; no registration or batch code visible. |

## Scope and limitations

- Text cases are synthetic and non-personal; they are not a representative ASEAN sample.
- The synthetic OCR case is one clean generated image. The real OCR set is three Open Food Facts food front-of-pack photos (CC BY-SA 3.0), not medicine or cosmetic recall labels, and has no visible registration/batch ground truth.
- Blur, glare, rotation, crop, non-Latin script OCR, translation fidelity, latency and cost are not measured.
- The provider snapshot used the 6-record demo registry with `manifest_id: null`; the 14,697-record live registry is measured separately by the deterministic matcher suite and runtime evidence, not this snapshot.
- No pilot or field-impact result is claimed. This pack supports reproducibility, not population accuracy.

## Reproduce

```bash
python3 scripts/capture_provider_evaluation.py          # offline verify of snapshot thresholds
cargo test --locked deterministic_evaluation_report -- --nocapture
python3 scripts/build_accuracy_evidence.py              # rebuild this pack
python3 scripts/build_accuracy_evidence.py --check      # fail on drift
```

