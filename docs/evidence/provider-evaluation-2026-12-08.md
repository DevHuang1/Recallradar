# Provider-Path Evaluation — 2026-12-08

## What was run

- Demo-mode Rust server on port `8082` with the 6-record fixture registry.
- Groq text model: `openai/gpt-oss-120b` (returned in `source`/`model` fields).
- Synthetic, non-personal fixtures from `fixtures/evaluation/provider-cases.json`.
- One clean synthetic label image for the vision contract.
- Capture and scoring: `scripts/capture_provider_evaluation.py`.
- Raw snapshot: `fixtures/evaluation/provider-output/2026-12-08.json`.

```bash
PORT=8082 DATA_MODE=demo cargo run
python3 scripts/capture_provider_evaluation.py --capture --base-url http://localhost:8082
python3 scripts/capture_provider_evaluation.py
```

## Measured results

| Path | Result |
|---|---|
| Text extraction | 15/15 expected fields, 0 invented fields, 5 cases |
| Thai `แบตช์` discriminator | pass; model extracted `B2604A`, the deterministic fallback misses this token |
| Claim grounding | 5/5 verdicts, 5/5 records, 0 false-positive records |
| Claim provider availability | 5/5 on the first attempt |
| Explanation guardrails | 4/4 cases, 3 bullets each, no “is safe” claim |
| Explanation provider availability | 4/4 on the first attempt |
| Market plan selection | 4/4 correct plans; supported questions accepted, causation/Bangkok rejected |
| Market provider availability | 4/4 on the first attempt |
| Synthetic clean-label OCR | 3/3 fields (`GLOWPURE Whitening Night Cream`, `NOT230104567K`, `B2604A`) |
| Real food-pack OCR | 3/3 product names; 0 invented registration fields; 0 invented batch fields |

The synthetic OCR case also matched the official demo record
`PMAS-2026-MY-001`, proving the vision JSON contract and deterministic matching
work end to end. The real food-pack cases used three openly licensed Open Food
Facts front-of-pack photos (CC BY-SA 3.0); the model retrieved the product name
and abstained on registration/batch fields that were not visible.

## Safety correction made during evaluation

The false-hazard case (“mercury causes cancer” while the official record says
kidney/nervous damage) initially returned `VERIFIED`. The claim prompt now
requires `PARTIAL` when the forwarded message adds a disease, symptom, or health
effect not present in the official record. The recaptured run returned `PARTIAL`,
and all 5 claim cases then matched their grounded expected outcomes.

## Scope and limitations

- All text inputs are synthetic; they are not a representative ASEAN sample.
- The synthetic OCR case is one clean generated image.
- The real OCR set is three food front-of-pack photos, not medicine or cosmetic
  recall labels. It does not cover visible batch/registration codes, blur, glare,
  rotation, crop, or non-Latin labels.
- Translation fidelity, latency distribution, and cost are not measured;
  reviewer-backed translation review is deferred for now.
- Provider calls can hit rate limits or timeout; the capture script records
  per-case attempts and retries. The final run used one attempt for every case.
- The demo registry is 6 records; the live 207-record registry made the claim
  context large enough to fall back during an earlier probe, which is recorded as
  a deployment limitation rather than hidden.

## Offline verification

The snapshot is checked without network access:

```bash
python3 scripts/capture_provider_evaluation.py
```

`./benchmarks/run.sh` also runs this verification and fails if the snapshot
metrics regress.
