#!/usr/bin/env python3
"""Fetch and normalize official ASEAN recall alerts into the RecallRecord schema.

Design rules:
- A failed source never removes that agency's existing records.
- Successful sources replace only their own agency's records.
- data/sync_status.json is written even when every source fails.
- last_success_unix is preserved on failed runs.
- --dry-run parses and reports without writing data or status files.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import io
import json
import logging
import os
import re
import ssl
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "live_recalls.json"
STATUS_FILE = ROOT / "data" / "sync_status.json"
LOGGER = logging.getLogger("sync_recalls")
LOGGER.addHandler(logging.NullHandler())
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 "
    "RecallRadarASEAN/0.1"
)
TLS_INSECURE = False
MONTHS = {
    "january": 1,
    "jan": 1,
    "januari": 1,
    "february": 2,
    "feb": 2,
    "februari": 2,
    "march": 3,
    "mar": 3,
    "mac": 3,
    "april": 4,
    "apr": 4,
    "may": 5,
    "mei": 5,
    "june": 6,
    "jun": 6,
    "july": 7,
    "jul": 7,
    "august": 8,
    "aug": 8,
    "ogos": 8,
    "september": 9,
    "sep": 9,
    "sept": 9,
    "october": 10,
    "oct": 10,
    "oktober": 10,
    "november": 11,
    "nov": 11,
    "december": 12,
    "dec": 12,
    "disember": 12,
}

SUMMARY_TEMPLATES = {
    "en": "Check the official {agency} notice for affected products, batches, and instructions.",
    "my": "သက်ဆိုင်သော ထုတ်ကုန်များ၊ အသုတ်နံပါတ်များနှင့် ညွှန်ကြားချက်များအတွက် {agency} ၏ တရားဝင်ကြေညာချက်ကို စစ်ဆေးပါ။",
    "ms": "Semak notis rasmi {agency} untuk produk, kelompok dan arahan yang berkenaan.",
    "th": "ตรวจประกาศทางการของ {agency} เพื่อดูผลิตภัณฑ์ รุ่นการผลิต และคำแนะนำที่เกี่ยวข้อง",
    "fil": "Tingnan ang opisyal na abiso ng {agency} para sa mga apektadong produkto, batch, at tagubilin.",
}

CATEGORY_KEYWORDS = {
    "Cosmetic": [
        "cream",
        "lotion",
        "serum",
        "toner",
        "cosmetic",
        "cosmetics",
        "skincare",
        "whitening",
        "soap",
        "shampoo",
        "lipstick",
        "fragrance",
        "makeup",
        "krim",
        "kosmetik",
        "kosmetiko",
        "pampaganda",
        "အလှကုန်",
        "ခရင်မ်",
        "ครีม",
        "เครื่องสำอาง",
    ],
    "Food": [
        "food",
        "milk",
        "formula",
        "coffee",
        "beverage",
        "honey",
        "tea",
        "snack",
        "rice",
        "cooking oil",
        "bottled water",
        "drinking water",
        "supplement",
        "susu",
        "makanan",
        "နို့",
        "အစားအသောက်",
        "အစားအရသာက်",
        "စားသောက်ကုန်",
        "ရသာက်ကုန်",
        "pagkain",
        "inumin",
        "gatas",
        "นม",
        "อาหาร",
    ],
    "Medicine": [
        "medicine",
        "drug",
        "vaccine",
        "capsule",
        "tablet",
        "syrup",
        "injection",
        "drops",
        "antibiotic",
        "steroid",
        "sildenafil",
        "tadalafil",
        "sibutramine",
        "dexamethasone",
        "phenylbutazone",
        "ubat",
        "gamot",
        "bakuna",
        "ဆေး",
        "ยา",
        "produk terapeutik",
        "therapeutic",
    ],
}

HAZARD_TERMS = [
    "mercury",
    "merkuri",
    "hydroquinone",
    "tretinoin",
    "betamethasone",
    "dexamethasone",
    "sibutramine",
    "tadalafil",
    "sildenafil",
    "phenylbutazone",
    "cronobacter",
    "benzoic acid",
    "benzoic",
    "boric acid",
    "formaldehyde",
    "lead",
    "arsenic",
    "steroid",
    "antibiotic",
    "contamination",
    "adulterated",
    "unregistered",
    "unnotified",
    "counterfeit",
    "banned",
]


class ParserError(Exception):
    """A source page could be fetched but not parsed into safe records."""


@dataclass(frozen=True)
class Source:
    agency: str
    country_code: str
    source_url: str
    parser: str
    default_category: str
    reporting_url: str
    feed_urls: Tuple[str, ...] = ()
    enabled: bool = True


@dataclass
class SourceResult:
    source: Source
    records: List[dict] = field(default_factory=list)
    errors: List[str] = field(default_factory=list)
    parsed_ok: bool = False

    @property
    def ok(self) -> bool:
        """Whether the source was fetched and parsed successfully.

        A healthy source may have no currently active recall records. Record
        count is therefore data, not a success indicator; exceptions raised by
        the fetch/parser path are the failure signal.
        """
        return self.parsed_ok

    @property
    def outcome(self) -> str:
        """Stable monitoring label for the source result."""
        if not self.parsed_ok:
            return "error"
        return "zero_records" if not self.records else "success"


SOURCES: List[Source] = [
    Source(
        agency="Myanmar FDA",
        country_code="MM",
        source_url="https://www.fda.gov.mm/",
        parser="myanmar",
        default_category="Medicine",
        reporting_url="https://www.fda.gov.mm/",
        enabled=False,
    ),
    Source(
        agency="Malaysia NPRA",
        country_code="MY",
        source_url=(
            "https://www.npra.gov.my/index.php/en/consumers/safety-information/"
            "cancellation-of-notified-cosmetic-products.html"
        ),
        parser="npra",
        default_category="Cosmetic",
        reporting_url="https://www.npra.gov.my/",
        enabled=False,
    ),
    Source(
        agency="Philippines FDA",
        country_code="PH",
        source_url="https://www.fda.gov.ph/feed/",
        parser="philippines",
        default_category="Medicine",
        reporting_url="https://www.fda.gov.ph/",
        feed_urls=(
            "https://www.fda.gov.ph/category/cosmetic-advisories/feed/",
            "https://www.fda.gov.ph/category/drugs-advisories/feed/",
            "https://www.fda.gov.ph/category/food-advisories/feed/",
        ),
    ),
    Source(
        agency="Singapore HSA",
        country_code="SG",
        source_url="https://www.hsa.gov.sg/announcements",
        parser="hsa",
        default_category="Medicine",
        reporting_url="https://www.hsa.gov.sg/",
        enabled=False,
    ),
]


def tls_context() -> ssl.SSLContext:
    if TLS_INSECURE:
        context = ssl.create_default_context()
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
        return context
    try:
        import certifi  # type: ignore

        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def fetch_text(url: str, timeout: int = 40, retries: int = 1) -> str:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9,ms;q=0.8",
        },
        method="GET",
    )
    last_error: Optional[Exception] = None
    for attempt in range(retries + 1):
        try:
            with urllib.request.urlopen(
                request, timeout=timeout, context=tls_context()
            ) as response:
                raw = response.read(12 * 1024 * 1024)
                charset = response.headers.get_content_charset() or "utf-8"
                return raw.decode(charset, errors="replace")
        except Exception as error:  # noqa: BLE001 - report the real source failure
            last_error = error
            if attempt < retries:
                time.sleep(1.5 * (attempt + 1))
    raise ParserError(f"Could not fetch {url}: {last_error}") from last_error


def fetch_bytes(url: str, timeout: int = 40) -> bytes:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/pdf,*/*"},
        method="GET",
    )
    with urllib.request.urlopen(
        request, timeout=timeout, context=tls_context()
    ) as response:
        return response.read(20 * 1024 * 1024)


def clean_text(value: str) -> str:
    value = html.unescape(value or "")
    value = re.sub(r"<[^>]+>", " ", value)
    return " ".join(value.split())


def normalize_name(value: str) -> str:
    return re.sub(r"\s+", " ", clean_text(value)).strip().lower()


def normalize_id(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9]", "", value or "").upper()


def stable_id(agency: str, country_code: str, key: str) -> str:
    digest = hashlib.sha1(f"{agency}|{key}".encode("utf-8")).hexdigest()[:12].upper()
    return f"SYNC-{country_code}-{digest}"


def parse_date_text(value: str, fallback: date) -> str:
    text = clean_text(value)
    match = re.search(r"\b(\d{1,2})[\s/-]+([A-Za-z]+)[\s,/-]+(\d{4})\b", text)
    if match:
        month = MONTHS.get(match.group(2).lower())
        if month:
            try:
                return date(int(match.group(3)), month, int(match.group(1))).isoformat()
            except ValueError:
                pass
    match = re.search(r"\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b", text)
    if match:
        month = MONTHS.get(match.group(1).lower())
        if month:
            try:
                return date(int(match.group(3)), month, int(match.group(2))).isoformat()
            except ValueError:
                pass
    match = re.search(r"\b(\d{4})-(\d{2})-(\d{2})\b", text)
    if match:
        try:
            return date(int(match.group(1)), int(match.group(2)), int(match.group(3))).isoformat()
        except ValueError:
            pass
    match = re.search(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b", text)
    if match:
        try:
            return date(int(match.group(3)), int(match.group(2)), int(match.group(1))).isoformat()
        except ValueError:
            pass
    return fallback.isoformat()


def parse_rss_date(value: str) -> Optional[date]:
    try:
        parsed = parsedate_to_datetime(value)
        if parsed.tzinfo is None:
            return parsed.date()
        return parsed.astimezone(timezone.utc).date()
    except Exception:  # noqa: BLE001
        return None


def infer_category(*texts: str, default: str) -> str:
    haystack = " ".join(clean_text(text) for text in texts).lower()
    # Agency boilerplate contains both "food" and "drug" and must not decide the category.
    haystack = re.sub(
        r"(food and drug administration|food and drug action centers?|philippines fda|"
        r"myanmar fda|malaysia npra|singapore hsa|\bfda\b|\bnpra\b|\bhsa\b)",
        " ",
        haystack,
        flags=re.I,
    )
    for category, keywords in CATEGORY_KEYWORDS.items():
        if any(keyword in haystack for keyword in keywords):
            return category
    return default


def infer_hazard(*texts: str) -> str:
    haystack = " ".join(texts).lower()
    for term in HAZARD_TERMS:
        if term in haystack:
            if term in ("unregistered", "unnotified"):
                return "Unregistered or unnotified product"
            if term in ("adulterated", "counterfeit"):
                return term.capitalize()
            if term == "banned":
                return "Banned substance or product"
            if term == "contamination":
                return "Contamination risk"
            return term.capitalize()
    return "See official notice"


def extract_registration(*texts: str) -> str:
    text = " ".join(clean_text(value) for value in texts)
    patterns = [
        r"\b(?:NOT|SIN|DRP|HRP|FR|TMR|MAL|KKM)[\s-]?[A-Z0-9][A-Z0-9/-]{2,24}\b",
        r"\bNOT\s?\d{6,}[A-Z]?\b",
        r"\b(?:registration|reg\.?|notif(?:ication)?)\s*(?:no\.?|number|id)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]{3,24})\b",
    ]
    for pattern in patterns:
        match = re.search(pattern, text, flags=re.I)
        if match:
            value = match.group(1) if match.lastindex else match.group(0)
            value = clean_text(value).upper()
            if any(ch.isdigit() for ch in value):
                return value
    return ""


def extract_batch(*texts: str) -> str:
    text = " ".join(clean_text(value) for value in texts)
    match = re.search(
        r"\b(?:batch|lot|kelompok|ล็อต|လက်အမှတ်)\s*(?:no\.?|number|code)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]{2,20})\b",
        text,
        flags=re.I,
    )
    if match:
        return clean_text(match.group(1)).upper()
    return ""


def extract_warning_level(*texts: str) -> str:
    text = " ".join(texts)
    match = re.search(r"\bclass\s*(i{1,3}|[123])\b", text, flags=re.I)
    if match:
        value = match.group(1).upper()
        return f"Class {value} - Official alert"
    return "Official public alert"


def build_record(
    *,
    source: Source,
    product_name: str,
    hazard: str,
    recall_date: str,
    source_url: str,
    registration_no: str = "",
    batch_no: str = "",
    brand: str = "",
    category: str = "",
    warning_level: str = "",
    extra_key: str = "",
) -> Optional[dict]:
    product = clean_text(product_name)[:220]
    if len(product) < 3:
        return None
    hazard_value = clean_text(hazard)[:220] or "See official notice"
    date_value = recall_date or date.today().isoformat()
    category_value = category or infer_category(
        product, hazard_value, default=source.default_category
    )
    key = "|".join(
        [
            source.agency,
            normalize_name(product),
            normalize_id(registration_no),
            normalize_id(batch_no),
            date_value,
            extra_key,
        ]
    )
    summary = {
        lang: template.format(agency=source.agency)
        for lang, template in SUMMARY_TEMPLATES.items()
    }
    return {
        "id": stable_id(source.agency, source.country_code, key),
        "product_name": product,
        "brand": clean_text(brand)[:120] or product.split(" ")[0],
        "category": category_value,
        "registration_no": clean_text(registration_no).upper(),
        "batch_no": clean_text(batch_no).upper(),
        "agency": source.agency,
        "country_code": source.country_code,
        "hazard_substance": hazard_value,
        "warning_level": warning_level or "Official public alert",
        "recall_date": date_value,
        "official_source_url": source_url or source.source_url,
        "plain_language_summary": summary,
        "reporting_steps": [
            "Compare your product and batch with the official notice and follow its instructions.",
            "Keep the packaging so the product, registration number, and batch can be identified.",
            f"Report to {source.agency} via {source.reporting_url}.",
        ],
    }


def natural_key(record: dict) -> Tuple[str, str, str, str, str]:
    return (
        record.get("agency", ""),
        normalize_name(record.get("product_name", "")),
        normalize_id(record.get("registration_no", "")),
        normalize_id(record.get("batch_no", "")),
        record.get("recall_date", ""),
    )


class TableParser(HTMLParser):
    """Collect tables, rows, cells, and links without external HTML dependencies."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.tables: List[List[List[dict]]] = []
        self._table: Optional[List[List[dict]]] = None
        self._row: Optional[List[dict]] = None
        self._cell: Optional[dict] = None
        self._link: Optional[dict] = None

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        attributes = dict(attrs)
        if tag == "table" and self._table is None:
            self._table = []
            self.tables.append(self._table)
        elif tag == "tr" and self._table is not None:
            self._row = []
            self._table.append(self._row)
        elif tag in ("td", "th") and self._row is not None:
            self._cell = {"text": [], "links": []}
            self._row.append(self._cell)
        elif tag == "a" and self._cell is not None:
            self._link = {"href": attributes.get("href") or "", "text": []}
            self._cell["links"].append(self._link)
        elif tag in ("br", "p", "div") and self._cell is not None:
            self._cell["text"].append(" ")

    def handle_data(self, data: str) -> None:
        if self._cell is not None:
            self._cell["text"].append(data)
        if self._link is not None:
            self._link["text"].append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "a":
            self._link = None
        elif tag in ("td", "th"):
            self._cell = None
        elif tag == "tr":
            self._row = None
        elif tag == "table":
            self._table = None


