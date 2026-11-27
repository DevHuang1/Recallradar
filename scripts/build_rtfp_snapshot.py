#!/usr/bin/env python3
"""Build 24-month World Bank RTFP market snapshots for ASEAN countries.

Reads the World Bank Microdata Library RTFP market-level bulk CSV and
ticker_info metadata for any supported ISO3 country (e.g. KHM, IDN, LAO,
MMR, PHL, TLS) and writes a compact JSON snapshot for the web monitor.

Usage:
    python3 scripts/build_rtfp_snapshot.py --all
    python3 scripts/build_rtfp_snapshot.py --iso3 IDN --out frontend/monitor/indonesia.json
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

USER_AGENT = "RecallRadar-ASEAN/0.1 (RTFP multi-country snapshot builder)"
MONTH_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
VERSION_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")

ASEAN_COUNTRIES = {
    "KHM": ("Cambodia", "cambodia.json"),
    "IDN": ("Indonesia", "indonesia.json"),
    "LAO": ("Lao PDR", "lao-pdr.json"),
    "MMR": ("Myanmar", "myanmar.json"),
    "PHL": ("Philippines", "philippines.json"),
    "TLS": ("Timor-Leste", "timor-leste.json"),
}


def fetch_json(url):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def download(url, destination):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=180) as response, open(destination, "wb") as out:
        shutil.copyfileobj(response, out)


def extract_first_csv(zip_path, workdir):
    with zipfile.ZipFile(zip_path) as archive:
        names = [name for name in archive.namelist() if name.lower().endswith(".csv")]
        if not names:
            raise SystemExit(f"Archive contains no CSV: {zip_path}")
        archive.extract(names[0], workdir)
        return Path(workdir) / names[0]


def latest_study_zips(iso3):
    study_id = f"{iso3}_2021_RTFP_v02_M"
    api_url = f"https://microdata.worldbank.org/api/downloads/{study_id}/files?type=data"
    payload = fetch_json(api_url)
    files = payload.get("files") or []

    def pick(pattern):
        candidates = [
            item
            for item in files
            if re.search(pattern, item.get("filename", ""))
            and (item.get("links") or {}).get("download")
        ]
        if not candidates:
            return None, None
        candidates.sort(key=lambda item: (item.get("dcdate") or "", item.get("filename") or ""), reverse=True)
        chosen = candidates[0]
        return chosen["links"]["download"], chosen.get("filename")

    mkt_url, mkt_name = pick(rf"{iso3}_RTFP_mkt_.*\.zip$")
    ticker_url, ticker_name = pick(rf"{iso3}_RTP_ticker_info_mkt_.*\.zip$")
    if not mkt_url:
        raise SystemExit(f"No {iso3}_RTFP_mkt_*.zip found at {api_url}")
    return study_id, mkt_url, mkt_name, ticker_url, ticker_name


def parse_ticker_info(csv_path, currency):
    commodities = []
    with open(csv_path, encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            ticker = (row.get("ticker") or "").strip()
            if not ticker or ticker in ("food_price_index", "exchange_rate_unofficial"):
                continue
            full_name = (row.get("full_name") or ticker.replace("_", " ").title()).strip()
            raw_unit = (row.get("units") or "unit").strip()
            unit_norm = "kg" if raw_unit.upper() == "KG" else raw_unit
            label = re.sub(r"\s*\([^)]*\)\s*$", "", full_name).strip() or full_name
            commodities.append((ticker, label, f"{currency}/{unit_norm}", unit_norm, full_name))
    return commodities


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


def build_snapshot(iso3, country_name, csv_path, ticker_csv_path, months_requested, version):
    with open(csv_path, encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        fieldnames = reader.fieldnames or []
        rows = [row for row in reader if (row.get("ISO3") or "").strip().upper() == iso3]
    if not rows:
        raise SystemExit(f"No {iso3} rows found in {csv_path}")

    currency = next(((r.get("currency") or "").strip() for r in rows if (r.get("currency") or "").strip()), "LCU")
    if ticker_csv_path and ticker_csv_path.exists():
        commodities = [c for c in parse_ticker_info(ticker_csv_path, currency) if c[0] in fieldnames]
    else:
        raise SystemExit(f"Ticker info CSV missing for {iso3}")

    if not commodities:
        raise SystemExit(f"No matching commodity columns found for {iso3}")

    markets = {}
    raw = {}
    national = {key: {} for key, *_ in commodities}
    observed_months = set()

    for row in rows:
        price_date = (row.get("price_date") or "").strip()
        if not MONTH_RE.match(price_date):
            continue
        month = price_date[:7]
        market_id = (row.get("geo_id") or "").strip() or "|".join(
            (row.get(field) or "").strip() for field in ("adm1_name", "adm2_name", "mkt_name")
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

        for key, *_ in commodities:
            value = number(row.get(key))
            if value is None:
                continue
            raw.setdefault(market_id, {}).setdefault(key, {})[month] = value
            national[key].setdefault(month, []).append(value)
            observed_months.add(month)

    if not observed_months:
        raise SystemExit(f"No numeric commodity values found for {iso3}")

    latest_month = max(observed_months)
    months = month_range(latest_month, months_requested)
    month_set = set(months)

    series = {}
    for market_id, market_commodities in raw.items():
        entry = {}
        for key, *_ in commodities:
            values = market_commodities.get(key, {})
            if any(month in month_set for month in values):
                entry[key] = [values.get(month) for month in months]
        if entry:
            series[market_id] = entry

    if not series:
        raise SystemExit(f"No market has an estimate in the {months_requested}-month window for {iso3}")

    # Filter commodities to those that actually have at least one value in the window
    active_commodities = [
        c for c in commodities
        if any(c[0] in entry for entry in series.values())
    ]

    national_series = {}
    for key, *_ in active_commodities:
        values = []
        for month in months:
            quotes = national[key].get(month, [])
            values.append(round(statistics.median(quotes), 2) if quotes else None)
        national_series[key] = values

    default_market = max(
        series,
        key=lambda market_id: (
            sum(v is not None for vals in series[market_id].values() for v in vals),
            markets[market_id].get("coverage") or 0,
            markets[market_id].get("name") or "",
        ),
    )
    default_commodity = next((c[0] for c in active_commodities if "rice" in c[0]), active_commodities[0][0])

    return {
        "meta": {
            "title": "Monthly food price estimates by product and market",
            "country": country_name,
            "iso3": iso3,
            "source": "World Bank Microdata Library · WFP · FAO",
            "study_id": f"{iso3}_2021_RTFP_v02_M",
            "version": version,
            "catalog": f"https://microdata.worldbank.org/index.php/catalog/study/{iso3}_2021_RTFP_v02_M",
            "currency": currency,
            "latest_value_month": latest_month,
            "window_start": months[0],
            "window_end": months[-1],
            "window_months": len(months),
            "source_markets": len(markets),
            "markets_with_estimates": len(series),
            "row_count": len(rows),
            "note": (
                "Modeled monthly estimates, not observed retail quotes. "
                "Gaps mean no estimate for that market, commodity and month."
            ),
        },
        "months": months,
        "commodities": {
            key: {"label": label, "unit": unit, "measure": measure, "full_name": full_name}
            for key, label, unit, measure, full_name in active_commodities
        },
        "markets": {
            market_id: markets[market_id]
            for market_id in sorted(
                series,
                key=lambda item: (
                    markets[item].get("region") or "",
                    markets[item].get("district") or "",
                    markets[item].get("name") or "",
                ),
            )
        },
        "series": {market_id: series[market_id] for market_id in sorted(series)},
        "national": national_series,
        "default_market": default_market,
        "default_commodity": default_commodity,
    }


def generate_country(iso3, out_path, months=24):
    country_name, default_filename = ASEAN_COUNTRIES[iso3]
    out_path = out_path or (Path(__file__).resolve().parents[1] / "frontend/monitor" / default_filename)
    with tempfile.TemporaryDirectory(prefix=f"{iso3.lower()}-rtfp-") as workdir:
        study_id, mkt_url, mkt_name, ticker_url, ticker_name = latest_study_zips(iso3)
        print(f"[{iso3}] Downloading {mkt_name} & {ticker_name} …", file=sys.stderr)
        mkt_zip = Path(workdir) / mkt_name
        ticker_zip = Path(workdir) / ticker_name
        download(mkt_url, mkt_zip)
        download(ticker_url, ticker_zip)
        mkt_csv = extract_first_csv(mkt_zip, workdir)
        ticker_csv = extract_first_csv(ticker_zip, workdir)
        match = VERSION_RE.search(mkt_name)
        version = match.group(1) if match else "unknown"
        snapshot = build_snapshot(iso3, country_name, mkt_csv, ticker_csv, months, version)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(snapshot, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    out_path.write_text(serialized, encoding="utf-8")
    print(
        f"[{iso3}] Wrote {out_path.name} · {snapshot['meta']['markets_with_estimates']}/{snapshot['meta']['source_markets']} markets · "
        f"{len(snapshot['commodities'])} staples · latest {snapshot['meta']['latest_value_month']} · "
        f"{out_path.stat().st_size / 1024:.0f} KiB"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iso3", choices=sorted(ASEAN_COUNTRIES), help="Country ISO3 code")
    parser.add_argument("--all", action="store_true", help="Build snapshots for all supported ASEAN RTFP countries (except MMR if --skip-mmr)")
    parser.add_argument("--skip-mmr", action="store_true", help="Keep existing frontend/monitor/myanmar.json untouched")
    parser.add_argument("--months", type=int, default=24, help="Months in window (default: 24)")
    parser.add_argument("--out", type=Path, help="Output path (single-country mode)")
    args = parser.parse_args()

    if args.all:
        for iso3 in ASEAN_COUNTRIES:
            if args.skip_mmr and iso3 == "MMR":
                continue
            generate_country(iso3, None, args.months)
    elif args.iso3:
        generate_country(args.iso3, args.out, args.months)
    else:
        parser.error("Provide --iso3 <code> or --all")


if __name__ == "__main__":
    main()
