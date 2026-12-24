#!/usr/bin/env bash
# Offline benchmark runner: no network, no API keys, no secrets.
set -euo pipefail

cd "$(dirname "$0")/.."

PY="${PYTHON:-python3}"
if [ -x ".venv/bin/python" ]; then
  PY=".venv/bin/python"
fi

echo "== contract validation =="
"$PY" benchmarks/validate.py

echo "== data card measurement =="
"$PY" scripts/measure_data_card.py >/dev/null
echo '{"status":"pass","note":"data card counts reproduced"}'

echo "== snapshot round-trip =="
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
"$PY" scripts/snapshot.py build \
  --records data/asean_recalls.json \
  --source-id malaysia_npra \
  --parser-version malaysia-npra@1.0.0 \
  --retrieved-at "2026-12-07T02:00:00Z" \
  --out "$tmp" \
  --activate >/dev/null
"$PY" scripts/snapshot.py verify --manifest "$tmp/live/active_manifest.json"

echo "== recall parser tests =="
"$PY" -m unittest discover -s scrapers -p "test_*.py" >/dev/null
echo '{"status":"pass","note":"parser tests ok"}'

echo "== replay CLI =="
if [ ! -x "target/debug/recallradar-asean" ] && [ ! -x "target/release/recallradar-asean" ]; then
  if command -v cargo >/dev/null 2>&1; then
    cargo build --locked >/dev/null 2>&1
  else
    echo "replay CLI requires the Rust matcher binary; run cargo build --locked" >&2
    exit 1
  fi
fi
"$PY" scripts/replay.py \
  --bundle fixtures/replay/bundle \
  --input fixtures/replay/sample-label.json \
  --expected fixtures/replay/sample-expected.json >/dev/null
"$PY" scripts/replay.py \
  --bundle fixtures/replay/bundle \
  --input fixtures/replay/no-match-label.json \
  --expected fixtures/replay/no-match-expected.json >/dev/null
for negative in sample-expected-bad.json sample-expected-manifest-bad.json; do
  if "$PY" scripts/replay.py \
    --bundle fixtures/replay/bundle \
    --input fixtures/replay/sample-label.json \
    --expected "fixtures/replay/$negative" >/dev/null 2>&1; then
    echo "negative replay case $negative unexpectedly passed" >&2
    exit 1
  fi
done
if "$PY" scripts/replay.py \
  --bundle fixtures/replay/bundle \
  --input fixtures/replay/tampered-label.json \
  --expected fixtures/replay/sample-expected.json >/dev/null 2>&1; then
  echo "tampered-input replay case unexpectedly passed" >&2
  exit 1
fi
echo '{"status":"pass","note":"replay positive and negative cases ok"}'

echo "== frontend API contract check =="
if command -v node >/dev/null 2>&1; then
  node scripts/check-api-contract.mjs >/dev/null
  echo '{"status":"pass","note":"API validators satisfy sample contract"}'
else
  echo "node not installed; skipped API contract check" >&2
fi

echo "== frontend model tests =="
if command -v node >/dev/null 2>&1; then
  node --test frontend/tests/*.test.mjs >/dev/null
  echo '{"status":"pass","note":"frontend model tests ok"}'
else
  echo "node not installed; skipped frontend model tests" >&2
fi

echo "== provider-output evaluation (offline verify) =="
"$PY" scripts/capture_provider_evaluation.py >/dev/null
echo '{"status":"pass","note":"provider-output snapshot metrics ok"}'

echo "== accuracy evidence pack (drift check) =="
"$PY" scripts/build_accuracy_evidence.py --check
echo '{"status":"pass","note":"accuracy evidence pack matches fixtures"}'