def extract_tables(raw_html: str) -> List[List[List[dict]]]:
    parser = TableParser()
    parser.feed(raw_html)
    return parser.tables


class LinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: List[dict] = []
        self._link: Optional[dict] = None

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        if tag == "a":
            self._link = {"href": dict(attrs).get("href") or "", "text": []}
            self.links.append(self._link)

    def handle_data(self, data: str) -> None:
        if self._link is not None:
            self._link["text"].append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "a":
            if self._link is not None:
                self._link["text"] = clean_text(" ".join(self._link["text"]))
            self._link = None


def extract_links(raw_html: str) -> List[dict]:
    parser = LinkParser()
    parser.feed(raw_html)
    return parser.links


def first_column(header: List[str], aliases: Iterable[str]) -> Optional[int]:
    for index, value in enumerate(header):
        normalized = value.lower()
        if any(alias in normalized for alias in aliases):
            return index
    return None


def row_value(row: List[dict], index: Optional[int]) -> str:
    if index is None or index >= len(row):
        return ""
    return clean_text(" ".join(row[index].get("text", [])))


def row_link(row: List[dict], base_url: str) -> str:
    for cell in row:
        for link in cell.get("links", []):
            href = clean_text(link.get("href", ""))
            if href and not href.lower().startswith(("javascript:", "#")):
                return urllib.parse.urljoin(base_url, href)
    return base_url


