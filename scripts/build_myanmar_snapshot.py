#!/usr/bin/env python3
"""Build the Myanmar monitor snapshot from the World Bank RTFP open data.

The World Bank Microdata Library publishes modeled monthly food price
estimates by product and market for Myanmar (MMR_2021_RTFP_v02_M).
This script downloads the latest open bulk file, or reads a local CSV, and
writes a compact snapshot for the web monitor.

Usage:
    python3 scripts/build_myanmar_snapshot.py
    python3 scripts/build_myanmar_snapshot.py --csv /path/to/MMR_RTFP_mkt_*.csv
    python3 scripts/build_myanmar_snapshot.py --months 24 --version 2026-11-17
    python3 scripts/build_myanmar_snapshot.py --check

Source:
    https://microdata.worldbank.org/index.php/catalog/4501
Citation:
    Andrée, B. P. J. (2021). Monthly food price estimates by product and
    market (Version 2026-11-17). MMR_2021_RTFP_v02_M. Washington, DC:
    World Bank Microdata Library. https://doi.org/10.48529/2ZH0-JF55
"""
import argparse
import csv
import json
import math
import re
import shutil
import statistics
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

STUDY_ID = "MMR_2021_RTFP_v02_M"
FILES_API = f"https://microdata.worldbank.org/api/downloads/{STUDY_ID}/files?type=data"
CATALOG_URL = "https://microdata.worldbank.org/index.php/catalog/4501"
DOI_URL = "https://doi.org/10.48529/2ZH0-JF55"
USER_AGENT = "RecallRadar-ASEAN/0.1 (Myanmar monitor snapshot builder)"

COMMODITIES = [
    ("rice", "Rice", "MMK/kg", "1 kg"),
    ("onions", "Onions", "MMK/kg", "1 kg"),
    ("oil", "Cooking oil", "MMK/L", "1 L"),
    ("pulses", "Pulses", "MMK/kg", "1 kg"),
    ("eggs", "Eggs", "MMK/10 pcs", "10 pcs"),
    ("salt", "Salt", "MMK/kg", "1 kg"),
]

MONTH_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
VERSION_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")


def fetch_json(url):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def latest_bulk_zip():
    payload = fetch_json(FILES_API)
    files = payload.get("files") or []
    candidates = [
        item
        for item in files
        if re.search(r"MMR_RTFP_mkt_.*\.zip$", item.get("filename", ""))
        and (item.get("links") or {}).get("download")
    ]
    if not candidates:
        raise SystemExit("No MMR_RTFP_mkt_*.zip download was advertised by the World Bank API.")
    candidates.sort(key=lambda item: (item.get("dcdate") or "", item.get("filename") or ""), reverse=True)
    chosen = candidates[0]
    return chosen["links"]["download"], chosen.get("filename") or "MMR_RTFP_mkt.zip"


def download(url, destination):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=180) as response, open(destination, "wb") as out:
        shutil.copyfileobj(response, out)


def extract_csv(zip_path, workdir):
    with zipfile.ZipFile(zip_path) as archive:
        names = [name for name in archive.namelist() if name.lower().endswith(".csv")]
        if not names:
            raise SystemExit("The downloaded archive does not contain a CSV file.")
        archive.extract(names[0], workdir)
        return Path(workdir) / names[0]


def month_range(end_month, count):
    year, month = (int(part) for part in end_month.split("-"))
    months = []
    for _ in range(count):
        months.append(f"{year:04d}-{month:02d}")
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    return list(reversed(months))


def number(value):
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    return parsed if math.isfinite(parsed) else None


