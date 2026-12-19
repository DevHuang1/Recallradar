#!/usr/bin/env python3
"""Expand Malaysia and Singapore recall coverage from non-government sources.

Inputs:
- Malaysia: archived HTML of NPRA's official Product Recall table, retrieved via
  web.archive.org (not by scraping npra.gov.my directly).
- Singapore: JSON output from the non-government Pipeworx sg-hsa-recalls gateway,
  which preserves official HSA notice links.

The script keeps every existing snapshot record unchanged and adds only direct
product recalls/safety actions with an official agency link attached.

Usage:
  python3 scripts/import_my_sg_recalls.py \
      --manifest data/live/active_manifest.json \
      --my-html /path/to/npra-product-recall-archive.html \
      --sg-json /path/to/hsa_pipeworx_raw.json \
      --out /path/to/expanded_records.json \
      --report /path/to/report.json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scrapers"))
sys.path.insert(0, str(ROOT / "scripts"))

import import_ph_workbook as ph_import  # noqa: E402
import sync_recalls as sync  # noqa: E402

MY_AGENCY = "Malaysia NPRA"
SG_AGENCY = "Singapore HSA"
MY_SOURCE = next(source for source in sync.SOURCES if source.agency == MY_AGENCY)
SG_SOURCE = next(source for source in sync.SOURCES if source.agency == SG_AGENCY)
MY_RECALL_PAGE = (
    "https://www.npra.gov.my/index.php/en/consumers/safety-information/product-recall.html"
)
SG_ANNOUNCEMENT_PREFIX = "https://www.hsa.gov.sg/announcements/"
HSA_KIND_RECALL = "recall"
HSA_DIRECT_ACTION_ALERT_RE = re.compile(
    r"\brecall\b|\bcounterfeit\b|\billegal\b|\badulterated\b|"
    r"suspension of sales|sales of .*? suspended|cessation of the marketing|"
    r"voluntary withdrawal of",
    re.IGNORECASE,
)
HSA_GENERIC_ALERT_EXCLUDE_RE = re.compile(
    r"characteristics of sibutramine|traditional medicines adulterated with steroids",
    re.IGNORECASE,
)
PRODUCT_TYPE_CATEGORY = {
    "Therapeutic Products": "Medicine",
    "Medical devices": "Medical Devices",
    "Cosmetic products": "Cosmetic",
    "Health supplements": "Food",
    "Traditional medicines": "Medicine",
    "Chinese Proprietary Medicines": "Medicine",
    "Cell, Tissue and Gene Therapy Products": "Medicine",
}


def truncate_text(value: str, limit: int = 220) -> str:
    text = sync.clean_text(value)
    if len(text) <= limit:
        return text
    cut = text[:limit]
    if " " in cut:
        cut = cut[: cut.rfind(" ")]
    return cut.rstrip(" ,;:-")


def parse_explicit_date(value: str) -> str | None:
    text = sync.clean_text(value)
    if not text:
        return None
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        try:
            return date.fromisoformat(text).isoformat()
        except ValueError:
            pass
    match = re.search(r"\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b", text)
    if match:
        month = sync.MONTHS.get(match.group(2).lower())
        if month:
            try:
                return date(int(match.group(3)), month, int(match.group(1))).isoformat()
            except ValueError:
                pass
    return None


def header_index(header: list[str], *needles: str) -> int | None:
    for index, value in enumerate(header):
        lowered = sync.clean_text(value).lower()
        if all(needle in lowered for needle in needles):
            return index
    return None


def parse_my_product_recall_html(raw_html: str) -> tuple[list[dict], dict]:
    """Parse archived NPRA Product Recall tables into record dictionaries."""
    records: list[dict] = []
    stats = Counter()
    samples: dict[str, list] = {"skipped": []}
    seen_keys: set[tuple[str, str, str, str, str]] = set()

    for table in sync.extract_tables(raw_html):
        if len(table) < 2:
            continue
        header = [sync.clean_text(" ".join(cell.get("text", []))) for cell in table[0]]
        product_index = header_index(header, "product", "name")
        registration_index = header_index(header, "registration", "number")
        batch_index = header_index(header, "batch", "number")
        reason_index = header_index(header, "reason", "recall")
        holder_index = header_index(header, "holder")
        date_index = header_index(header, "date", "recall")
        if product_index is None or reason_index is None or date_index is None:
            continue

        for row in table[1:]:
            stats["rows_seen"] += 1
            product = sync.clean_text(sync.row_value(row, product_index))
            if len(product) < 3:
                stats["skipped_blank_product"] += 1
                continue
            recall_date = parse_explicit_date(sync.row_value(row, date_index))
            if not recall_date:
                stats["skipped_invalid_date"] += 1
                if len(samples["skipped"]) < 5:
                    samples["skipped"].append(
                        {"product": product[:80], "date": sync.row_value(row, date_index)}
                    )
                continue
            registration = sync.clean_text(
                sync.row_value(row, registration_index) if registration_index is not None else ""
            ).upper()
            batch = sync.clean_text(
                sync.row_value(row, batch_index) if batch_index is not None else ""
            ).upper()
            reason = truncate_text(sync.row_value(row, reason_index))
            holder = (
                truncate_text(sync.row_value(row, holder_index), 120)
                if holder_index is not None
                else ""
            )

            source_url = MY_RECALL_PAGE
            for cell in row:
                for link in cell.get("links", []):
                    href = sync.clean_text(link.get("href", ""))
                    if not href or href.lower().startswith(("javascript:", "#")):
                        continue
                    if ".pdf" in href.lower():
                        candidate = urljoin(MY_RECALL_PAGE, href)
                        if candidate.startswith("https://www.npra.gov.my/"):
                            source_url = candidate
                            break
                if source_url != MY_RECALL_PAGE:
                    break

            record = sync.build_record(
                source=MY_SOURCE,
                product_name=product,
                hazard=reason or "See official notice",
                recall_date=recall_date,
                source_url=source_url,
                registration_no=registration,
                batch_no=batch,
                brand=holder,
                category="Medicine",
                warning_level="Official public alert",
                extra_key="npra-product-recall",
            )
            if not record:
                stats["skipped_build_rejected"] += 1
                continue
            dedupe_key = (
                record["product_name"].lower(),
                registration,
                batch,
                recall_date,
                record["official_source_url"],
            )
            if dedupe_key in seen_keys:
                stats["skipped_duplicate"] += 1
                continue
            seen_keys.add(dedupe_key)
            records.append(record)

    stats["parsed_records"] = len(records)
    return records, {"stats": dict(stats), "samples": samples}


def hsa_category(product_type: str, title: str, description: str) -> str:
    mapped = PRODUCT_TYPE_CATEGORY.get(sync.clean_text(product_type))
    if mapped:
        return mapped
    return sync.infer_category(title, description, default="Medicine")


def hsa_hazard(title: str, description: str) -> str:
    desc = sync.clean_text(description)
    if not desc:
        return sync.infer_hazard(title)
    due = re.search(r"\bdue to\s+(?:the\s+)?(.+)$", desc, re.IGNORECASE)
    reason = due.group(1) if due else desc
    reason = reason.rstrip(" .;")
    return truncate_text(reason, 220) or "See official notice"


def hsa_batch(description: str) -> str:
    text = sync.clean_text(description)
    if not text:
        return ""
    match = re.search(r"\bBatch\s*(?:nos?\.?|numbers?)?\s*[:#]\s*(.+)$", text, re.IGNORECASE)
    if not match:
        match = re.search(
            r"\bbatch(?:es)?\s*(?:\(([^)]+)\)|([A-Z0-9][A-Z0-9./-]{2,30}))",
            text,
            re.IGNORECASE,
        )
        if not match:
            return ""
        value = match.group(1) or match.group(2) or ""
    else:
        value = match.group(1)
        value = re.split(
            r"\)|;|\s+(?:due\s+to|of\b|expiry\b|exp\.?\s|exp:|exp\b)\s*",
            value,
            maxsplit=1,
            flags=re.IGNORECASE,
        )[0]
    value = sync.clean_text(value).strip(" .,;()")
    if not any(ch.isdigit() for ch in value):
        return ""
    return truncate_text(value.upper(), 120)


def hsa_product_name(title: str, kind: str = HSA_KIND_RECALL) -> str:
    if sync.clean_text(kind).lower() != HSA_KIND_RECALL:
        patterns = [
            r"^(?:Voluntary\s+withdrawal|Temporary\s+suspension\s+of\s+sales|"
            r"Suspension\s+of\s+sales|Cessation\s+of\s+the\s+marketing)\s+of\s+"
            r"(?:the\s+)?(.+?)(?:\s+by\s+.+)?(?:\s+in\s+Singapore)?$",
            r"^Sales\s+of\s+(.+?)\s+(?:temporarily\s+)?suspended$",
            r"^Alert\s+on\s+counterfeit\s+(.+)$",
            r"^Illegal\s+product\s*[-–:]\s*(.+?)\s+adulterated\b.*$",
        ]
        for pattern in patterns:
            match = re.match(pattern, title, re.IGNORECASE)
            if match:
                title = match.group(1)
                break
    name = sync.extract_product_from_title(title)
    name = re.sub(
        r"^(?:(?:one|two|three|four|five|six|seven|eight|nine|ten|several|multiple|all|\d+)\s+"
        r"(?:batch(?:es)?|brands?)(?:\s*\([^)]*\))?\s+of\s+)",
        "",
        name,
        flags=re.IGNORECASE,
    )
    name = re.sub(r"\s+found to contain\b.*$", "", name, flags=re.IGNORECASE)
    name = re.sub(r"\s*\(\d{1,2}\s+[A-Za-z]+\s+20\d{2}\)\s*$", "", name)
    return truncate_text(name, 220)


def parse_sg_hsa_pipeworx(raw: dict, existing_urls: set[str]) -> tuple[list[dict], dict]:
    stats = Counter()
    samples: dict[str, list] = {"safety_alerts_included": [], "skipped": []}
    records: list[dict] = []
    seen_ids: set[str] = set()
    seen_urls: set[str] = set()

    for notice in raw.get("notices", []):
        stats["notices_seen"] += 1
        kind = sync.clean_text(notice.get("kind", "")).lower()
        title = sync.clean_text(notice.get("title", ""))
        description = sync.clean_text(notice.get("description", ""))
        url = sync.clean_text(notice.get("notice_url", ""))

        if kind != HSA_KIND_RECALL:
            if kind != "safety alert":
                stats["skipped_unknown_kind"] += 1
                continue
            haystack = f"{title} {description}"
            if not HSA_DIRECT_ACTION_ALERT_RE.search(haystack):
                stats["skipped_non_action_safety_alert"] += 1
                continue
            if HSA_GENERIC_ALERT_EXCLUDE_RE.search(title):
                stats["skipped_generic_safety_alert"] += 1
                continue
            if len(samples["safety_alerts_included"]) < 20:
                samples["safety_alerts_included"].append({"date": notice.get("date"), "title": title})
        if not url.startswith(SG_ANNOUNCEMENT_PREFIX):
            stats["skipped_non_hsa_url"] += 1
            continue
        if url in existing_urls or url in seen_urls:
            stats["skipped_existing_or_duplicate_url"] += 1
            continue
        recall_date = parse_explicit_date(notice.get("date", ""))
        if not recall_date:
            stats["skipped_invalid_date"] += 1
            continue
        product = hsa_product_name(title, kind)
        if len(product) < 3:
            stats["skipped_short_product"] += 1
            continue
        category = hsa_category(notice.get("product_type", ""), title, description)
        record = sync.build_record(
            source=SG_SOURCE,
            product_name=product,
            hazard=hsa_hazard(title, description),
            recall_date=recall_date,
            source_url=url,
            registration_no=sync.extract_registration(description),
            batch_no=hsa_batch(description),
            category=category,
            warning_level="Official public alert",
            extra_key=f"hsa-notice:{notice.get('id', url)}",
        )
        if not record or record["id"] in seen_ids:
            stats["skipped_build_rejected_or_duplicate"] += 1
            continue
        seen_ids.add(record["id"])
        seen_urls.add(url)
        records.append(record)

    stats["parsed_records"] = len(records)
    return records, {"stats": dict(stats), "samples": samples}


def existing_natural_keys(records: list[dict]) -> set[tuple[str, str, str, str, str]]:
    return {sync.natural_key(record) for record in records}


def expand_records(
    base_records: list[dict],
    my_html: str,
    sg_raw: dict,
) -> tuple[list[dict], dict]:
    my_records, my_report = parse_my_product_recall_html(my_html)
    existing_urls = {
        record.get("official_source_url", "")
        for record in base_records
        if record.get("agency") == SG_AGENCY
    }
    sg_records, sg_report = parse_sg_hsa_pipeworx(sg_raw, existing_urls)

    existing_keys = existing_natural_keys(base_records)
    existing_ids = {record.get("id") for record in base_records}
    new_records = []
    duplicate_skips = Counter()
    for record in my_records + sg_records:
        key = sync.natural_key(record)
        if key in existing_keys:
            duplicate_skips["existing_natural_key"] += 1
            continue
        if record["id"] in existing_ids:
            duplicate_skips["existing_id"] += 1
            continue
        existing_keys.add(key)
        existing_ids.add(record["id"])
        new_records.append(record)

    combined = list(base_records) + new_records
    if len({record.get("id") for record in combined}) != len(combined):
        raise ValueError("duplicate record id after MY/SG expansion")

    report = {
        "base_records": len(base_records),
        "added_records": len(new_records),
        "total_records": len(combined),
        "added_by_agency": dict(Counter(record["agency"] for record in new_records)),
        "records_by_agency": dict(Counter(record["agency"] for record in combined)),
        "my_parse": my_report,
        "sg_parse": sg_report,
        "duplicate_skips": dict(duplicate_skips),
    }
    return combined, report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--manifest",
        default=str(ROOT / "data" / "live" / "active_manifest.json"),
    )
    parser.add_argument("--my-html", required=True)
    parser.add_argument("--sg-json", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--report", default=None)
    args = parser.parse_args()

    base_records, _ = ph_import.load_manifest_records(Path(args.manifest))
    my_html = Path(args.my_html).read_text(encoding="utf-8", errors="replace")
    sg_raw = json.loads(Path(args.sg_json).read_text(encoding="utf-8"))
    combined, report = expand_records(base_records, my_html, sg_raw)

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(combined, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.report:
        report_path = Path(args.report)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