def parse_npra_html(raw_html: str, source: Source, today: date) -> List[dict]:
    records: List[dict] = []
    seen: set = set()
    for table in extract_tables(raw_html):
        if len(table) < 2:
            continue
        header = [clean_text(" ".join(cell.get("text", []))) for cell in table[0]]
        product_index = first_column(
            header,
            ["nama produk", "nama product", "product name", "name of product", "produk"],
        )
        hazard_index = first_column(
            header,
            ["racun berjadual", "bahan kimia", "hazard", "substance", "ingredient"],
        )
        registration_index = first_column(
            header, ["nombor notifikasi", "no. notifikasi", "registration", "not. no"]
        )
        holder_index = first_column(
            header, ["nama pemegang", "pemegang produk", "holder", "company"]
        )
        date_index = first_column(
            header, ["kenyataan media", "tarikh", "date", "media statement"]
        )
        if product_index is None or hazard_index is None:
            continue
        for row in table[1:]:
            product = row_value(row, product_index)
            hazard = row_value(row, hazard_index)
            if not product or not hazard:
                continue
            registration = row_value(row, registration_index)
            holder = row_value(row, holder_index)
            date_text = row_value(row, date_index)
            record = build_record(
                source=source,
                product_name=product,
                hazard=hazard,
                recall_date=parse_date_text(date_text, today),
                source_url=row_link(row, source.source_url),
                registration_no=registration,
                brand=holder,
                category="Cosmetic",
                warning_level="Official public alert",
            )
            if record and natural_key(record) not in seen:
                seen.add(natural_key(record))
                records.append(record)
    return records


