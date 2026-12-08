# Replay a Recorded Decision

`scripts/replay.py` verifies a decision that was recorded in an offline audit bundle. It is a
**recorded-decision verifier**, not a second implementation of the Rust matcher.

## What it verifies

- the bundle artifact hashes in `bundle_manifest.json`
- the active manifest's file hashes and row counts
- the audit event's manifest ID, output hash, rule version, verdict, and evidence record IDs
- that every evidence record ID exists in the bundled snapshot
- the expected fixture's manifest, output hash, rule version, verdict, and evidence IDs

## What it does not verify

- it does not re-run the Rust matching algorithm
- it does not prove that the upstream regulator notice is truthful or current
- it does not provide a digital signature; hashes prove byte identity only

If matcher re-execution is required, run `cargo test --locked` and the HTTP integration test in
`scripts/test_audit_bundle_flow.py`.

## Command

```bash
python3 scripts/replay.py \
  --bundle fixtures/replay/bundle \
  --input fixtures/replay/sample-label.json \
  --expected fixtures/replay/sample-expected.json
```

The command exits `0` when the recorded event and bundled evidence agree with the expected
fixture, and `1` otherwise. The JSON output lists the manifest ID, event ID, hashes, evidence
record IDs, rule version, verdict, and any differences.

## Offline cabinet

`scripts/audit_bundle.py export` also writes `cabinet.json` and `verify.sh` beside
`bundle_manifest.json`. The cabinet records the manifest ID/hash, supported countries, declared
freshness SLAs, per-source health from the manifest, and the included artifact hashes. Run
`sh verify.sh` inside the bundle to verify the hashes offline. The cabinet explicitly records
`hash_integrity_only: true` and `digital_signature: null`; hashes are not a signature.

## Fixtures

- `fixtures/replay/bundle/` — minimal offline bundle with a manifest, one JSONL snapshot, audit events, and `bundle_manifest.json`
- `fixtures/replay/sample-label.json` — selects the positive recorded event
- `fixtures/replay/sample-expected.json` — positive expectation
- `fixtures/replay/no-match-label.json` — selects the no-match recorded event
- `fixtures/replay/no-match-expected.json` — no-match expectation
- `fixtures/replay/sample-expected-bad.json` — negative expectation for an output-hash mismatch
- `fixtures/replay/sample-expected-manifest-bad.json` — negative expectation for a manifest mismatch
