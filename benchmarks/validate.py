#!/usr/bin/env python3
"""Offline benchmark runner.

Validates every case and expected output against the published schemas, checks
case/expected parity, reproduces the price arithmetic, and confirms that the
recall fixtures used by the cases exist in the active manifest.

No network access and no secrets are required.
"""

from __future__ import annotations

import glob
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

try:
    import jsonschema
except ImportError:  # pragma: no cover
    jsonschema = None


def load(path: Path):
    return json.loads(path.read_text())


def jsonl(path: Path):
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def main() -> int:
    errors = []
    checked = 0
    suites = sorted(
        p
        for p in (ROOT / "benchmarks").iterdir()
        if p.is_dir() and not p.name.startswith("__") and not p.name.startswith(".")
    )

    schemas = {p.name: load(p) for p in (ROOT / "schemas").glob("*.schema.json")}
    case_schema = schemas["benchmark-case.schema.json"]
    expected_schema = schemas["benchmark-expected.schema.json"]

    if jsonschema:
        for name, schema in schemas.items():
            try:
                jsonschema.Draft202012Validator.check_schema(schema)
            except Exception as exc:  # noqa: BLE001
                errors.append(f"invalid schema {name}: {exc}")

        fixture_contracts = [
            ("fixtures/passport", "evidence-passport.schema.json"),
            ("fixtures/source_health", "source-health.schema.json"),
            ("fixtures/corrections", "correction-proposal.schema.json"),
            ("fixtures/translations", "recall-record-v2.schema.json"),
            ("fixtures/community", "community-flag.schema.json"),
        ]
        for directory, schema_name in fixture_contracts:
            schema = schemas.get(schema_name)
            if not schema:
                errors.append(f"missing schema {schema_name}")
                continue
            for fixture_path in sorted((ROOT / directory).glob("*.json")):
                try:
                    jsonschema.Draft202012Validator(schema).validate(load(fixture_path))
                except Exception as exc:  # noqa: BLE001
                    errors.append(f"{fixture_path.name}: {exc.message}")

        audit_schema = schemas.get("audit-event.schema.json")
        audit_fixture = ROOT / "fixtures/replay/bundle/data/audit_events.jsonl"
        if audit_schema and audit_fixture.exists():
            for event in jsonl(audit_fixture):
                try:
                    jsonschema.Draft202012Validator(audit_schema).validate(event)
                except Exception as exc:  # noqa: BLE001
                    errors.append(f"audit event {event.get('event_id')}: {exc.message}")

    manifest = load(ROOT / "fixtures/source_registry/manifest.fixture.json")
    manifest_record_sources = {s["source_id"] for s in manifest["sources"]}

    for suite in suites:
        cases_path = suite / "cases.jsonl"
        expected_path = suite / "expected.jsonl"
        if not cases_path.exists() or not expected_path.exists():
            errors.append(f"{suite.name}: missing cases.jsonl or expected.jsonl")
            continue
        cases = jsonl(cases_path)
        expected = jsonl(expected_path)
        if sorted(c["case_id"] for c in cases) != sorted(e["case_id"] for e in expected):
            errors.append(f"{suite.name}: case/expected id mismatch")

        for case in cases:
            checked += 1
            if jsonschema:
                for err in jsonschema.Draft202012Validator(case_schema).iter_errors(case):
                    errors.append(f"{case['case_id']}: {err.message}")
            if case["suite"] != suite.name:
                errors.append(f"{case['case_id']}: suite field '{case['suite']}' does not match folder '{suite.name}'")

        for exp in expected:
            if jsonschema:
                for err in jsonschema.Draft202012Validator(expected_schema).iter_errors(exp):
                    errors.append(f"{exp['case_id']}: {err.message}")

        # Reproduce declared arithmetic where the case provides operands.
        for case, exp in zip(cases, expected):
            inp = case.get("input", {})
            if "baseline" in inp and isinstance(inp.get("followup"), dict):
                b, f = inp["baseline"]["value"], inp["followup"]["value"]
                actual = round((f - b) / b * 100, 6)
                declared = exp.get("metrics", {}).get("percent_change")
                if declared is not None and abs(actual - declared) > 1e-3:
                    errors.append(f"{case['case_id']}: percent_change {declared} != reproduced {actual}")
            if "manifest_id" in inp and inp["manifest_id"] != manifest["manifest_id"]:
                errors.append(f"{case['case_id']}: unknown manifest {inp['manifest_id']}")
            for rid in exp.get("evidence_record_ids", []):
                prefix = rid.split("-")[2] if rid.startswith("PMAS-") else None
                country = {"MY": "malaysia_npra", "MM": "myanmar_fda", "PH": "philippines_fda", "SG": "singapore_hsa"}.get(prefix or "")
                if country and country not in manifest_record_sources:
                    errors.append(f"{case['case_id']}: evidence record {rid} has no source in the fixture manifest")

    status = "pass" if not errors else "fail"
    print(json.dumps({
        "status": status,
        "cases_checked": checked,
        "suites": [s.name for s in suites],
        "schema_validation": "jsonschema" if jsonschema else "skipped (jsonschema not installed)",
        "network_calls": 0,
        "secrets_required": 0,
        "errors": errors,
    }, indent=2))
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