def is_recall_alert(title: str, description: str) -> bool:
    haystack = f"{title} {description}".lower()
    safety_terms = [
        "recall",
        "warning",
        "unregistered",
        "unnotified",
        "adulterated",
        "counterfeit",
        "substandard",
        "banned",
        "contaminated",
        "public health",
    ]
    excluded = ["telephone number", "email address", "contact details", "office hours"]
    return any(term in haystack for term in safety_terms) and not any(
        term in haystack for term in excluded
    )


def extract_product_from_title(title: str, fallback: str = "") -> str:
    cleaned = clean_text(title)
    cleaned = re.sub(r"^\s*(?:\|\||\||[-–—•]+\s*)+", "", cleaned)
    cleaned = re.sub(
        r"^FDA\s+Advisory\s+No\.?\s*[0-9-]+\s*(?:\|\||[:\-–—])?\s*",
        "",
        cleaned,
        flags=re.I,
    )
    cleaned = re.sub(r"^\s*(?:\|\||\||[-–—•]+\s*)+", "", cleaned)
    quoted = re.search(r"[“\"]([^”\"]{3,200})[”\"]", cleaned)
    if quoted:
        candidate = clean_text(quoted.group(1))
        if len(candidate) >= 3:
            return candidate[:220]
    patterns = [
        r"(?i)^(?:voluntary\s+)?(?:product\s+)?recall\s+of\s+(?:specific\s+batches\s+of\s+)?(.+)$",
        r"(?i)^(?:public\s+health\s+)?warning\s+(?:against\s+)?(?:the\s+)?(?:purchase|use|consumption)?\s*(?:of\s+)?(?:the\s+)?(?:unregistered|unnotified|adulterated|counterfeit)?\s*(.+)$",
        r"(?i)^(?:HSA\s+Alert|Safety\s+Alert)\s*[:\-]\s*(.+)$",
        r"(?i)^(?:update\s+to\s+the\s+)?recall\s+of\s+(.+)$",
    ]
    for pattern in patterns:
        match = re.search(pattern, cleaned)
        if match:
            candidate = clean_text(match.group(1))
            if len(candidate) >= 3:
                return candidate[:220]
    return (cleaned or fallback)[:220]


