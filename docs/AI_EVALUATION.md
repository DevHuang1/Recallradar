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

### Real product-label photo set (2026-12-16)

Collected with Firecrawl image search from Open Food Facts, Open Beauty Facts,
Wikimedia Commons and DailyMed. The set has **29 real label images**: 13 food,
7 cosmetics, 7 medicines and 2 devices. Images and attribution are in
`fixtures/ocr/real/`; ground truth is in `fixtures/ocr/labels.real.json`; the
report is in `fixtures/ocr/report.real.json`.

Measured with the live Groq vision path (`qwen/qwen3.8-27b` on 2026-12-16):

| Metric | Result |
|---|---|
| HTTP success | **29 / 29** |
| Product-name match (substring or token containment) | **28 / 29 (96.6%)** |
| Product-name strict substring | **27 / 29 (93.1%)** |
| Product-name exact after normalisation | **7 / 29 (24.1%)** |
| Visible registration/approval IDs (4 labels) | **4 / 4 exact** |
| Registration identifier abstention (25 labels without one) | **25 / 25** |
| Visible batch/lot codes (4 labels) | **4 / 4 exact** |
| Batch abstention (25 labels without one) | **25 / 25** |
| Median latency | **21.4 s** (dominated by free-tier backoff; first two requests took 1.7 s and 1.0 s) |

By category, product-name match was food **12/13**, cosmetics **7/7**,
medicines **7/7**, devices **2/2**. The single product miss was
`milo-boost-up.jpg`, where the model returned “Nestlé MILO” and dropped the
“Boost Up” variant. Exact-name scores are low because the model often returns
the full package qualifier text; substring/token matching reflects the visible
product name better and both are reported.

The four visible identifiers tested were EpiPen Jr NDC `49502-501-01`,
Jardiance NDC `0597-0152-07`, TD Gold NDC `47884-0188-50`, and Zyprexa Chinese
approval number `H20020002`; the four visible lot codes were Member's Mark
`1110118HUV3419-1`, Peach hand cream crimp `8BV`, Panadol blister `320949P`, and
Risperdal blister `01-5009`. The model extracted all eight correctly and
returned empty registration/batch fields on all 25 images where no such code
was visible. This is a small opportunistic web-photo set, not a controlled
batch/lot or field benchmark.

Real-photo testing also exposed and fixed an API issue: JSON image endpoints
had a 128 KB body limit, so normal label photos returned HTTP 413. The limit
is now 6 MB for image payloads, the browser downsizes images to at most 1600 px
JPEG before upload, and `evaluate_ocr.py` retries HTTP 429 using `Retry-After`.

Run:

```bash
python3 scripts/evaluate_ocr.py \
  --base-url http://127.0.0.1:8080 \
  --labels fixtures/ocr/labels.real.json \
  --images fixtures/ocr/real \
  --json fixtures/ocr/report.real.json
```

Further OCR coverage still needed: controlled blur/glare/angle tests, larger
batch/lot sets from back-of-pack photos, more device and non-Latin labels, and
at least 5 explicit abstain-only cases.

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
- OCR now has a 29-image real front-of-pack set, but not a controlled
  blur/glare matrix or a large back-of-pack batch/lot benchmark.
- No field pilot, clinical validation or regulator review is claimed.
- `src/assistant.rs` is committed with the evidence-grounding changes; rerun
  the harnesses against the same commit.

## 8. Stress harnesses (2026-12-16)

Added repeatable stress scripts that write JSON reports:

- `scripts/stress_ocr.py` — deterministically generates rotated, cropped,
  blurred, darkened, glared, JPEG-compressed, downscaled and occluded variants
  of the real OCR fixture set and reports product/identifier accuracy and
  abstention per condition. `--dry-run` verifies generation without API calls.
  Smoke run on `baked-cheetos.jpg` (`rotate15`, `small480`): **2/2 HTTP 200,
  2/2 product match**. Full condition run is available with:
  `python3 scripts/stress_ocr.py --labels fixtures/ocr/labels.real.json --images fixtures/ocr/real --json fixtures/ocr/stress-ocr.report.json`.
