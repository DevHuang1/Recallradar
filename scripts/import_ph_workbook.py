#!/usr/bin/env python3
"""Refresh the Philippines FDA back-catalog from the official FDA workbook.

The workbook is an official FDA list of unregistered health products, but it
contains no notice URLs. This script therefore only replaces an existing
snapshot notice when the workbook row can be tied to that notice's official
FDA URL with strong product-name evidence, or when the existing notice is a
generic "following products" notice with the same advisory number, date year
and category. Unmatched workbook rows are reported and skipped; URLs are never
constructed or guessed.

Usage:
  python3 scripts/import_ph_workbook.py \
      --workbook "List of Unregistered Health Products.xlsx" \
      --manifest data/live/active_manifest.json \
      --out data/ph_workbook_records.json \
      --report data/ph_workbook_report.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from datetime import datetime, timezone
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scrapers"))

import sync_recalls as sync  # noqa: E402

AGENCY = "Philippines FDA"
COUNTRY = "PH"
PH_SOURCE = next(source for source in sync.SOURCES if source.agency == AGENCY)
ALLOWED_HOST = "www.fda.gov.ph"
PLACEHOLDER_NAMES = {
    "tiada gambar ditemui",
    "no image found",
    "image not available",
    "no image",
    "tiada imej",
    "gambar tidak dijumpai",
    "n/a",
    "na",
    "null",
    "unknown",
    "untitled",
}
CATEGORY_MAP = {
    "Food Advisories": "Food",
    "Drugs Advisories": "Medicine",
    "Cosmetic Advisories": "Cosmetic",
    "Device Advisories": "Medical Devices",
    "Medical Device Advisories": "Medical Devices",
}
VALID_CATEGORIES = {"Food", "Medicine", "Cosmetic", "Medical Devices"}

# Words that appear in FDA advisory titles/boilerplate and do not identify a
# product. They are excluded from token-based comparisons.
TITLE_WORDS = set(
    """
    the and of for use using following unregistered unnotified unauthorized
    unapproved adulterated counterfeit banned substandard illegal fake
    falsified public health warning warns warn against purchase purchasing
    consumption sale selling advertisement advertisements promotion promotional
    monitored various websites website product products food drug drugs cosmetic
    cosmetics health supplement supplements medical device devices household
    urban pesticide pesticides toy childcare article articles notified
    relative due presence certain foreign language name brand packaging
    label labels can may will from with that have been which their its all
    other this these no not batch batches lot lots mg ml kg
    """.split()
)

# Additional very common form words. They remain valid when comparing whole
# normalized phrases, but are poor evidence on their own.
FORM_WORDS = set(
    """
    capsule capsules tablet tablets bottle bottles syrup drops cream lotion
    serum gel soap shampoo powder sachet injection solution liquid oral topical
    natural organic extra plus premium gold vitamin vitamins min
    """.split()
)

GENERIC_STOP = TITLE_WORDS | FORM_WORDS

WARNING_NAME_PREFIX_RE = re.compile(
    r"^(?:and\s+)?(?:Use|Consumption)\s+of\s+(?:the\s+)?"
    r"(?P<status>"
    r"Unregistered|Unnotified|Unauthorized|Unapproved|Non[- ]Compliant|"
    r"Counterfeit|Adulterated(?:\s+and\s+Unnotified)?|Misbranded|Violative|"
    r"Banned|Illegally\s+Diverted"
    r")\s+"
    r"(?P<category>"
    r"Toy\s+and\s+Childcare\s+Articles?(?:\s*\(TCCAs?\))?|"
    r"Toys?\s+and\s+Child\s*Care\s+Articles?(?:\s*\(TCCAs?\))?|"
    r"Household/Urban\s+Pesticides?|"
    r"Food\s+Supplements?|Health\s+Supplements?|"
    r"Food\s+Products?|Drug\s+Products?|Cosmetic\s+Products?|Cosmetics?|"
    r"Medical\s+Devices?|Health\s+Products?|Products?"
    r")(?:/s)?"
    r"(?:\s*[/\-–—]\s*|\s+)"
    r"(?P<rest>.+)$",
    re.IGNORECASE | re.DOTALL,
)

LIST_NOTICE_NAME_RE = re.compile(
    r"^(?:and\s+)?(?:Use|Consumption)\s+of\s+(?:the\s+)?following\b"
    r"|^following\s+(?:unregistered|unnotified|unauthorized|adulterated|cosmetic|drug|food)"
    r"|^against\s+the\s+purchase\b",
    re.IGNORECASE,
)


def has_malformed_name(name: str) -> bool:
    value = sync.clean_text(name)
    return bool(WARNING_NAME_PREFIX_RE.match(value) or LIST_NOTICE_NAME_RE.match(value))


def clean_inherited_product_name(name: str) -> str:
    """Strip a verbatim FDA warning-title prefix from an inherited name."""
    value = sync.clean_text(name)
    if LIST_NOTICE_NAME_RE.match(value):
        return value
    match = WARNING_NAME_PREFIX_RE.match(value)
    if not match:
        return value
    rest = match.group("rest").strip()
    rest = re.sub(r"^[\s\"'“”‘’]+", "", rest)
    rest = re.sub(r"[\s\"'“”‘’:;]+$", "", rest)
    rest = sync.clean_text(rest)
    if len(rest) < 3:
        return value
    lowered = clean_phrase(rest)
    if not lowered or lowered.startswith("following "):
        return value
    if lowered in {
        "products",
        "food products",
        "food supplements",
        "cosmetic products",
        "drug products",
        "health products",
    }:
        return value
    return rest


@lru_cache(maxsize=65536)
def clean_phrase(value: str) -> str:
    """ASCII-fold punctuation and case for phrase comparisons."""
    text = sync.clean_text(value)
    for quote in ("\u2018", "\u2019", "\u201b", "\u2032", "\u02bc"):
        text = text.replace(quote, "'")
    for dash in ("\u2013", "\u2014", "\u2212"):
        text = text.replace(dash, "-")
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    text = re.sub(r"[^a-z0-9]+", " ", text.lower())
    return " ".join(text.split())


def alpha_tokens(value: str) -> list[str]:
    return [token for token in clean_phrase(value).split() if token]


@lru_cache(maxsize=65536)
def distinctive_tokens(value: str) -> frozenset[str]:
    return frozenset(
        {
            token
            for token in alpha_tokens(value)
            if len(token) >= 3 and token not in GENERIC_STOP and not token.isdigit()
        }
    )


def parse_workbook(path: Path) -> list[dict]:
    """Read the first worksheet without third-party spreadsheet packages."""
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with zipfile.ZipFile(path) as archive:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in archive.namelist():
            shared_root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
            for item in shared_root.findall("m:si", ns):
                shared.append("".join(node.text or "" for node in item.findall(".//m:t", ns)))

        sheet_names = [
            name
            for name in archive.namelist()
            if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", name)
        ]
        if not sheet_names:
            raise ValueError("workbook has no worksheet")
        root = ET.fromstring(archive.read(sorted(sheet_names)[0]))

    rows = root.findall(".//m:sheetData/m:row", ns)
    if not rows:
        return []

    def cell_value(cell: ET.Element) -> str:
        cell_type = cell.attrib.get("t", "")
        if cell_type == "inlineStr":
            return "".join(node.text or "" for node in cell.findall(".//m:t", ns))
        value_node = cell.find("m:v", ns)
        value = value_node.text if value_node is not None and value_node.text else ""
        if cell_type == "s" and value.isdigit():
            index = int(value)
            return shared[index] if index < len(shared) else ""
        return value

    def row_values(row: ET.Element) -> dict[str, str]:
        values = {}
        for cell in row.findall("m:c", ns):
            ref = cell.attrib.get("r", "")
            match = re.match(r"[A-Z]+", ref)
            if match:
                values[match.group(0)] = cell_value(cell)
        return values

    header = row_values(rows[0])
    column_by_name: dict[str, str] = {}
    for column, label in header.items():
        normalized = clean_phrase(label)
        if "date" in normalized:
            column_by_name["date"] = column
        elif "product" in normalized and "name" in normalized:
            column_by_name["product_name"] = column
        elif "advisory" in normalized:
            column_by_name["advisory_no"] = column
        elif "category" in normalized:
            column_by_name["category"] = column
    if set(column_by_name) != {"date", "product_name", "advisory_no", "category"}:
        # Fall back to the known workbook layout: View, Date Posted, Product
        # Name, Advisory Number, Category.
        column_by_name = {
            "date": "B",
            "product_name": "C",
            "advisory_no": "D",
            "category": "E",
        }

    parsed = []
    for row_number, row in enumerate(rows[1:], start=2):
        values = row_values(row)
        record = {
            "row": row_number,
            "date": values.get(column_by_name["date"], ""),
            "product_name": values.get(column_by_name["product_name"], ""),
            "advisory_no": values.get(column_by_name["advisory_no"], ""),
            "category": values.get(column_by_name["category"], ""),
        }
        if any(value.strip() for value in record.values() if isinstance(value, str)):
            parsed.append(record)
    return parsed


def parse_advisory(value: str, product_name: str = "") -> tuple[str | None, str, str | None]:
    """Return (canonical base, amendment suffix, rescued product name)."""
    raw = sync.clean_text(value)
    rescued_name = None
    pattern = re.compile(
        r"^\s*FDA\s*[- ]\s*Advisory\s*[- ]\s*No\.?\s*"
        r"(?P<year>\d{4})\s*[-–—]\s*(?P<number>\d{1,5})"
        r"(?:\s*[-–—]\s*(?P<suffix>[A-Za-z])(?![A-Za-z]))?",
        re.IGNORECASE,
    )
    match = pattern.match(raw)
    if not match and not raw:
        # One workbook row lost its Advisory Number column and embedded the
        # advisory identifier at the start of Product Name instead.
        combined = sync.clean_text(product_name)
        embedded = pattern.match(combined)
        if embedded:
            match = embedded
            rest = combined[embedded.end() :].strip(" \"'“”–—-")
            if len(rest) >= 3:
                rescued_name = rest
    if not match:
        return None, "", None
    year = match.group("year")
    number = str(int(match.group("number")))
    base = f"{year}-{number}"
    suffix = (match.group("suffix") or "").upper()
    return base, suffix, rescued_name


def canonical_url_base(url: str) -> str | None:
    match = re.search(
        r"fda[-_ ]*advisory[-_ ]*no[-_ ]*(\d{4})[-_ ]*(\d{1,5})", url or "", re.IGNORECASE
    )
    if not match:
        return None
    return f"{match.group(1)}-{int(match.group(2))}"


def slug_text(url: str) -> str:
    path = unquote(urlparse(url or "").path).strip("/")
    if not path:
        return ""
    slug = path.split("/")[-1]
    slug = re.sub(
        r"^fda[-_ ]*advisory[-_ ]*no[-_ ]*\d{4}[-_ ]*\d{1,5}"
        r"(?:[-_ ]*(?:[a-z]|\d+)(?=[-_]|$))?[-_ ]*",
        "",
        slug,
        flags=re.IGNORECASE,
    )
    return slug.replace("-", " ")


def map_category(raw: str) -> str | None:
    value = sync.clean_text(raw)
    if not value:
        return None
    if value in CATEGORY_MAP:
        return CATEGORY_MAP[value]
    for part in value.split("|"):
        mapped = CATEGORY_MAP.get(part.strip())
        if mapped:
            return mapped
    return None


def parse_workbook_date(value: str) -> str | None:
    text = sync.clean_text(value)
    try:
        parsed = datetime.strptime(text, "%d/%m/%Y").date()
    except ValueError:
        return None
    if parsed.year < 2000:
        return None
    return parsed.isoformat()


def truncate_product_name(name: str, limit: int = 220) -> str:
    name = sync.clean_text(name)
    if len(name) <= limit:
        return name
    cut = name[:limit]
    if " " in cut:
        cut = cut[: cut.rfind(" ")]
    return cut.rstrip(" ,;:-")


def parse_workbook_rows(rows: list[dict]) -> tuple[dict[str, dict], dict]:
    """Validate, normalize, and dedupe workbook rows by advisory base."""
    stats = Counter()
    samples: dict[str, list[str]] = defaultdict(list)
    parsed_by_base: dict[str, list[dict]] = defaultdict(list)

    for raw in rows:
        stats["workbook_rows"] += 1
        product = sync.clean_text(raw.get("product_name", ""))
        base, suffix, rescued = parse_advisory(raw.get("advisory_no", ""), product)
        if rescued:
            product = rescued
            stats["rescued_product_from_advisory_field"] += 1
        if not base:
            stats["skipped_invalid_advisory"] += 1
            if len(samples["invalid_advisory"]) < 5:
                samples["invalid_advisory"].append(
                    f"row {raw.get('row')}: {raw.get('advisory_no','')[:80]}"
                )
            continue
        if len(product) < 3:
            stats["skipped_blank_or_short_name"] += 1
            if len(samples["blank_name"]) < 5:
                samples["blank_name"].append(f"row {raw.get('row')}: {raw.get('advisory_no','')}")
            continue
        product = re.sub(r"[\u200b-\u200d\ufeff]", "", product)
        product = sync.clean_text(product)
        if sync.normalize_name(product) in PLACEHOLDER_NAMES:
            stats["skipped_placeholder"] += 1
            continue

        normalized = clean_phrase(product)
        if not normalized:
            stats["skipped_blank_or_short_name"] += 1
            continue
        parsed_by_base[base].append(
            {
                "row": raw.get("row"),
                "base": base,
                "suffix": suffix,
                "product_name": product,
                "normalized_name": normalized,
                "category": map_category(raw.get("category", "")),
                "raw_category": sync.clean_text(raw.get("category", "")),
                "workbook_date": parse_workbook_date(raw.get("date", "")),
            }
        )

    groups: dict[str, dict[str, dict]] = {}
    for base, entries in parsed_by_base.items():
        by_name: dict[str, list[dict]] = defaultdict(list)
        for entry in entries:
            by_name[entry["normalized_name"]].append(entry)
        group: dict[str, dict] = {}
        for normalized, variants in by_name.items():
            if len(variants) > 1:
                stats["duplicate_rows"] += len(variants) - 1
            # Keep the latest amendment row's details, but do not let a
            # conflicting category from an amendment silently reclassify an
            # original advisory row. Prefer the unsuffixed row's category.
            winner = dict(max(variants, key=lambda item: item["suffix"]))
            categories = Counter(
                item["category"] for item in variants if item.get("category")
            )
            if len(categories) == 1:
                category = next(iter(categories))
            elif len(categories) > 1:
                base_categories = Counter(
                    item["category"]
                    for item in variants
                    if not item["suffix"] and item.get("category")
                )
                if len(base_categories) == 1:
                    category = next(iter(base_categories))
                else:
                    top = max(categories.values())
                    tied = [cat for cat, count in categories.items() if count == top]
                    category = tied[0] if len(tied) == 1 else None
                stats["duplicate_category_conflicts"] += 1
            else:
                category = None
            winner["category"] = category
            group[normalized] = winner
        groups[base] = group

    stats["workbook_groups"] = len(groups)
    stats["workbook_deduped_rows"] = sum(len(rows) for rows in groups.values())
    return groups, {"stats": dict(stats), "samples": dict(samples)}


def phrase_match_kind(workbook_phrase: str, existing_phrase: str) -> str | None:
    """Conservative product-name match between workbook and existing notice."""
    wb = workbook_phrase
    ex = existing_phrase
    if not wb or not ex:
        return None
    lw, le = len(wb), len(ex)
    if lw >= 6 and le >= 6:
        if wb == ex:
            return "exact"
        if f" {wb} " in f" {ex} ":
            return "wb_in_existing"
        if f" {ex} " in f" {wb} " and (le >= 12 or len(ex.split()) >= 2):
            # Avoid letting a short generic existing fragment ("food product")
            # validate an unrelated workbook product.
            if distinctive_tokens(ex):
                return "existing_in_wb"
        if min(lw, le) >= 12 and (wb.startswith(ex) or ex.startswith(wb)):
            if distinctive_tokens(ex) and distinctive_tokens(wb):
                return "prefix"

    wb_tokens = distinctive_tokens(wb)
    ex_tokens = distinctive_tokens(ex)
    if not wb_tokens or not ex_tokens:
        return None
    exact_overlap = wb_tokens & ex_tokens
    smaller = min(len(wb_tokens), len(ex_tokens))
    if len(exact_overlap) >= 2 and len(exact_overlap) / smaller >= 0.7:
        if len(exact_overlap) / len(wb_tokens | ex_tokens) >= 0.5:
            return "tokens"
    fuzzy_pairs: set[tuple[str, str]] = set()
    for a in wb_tokens - ex_tokens:
        if len(a) < 4:
            continue
        for b in ex_tokens - wb_tokens:
            if len(b) < 4:
                continue
            if a.startswith(b) or b.startswith(a) or SequenceMatcher(None, a, b).ratio() >= 0.86:
                fuzzy_pairs.add((a, b))
    overlap = len(exact_overlap) + len(fuzzy_pairs)
    if overlap >= 2 and overlap / smaller >= 0.8:
        return "fuzzy_tokens"
    return None


def notice_is_generic(name: str, url: str) -> bool:
    name_tokens = distinctive_tokens(name)
    slug_tokens = distinctive_tokens(slug_text(url))
    if name_tokens or slug_tokens:
        return False
    # Require an explicit list-style notice, not just an unusually short name.
    return bool(
        re.search(
            r"following|products?|advisories?|warning|and use|and consumption|"
            r"unregistered|unnotified|unauthorized|unapproved|counterfeit",
            clean_phrase(name) + " " + clean_phrase(slug_text(url)),
        )
    )


def category_compatible(notice_category: str, rows: list[dict]) -> bool:
    categories = {row["category"] for row in rows if row.get("category")}
    if not categories:
        return True
    return notice_category in categories


def date_year_compatible(recall_date: str, rows: list[dict]) -> bool:
    years = {
        row["workbook_date"][:4]
        for row in rows
        if row.get("workbook_date") and not row["workbook_date"].startswith("1970")
    }
    if not years:
        return True
    return recall_date[:4] in years


def load_manifest_records(manifest_path: Path) -> tuple[list[dict], dict]:
    manifest_path = manifest_path.resolve()
    manifest = json.loads(manifest_path.read_text())
    # Resolve data root from either data/live/ or data/manifests/, matching
    # scripts/snapshot.py verify behavior.
    data_root = (
        manifest_path.parent.parent
        if manifest_path.parent.name in {"live", "manifests"}
        else manifest_path.parent
    )
    files = manifest.get("files") or []
    if len(files) != 1:
        raise ValueError("expected exactly one records file in active manifest")
    entry = files[0]
    record_path = data_root / entry["path"]
    raw = record_path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != entry.get("sha256"):
        raise ValueError(f"manifest hash mismatch for {entry['path']}")
    lines = [line for line in raw.decode("utf-8").splitlines() if line.strip()]
    if entry.get("row_count") is not None and len(lines) != entry["row_count"]:
        raise ValueError(f"manifest row count mismatch for {entry['path']}")
    return [json.loads(line) for line in lines], manifest


class Matcher:
    """Index official snapshot notices for conservative workbook matching."""

    def __init__(self, records: list[dict]):
        self.by_url: dict[str, dict] = {}
        self.notices_by_base: dict[str, list[str]] = defaultdict(list)
        self._notice_cache: dict[str, dict] = {}
        self._token_docs: dict[str, set[str]] = defaultdict(set)

        for record in records:
            if record.get("agency") != AGENCY:
                continue
            url = record.get("official_source_url", "")
            if not self._is_ph_url(url):
                continue
            entry = self.by_url.setdefault(
                url,
                {
                    "url": url,
                    "base": canonical_url_base(url),
                    "records": [],
                    "phrases": [],
                    "name_tokens": set(),
                    "slug_tokens": set(),
                },
            )
            entry["records"].append(record)
            entry["phrases"].extend(
                [clean_phrase(record.get("product_name", "")), clean_phrase(slug_text(url))]
            )
            entry["name_tokens"] |= distinctive_tokens(record.get("product_name", ""))
            entry["slug_tokens"] |= distinctive_tokens(slug_text(url))
        for url, entry in self.by_url.items():
            entry["phrases"] = [phrase for phrase in dict.fromkeys(entry["phrases"]) if phrase]
            entry["all_tokens"] = entry["name_tokens"] | entry["slug_tokens"]
            if entry["base"]:
                self.notices_by_base[entry["base"]].append(url)
            for token in entry["all_tokens"]:
                self._token_docs[token].add(url)

    @staticmethod
    def _is_ph_url(url: str) -> bool:
        try:
            parsed = urlparse(url)
        except ValueError:
            return False
        return parsed.scheme == "https" and parsed.hostname == ALLOWED_HOST

    def _match_row_to_url(self, row: dict, url: str) -> tuple[int, str] | None:
        entry = self.by_url[url]
        best = None
        ranks = {
            "exact": 6,
            "wb_in_existing": 5,
            "tokens": 4,
            "fuzzy_tokens": 3,
            "prefix": 3,
            "existing_in_wb": 2,
        }
        for phrase in entry["phrases"]:
            kind = phrase_match_kind(row["normalized_name"], phrase)
            if kind:
                rank = ranks[kind]
                if best is None or rank > best[0]:
                    best = (rank, kind)
        if best:
            return best
        # A single distinctive token is only acceptable when it is a rare token
        # shared by the two phrases (e.g. a brand/medicine name).
        row_tokens = distinctive_tokens(row["product_name"])
        shared = row_tokens & entry["all_tokens"]
        if len(shared) == 1:
            token = next(iter(shared))
            if (
                len(token) >= 6
                and len(row_tokens) <= 3
                and len(entry["all_tokens"]) <= 5
                and len(self._token_docs.get(token, ())) == 1
            ):
                return (1, "single_rare_token")
        return None

    def match_rows_against_urls(
        self, rows: list[dict], candidate_urls: list[str] | set[str]
    ) -> dict[str, list[tuple[str, int, str]]]:
        matches: dict[str, list[tuple[str, int, str]]] = {}
        for url in candidate_urls:
            row_matches = []
            for row in rows:
                match = self._match_row_to_url(row, url)
                if match:
                    row_matches.append((row["normalized_name"], match[0], match[1]))
            if row_matches:
                matches[url] = row_matches
        return matches

    def cross_candidate_urls(self, rows: list[dict], base: str) -> set[str]:
        """Return a small set of notices that share a rare product token."""
        same_base = set(self.notices_by_base.get(base, []))
        candidates: set[str] = set()
        for row in rows:
            tokens = distinctive_tokens(row["product_name"])
            ranked = sorted(
                tokens,
                key=lambda token: len(self._token_docs.get(token, ())),
            )
            for token in ranked[:2]:
                if len(token) < 4:
                    continue
                docs = self._token_docs.get(token)
                if docs and len(docs) <= 40:
                    candidates.update(docs)
        return candidates - same_base

    def candidates_for_group(
        self, base: str, rows: list[dict]
    ) -> dict[str, list[tuple[str, int, str]]]:
        # Kept as a convenience helper for callers/tests; build_plan uses the
        # narrower same-base and cross-base candidate methods.
        urls = set(self.notices_by_base.get(base, []))
        urls.update(self.cross_candidate_urls(rows, base))
        return self.match_rows_against_urls(rows, urls)

    def generic_notice(self, url: str) -> bool:
        entry = self.by_url[url]
        return all(
            notice_is_generic(record.get("product_name", ""), url)
            for record in entry["records"]
        )

    def category_of(self, url: str) -> str:
        for record in self.by_url[url]["records"]:
            category = record.get("category", "")
            if category:
                return category
        return ""

    def recall_date_of(self, url: str) -> str:
        for record in self.by_url[url]["records"]:
            value = record.get("recall_date", "")
            if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value or ""):
                return value
        return ""

    def hazard_of(self, url: str) -> str:
        hazards = [
            record.get("hazard_substance", "")
            for record in self.by_url[url]["records"]
            if record.get("hazard_substance")
        ]
        specific = [value for value in hazards if value != "See official notice"]
        return (specific or hazards or ["See official notice"])[0]


def build_plan(groups: dict[str, dict], matcher: Matcher) -> tuple[dict[str, dict], dict]:
    report_stats = Counter()
    samples: dict[str, list] = defaultdict(list)
    proposals: list[dict] = []

    for base, row_map in sorted(groups.items()):
        rows = list(row_map.values())
        same_base_urls = [
            url for url in matcher.notices_by_base.get(base, []) if url in matcher.by_url
        ]
        same_base_matches = (
            matcher.match_rows_against_urls(rows, same_base_urls) if same_base_urls else {}
        )
        cross_matches: dict[str, list[tuple[str, int, str]]] = {}

        proposal = None
        if len(same_base_matches) == 1:
            url, match = next(iter(same_base_matches.items()))
            proposal = {
                "base": base,
                "url": url,
                "method": "same_base_product",
                "match": match,
            }
        elif len(same_base_matches) > 1:
            report_stats["groups_ambiguous_same_base"] += 1
            if len(samples["ambiguous_same_base"]) < 10:
                samples["ambiguous_same_base"].append(
                    {
                        "base": base,
                        "candidates": {
                            url: [item[2] for item in match[:3]]
                            for url, match in same_base_matches.items()
                        },
                    }
                )
        else:
            if len(same_base_urls) == 1:
                url = same_base_urls[0]
                existing_date = matcher.recall_date_of(url)
                if (
                    matcher.generic_notice(url)
                    and category_compatible(matcher.category_of(url), rows)
                    and date_year_compatible(existing_date, rows)
                ):
                    proposal = {
                        "base": base,
                        "url": url,
                        "method": "same_base_generic",
                        "match": [],
                    }

            if proposal is None:
                cross_candidates = matcher.cross_candidate_urls(rows, base)
                if cross_candidates:
                    cross_matches = matcher.match_rows_against_urls(rows, cross_candidates)

            if proposal is None and cross_matches:
                # Cross-base matching is allowed only when exactly one official
                # notice matches; this recovers workbook advisory-number shifts
                # and legacy notices whose FDA URL lacks a parseable advisory.
                if len(cross_matches) == 1:
                    url, match = next(iter(cross_matches.items()))
                    existing_date = matcher.recall_date_of(url)
                    strong_kinds = {
                        "exact",
                        "wb_in_existing",
                        "tokens",
                        "fuzzy_tokens",
                        "prefix",
                        "existing_in_wb",
                    }
                    if (
                        any(item[2] in strong_kinds for item in match)
                        and category_compatible(matcher.category_of(url), rows)
                        and date_year_compatible(existing_date, rows)
                    ):
                        proposal = {
                            "base": base,
                            "url": url,
                            "method": "cross_base_product",
                            "match": match,
                        }
                    else:
                        report_stats["groups_cross_base_incompatible"] += 1
                else:
                    report_stats["groups_cross_base_ambiguous"] += 1
                    if len(samples["cross_base_ambiguous"]) < 10:
                        samples["cross_base_ambiguous"].append(
                            {
                                "base": base,
                                "candidates": sorted(cross_matches.keys())[:5],
                            }
                        )

            if proposal is None:
                if len(same_base_urls) == 1:
                    report_stats["groups_same_base_unverified"] += 1
                    if len(samples["same_base_unverified"]) < 10:
                        url = same_base_urls[0]
                        samples["same_base_unverified"].append(
                            {
                                "base": base,
                                "existing": matcher.by_url[url]["records"][0].get("product_name"),
                                "workbook": [row["product_name"] for row in rows[:2]],
                            }
                        )
                elif not cross_matches:
                    report_stats["groups_unmatched"] += 1
        if proposal:
            proposals.append(proposal)

    # Resolve proposals competing for the same official URL. A same-base
    # mapping wins; otherwise multiple unverified cross-base claims are dropped.
    by_url: dict[str, list[dict]] = defaultdict(list)
    for proposal in proposals:
        by_url[proposal["url"]].append(proposal)
    mapping: dict[str, dict] = {}
    for url, claims in by_url.items():
        if len(claims) == 1:
            mapping[claims[0]["base"]] = claims[0]
            continue
        same = [claim for claim in claims if claim["method"] == "same_base_product"]
        if len(same) == 1:
            mapping[same[0]["base"]] = same[0]
            report_stats["groups_conflict_resolved_same_base"] += len(claims) - 1
        else:
            report_stats["groups_conflict_unresolved"] += len(claims)
            if len(samples["conflict"]) < 10:
                samples["conflict"].append(
                    {"url": url, "bases": [claim["base"] for claim in claims]}
                )

    method_counts = Counter(item["method"] for item in mapping.values())
    report_stats.update({f"mapped_{key}": value for key, value in method_counts.items()})
    report_stats["mapped_groups"] = len(mapping)
    report_stats["mapped_rows"] = sum(
        len(groups[base]) for base in mapping
    )
    return mapping, {"stats": dict(report_stats), "samples": dict(samples)}


def refresh_records(
    records: list[dict], groups: dict[str, dict], mapping: dict[str, dict], matcher: Matcher
) -> tuple[list[dict], dict]:
    stats = Counter()
    samples: dict[str, list] = defaultdict(list)

    # Remove non-product placeholder rows from the inherited snapshot.
    filtered: list[dict] = []
    for record in records:
        normalized = sync.normalize_name(record.get("product_name", ""))
        if normalized in PLACEHOLDER_NAMES or len((record.get("product_name") or "").strip()) < 3:
            stats["placeholder_records_removed"] += 1
            if len(samples["placeholder_removed"]) < 5:
                samples["placeholder_removed"].append(
                    {
                        "id": record.get("id"),
                        "agency": record.get("agency"),
                        "product_name": record.get("product_name"),
                    }
                )
            continue
        filtered.append(record)

    kept: list[dict] = []
    new_records: list[dict] = []
    candidate_urls: set[str] = set()
    for proposal in mapping.values():
        url = proposal["url"]
        if matcher.recall_date_of(url) and matcher._is_ph_url(url):
            candidate_urls.add(url)
    seen_ids = {
        record.get("id")
        for record in filtered
        if not (
            record.get("agency") == AGENCY
            and record.get("official_source_url") in candidate_urls
        )
    }
    seen_new_keys: set[tuple[str, str]] = set()
    replacement_urls: set[str] = set()

    for base, proposal in sorted(mapping.items()):
        url = proposal["url"]
        notice = matcher.by_url[url]
        recall_date = matcher.recall_date_of(url)
        hazard = matcher.hazard_of(url)
        existing_category = matcher.category_of(url)
        if not recall_date:
            stats["notices_skipped_missing_date"] += 1
            continue
        if not matcher._is_ph_url(url):
            stats["notices_skipped_untrusted_url"] += 1
            continue
        if len(groups[base]) == 1:
            only_row = next(iter(groups[base].values()))
            workbook_norm = only_row["normalized_name"]
            richer_existing = False
            if len(workbook_norm) >= 8:
                for existing in notice["records"]:
                    existing_name = sync.clean_text(existing.get("product_name", ""))
                    existing_norm = clean_phrase(existing_name)
                    if (
                        len(existing_norm) > len(workbook_norm)
                        and existing_norm.startswith(workbook_norm)
                        and not has_malformed_name(existing_name)
                        and not notice_is_generic(existing_name, url)
                    ):
                        richer_existing = True
                        break
            if richer_existing:
                stats["notices_kept_existing_richer_name"] += 1
                continue
        generated_for_notice = 0
        for row in groups[base].values():
            category = row.get("category") or existing_category
            if category not in VALID_CATEGORIES:
                category = existing_category or "Medicine"
                stats["fallback_category"] += 1
            if existing_category and category != existing_category:
                stats["rows_reclassified"] += 1
            product_name = truncate_product_name(row["product_name"])
            if len(product_name) < 3:
                stats["rows_skipped_after_truncate"] += 1
                continue
            if sync.normalize_name(product_name) in PLACEHOLDER_NAMES:
                stats["rows_skipped_placeholder"] += 1
                continue
            key = (url, sync.normalize_name(product_name))
            if key in seen_new_keys:
                stats["rows_skipped_duplicate"] += 1
                continue
            seen_new_keys.add(key)
            record = sync.build_record(
                source=PH_SOURCE,
                product_name=product_name,
                hazard=hazard,
                recall_date=recall_date,
                source_url=url,
                category=category,
                warning_level="Official public alert",
                extra_key=f"ph-workbook:{url}",
            )
            if not record:
                stats["rows_skipped_build_rejected"] += 1
                continue
            if record["id"] in seen_ids:
                raise ValueError(
                    f"record id collision for {record['id']} ({product_name} @ {url})"
                )
            seen_ids.add(record["id"])
            new_records.append(record)
            generated_for_notice += 1
            stats["rows_imported"] += 1
            if row.get("raw_category") and not row.get("category"):
                stats["rows_using_fallback_category"] += 1
            if len(sync.clean_text(row["product_name"])) > 220:
                stats["names_truncated_to_220"] += 1
        if generated_for_notice:
            replacement_urls.add(url)

    replaced_existing = 0
    for record in filtered:
        if (
            record.get("agency") == AGENCY
            and record.get("official_source_url") in replacement_urls
        ):
            replaced_existing += 1
            continue
        if record.get("agency") == AGENCY:
            old_name = record.get("product_name", "")
            cleaned_name = clean_inherited_product_name(old_name)
            if cleaned_name != old_name:
                updated = dict(record)
                updated["product_name"] = cleaned_name
                old_brand = sync.clean_text(record.get("brand", "")).lower()
                if not old_brand or old_brand in {
                    "and",
                    "of",
                    "use",
                    "consumption",
                    "against",
                    "the",
                }:
                    updated["brand"] = cleaned_name.split()[0]
                stats["inherited_ph_names_cleaned"] += 1
                if len(samples["inherited_cleaned"]) < 10:
                    samples["inherited_cleaned"].append(
                        {"old": old_name[:160], "new": cleaned_name[:160]}
                    )
                record = updated
        kept.append(record)

    combined = kept + new_records
    if len({record.get("id") for record in combined}) != len(combined):
        raise ValueError("duplicate record id in refreshed output")
    stats["existing_ph_notices_replaced"] = len(replacement_urls)
    stats["existing_ph_records_replaced"] = replaced_existing
    stats["new_ph_records"] = sum(1 for record in new_records if record.get("agency") == AGENCY)
    stats["total_records_out"] = len(combined)
    stats["ph_records_out"] = sum(1 for record in combined if record.get("agency") == AGENCY)
    stats["remaining_ph_malformed_names"] = sum(
        1
        for record in combined
        if record.get("agency") == AGENCY and has_malformed_name(record.get("product_name", ""))
    )
    stats["ph_categories_out"] = dict(
        Counter(
            record.get("category")
            for record in combined
            if record.get("agency") == AGENCY
        )
    )
    stats["agencies_out"] = dict(
        Counter(record.get("agency") for record in combined)
    )
    return combined, {"stats": dict(stats), "samples": dict(samples)}


def build_import(
    workbook_path: Path,
    manifest_path: Path,
    records_output: Path | None = None,
    report_output: Path | None = None,
) -> tuple[list[dict], dict]:
    records, manifest = load_manifest_records(manifest_path)
    raw_rows = parse_workbook(workbook_path)
    groups, parse_report = parse_workbook_rows(raw_rows)
    matcher = Matcher(records)
    mapping, plan_report = build_plan(groups, matcher)
    combined, refresh_report = refresh_records(records, groups, mapping, matcher)

    report = {
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source_manifest_id": manifest.get("manifest_id"),
        "workbook": workbook_path.name,
        "parse": parse_report["stats"],
        "parse_samples": parse_report["samples"],
        "plan": plan_report["stats"],
        "plan_samples": plan_report["samples"],
        "refresh": refresh_report["stats"],
        "refresh_samples": refresh_report["samples"],
        "mapped_notices": {
            proposal["url"]: {
                "base": proposal["base"],
                "method": proposal["method"],
                "match_kinds": sorted({item[2] for item in proposal["match"]}),
                "matched_workbook_rows": [item[0] for item in proposal["match"]],
                "existing_product_names": [
                    record.get("product_name")
                    for record in matcher.by_url[proposal["url"]]["records"]
                ],
                "rows": [row["product_name"] for row in groups[proposal["base"]].values()],
            }
            for proposal in sorted(mapping.values(), key=lambda item: item["base"])
        },
    }
    if records_output:
        records_output.parent.mkdir(parents=True, exist_ok=True)
        records_output.write_text(
            json.dumps(combined, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    if report_output:
        report_output.parent.mkdir(parents=True, exist_ok=True)
        report_output.write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    return combined, report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--workbook",
        default=str(ROOT / "data" / "List of Unregistered Health Products.xlsx"),
        help="Path to the official Philippines FDA workbook (place it under data/ locally; not tracked in git).",
    )
    parser.add_argument(
        "--manifest",
        default=str(ROOT / "data" / "live" / "active_manifest.json"),
        help="Path to the active snapshot manifest whose records are the base.",
    )
    parser.add_argument(
        "--out",
        default=None,
        help="Write the cleaned records JSON array to this path.",
    )
    parser.add_argument(
        "--report",
        default=None,
        help="Write the machine-readable cleanup report to this path.",
    )
    args = parser.parse_args()

    if not args.out and not args.report:
        parser.error("provide --out and/or --report")
    _, report = build_import(
        Path(args.workbook),
        Path(args.manifest),
        Path(args.out) if args.out else None,
        Path(args.report) if args.report else None,
    )
    summary = {
        "parse": report["parse"],
        "plan": report["plan"],
        "refresh": report["refresh"],
    }
    if args.out:
        summary["records_out"] = args.out
    if args.report:
        summary["report_out"] = args.report
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