def parse_philippines_rss(raw_xml: str, source: Source, today: date) -> List[dict]:
    try:
        root = ET.fromstring(raw_xml)
    except ET.ParseError as error:
        raise ParserError(f"Philippines FDA feed is not valid XML: {error}") from error
    records: List[dict] = []
    seen: set = set()
    for item in root.findall("./channel/item"):
        title = clean_text(item.findtext("title") or "")
        description = clean_text(item.findtext("description") or "")
        link = clean_text(item.findtext("link") or source.source_url)
        if not is_recall_alert(title, description):
            continue
        product = extract_product_from_title(title)
        hazard = infer_hazard(title, description)
        record = build_record(
            source=source,
            product_name=product,
            hazard=hazard,
            recall_date=(parse_rss_date(item.findtext("pubDate") or "") or today).isoformat(),
            source_url=link,
            registration_no=extract_registration(title, description),
            batch_no=extract_batch(title, description),
            category=infer_category(
                title, description, default=source.default_category
            ),
            warning_level=extract_warning_level(title, description),
        )
        if record and natural_key(record) not in seen:
            seen.add(natural_key(record))
            records.append(record)
    return records


def parse_hsa_html(raw_html: str, source: Source, today: date) -> List[dict]:
    records: List[dict] = []
    seen: set = set()
    anchor_re = re.compile(
        r'<a\b[^>]*href="(/announcements/[^"]+)"[^>]*>(.*?)</a>',
        flags=re.I | re.S,
    )
    for match in anchor_re.finditer(raw_html):
        href, inner = match.group(1), match.group(2)
        title_attr = re.search(r'title="([^"]+)"', inner, flags=re.I)
        h2_match = re.search(r"<h2\b[^>]*>(.*?)</h2>", inner, flags=re.I | re.S)
        title = clean_text(
            title_attr.group(1)
            if title_attr
            else (h2_match.group(1) if h2_match else "")
        )
        description_match = re.search(
            r'<p\b[^>]*class="[^"]*prose-body-base[^"]*"[^>]*>(.*?)</p>',
            inner,
            flags=re.I | re.S,
        )
        description = clean_text(
            description_match.group(1) if description_match else ""
        )
        category_match = re.search(
            r"<span>(Product Recalls|Safety Alerts|Product Recalls and Safety Alerts)</span>",
            inner,
            flags=re.I,
        )
        category_text = category_match.group(1) if category_match else ""
        if not title:
            continue
        recall_title = bool(
            re.match(
                r"(?i)^(?:update\s+to\s+the\s+)?recall\s+of\b|"
                r"^hsa\s+alert\b|^public\s+health\s+warning\b|^safety\s+alert\b",
                title,
            )
        )
        generic_article = bool(
            re.match(
                r"(?i)^(?:safeguarding|regulatory\s+updates?|made-in-singapore|"
                r"tougher\s+measures|press\s+release)",
                title,
            )
        )
        if not recall_title and (generic_article or not category_text):
            continue
        date_match = re.search(r"\b\d{1,2}\s+[A-Za-z]+\s+\d{4}\b", clean_text(inner))
        product = extract_product_from_title(title)
        record = build_record(
            source=source,
            product_name=product,
            hazard=infer_hazard(title, description),
            recall_date=parse_date_text(
                date_match.group(0) if date_match else "", today
            ),
            source_url=urllib.parse.urljoin(source.source_url, href),
            registration_no=extract_registration(description),
            batch_no=extract_batch(description),
            category=infer_category(
                title, description, default=source.default_category
            ),
            warning_level=extract_warning_level(title, description),
        )
        if record and natural_key(record) not in seen:
            seen.add(natural_key(record))
            records.append(record)
    return records


def enrich_hsa_notice(record: dict, raw_html: str, source: Source) -> List[dict]:
    for table in extract_tables(raw_html):
        fields = {
            re.sub(r"[^a-z]", "", row_value(row, 0).lower()): row_value(row, 1)
            for row in table
            if len(row) >= 2
        }
        if not fields.get("dateofrecall") or not fields.get("product"):
            continue
        batch_text = fields.get("batchno") or fields.get("batchnumber") or ""
        batches = [
            value.strip()
            for value in re.split(r"[,;]", batch_text)
            if re.fullmatch(r"(?=.*\d)[A-Z0-9/-]{2,30}", value.strip(), flags=re.I)
        ]
        if not batches:
            batches = [record["batch_no"]]
        recall_class = fields.get("classofrecall")
        enriched = []
        for batch in dict.fromkeys(batches):
            item = build_record(
                source=source,
                product_name=record["product_name"],
                hazard=fields.get("descriptionofissue") or record["hazard_substance"],
                recall_date=parse_date_text(
                    fields["dateofrecall"], date.fromisoformat(record["recall_date"])
                ),
                source_url=record["official_source_url"],
                registration_no=extract_registration(fields.get("registrationnumber", ""))
                or record["registration_no"],
                batch_no=batch,
                category=record["category"],
                warning_level=f"Class {recall_class} - Official alert"
                if recall_class in {"1", "2", "3"} else record["warning_level"],
            )
            if item:
                enriched.append(item)
        return enriched or [record]
    return [record]


def is_myanmar_recall_link(text: str, href: str) -> bool:
    haystack = f"{text} {href}".lower()
    return any(
        term in haystack
        for term in (
            "ပြန်လည်ရုပ်သိမ်း",
            "သတိပေးချက်",
            "အသိပေးကြေညာချက်",
            "recall",
            "warning",
            "alert",
        )
    ) and "feed" not in haystack


