# Model Cards

These cards document every AI-supported component and its decision boundary. They are deliberately conservative: the model may extract, route, translate, or explain, but the deterministic matcher, registry, and source snapshot decide what is asserted.

- [OCR label extraction](./ocr-extraction.md)
- [Text field extraction](./text-field-extraction.md)
- [Market query planner](./market-query-planner.md)
- [Explanation layer](./explanation-layer.md)

No model card claims an accuracy result that has not been measured. Deterministic
and provider-path results are reported separately, and synthetic/clean-fixture
results are never presented as real-world accuracy. Reproduce the current
reports with:

```bash
cargo test --locked deterministic_evaluation_report -- --nocapture
python3 scripts/capture_provider_evaluation.py
```

Fixtures and the provider-output snapshot live in `fixtures/evaluation/` (see its
README for scope); the data-card counts live in
`scripts/measure_data_card.py`.
