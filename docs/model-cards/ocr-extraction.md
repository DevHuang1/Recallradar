# Model Card — OCR Label Extraction

## Purpose

Extract candidate `product_name`, `registration_no`, and `batch_no` fields from a photographed food, medicine, or cosmetic label.

## Non-purpose

- Do not decide whether a product is recalled, safe, genuine, or safe to use.
- Do not invent missing or blurry fields.
- Do not replace the official notice, pharmacist, clinician, or regulator.
- Do not read expiry dates, manufacture dates, or barcodes as batch/registration numbers.

## Provider and version

- Provider: Groq chat-completions API.
- Model: `GROQ_VISION_MODEL`, default `qwen/qwen3.8-27b`.
- Deterministic fallback: no model call when the key is absent; the UI asks the user to type fields.

## Inputs and outputs

- Input: one label image, MIME type, optional language hint.
- Output: JSON with three candidate string fields or `null`.
- The user reviews and can edit every field before matching.

## Decision boundary

The model output is a **proposal only**. `src/matcher.rs` and `src/registry.rs` decide the match. The model never writes a recall record.

## Languages

The prompt requests literal label text. The web interface ships in English, Malay and Mandarin; recall records can carry Burmese, Thai and Filipino summaries, with English fallback when a reviewed translation is missing; one clean synthetic image and three real food-pack photos passed for product-name retrieval and reg/batch abstention, but medicine/cosmetic recall labels, blur/glare, and non-Latin script quality are not yet measured.

## Known failure modes

- Blurry, cropped, reflective, or low-light labels.
- Stylized fonts, non-Latin scripts, and very small batch codes.
- Confusing batch/lot with expiry or barcode.
- Hallucinating a plausible registration number when the label is incomplete.
- Returning extra prose instead of valid JSON.

## Mitigations

- Temperature `0.0` and JSON response format.
- Explicit `null` instruction for missing/ambiguous fields.
- User review before matching.
- Low-confidence OCR should abstain and ask for correction (see the benchmark fixture for low-confidence abstention).

## Evaluation status

### Synthetic clean label

**Measured on 2026-12-08.** A clean, generated label image
(`fixtures/evaluation/provider-output/synthetic-label.png`) was sent through
`/api/scan-json` to the configured Groq vision model. The model extracted:

- `GLOWPURE Whitening Night Cream`
- `NOT230104567K`
- `B2604A`

All three expected fields matched (3/3), and the deterministic matcher returned
the official `PMAS-2026-MY-001` record. This proves the vision endpoint and JSON
contract work end to end.

### Real-world food front-of-pack check

**Measured on 2026-12-08** on three openly licensed Open Food Facts photos
(`fixtures/evaluation/real-labels/`, CC BY-SA 3.0):

- product-name recall: **3/3** (`Nestlé MILO` / `MILO`);
- invented registration numbers: **0/3**;
- invented batch numbers: **0/3**.

The model correctly abstained on registration and batch fields that were not
visible. This is a narrow real-world food-pack check, not recall-label accuracy.

### Still not measured

- medicine and cosmetic recall labels;
- real batch/registration extraction from photos;
- blur, glare, rotation, crop, and non-Latin script OCR;
- field-level hallucination and abstention rates on a larger labelled sample;
- time-to-correct;
- reviewer-backed translation of OCR output (deferred for now).

The synthetic and three-photo results must not be presented as general OCR
accuracy.

## Human review

Required for any low-confidence or missing field. The UI must surface editable fields and an abstention path.

## Privacy

No label images are retained by default. The image is sent to the configured provider only when the user chooses OCR; otherwise deterministic typed/pasted matching is available.