def parse_myanmar_listing(raw_html: str, source: Source) -> List[dict]:
    announcements: List[dict] = []
    seen: set = set()
    for link in extract_links(raw_html):
        href = clean_text(link.get("href", ""))
        text = clean_text(link.get("text", ""))
        if not href or not text:
            continue
        if "fda.gov.mm" not in href and not href.startswith("/"):
            continue
        if not is_myanmar_recall_link(text, href):
            continue
        absolute = urllib.parse.urljoin(source.source_url, href)
        if absolute in seen:
            continue
        seen.add(absolute)
        announcements.append({"title": text, "url": absolute})
    return announcements


def extract_myanmar_detail(raw_html: str) -> Tuple[str, str, List[str]]:
    title_match = re.search(r"<h1\b[^>]*>(.*?)</h1>", raw_html, flags=re.I | re.S)
    title = clean_text(title_match.group(1)) if title_match else ""
    date_match = re.search(
        r"\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}\b",
        clean_text(raw_html),
        flags=re.I,
    )
    pdf_urls = sorted(
        set(
            urllib.parse.urljoin(
                "https://www.fda.gov.mm/", match.group(0)
            )
            for match in re.finditer(
                r"https?://www\.fda\.gov\.mm/wp-content/uploads/[^\"'<> ]+\.pdf",
                raw_html,
                flags=re.I,
            )
        )
    )
    return title, (date_match.group(0) if date_match else ""), pdf_urls


def parse_myanmar_alert_text(
    text: str,
    *,
    source: Source,
    source_url: str,
    title: str,
    recall_date: str,
    extra_key: str = "",
) -> Optional[dict]:
    raw = (text or "").replace("\r\n", "\n").replace("\r", "\n")
    cleaned_flat = clean_text(raw)
    if not cleaned_flat:
        return None

    def labeled_value(patterns: Iterable[str]) -> str:
        for pattern in patterns:
            match = re.search(
                rf"(?im)^\s*(?:{pattern})\s*[:\-–—]\s*([^\n]{{1,240}})",
                raw,
            )
            if match:
                value = clean_text(match.group(1))
                if value and not value.lower().startswith(("none", "nil", "မရှိ")):
                    return value
        return ""

    explicit_product = labeled_value(
        [
            r"product\s*name",
            r"name\s*of\s*product",
            r"brand\s*name",
            r"ထုတ်ကုန်အမည်",
            r"ကုန်ပစ္စည်းအမည်",
        ]
    )
    brand = labeled_value([r"brand", r"အမှတ်တံဆိပ်"])
    product_type = labeled_value(
        [
            r"food\s*type",
            r"product\s*type",
            r"အစားအသောက်အမျ.*",
            r"အစားအရသာက်အမျ.*",
        ]
    )
    product = explicit_product or brand or product_type
    if not product:
        # Do not guess from company names, addresses, or hotline lines: those produce
        # misleading "product" records. A PDF without a product/brand label is skipped.
        return None
    product = product[:220]

    hazard = labeled_value(
        [
            r"ရေးကွက်မှရုပ်သိမ်းရစသည့်အရကကာင်း",
            r"ဈေးကွက်မှပြန်လည်ရုပ်သိမ်းစေခြင်း",
            r"reason",
            r"hazard",
            r"substance",
            r"contains",
            r"ပါဝင်သော",
            r"အန္တရာယ်",
        ]
    )[:220]
    hazard = hazard or infer_hazard(cleaned_flat)
    registration = ""
    registration_match = re.search(
        r"(?i)(?:registration(?:\s*(?:no\.?|number|id))?|reg\.?\s*(?:no\.?)?|မှတ်ပုံတင်အမှတ်)\s*[:\-]?\s*([A-Z0-9][A-Z0-9/-]{3,24})",
        raw,
    )
    if registration_match:
        registration = registration_match.group(1)
    batch = ""
    batch_match = re.search(
        r"(?i)(?:batch|lot|လက်အမှတ်|အသုတ်အမှတ်|က်စွဲအမှတ်အသား)\s*(?:no\.?|number|code)?\s*[:\-]?\s*([A-Z0-9][A-Z0-9/-]{2,20})",
        raw,
    )
    if batch_match:
        batch = batch_match.group(1)
    return build_record(
        source=source,
        product_name=product,
        hazard=hazard,
        recall_date=parse_date_text(recall_date, date.today()),
        source_url=source_url,
        registration_no=registration,
        batch_no=batch,
        brand=brand,
        category=infer_category(
            product, product_type, cleaned_flat, title, default=source.default_category
        ),
        warning_level=extract_warning_level(title, cleaned_flat),
        extra_key=extra_key,
    )


def extract_pdf_text(pdf_bytes: bytes) -> str:
    try:
        from pypdf import PdfReader  # type: ignore
    except ImportError as error:
        raise ParserError(
            "Myanmar FDA alerts are PDF-based. Install the optional pypdf dependency: "
            "python3 -m pip install -r scrapers/requirements.txt"
        ) from error
    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages = []
    for page in reader.pages:
        try:
            pages.append(page.extract_text() or "")
        except Exception:  # noqa: BLE001
            continue
    return "\n".join(pages)


