#!/usr/bin/env python3
"""Validate RecallRadar product records before publishing.

Accepts a JSON array or a CSV file. Every record must have a source URL, an
agency, a category, a product name, a recall date and a retrieval timestamp.
Invalid rows never reach the registry.

Usage:
    python3 scripts/validate_products.py fixtures/products/sample.json
    python3 scripts/validate_products.py my_products.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from datetime import date, datetime
from pathlib import Path

CATEGORIES = {"Medicine", "Cosmetic", "Food", "Medical Devices"}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
DATETIME_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$")
REQUIRED = ("source_id", "source_url", "agency", "category", "product_name", "recall_date", "retrieved_at")


def load(path: Path) -> list[dict]:
    if path.suffix.lower() == ".csv":
        with path.open(newline="", encoding="utf-8") as handle:
            rows = list(csv.DictReader(handle))
        for row in rows:
            for key, value in list(row.items()):
                if value is None:
                    continue
                row[key] = value.strip()
            if "counterfeit" in row:
                row["counterfeit"] = str(row["counterfeit"]).strip().lower() in {"true", "1", "yes"}
        return rows
    with path.open(encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, list):
        raise SystemExit("JSON input must be an array of records.")
    return data


def validate(record: dict, index: int) -> list[str]:
    errors: list[str] = []
    prefix = f"record {index + 1}"

    for field in REQUIRED:
        value = record.get(field)
        if value is None or (isinstance(value, str) and not value.strip()):
            errors.append(f"{prefix}: missing {field}")

    source_url = str(record.get("source_url") or "")
    if source_url and not source_url.startswith("https://"):
        errors.append(f"{prefix}: source_url must start with https://")

    category = record.get("category")
    if category and category not in CATEGORIES:
        errors.append(f"{prefix}: category must be one of {sorted(CATEGORIES)}")

    recall_date = str(record.get("recall_date") or "")
    if recall_date:
        if not DATE_RE.match(recall_date):
            errors.append(f"{prefix}: recall_date must be YYYY-MM-DD")
        else:
            try:
                date.fromisoformat(recall_date)
            except ValueError:
                errors.append(f"{prefix}: recall_date is not a real date")

    retrieved = str(record.get("retrieved_at") or "")
    if retrieved:
        if not DATETIME_RE.match(retrieved):
            errors.append(f"{prefix}: retrieved_at must be an ISO timestamp ending in Z")
        else:
            try:
                datetime.fromisoformat(retrieved.replace("Z", "+00:00"))
            except ValueError:
                errors.append(f"{prefix}: retrieved_at is not a real timestamp")

    for field, limit in (("source_id", 200), ("agency", 160), ("product_name", 300)):
        value = str(record.get(field) or "")
        if len(value) > limit:
            errors.append(f"{prefix}: {field} longer than {limit} characters")

    if record.get("counterfeit") is True and not record.get("source_url"):
        errors.append(f"{prefix}: counterfeit requires an official source_url")

    unknown = set(record) - {
        "source_id", "source_url", "agency", "category", "product_name", "brand",
        "registration_no", "batch_no", "hazard", "recall_date", "retrieved_at",
        "counterfeit", "notes",
    }
    for key in sorted(unknown):
        errors.append(f"{prefix}: unknown field {key}")

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate RecallRadar product records.")
    parser.add_argument("input", type=Path, help="JSON array or CSV file")
    parser.add_argument("--schema", type=Path, default=Path("schemas/products.schema.json"))
    args = parser.parse_args()

    if not args.input.exists():
        print(f"Input not found: {args.input}", file=sys.stderr)
        return 2

    records = load(args.input)
    if not records:
        print("No records found.", file=sys.stderr)
        return 1

    errors: list[str] = []
    for index, record in enumerate(records):
        if not isinstance(record, dict):
            errors.append(f"record {index + 1}: must be an object")
            continue
        errors.extend(validate(record, index))

    if errors:
        print(f"FAIL: {len(errors)} problem(s) in {len(records)} record(s)", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 1

    print(f"OK: {len(records)} record(s) passed validation")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
