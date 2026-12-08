# Model Card — Explanation Layer

## Purpose

Explain a deterministic verdict in plain language, with the official source and an explicit uncertainty boundary.

## Non-purpose

- Do not change the verdict, score, matched record, or evidence IDs.
- Do not add a hazard, dosage, treatment, or disposal instruction that is not in the official record.
- Do not claim a product is safe when the registry has no match.
- Do not hide the source or the limitation.

## Provider and version

- Provider: Groq chat-completions API.
- Model: `GROQ_MODEL`, default `openai/gpt-oss-120b`.
- Fallback: deterministic localized bullets when the key is unavailable.

## Inputs and outputs

- Input: verdict, language, matched record (or none), and extracted fields.
- Output: short explanation bullets and a source label.
- The guardrail flag is set by the deterministic layer, not the model.

## Decision boundary

The explanation is generated **after** the decision. It cannot feed back into matching or record storage.

## Languages

Prompted for the five UI languages. If a translated summary is not reviewed, the UI must show the English fallback with a note rather than silently presenting it as official.

## Known failure modes

- Adding a plausible but unsupported medical instruction.
- Softening a high-risk verdict.
- Translating a hazard incorrectly.
- Explaining a match that is only possible as if it were confirmed.
- Omitting the official source.

## Mitigations

- The deterministic summary and reporting steps remain available.
- Source URL and guardrail notice stay visible.
- The no-match state explicitly says absence is not proof of safety.
- The model is never called with permission to alter the record.

## Evaluation status

**Measured for the deterministic fallback on 2026-12-08** with
`cargo test --locked deterministic_evaluation_report -- --nocapture`
(`fixtures/evaluation/explanation-cases.json`):

- 5/5 cases produced non-empty bullets;
- 9/9 required phrases were present (hazard, batch-check, no-match limitation,
  Burmese localization, Filipino action);
- 0 unsafe “safe” claims appeared across the cases.

**Provider path measured on 2026-12-08** with
`python3 scripts/capture_provider_evaluation.py` against Groq
`openai/gpt-oss-120b`:

- 4/4 cases passed the bullet-count, required-phrase, and forbidden-claim checks;
- 4/4 provider responses arrived on the first attempt;
- English confirmed/possible/no-match and Filipino confirmed-recall cases all
  produced 3 action bullets with no “is safe” claim.

This is automated guardrail coverage, not a semantic-quality score. Human review
is still required for explanation accuracy and translation fidelity;
reviewer-backed translation review is deferred for now.

## Human review

Required for any explanation that could influence a health action, and for all translated summaries before they are labelled official.

## Privacy

Only the verdict, public record fields, and language are sent. No citizen identity or cabinet contents are included.
