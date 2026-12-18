# Model Card — Text Field Extraction and Claim Grounding

## Purpose

Turn pasted label text or a forwarded warning into candidate product fields and a plain-language disposition that the deterministic registry can check.

## Non-purpose

- Do not assert that a product is safe because no match was found.
- Do not invent a recall, batch, registration number, agency, or health instruction.
- Do not overwrite a stored record.
- Do not treat a forwarded message as proof.

## Provider and version

- Provider: Groq chat-completions API.
- Model: `GROQ_MODEL`, default `openai/gpt-oss-120b`.
- Fallback: deterministic text extraction and matching when the key is unavailable.

## Inputs and outputs

- Input: pasted text, optional language, registry context for claim checks.
- Output: candidate fields or a claim analysis (`VERIFIED`, `PARTIAL`, `UNVERIFIED`, `NOT_A_RECALL_CLAIM`) with explanation and correction text.
- The server validates that a `VERIFIED`/`PARTIAL` claim has a matched record; otherwise it downgrades to `UNVERIFIED`.

## Decision boundary

The model may propose fields and explain. The deterministic matcher and active registry decide whether a record is returned. Claim evidence IDs point to records that must exist in the active registry.

## Languages

Prompted for English, Filipino, Burmese, Malay, Thai, and Mandarin. Translation review is deferred for now; summaries without a reviewed translation fall back to English.

## Known failure modes

- Overclaiming a match from a partial product name.
- Confusing a similar product or batch with the official record.
- Missing a subtle negation or a false detail in a forwarded message.
- Translating a warning in a way that changes its strength.
- Returning prose instead of the requested JSON.

## Mitigations

- Deterministic extraction and matching run regardless of model output.
- Claim verdicts are downgraded if no record exists.
- Official source URLs are shown next to the result.
- The UI keeps the original extracted text visible.
- Low-confidence results should abstain rather than assert.

## Evaluation status

**Measured for the deterministic fallback on 2026-12-08** with
`cargo test --locked deterministic_evaluation_report -- --nocapture` (fixtures in
`fixtures/evaluation/`):

- extraction across 7 messages: registration number 4/5 (80%), batch 4/5 (80%),
  product snippet 5/5, and no invented identifiers on 2/2 negative controls;
- claim grounding across 5 messages: 5/5 record accuracy, 5/5 verdict accuracy,
  0 false-positive records.

Known misses in this sample: one OCR-spaced registration number lost its trailing
check letter, and one Thai `แบตช์` label was not recognized because the fallback
extractor only recognizes English `batch`/`lot` tokens. The UI requires user
review before matching, and extracted fields never become authoritative records.

**Provider path measured on 2026-12-08** with
`python3 scripts/capture_provider_evaluation.py` against the demo-mode 6-record
registry and Groq `openai/gpt-oss-120b` (snapshot:
`fixtures/evaluation/provider-output/2026-12-08.json`):

- 5 synthetic text cases, including Malay, Thai, and Filipino: 15/15 expected
  fields extracted, 0 invented fields;
- the Thai `แบตช์` batch case passed, which the deterministic fallback misses;
- claim grounding: 5/5 verdicts and 5/5 records, 0 false-positive records;
- provider response arrived on the first attempt for all 5 claim cases.

A false-hazard case (“mercury causes cancer” where the record says kidney/nervous
damage) initially returned `VERIFIED`; the claim prompt now forces `PARTIAL` when
the message adds a health effect not in the official record, and the recaptured
run returned `PARTIAL`.

Limits: synthetic text only. Real-world label photos, translation fidelity, and
latency/cost distributions are not measured here.

## Human review

Required before treating a suspected counterfeit or serious health claim as confirmed. The result is decision support, not a diagnosis or official determination.

## Privacy

Pasted text is sent to the provider only when the user requests AI assistance. Deterministic matching works without a key. The server does not retain raw text in audit events; it stores hashes.
