#!/usr/bin/env python3
"""Add Philippines FDA Device Advisories from the official WordPress REST API.

The Philippines FDA publishes advisories on www.fda.gov.ph through WordPress.
Category 11 is "Device Advisories". This importer reads the already-downloaded
official API metadata and rendered post content, keeps only direct product
warnings/recalls, extracts product names that appear verbatim in the official
notice, and appends new records to an existing manifest snapshot without
changing any existing record.

It does not fetch anything from the network. Downloads are performed in the
built-in browser (or another reviewer-controlled tool) and passed in as JSON:

- --advisories: JSON array from
  https://www.fda.gov.ph/wp-json/wp/v2/posts?categories=11&per_page=100&page=N&_fields=id,date,link,title,categories
- --contents: JSON object mapping post ID to content.rendered HTML from
  https://www.fda.gov.ph/wp-json/wp/v2/posts?include=...&_fields=id,content

Usage:
  python3 scripts/import_ph_device_advisories.py \
      --manifest data/live/active_manifest.json \
      --advisories /path/to/fda_device_advisories.json \
      --contents /path/to/fda_device_contents.json \
      --out /path/to/expanded_records.json \
      --report /path/to/report.json
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scrapers"))
sys.path.insert(0, str(ROOT / "scripts"))

import import_ph_workbook as ph_import  # noqa: E402
import sync_recalls as sync  # noqa: E402

PH_AGENCY = "Philippines FDA"
PH_SOURCE = next(source for source in sync.SOURCES if source.agency == PH_AGENCY)
PH_OFFICIAL_PREFIX = "https://www.fda.gov.ph/"
MAX_PRODUCT_LENGTH = 220

TITLE_PREFIX_RE = re.compile(
    r"^\s*(?:FDA[\s-]+Advisory[\s-]+No\.?\s*[0-9A-Za-z-]+\s*(?:\|\|?|[-–—:])?\s*|\d+\s*\|\|\s*)",
    re.IGNORECASE,
)

NON_ACTIVE_START_RE = re.compile(
    r"^(?:lifting|termination|completion|clarification|correction|update|amendment|"
    r"revision|reiteration|delisted|full\s+implementation|pilot|conclusion|"
    r"application\s+holiday|transfer|availability|temporary\s+suspension|effectivity|"
    r"guidance|use\s+of|fda\s+has|fda\s+approves|distribution|prohibition|regulation|"
    r"prescribed|on\s+the\s+use|safety\s+of|varying|updated|wala\s+pang|fda\s+clearance|"
    r"advisory\s+for|acceptance|new\s+validity|claims\s+of|list\s+of|recommendations|"
    r"fda\s+circular|extension)\b",
    re.IGNORECASE,
)

GENERIC_OR_NON_PRODUCT_RE = re.compile(
    r"misleading\s+health\s+claims|false,?\s+deceptive|illicit\s+online\s+selling|"
    r"online\s+selling\s+platforms|online\s+ordering|"
    r"certain\s+covid-19\s+test\s+kits|covid-19\s+vaccines\s+from\s+online|"
    r"medicines\s+used\s+for\s+treatment\s+of\s+covid-19|"
    r"ultraviolet\s*\(uv\)|"
    r"uncertified\s+covid-19\s+test\s+kits\s+intended\s+for\s+self-administration",
    re.IGNORECASE,
)

CONTENT_STOP_RE = re.compile(
    r"^(?:FDA\s+Post-Marketing|The\s+FDA\s+(?:verified|strongly|hereby|informs|through)|"
    r"Pursuant\s+to|All\s+concerned|All\s+Law|All\s+FDA|The\s+Bureau|In\s+view|Since\s+|"
    r"However\b|Always\s+check|For\s+more\s+information|To\s+report|Dissemination|"
    r"Attachments?|Potential\s+hazards|The\s+abovementioned|This\s+is\s+to|"
    r"All\s+healthcare|In\s+light\s+of|The\s+use\s+of|You\s+may\s+also|The\s+public|"
    r"The\s+product|It\s+is\s+hereby|Issued\s+this|Approved\s+for\s+posting)",
    re.IGNORECASE,
)

INVALID_PRODUCT_NAME_RE = re.compile(
    r"^(?:(?:the\s+)?following\b|"
    r"(?:and\s+)?use\s+of\b|"
    r"against\b|"
    r"(?:public\s+health\s+)?warning\b|"
    r"babala\b|"
    r"caution\b|"
    r"voluntary\s+(?:product\s+)?recall\b|"
    r"(?:product\s+)?recall\b|"
    r"(?:unregistered|unnotified|uncertified|unauthorized|banned|adulterated|"
    r"counterfeit|misbranded|unapproved|illicit|fake)\b|"
    r"(?:medical\s+device|health[-\s]related\s+device|product|products|devices?)\s*[:.]?$|"
    r"(?:devices?|products?|medical\s+devices?|medical\s+device\s+products?)\b|"
    r"in[- ]vitro\s+diagnostic\b|"
    r"with\s+expired\b|"
    r"(?:advertised|offer\s+for\s+sale|that\s+is\s+being|to\s+continue\s+reading|attachment)\b|"
    r"covid-19\s+test\s+kits?\b|"
    r"gamot\b|"
    r"(?:condoms?|face\s*mask(?:s)?|plasters?|bandages?|syringes?|thermometers?|"
    r"infrared\s+thermometer|test\s+kits?|medical\s+devices?|medical\s+device\s+products?|"
    r"products?|devices?|medicines?|vaccines?)"
    r"(?:\s*\(?\s*in\s+foreign\s+characters?\s*\)?)?\s*$|"
    r"\(?\s*in\s+foreign\s+characters?\s*\)?\s*$)",
    re.IGNORECASE,
)

INVALID_PRODUCT_PHRASE_RE = re.compile(
    r"\b(?:warns|pursuant|prohibited|healthcare\s+professionals|general\s+public|"
    r"shall\s+be|all\s+concerned|online\s+selling|online\s+ordering|health\s+claims?|"
    r"performance\s+validation|intended\s+for\s+self-administration|"
    r"share\s+this\s+post)\b",
    re.IGNORECASE,
)

PRODUCT_DESCRIPTOR_RE = re.compile(
    r"^(?:the\s+)?(?:following\s+)?"
    r"(?:(?:unregistered|unnotified|uncertified|unauthorized|banned|adulterated|"
    r"counterfeit|misbranded|unapproved|illicit|fake|health[-\s]related|medical|"
    r"device|devices|drug|cosmetic|products?|test\s+kit|test\s+kits|condom|"
    r"condoms|plasters?)\b[\s:/&-]*)+",
    re.IGNORECASE,
)


def clean_product_name(value: str) -> str:
    text = sync.clean_text(value)
    text = text.replace("\u00a0", " ")
    text = re.sub(
        r"(?:,\s*|\s+)(?:advertised|being\s+advertised|offered|sold)\s+for\s+sale\b.*$",
        "",
        text,
        flags=re.IGNORECASE,
    )
    text = text.strip(" \t\r\n,;:-–—•*")
    text = text.strip("\"'“”‘’")
    text = re.sub(r"\s+", " ", text)
    return text[:MAX_PRODUCT_LENGTH].strip()


def unwrap_outer_parentheses(value: str) -> str:
    text = value.strip()
    if not (text.startswith("(") and text.endswith(")")):
        return text
    depth = 0
    for index, char in enumerate(text):
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
            if depth == 0 and index != len(text) - 1:
                return text
    if depth == 0:
        return text[1:-1].strip()
    return text


def notice_body(title: str) -> str:
    text = sync.clean_text(title)
    text = TITLE_PREFIX_RE.sub("", text)
    text = re.sub(r"^\s*\d+\s*(?:\|\||\|)\s*", "", text)
    text = re.sub(r"^\s*(?:\|\||\||[-–—•]+\s*)+", "", text)
    return text.strip()


def is_direct_product_warning(title: str) -> bool:
    """Keep only official notices that directly warn about specific product(s)."""
    body = notice_body(title)
    lowered = body.lower()
    if NON_ACTIVE_START_RE.search(lowered):
        return False
    if GENERIC_OR_NON_PRODUCT_RE.search(lowered):
        return False
    if re.search(r"expired\s+(?:certificate|certification|registration|fda\s+certification)", lowered) and not re.search(
        r"\b(?:unregistered|unnotified|recalled?|banned|adulterated|counterfeit|unsafe)\b",
        lowered,
    ):
        return False
    if re.search(r"\bmisbranded\b", lowered) and not re.search(
        r"unregistered|unnotified|recall|banned|adulterated|counterfeit", lowered
    ):
        return False
    if re.match(r"^(?:public\s+health\s+warning|babala\s+sa\s+publiko)\b", lowered):
        return True
    if re.search(r"\bcaution\s+on\s+the\s+purchase\b", lowered):
        return True
    if re.match(r"^against\s+the\s+purchase\b", lowered):
        return True
    if re.match(r"^(?:voluntary\s+)?(?:product\s+)?recall\s+of\b", lowered):
        return True
    return False


def is_valid_product_name(value: str) -> bool:
    name = clean_product_name(value)
    if len(name) < 3 or len(name) > MAX_PRODUCT_LENGTH:
        return False
    if name.endswith(":"):
        return False
    if "“" in name:
        return False
    if re.search(r"\bmedical\s+device(?:s)?(?:\s+products?)?\s*$", name, re.IGNORECASE):
        return False
    if INVALID_PRODUCT_NAME_RE.search(name):
        return False
    if INVALID_PRODUCT_PHRASE_RE.search(name):
        return False
    if not re.search(r"[A-Za-z]", name):
        return False
    return True


def clean_quoted_product(value: str) -> str:
    inner = value.replace("“", " ").replace("”", " ").replace('"', " ")
    inner = re.sub(r"\s+", " ", inner).strip()
    return clean_product_name(inner)


def title_quoted_products(body: str) -> list[str]:
    names: list[str] = []
    numbered_items = re.findall(
        r"(?:^|\s)\d{1,2}\.\s*[“\"]([^“”\"]{3,260})[”\"]",
        body,
    )
    if numbered_items:
        for item in numbered_items:
            name = clean_quoted_product(item)
            if is_valid_product_name(name):
                names.append(name)
        if names:
            return dedupe_names(names)

    openings = [match.start() for match in re.finditer(r"[“\"]", body)]
    if openings:
        start = openings[0]
        closing_positions = [
            match.start() for match in re.finditer(r"[”\"]", body[start + 1 :])
        ]
        if closing_positions:
            end = start + 1 + closing_positions[-1]
            name = clean_quoted_product(body[start + 1 : end])
            if is_valid_product_name(name):
                return [name]

    # Some official titles use a closing quote for both sides (e.g. entity &#8221;).
    closing_only = re.search(r"”(.+?)”", body)
    if closing_only:
        name = clean_quoted_product(closing_only.group(1))
        if is_valid_product_name(name):
            names.append(name)
    return dedupe_names(names)


def dedupe_names(names: list[str]) -> list[str]:
    seen = set()
    out = []
    for name in names:
        key = sync.normalize_name(name)
        if not key or key in seen:
            continue
        seen.add(key)
        out.append(name)
    return out


def strip_product_descriptors(text: str) -> str:
    value = clean_product_name(text)
    for _ in range(6):
        updated = PRODUCT_DESCRIPTOR_RE.sub("", value).strip()
        updated = re.sub(r"^(?:the\s+)", "", updated, flags=re.IGNORECASE).strip()
        updated = updated.strip(" :,;.-–—")
        if updated == value:
            break
        value = updated
    return clean_product_name(value)


def title_single_product(body: str) -> str:
    """Extract a one-product name from a warning/recall title without quotes."""
    recall = re.match(
        r"^(?:voluntary\s+)?(?:product\s+)?recall\s+of\s+(?:specific\s+batches\s+of\s+)?(.+)$",
        body,
        re.IGNORECASE,
    )
    if recall:
        return clean_product_name(recall.group(1))

    warning = re.match(
        r"^(?:public\s+health\s+warning\s+)?(?:against|on)\s+the\s+"
        r"(?:purchase(?:\s+and\s+use)?|sale\s+and\s+purchase|use)\s+of\s+(.+)$",
        body,
        re.IGNORECASE,
    )
    if warning:
        return unwrap_outer_parentheses(strip_product_descriptors(warning.group(1)))

    filipino = re.match(
        r"^babala\s+sa\s+publiko\s+tungkol\s+sa\s+pagbili\s+at\s+paggamit\s+ng\s+"
        r"(?:mga\s+)?(?:sumusunod\s+na\s+)?(?:hindi\s+rehistradong\s+)?"
        r"(?:gamot\s*:?\s*)?(.+)$",
        body,
        re.IGNORECASE,
    )
    if filipino:
        return clean_product_name(filipino.group(1))
    return ""


def content_lines(raw_html: str) -> list[str]:
    text = re.sub(r"<script\b.*?</script>|<style\b.*?</style>", " ", raw_html, flags=re.I | re.S)
    text = re.sub(r"<li\b[^>]*>", "\n• ", text, flags=re.I)
    text = re.sub(r"<br\s*/?>|</p>|</div>|</li>|</tr>|</h\d>", "\n", text, flags=re.I)
    text = re.sub(r"</t[dh]>", "\t", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    lines = []
    for raw_line in text.split("\n"):
        line = re.sub(r"\s+", " ", raw_line).strip()
        if line:
            lines.append(line)
    return lines


def content_list_products(raw_html: str) -> list[str]:
    names = []
    # Product lists in these advisories use paragraphs or list items. Table text is
    # skipped here because tables mix row numbers, manufacturers, and certificate
    # numbers in ways that do not reliably identify a product name without a
    # notice-specific parser.
    raw_html = re.sub(r"<table\b.*?</table>", " ", raw_html, flags=re.I | re.S)
    numbered_re = re.compile(r"^\d{1,2}\s*[.)]\s*(.+)$")
    bullet_re = re.compile(r"^(?:[•●▪◦*]\s*|[-–—]\s+)(.+)$")
    for line in content_lines(raw_html):
        if CONTENT_STOP_RE.match(line):
            break
        if re.match(r"^Share\s+this\s+Post!?$", line, re.IGNORECASE):
            continue
        match = numbered_re.match(line) or bullet_re.match(line)
        if not match:
            continue
        item = match.group(1)
        item = re.split(r"\s+Mfd\.?\s+by\s*:?", item, maxsplit=1, flags=re.IGNORECASE)[0]
        item = clean_product_name(item)
        if is_valid_product_name(item):
            names.append(item)
    return dedupe_names(names)


def device_category(body: str) -> str:
    if re.search(r"\bunauthorized\s+cosmetic\b|\bcosmetic\s+product\b", body, re.I):
        return "Cosmetic"
    if re.search(r"\bdrug\s+product\b|\bgamot\b", body, re.I):
        return "Medicine"
    return "Medical Devices"


def device_hazard(body: str, content_text: str = "") -> str:
    lowered = f"{body} {content_text}".lower()
    if re.search(r"\bvoluntary\s+(?:product\s+)?recall\b|\bproduct\s+recall\b|\brecall\s+of\b", lowered):
        return "Voluntary product recall"
    if re.search(r"\bbanned\b", lowered):
        return "Banned product"
    if re.search(r"\badulterated\b", lowered):
        return "Adulterated product"
    if re.search(r"\bcounterfeit\b", lowered):
        return "Counterfeit product"
    if re.search(
        r"\bunregistered\b|\bnot\s+registered\b|\bunnotified\b|\bnot\s+notified\b|"
        r"\buncert\w*\b|\bunauthorized\b|\bunapproved\b|\bfake\s+certificate\b|"
        r"hindi\s+rehistrado|"
        r"has\s+not\s+gone\s+through\s+the\s+(?:registration|notification)\s+process",
        lowered,
    ):
        return "Unregistered or unnotified product"
    return "See official notice"


def plain_content_text(raw_html: str) -> str:
    return " ".join(content_lines(raw_html))


def extract_notice_products(post: dict, content_by_id: dict) -> tuple[list[str], str]:
    body = notice_body(post.get("title", ""))
    quoted = title_quoted_products(body)
    if quoted and not (
        len(quoted) == 1
        and re.search(r"\bfollowing\b", body, re.IGNORECASE)
        and re.search(r"\bmedical\s+device(?:s)?\s+products?\s*:?\s*$", body, re.IGNORECASE)
    ):
        return quoted, "title_quoted"
    single = title_single_product(body)
    if single and is_valid_product_name(single):
        return [single], "title_text"
    post_id = str(post.get("id", ""))
    raw_content = content_by_id.get(post_id, "")
    if raw_content:
        listed = content_list_products(raw_content)
        if listed:
            return listed, "content_list"
    return [], "no_safe_product_name"


def parse_fda_device_advisories(
    advisories: list[dict],
    contents: dict,
    existing_records: list[dict] | None = None,
) -> tuple[list[dict], dict]:
    existing_records = existing_records or []
    existing_urls = {
        record.get("official_source_url", "")
        for record in existing_records
        if record.get("agency") == PH_AGENCY
    }
    existing_keys = {sync.natural_key(record) for record in existing_records}
    existing_ids = {record.get("id") for record in existing_records}

    records: list[dict] = []
    seen_ids: set[str] = set()
    seen_urls: set[str] = set()
    stats = Counter()
    skip_reasons = Counter()
    samples: dict[str, list] = {
        "skipped": [],
        "multi_product_notices": [],
        "recall_notices": [],
    }

    for post in advisories:
        stats["posts_seen"] += 1
        post_id = str(post.get("id", ""))
        title = sync.clean_text(post.get("title", ""))
        link = sync.clean_text(post.get("link", ""))
        published = sync.clean_text(post.get("date", ""))
        if not title or not link.startswith(PH_OFFICIAL_PREFIX) or "/wp-json/" in link:
            stats["skipped_invalid_post"] += 1
            continue
        if link in existing_urls or link in seen_urls:
            stats["skipped_existing_or_duplicate_url"] += 1
            continue
        recall_date = published[:10]
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", recall_date):
            stats["skipped_invalid_date"] += 1
            continue
        body = notice_body(title)
        if not is_direct_product_warning(title):
            stats["skipped_not_direct_warning"] += 1
            continue
        stats["direct_warnings_seen"] += 1
        names, source = extract_notice_products(post, contents)
        if not names:
            stats["skipped_no_safe_product_name"] += 1
            skip_reasons["no_safe_product_name"] += 1
            if len(samples["skipped"]) < 25:
                samples["skipped"].append({"id": post_id, "title": body[:180]})
            continue
        if len(names) > 1 and len(samples["multi_product_notices"]) < 15:
            samples["multi_product_notices"].append(
                {"id": post_id, "products": len(names), "title": body[:120]}
            )
        category = device_category(body)
        raw_content = contents.get(post_id, "")
        hazard = device_hazard(body, plain_content_text(raw_content))
        if hazard == "Voluntary product recall" and len(samples["recall_notices"]) < 10:
            samples["recall_notices"].append(
                {"id": post_id, "date": recall_date, "title": body[:160]}
            )
        added_for_notice = 0
        for name in names:
            record = sync.build_record(
                source=PH_SOURCE,
                product_name=name,
                hazard=hazard,
                recall_date=recall_date,
                source_url=link,
                category=category,
                warning_level="Official public alert",
                extra_key=f"fda-device-advisory:{post_id}",
            )
            if not record:
                stats["skipped_build_rejected"] += 1
                continue
            key = sync.natural_key(record)
            if record["id"] in existing_ids or record["id"] in seen_ids:
                stats["skipped_duplicate_id"] += 1
                continue
            if key in existing_keys:
                stats["skipped_existing_natural_key"] += 1
                continue
            existing_keys.add(key)
            existing_ids.add(record["id"])
            seen_ids.add(record["id"])
            records.append(record)
            added_for_notice += 1
            stats[f"extracted_{source}"] += 1
        if added_for_notice:
            seen_urls.add(link)
            stats["notices_with_records"] += 1
            stats["records_added"] += added_for_notice

    stats["records_returned"] = len(records)
    report = {
        "stats": dict(stats),
        "records_by_category": dict(Counter(record["category"] for record in records)),
        "records_by_hazard": dict(Counter(record["hazard_substance"] for record in records)),
        "skip_reasons": dict(skip_reasons),
        "samples": samples,
    }
    return records, report


def expand_records(
    base_records: list[dict],
    advisories: list[dict],
    contents: dict,
) -> tuple[list[dict], dict]:
    new_records, parse_report = parse_fda_device_advisories(
        advisories, contents, base_records
    )
    existing_ids = {record.get("id") for record in base_records}
    if any(record["id"] in existing_ids for record in new_records):
        raise ValueError("duplicate record id after FDA device expansion")
    combined = list(base_records) + new_records
    if len({record.get("id") for record in combined}) != len(combined):
        raise ValueError("duplicate record id in combined records")
    report = {
        "base_records": len(base_records),
        "added_records": len(new_records),
        "total_records": len(combined),
        "added_by_agency": dict(Counter(record["agency"] for record in new_records)),
        "records_by_agency": dict(Counter(record["agency"] for record in combined)),
        "parse": parse_report,
    }
    return combined, report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--manifest",
        default=str(ROOT / "data" / "live" / "active_manifest.json"),
    )
    parser.add_argument("--advisories", required=True)
    parser.add_argument("--contents", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--report", default=None)
    args = parser.parse_args()

    base_records, _ = ph_import.load_manifest_records(Path(args.manifest))
    advisories = json.loads(Path(args.advisories).read_text(encoding="utf-8"))
    contents = json.loads(Path(args.contents).read_text(encoding="utf-8"))
    combined, report = expand_records(base_records, advisories, contents)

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
