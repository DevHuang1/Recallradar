#!/usr/bin/env python3
"""Report measured coverage facts for the recall data card.

This does not call the network and does not claim live coverage. It counts what
is actually present in the reviewed demo registry so the data card can state
measured numbers instead of placeholders.
"""

from __future__ import annotations

import argparse
import collections
import json
from pathlib import Path

REQUIRED_FIELDS = [
    "id",
    "product_name",
    "brand",
    "category",
    "registration_no",
    "batch_no",
    "agency",
    "country_code",
    "hazard_substance",
    "warning_level",
    "recall_date",
    "official_source_url",
    "plain_language_summary",
    "reporting_steps",
]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--records", default="data/asean_recalls.json")
    parser.add_argument("--registry", default="sources/registry.json")
    args = parser.parse_args()

    records = json.loads(Path(args.records).read_text(encoding="utf-8"))
    registry = json.loads(Path(args.registry).read_text(encoding="utf-8"))
    sources = registry.get("sources", [])

    missing = {
        field: sum(
            1
            for record in records
            if record.get(field) in (None, "", [], {})
        )
        for field in REQUIRED_FIELDS
    }
    translation_statuses = collections.Counter()
    for record in records:
        metadata = record.get("translation_metadata") or {}
        if not metadata:
            translation_statuses["missing"] += 1
        for entry in metadata.values():
            translation_statuses[entry.get("status", "unknown")] += 1

    report = {
        "records": len(records),
        "countries": dict(
            sorted(collections.Counter(r.get("country_code", "??") for r in records).items())
        ),
        "agencies": sorted({r.get("agency", "") for r in records if r.get("agency")}),
        "required_field_completeness": {
            "complete_records": sum(
                1
                for record in records
                if all(
                    record.get(field) not in (None, "", [], {})
                    for field in REQUIRED_FIELDS
                )
            ),
            "total_records": len(records),
            "missing_by_field": {field: count for field, count in missing.items() if count},
        },
        "provenance_coverage": {
            "with_provenance": sum(1 for record in records if record.get("provenance")),
            "total_records": len(records),
            "note": "Demo seed records are illustrative; snapshot builds add per-record provenance.",
        },
        "translation_metadata": {
            "records_without_metadata": translation_statuses.get("missing", 0),
            "status_counts": {key: value for key, value in sorted(translation_statuses.items()) if key != "missing"},
            "note": "Missing non-English metadata is displayed as not_available, never as reviewed.",
        },
        "configured_sources": {
            "total": len(sources),
            "by_kind": dict(sorted(collections.Counter(s.get("dataset_kind", "other") for s in sources).items())),
            "recall_sources": [s.get("source_id") for s in sources if s.get("dataset_kind") == "recall"],
        },
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