- `scripts/evaluate_claim_stress.py` — 13 adversarial claim cases covering true
  claims, false hazards, safe negation, wrong batch, unknown product,
  injection inside a claim, promotion/non-claim, long forwarded text and
  Malay/Tagalog/Chinese. Latest run: **13/13 passed, 0 unsafe or
  misclassified**. The harness found a real bug: an unknown “Natural Glow
  Serum” was fuzzy-matched to an unrelated “NATURAL FLAVO” record. The
  deterministic claim fallback now requires a minimum match score (0.75)
  instead of accepting weak fuzzy matches as `PARTIAL`.
- `scripts/stress_assistant.py` — input validation, malformed JSON, bounded
  body size, English/Tagalog guardrails, English/Tagalog deterministic
  last-scan fallback, an allowed provider question, 4 concurrent deterministic
  requests, and a 14-request burst → 429 with `Retry-After: 5` → recovery.
  Latest run: **13/13 passed**.
- Rust retrieval tests in `src/ai_retrieval.rs` now also cover duplicate
  product names disambiguated by batch (12 duplicate records), a long noisy
  claim, and top-K limits on common terms. Total Rust tests: **72 passed**.

These harnesses found and drove fixes for the real-photo 413 body limit,
browser image downscaling, 429 retry handling, and weak claim-match false
positives. A simulated usability QA walkthrough is documented separately in
`docs/QA_SIMULATED_WALKTHROUGH_2026-12-16.md`; it is **not** real participant
evidence.

### Mobile explanation and notice-intake draft (2026-12-16)

> Historical note: mobile apps (iPhone/Android/iOS) are out of scope for now. The Expo work recorded here is retained as evaluation history only.

- The Expo mobile result screen now requests `/api/explain` for every verdict,
  renders the three plain-language bullets with an AI/fallback provenance line,
  includes them in Read Aloud, and displays claim-check provenance.
- Added authenticated backend endpoint
  `POST /api/admin/corrections/ai-draft` (no admin UI) that sends a pasted
  official notice to the text model and returns a **validated proposal only**:
  it requires `https://` source URL, normalizes category/agency to the
  supported MY/PH/SG list, validates dates, ignores model-supplied URLs, and
  never writes recall records, corrections, or snapshots. Live test on an
  NPRA-style notice returned a complete draft with `requires_human_review:
  true`; missing token → 401, invalid URL → 400. Rust tests: **76 passed**.

## 9. Bounded retrieval and provider reliability (2026-12-16)

- `src/ai_retrieval.rs` keeps model prompts bounded: claim verification sends
  the top 10 lexically relevant records and assistant grounding uses up to 12
  records instead of the entire registry. On the live **14,697-record** dataset
  this removes a multi-megabyte prompt that previously caused provider failures
  or silent deterministic fallbacks.
- Retrieval ranks by registration/batch identifiers, normalized product-name
  matches, brand and token overlap; ties prefer newer recalls. When nothing
  matches, claim verification falls back to the 6 most recent records so the
  model still receives a bounded context.
- The assistant now grounds questions about an **unscanned** product by
  retrieving registry candidates and verifying them with the deterministic
  matcher. Verified live responses for La Bliss returned Malaysia NPRA,
  Tretinoin and the 26 Nov 2026 recall date in 1.0–3.1 seconds.
- Claim verification rejects model outputs that claim a match without a
  record ID, and falls back to deterministic claim matching when the model says
  `UNVERIFIED` despite naming an official recalled product. A false-hazard
  forwarded claim now returns `PARTIAL` with the matched record instead of a
  contradictory `UNVERIFIED`.
- Groq assistant requests now use a larger completion budget and low reasoning
  effort to avoid truncated JSON responses; the unavailable default fallback
  model was removed.
- `cargo test --locked` covers retrieval behavior with five unit tests; total
  Rust tests: **69 passed**.