def parse_myanmar_source(source: Source, timeout: int, max_items: int) -> List[dict]:
    listing = fetch_text(source.source_url, timeout=timeout)
    announcements = parse_myanmar_listing(listing, source)[:max_items]
    if not announcements:
        # An empty, successfully parsed listing is a healthy zero-record run.
        return []
    records: List[dict] = []
    errors: List[str] = []
    for announcement in announcements:
        try:
            detail = fetch_text(announcement["url"], timeout=timeout)
        except Exception as error:  # noqa: BLE001
            errors.append(f"{announcement['url']}: {error}")
            continue
        title, detail_date, pdf_urls = extract_myanmar_detail(detail)
        if not pdf_urls:
            errors.append(f"{announcement['url']}: no official PDF link found")
            continue
        for index, pdf_url in enumerate(pdf_urls):
            try:
                pdf_text = extract_pdf_text(fetch_bytes(pdf_url, timeout=timeout))
                record = parse_myanmar_alert_text(
                    pdf_text,
                    source=source,
                    source_url=pdf_url,
                    title=title or announcement.get("title", ""),
                    recall_date=detail_date or announcement.get("date", ""),
                    extra_key=str(index),
                )
                if record:
                    records.append(record)
                else:
                    errors.append(f"{pdf_url}: no product fields extracted from PDF text")
            except Exception as error:  # noqa: BLE001
                errors.append(f"{pdf_url}: {error}")
    if not records and errors:
        detail = "; ".join(errors[:4]) if errors else "no records parsed"
        raise ParserError(detail)
    return records


def parse_source(source: Source, timeout: int, max_items: int) -> List[dict]:
    today = date.today()
    if source.parser == "philippines":
        records: List[dict] = []
        seen: set = set()
        errors: List[str] = []
        for url in dict.fromkeys((source.source_url, *source.feed_urls)):
            try:
                raw = fetch_text(url, timeout=timeout)
                parsed = parse_philippines_rss(raw, source, today)
            except Exception as error:  # noqa: BLE001 - keep other feeds usable
                errors.append(f"{url}: {error}")
                continue
            for record in parsed:
                key = natural_key(record)
                if key not in seen:
                    seen.add(key)
                    records.append(record)
        if not records:
            detail = "; ".join(errors[:4]) if errors else "no records parsed"
            raise ParserError(detail)
        return records

    raw = fetch_text(source.source_url, timeout=timeout)
    if source.parser == "npra":
        records = parse_npra_html(raw, source, today)
    elif source.parser == "hsa":
        records = []
        for notice in parse_hsa_html(raw, source, today)[:max_items]:
            detail_url = notice["official_source_url"]
            try:
                detail = fetch_text(detail_url, timeout=timeout)
            except Exception as error:
                raise ParserError(f"Could not load HSA notice {detail_url}: {error}") from error
            records.extend(enrich_hsa_notice(notice, detail, source))
    elif source.parser == "myanmar":
        return parse_myanmar_source(source, timeout, max_items)
    else:
        raise ParserError(f"Unknown parser: {source.parser}")
    # Empty results are valid: the source can be healthy while publishing no
    # matching notices. Fetch/parser exceptions are handled by run_sync.
    return records[:max_items]


