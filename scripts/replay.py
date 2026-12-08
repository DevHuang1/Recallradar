#!/usr/bin/env python3
"""Verify a recorded decision against an offline audit bundle.

This command is deliberately honest about its scope: it replays the recorded
audit event, manifest, evidence record IDs, and hashes. It does not re-execute
the Rust matcher. Use the repository's Rust tests when matcher re-execution is
required.

Usage:
  python3 scripts/replay.py \
    --bundle fixtures/replay/bundle \
    --input fixtures/replay/sample-label.json \
    --expected fixtures/replay/sample-expected.json
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def safe_relative(value: str) -> Path:
    path = Path(value)
    if path.is_absolute() or ".." in path.parts:
        raise SystemExit(f"unsafe bundle-relative path: {value}")
    return path


def verify_bundle_manifest(bundle: Path, errors: list[str]) -> dict | None:
    path = bundle / "bundle_manifest.json"
    if not path.exists():
        return None
    info = load_json(path)
    for artifact in info.get("artifacts", []):
        try:
            relative = safe_relative(artifact["path"])
        except SystemExit as error:
            errors.append(str(error))
            continue
        target = bundle / relative
        if not target.exists():
            errors.append(f"missing artifact: {artifact['path']}")
        elif sha256_file(target) != artifact.get("sha256"):
            errors.append(f"artifact hash mismatch: {artifact['path']}")
    return info


def find_manifest(bundle: Path) -> Path:
    for candidate in (
        bundle / "data" / "live" / "active_manifest.json",
        bundle / "active_manifest.json",
        bundle / "data" / "active_manifest.json",
    ):
        if candidate.exists():
            return candidate
    raise SystemExit("no active_manifest.json found in bundle")


def manifest_file_path(bundle: Path, relative: str) -> Path:
    relative_path = safe_relative(relative)
    for root in (bundle / "data", bundle):
        candidate = root / relative_path
        if candidate.exists():
            return candidate
    raise SystemExit(f"manifest file missing from bundle: {relative}")


def verify_manifest_files(bundle: Path, manifest: dict) -> list[Path]:
    files = manifest.get("files")
    if not isinstance(files, list) or not files:
        raise SystemExit("manifest contains no files")
    resolved = []
    for entry in files:
        relative = entry.get("path")
        if not relative:
            raise SystemExit("manifest file entry is missing path")
        target = manifest_file_path(bundle, relative)
        digest = sha256_file(target)
        if digest != entry.get("sha256"):
            raise SystemExit(f"manifest hash mismatch: {relative}")
        expected_rows = entry.get("row_count")
        if expected_rows is not None and relative.endswith(".jsonl"):
            rows = sum(1 for line in target.read_text(encoding="utf-8").splitlines() if line.strip())
            if rows != expected_rows:
                raise SystemExit(f"manifest row count mismatch: {relative}")
        resolved.append(target)
    return resolved


def load_records(files: list[Path]) -> dict[str, dict]:
    records: dict[str, dict] = {}
    for path in files:
        if path.suffix == ".jsonl":
            rows = load_jsonl(path)
        else:
            loaded = load_json(path)
            rows = loaded if isinstance(loaded, list) else [loaded]
        for record in rows:
            record_id = record.get("id")
            if record_id:
                records[record_id] = record
    return records


def find_event(events: list[dict], fixture: dict) -> dict:
    event_id = fixture.get("event_id")
    input_hash = fixture.get("input_hash")
    matches = [
        event
        for event in events
        if (not event_id or event.get("event_id") == event_id)
        and (not input_hash or event.get("input_hash") == input_hash)
    ]
    if not matches:
        raise SystemExit("no matching audit event found in bundle")
    return matches[-1]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", required=True)
    parser.add_argument("--input", required=True)
    parser.add_argument("--expected", required=True)
    args = parser.parse_args()

    bundle = Path(args.bundle).resolve()
    errors: list[str] = []
    info = verify_bundle_manifest(bundle, errors)

    manifest_path = find_manifest(bundle)
    manifest = load_json(manifest_path)
    if info and info.get("manifest_id") != manifest.get("manifest_id"):
        errors.append("bundle manifest ID does not match active manifest")
    record_files = verify_manifest_files(bundle, manifest)
    records = load_records(record_files)

    audit_path = bundle / "data" / "audit_events.jsonl"
    if not audit_path.exists():
        audit_path = bundle / "audit_events.jsonl"
    if not audit_path.exists():
        raise SystemExit("audit_events.jsonl is missing from bundle")
    events = load_jsonl(audit_path)

    fixture = load_json(Path(args.input).resolve())
    event = find_event(events, fixture)
    expected = load_json(Path(args.expected).resolve())

    event_records = sorted(event.get("record_ids") or [])
    expected_records = sorted(expected.get("evidence_record_ids") or [])
    if event_records != expected_records:
        errors.append(
            f"evidence record IDs differ: event={event_records} expected={expected_records}"
        )
    for record_id in event_records:
        if record_id not in records:
            errors.append(f"evidence record missing from snapshot: {record_id}")

    if event.get("dataset_manifest") != manifest.get("manifest_id"):
        errors.append(
            f"event manifest {event.get('dataset_manifest')} does not match active manifest {manifest.get('manifest_id')}"
        )
    if expected.get("manifest_id") and event.get("dataset_manifest") != expected.get("manifest_id"):
        errors.append("event manifest does not match expected manifest")
    if expected.get("output_hash") and event.get("output_hash") != expected.get("output_hash"):
        errors.append("output hash does not match expected output hash")
    if expected.get("rule_version") and event.get("rule_version") != expected.get("rule_version"):
        errors.append("rule version does not match expected rule version")
    if expected.get("verdict") and event.get("verdict") != expected.get("verdict"):
        errors.append("verdict does not match expected verdict")
    for required in ("output_hash", "rule_version"):
        if not event.get(required):
            errors.append(f"audit event is missing {required}")

    result = {
        "ok": not errors,
        "mode": "recorded-decision-verification",
        "note": "Verifies the recorded audit event, manifest, hashes, and evidence IDs; does not re-execute the Rust matcher.",
        "bundle": str(bundle),
        "manifest_id": manifest.get("manifest_id"),
        "event_id": event.get("event_id"),
        "input_hash": event.get("input_hash"),
        "output_hash": event.get("output_hash"),
        "evidence_record_ids": event_records,
        "rule_version": event.get("rule_version"),
        "verdict": event.get("verdict"),
        "differences": errors,
    }
    print(json.dumps(result, indent=2))
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
