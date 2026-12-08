# Deterministic Evaluation Fixtures

These fixtures measure code paths that run offline without a model provider.
They are deliberately small and curated; they are **not** a representative
sample of ASEAN labels, languages, or forwarded messages.

| File | Measures |
|---|---|
| `extraction-cases.json` | deterministic registration/batch/product extraction |
| `claim-cases.json` | forwarded-message claim grounding and false-positive control |
| `matching-cases.json` | verdict and record selection across exact and partial inputs |
| `explanation-cases.json` | deterministic fallback guardrails and localization |
| `market-plan-cases.json` | market-plan allow-list acceptance and rejection |
| `provider-cases.json` | synthetic text/claim/explanation/market inputs plus synthetic and real food-pack OCR cases |
| `provider-output/2026-12-08.json` | captured Groq responses and per-case attempts |
| `provider-output/synthetic-label.png` | clean synthetic OCR contract case |
| `real-labels/` | three Open Food Facts food front-of-pack photos (CC BY-SA 3.0) |

Run the offline deterministic report:

```bash
cargo test --locked deterministic_evaluation_report -- --nocapture
```

Capture provider outputs against a demo-mode server, then verify the snapshot
offline:

```bash
PORT=8082 DATA_MODE=demo cargo run
python3 scripts/capture_provider_evaluation.py --capture --base-url http://localhost:8082
python3 scripts/capture_provider_evaluation.py
```

The test asserts conservative floors and prints the full JSON report. Known
misses stay visible in the report rather than being removed from the fixtures.
The real OCR set covers food front-of-pack product names and reg/batch
abstention only; medicine/cosmetic recall labels, visible batch/registration
codes, blur/glare/non-Latin OCR, translation fidelity, and latency/cost
distributions remain out of scope.