def load_json(path: Path, fallback):
    if not path.exists():
        return fallback
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def atomic_write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(
        prefix=f".{path.name}.", suffix=".tmp", dir=str(path.parent)
    )
    temp_path = Path(temp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(payload, handle, indent=2, ensure_ascii=False)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(str(temp_path), str(path))
    finally:
        if temp_path.exists():
            temp_path.unlink()


def read_existing_sources(status: Optional[dict]) -> Dict[str, dict]:
    if not isinstance(status, dict):
        return {}
    sources = status.get("sources")
    return sources if isinstance(sources, dict) else {}


def previous_last_success(status: Optional[dict], source: Optional[Source] = None) -> Optional[int]:
    if not isinstance(status, dict):
        return None
    if source is not None:
        source_state = read_existing_sources(status).get(source.agency, {})
        value = source_state.get("last_success_unix")
        return int(value) if isinstance(value, int) else None
    value = status.get("last_success_unix")
    return int(value) if isinstance(value, int) else None


def select_sources(only: Optional[str], allow_disabled: bool = False) -> List[Source]:
    if not only:
        return [source for source in SOURCES if source.enabled]
    requested = {value.strip().lower() for value in only.split(",") if value.strip()}
    chosen = [
        source
        for source in SOURCES
        if source.agency.lower() in requested or source.country_code.lower() in requested
    ]
    if not chosen:
        raise SystemExit(f"No sources matched --only={only!r}")
    if any(not source.enabled for source in chosen) and not allow_disabled:
        raise SystemExit(
            "Selected source is disabled by the official API/feed policy. "
            "Use --allow-disabled only for a manually permissioned import."
        )
    return chosen


def run_sync(args: argparse.Namespace) -> dict:
    existing_records = load_json(DATA_FILE, [])
    if not isinstance(existing_records, list):
        raise SystemExit(f"{DATA_FILE} must contain a JSON array")
    existing_status = load_json(STATUS_FILE, {})
    now = int(datetime.now(timezone.utc).timestamp())
    selected = select_sources(args.only, getattr(args, "allow_disabled", False))
    selected_names = {source.agency for source in selected}
    all_names = {source.agency for source in SOURCES}

    existing_by_agency: Dict[str, List[dict]] = {}
    for record in existing_records:
        if isinstance(record, dict):
            existing_by_agency.setdefault(record.get("agency", ""), []).append(record)

    merged_by_agency: Dict[str, List[dict]] = {
        agency: records
        for agency, records in existing_by_agency.items()
        if agency not in all_names
    }
    status_sources = read_existing_sources(existing_status)
    results: List[SourceResult] = []
    run_errors: List[str] = []
    alerts: List[dict] = []

    for source in SOURCES:
        if source.agency not in selected_names:
            merged_by_agency[source.agency] = existing_by_agency.get(source.agency, [])
            continue
        if args.verbose:
            print(f"Fetching {source.agency} …", file=sys.stderr)
        result = SourceResult(source)
        try:
            result.records = parse_source(source, args.timeout, args.max_items)
            result.parsed_ok = True
            merged_by_agency[source.agency] = result.records
            if result.outcome == "zero_records":
                LOGGER.warning(
                    "source_outcome agency=%s country=%s outcome=zero_records records=0",
                    source.agency,
                    source.country_code,
                )
                alerts.append(
                    {
                        "type": "zero_record_success",
                        "severity": "warning",
                        "agency": source.agency,
                        "country_code": source.country_code,
                        "message": "Source parsed successfully but returned zero records.",
                    }
                )
            else:
                LOGGER.info(
                    "source_outcome agency=%s country=%s outcome=success records=%d",
                    source.agency,
                    source.country_code,
                    len(result.records),
                )
            if args.verbose:
                print(f"  parsed {len(result.records)} records", file=sys.stderr)
        except Exception as error:  # noqa: BLE001 - never let one source wipe others
            result.errors.append(str(error))
            run_errors.append(f"{source.agency}: {error}")
            merged_by_agency[source.agency] = existing_by_agency.get(source.agency, [])
            LOGGER.error(
                "source_outcome agency=%s country=%s outcome=error error=%s",
                source.agency,
                source.country_code,
                error,
            )
            alerts.append(
                {
                    "type": "source_error",
                    "severity": "error",
                    "agency": source.agency,
                    "country_code": source.country_code,
                    "message": str(error),
                }
            )
            if args.verbose:
                print(f"  failed: {error}", file=sys.stderr)
        results.append(result)

    selected_results = [result for result in results if result.source.agency in selected_names]
    successful = [result for result in selected_results if result.ok]
    failed = [result for result in selected_results if not result.ok]
    if selected_names == all_names and not failed:
        global_status = "ok"
    elif successful:
        global_status = "partial"
    else:
        global_status = "error"

    merged_records: List[dict] = []
    for agency in sorted(merged_by_agency):
        merged_records.extend(merged_by_agency[agency])

    status_sources = dict(status_sources)
    for result in results:
        source = result.source
        previous = status_sources.get(source.agency, {})
        if result.ok:
            last_success = now
        else:
            last_success = previous_last_success(existing_status, source)
        status_sources[source.agency] = {
            "agency": source.agency,
            "country_code": source.country_code,
            "status": "ok" if result.ok else "error",
            "outcome": result.outcome,
            "last_success_unix": last_success,
            "source_url": source.source_url,
            "records": len(result.records),
            "errors": result.errors,
        }

    if global_status == "ok":
        global_last_success = now
    else:
        # A partial or failed run must not look like a fully fresh global success.
        global_last_success = previous_last_success(existing_status)

    status = {
        "status": global_status,
        "last_run_unix": now,
        "last_success_unix": global_last_success,
        "errors": run_errors,
        "alerts": alerts,
        "sources": status_sources,
        "record_count": len(merged_records),
        "dry_run": bool(args.dry_run),
    }
    if args.only is not None:
        status["note"] = "Only selected sources were checked in this run."

    wrote_data = False
    if not args.dry_run:
        if successful:
            atomic_write_json(DATA_FILE, merged_records)
            wrote_data = True
        atomic_write_json(STATUS_FILE, status)

    return {
        "status": status,
        "wrote_data": wrote_data,
        "dry_run": bool(args.dry_run),
        "selected": [source.agency for source in selected],
        "successful": [result.source.agency for result in successful],
        "failed": [result.source.agency for result in failed],
    }


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Fetch official ASEAN recall notices into data/live_recalls.json."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Fetch and parse, but do not write data or sync_status.json.",
    )
    parser.add_argument(
        "--only",
        help="Comma-separated agency names or country codes, e.g. 'Malaysia NPRA' or 'MY,SG'.",
    )
    parser.add_argument(
        "--allow-disabled",
        action="store_true",
        help="Allow a manually permissioned import from a source disabled by the official API/feed policy.",
    )
    parser.add_argument("--timeout", type=int, default=40, help="HTTP timeout in seconds.")
    parser.add_argument(
        "--max-items", type=int, default=200, help="Maximum records kept per source."
    )
    parser.add_argument(
        "--insecure",
        action="store_true",
        help="Skip TLS verification for debugging sources with incomplete certificate chains. Do not use in production.",
    )
    parser.add_argument("--verbose", action="store_true", help="Print per-source progress.")
    return parser


def main(argv: Optional[List[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    global TLS_INSECURE
    TLS_INSECURE = bool(args.insecure)
    try:
        summary = run_sync(args)
    except SystemExit:
        raise
    except Exception as error:  # noqa: BLE001
        print(f"Sync failed before writing: {error}", file=sys.stderr)
        return 1
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 0 if summary["status"]["status"] in ("ok", "partial") else 1


if __name__ == "__main__":
    raise SystemExit(main())
