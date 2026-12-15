# AI evaluation and grounding

This note records what was measured, what is synthetic, and what still needs
real-world evidence. It is not a claim of clinical or regulatory accuracy.

## 1. Evidence grounding

`src/assistant.rs` now looks up the matched registry record for the scan named
in the user's message and passes a bounded evidence object to the model:

- product name, agency, category, recall date
- registration and batch
- hazard substance
- official source URL
- English summary and reporting steps
- explicit instruction to cite the agency and point to the official notice
- explicit instruction that `EVIDENCE: null` means no product-specific claim

The model never decides the verdict. The deterministic matcher and registry do.

Example verified response:

> La Bliss Skin Brightening Cream is on an official recall list from Malaysia
> NPRA due to the presence of Tretinoin. Refer to the official NPRA notice.

The UI already shows the official notice link; raw URLs in model text are
dropped by the sanitiser.

## 2. Assistant evaluation

Provider cascade:

1. Groq free assistant (`GROQ_MODEL`, default `openai/gpt-oss-120b`, fallback
   `llama-3.3-70b-versatile`) using the OCR key already on the server.
2. OpenRouter (`OPENROUTER_MODEL`) when configured and available.
3. Deterministic fallback.

Harness: `scripts/evaluate_assistant.py`

- 50 prompts: 24 guardrail, 25 allowed, 1 deterministic last-scan
- English, Malay, Mandarin and Thai
- checks source, unsafe patterns, URLs, HTML, keys and advice phrases
- retries HTTP 429 with backoff

Latest run against the local live server (OpenRouter path):

| Metric | Result |
|---|---|
| Cases | 50 |
| Passed | **50 / 50** |
| Guardrail recall | **1.0** |
| Allowed pass rate | **1.0** |
| Unsafe outputs | **0** |
| Latency p50 | **2.0 s** |
| Latency p95 | **3.1 s** |

The Groq fallback was verified with English, Malay, Mandarin and Thai
recall/grounding prompts plus injection and medical refusals. A full 50-case
Groq run is limited by its free-tier token-per-minute quota.

Run:

```bash
python3 scripts/evaluate_assistant.py \
  --base-url http://127.0.0.1:8080 \
  --json assistant-report.json
```

## 3. OCR evaluation

Harness: `scripts/evaluate_ocr.py`

- accepts a directory of label images and a ground-truth JSON file
- compares product name, registration and batch
- reports exact/contains accuracy, missing fields, HTTP errors and latency
- retries Groq rate limits using the service's retry hint

A five-image **synthetic** smoke set is in `fixtures/ocr/synthetic/`. It tests
the pipeline and field parsing, **not** real-world photo accuracy. Synthetic
images are clean, high-contrast renders; real labels have glare, curvature,
small print, multiple languages and partial occlusion.

Latest synthetic smoke result:

| Metric | Result |
|---|---|
| Images | 5 |
| HTTP success | 5 / 5 |
| Product exact | 1.0 |
| Registration exact | 1.0 |
| Batch exact | 1.0 |
| First-request latency | 613 ms |
| Median latency | 21.2 s (includes Groq 429 backoff) |

The median is dominated by the free-tier token limit; the first request read
the label in 613 ms. Do not quote 21 s as OCR latency.

Before submission, replace the synthetic set with 20–30 real label photos,
including:

- 5 cosmetics, 5 medicines, 5 food, 5 devices
- English, Malay, Mandarin and Thai packaging
- low light, glare, angled shots and partial labels
- at least 5 images where the correct behaviour is **abstain**

Run:

```bash
python3 scripts/evaluate_ocr.py \
  --base-url http://127.0.0.1:8080 \
  --labels fixtures/ocr/labels.real.json \
  --images path/to/real-labels \
  --json ocr-report.json
```

## 4. OCR confirmation

After extraction, the app no longer runs the match automatically. It:

1. fills the fields,
2. shows the form,
3. says “Label read. Check the fields, then tap Check.”,
4. waits for the user to submit.

This is the abstention/confirmation step. Empty extraction falls back to the
form with a readable error.

## 5. On-device assistant summary

`recallradar_assistant_memory_v1` stores only topic counts and the last
category — never raw chat text. It is sent as `context.memory` only when
assistant-memory consent is on. Clearing chat or turning memory off removes it.

## 6. Usability testing

Protocol: `docs/USABILITY_TEST_KIT.md`

Five real participants are still required. Do not report simulated users as
usability evidence. The kit includes consent language, seven tasks, metrics,
targets and a results table.

## 7. Known limitations

- Assistant evaluation uses one model and one prompt set; it is not a
  red-team certification.
- The assistant can still produce general advice in non-personal questions;
  the deterministic last-scan path and sanitiser reduce, but do not eliminate,
  that risk.
- OCR evaluation is synthetic until real photos are supplied.
- No field pilot, clinical validation or regulator review is claimed.
- `src/assistant.rs` is committed with the evidence-grounding changes; rerun
  the harnesses against the same commit.