def build_snapshot(csv_path, months_requested, version):
    with open(csv_path, encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    if not rows:
        raise SystemExit("The Myanmar CSV is empty.")

    rows = [row for row in rows if (row.get("ISO3") or "").strip().upper() == "MMR"]
    if not rows:
        raise SystemExit("No Myanmar (ISO3=MMR) rows were found in the CSV.")

    markets = {}
    raw = {}
    national = {key: {} for key, *_ in COMMODITIES}
    observed_months = set()

    for row in rows:
        price_date = (row.get("price_date") or "").strip()
        if not MONTH_RE.match(price_date):
            continue
        month = price_date[:7]
        market_id = (row.get("geo_id") or "").strip()
        if not market_id:
            market_id = "|".join(
                (row.get(field) or "").strip()
                for field in ("adm1_name", "adm2_name", "mkt_name")
            )

        if market_id not in markets:
            markets[market_id] = {
                "name": (row.get("mkt_name") or "Unknown market").strip(),
                "region": (row.get("adm1_name") or "").strip(),
                "district": (row.get("adm2_name") or "").strip(),
                "lat": number(row.get("lat")),
                "lon": number(row.get("lon")),
                "coverage": number(row.get("data_coverage_recent")),
                "confidence": number(row.get("index_confidence_score")),
            }

        for key, *_ in COMMODITIES:
            value = number(row.get(key))
            if value is None:
                continue
            raw.setdefault(market_id, {}).setdefault(key, {})[month] = value
            national[key].setdefault(month, []).append(value)
            observed_months.add(month)

    if not observed_months:
        raise SystemExit("No numeric commodity values were found in the CSV.")

    latest_month = max(observed_months)
    months = month_range(latest_month, months_requested)
    month_set = set(months)

    series = {}
    for market_id, commodities in raw.items():
        entry = {}
        for key, *_ in COMMODITIES:
            values = commodities.get(key, {})
            if any(month in month_set for month in values):
                entry[key] = [values.get(month) for month in months]
        if entry:
            series[market_id] = entry

    if not series:
        raise SystemExit("No market has an estimate in the requested window.")

    markets_with_data = set(series)
    national_series = {}
    for key, *_ in COMMODITIES:
        values = []
        for month in months:
            quotes = national[key].get(month, [])
            values.append(round(statistics.median(quotes), 2) if quotes else None)
        national_series[key] = values

    default_market = max(
        series,
        key=lambda market_id: (
            sum(
                value is not None
                for values in series[market_id].values()
                for value in values
            ),
            markets[market_id].get("coverage") or 0,
            markets[market_id].get("name") or "",
        ),
    )

    snapshot = {
        "meta": {
            "title": "Monthly food price estimates by product and market",
            "country": "Myanmar",
            "source": "World Bank Microdata Library · WFP · FAO",
            "study_id": STUDY_ID,
            "version": version,
            "doi": DOI_URL,
            "catalog": CATALOG_URL,
            "currency": "MMK",
            "latest_value_month": latest_month,
            "window_start": months[0],
            "window_end": months[-1],
            "window_months": len(months),
            "source_markets": len(markets),
            "markets_with_estimates": len(markets_with_data),
            "row_count": len(rows),
            "note": (
                "Modeled monthly estimates, not observed retail quotes. "
                "Gaps mean no estimate for that market, commodity and month."
            ),
        },
        "months": months,
        "commodities": {
            key: {"label": label, "unit": unit, "measure": measure}
            for key, label, unit, measure in COMMODITIES
        },
        "markets": {
            market_id: markets[market_id]
            for market_id in sorted(
                markets_with_data,
                key=lambda item: (
                    markets[item].get("region") or "",
                    markets[item].get("district") or "",
                    markets[item].get("name") or "",
                ),
            )
        },
        "series": {
            market_id: series[market_id]
            for market_id in sorted(series)
        },
        "national": national_series,
        "default_market": default_market,
        "default_commodity": "rice",
    }
    return snapshot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, help="Read an existing MMR_RTFP_mkt_*.csv instead of downloading")
    parser.add_argument("--months", type=int, default=24, help="Number of months in the snapshot (default: 24)")
    parser.add_argument("--version", help="Dataset version, e.g. 2026-11-17")
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "frontend/monitor/myanmar.json",
        help="Output snapshot path",
    )
    parser.add_argument("--check", action="store_true", help="Fail if the output differs from the generated snapshot")
    args = parser.parse_args()

    if args.months < 2:
        raise SystemExit("--months must be at least 2.")

    version = args.version
    csv_path = args.csv
    with tempfile.TemporaryDirectory(prefix="myanmar-rtfp-") as workdir:
        if csv_path is None:
            url, zip_name = latest_bulk_zip()
            zip_path = Path(workdir) / zip_name
            print(f"Downloading {zip_name} …", file=sys.stderr)
            download(url, zip_path)
            csv_path = extract_csv(zip_path, workdir)
            if not version:
                match = VERSION_RE.search(zip_name)
                version = match.group(1) if match else "unknown"
        else:
            csv_path = csv_path.expanduser().resolve()
            if not csv_path.exists():
                raise SystemExit(f"CSV not found: {csv_path}")
            if not version:
                match = VERSION_RE.search(csv_path.name)
                version = match.group(1) if match else "unknown"

        snapshot = build_snapshot(csv_path, args.months, version)

    output = args.out.expanduser().resolve()
    serialized = json.dumps(snapshot, indent=2, ensure_ascii=False, allow_nan=False) + "\n"

    if args.check:
        if not output.exists():
            raise SystemExit(f"Snapshot not found: {output}")
        if output.read_text(encoding="utf-8") != serialized:
            raise SystemExit(f"Snapshot differs from the source data: {output}")
        print(f"Snapshot matches the source data: {output}")
        return

    output.write_text(serialized, encoding="utf-8")
    count = sum(
        value is not None
        for market in snapshot["series"].values()
        for values in market.values()
        for value in values
    )
    print(
        f"Wrote {output} · {snapshot['meta']['markets_with_estimates']} markets · "
        f"{len(snapshot['months'])} months · {count} estimates · "
        f"{output.stat().st_size / 1024:.0f} KiB"
    )


if __name__ == "__main__":
    main()
