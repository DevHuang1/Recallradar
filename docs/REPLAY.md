# Replay a Recorded Decision

`scripts/replay.py` verifies a decision that was recorded in an offline audit bundle **and**
re-executes the Rust matcher through the server binary's `--replay-match` CLI.

## What it verifies

- the bundle artifact hashes in `bundle_manifest.json`
- the active manifest's file hashes and row counts
- the audit event's manifest ID, output hash, rule version, verdict, and evidence record IDs
- that every evidence record ID exists in the bundled snapshot
- the expected fixture's manifest, output hash, rule version, verdict, and evidence IDs
- that the Rust matcher (`--replay-match`) returns the recorded verdict, evidence IDs, manifest
  binding and rule version from the fixture input and bundled snapshot records
- the hash chain of `data/audit_journal.jsonl` when present in the bundle

## What it does not verify

- it does not prove that the upstream regulator notice is truthful or current
- it does not provide a digital signature; hashes prove byte identity only

The Rust binary must already be built (`cargo build --locked`), or `RECALLRADAR_BIN` /
`--matcher-bin` must point at it. `benchmarks/run.sh` adds a tampered-input case
(`fixtures/replay/tampered-label.json`) that must fail because the replayed verdict and evidence
no longer match the recorded event.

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
- `fixtures/replay/tampered-label.json` — altered input that the matcher must no longer map to the recorded evidence
