"""Build the October 2025 Kedah example from DOSM PriceCatcher CSV downloads.

Usage: python3 scripts/build_price_snapshot.py pricecatcher_2025-10.csv lookup_item.csv lookup_premise.csv
Source: https://storage.data.gov.my/pricecatcher/ followed by each filename.
"""
import argparse
import csv
import math
from datetime import date
import json
from pathlib import Path


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--check", action="store_true", help="compare the input records with the bundled snapshot without writing")
for name in ("prices", "items", "premises"):
    parser.add_argument(name, type=Path)
args = parser.parse_args()
prices_file, items_file, premises_file = args.prices, args.items, args.premises
item_labels = {"1": "Standard dressed chicken", "1440": "Imported onions (India)"}
premise_codes = {"354", "1164", "1170", "2678"}

def rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)

items = {r["item_code"]: {"label": item_labels[r["item_code"]], "unit": r["unit"]}
         for r in rows(items_file) if r["item_code"] in item_labels}
markets = {r["premise_code"]: {"name": r["premise"].title(), "district": r["district"]}
           for r in rows(premises_file) if r["premise_code"] in premise_codes}
series = {market: {item: {} for item in items} for market in markets}
for row in rows(prices_file):
    market, item, day = row["premise_code"], row["item_code"], row["date"]
    if market in markets and item in items and day.startswith("2025-10-"):
        observations = series[market][item]
        if day in observations:
            raise ValueError(f"Duplicate quote {market}, {item}, {day}")
        price = float(row["price"])
        if date.fromisoformat(day).isoformat() != day or not math.isfinite(price) or price <= 0:
            raise ValueError(f"Invalid date or price for {market}, {item}, {day}")
        observations[day] = price
if set(items) != set(item_labels) or set(markets) != premise_codes:
    raise ValueError("Lookup tables do not contain the selected items and premises")
if any(item["unit"] != "1kg" for item in items.values()):
    raise ValueError("Displayed price requires a 1kg unit")
for market in series.values():
    for quotes in market.values():
        for event_day in (4, 23):
            for days in (range(event_day - 3, event_day), range(event_day + 1, event_day + 8)):
                if not any(f"2025-10-{day:02}" in quotes for day in days):
                    raise ValueError("Insufficient observations for the comparison")
output = Path(__file__).resolve().parents[1] / "frontend/monitor/prices.json"
snapshot = dict(items=items, markets=markets, series=series)
if args.check:
    if json.loads(output.read_text()) != snapshot:
        raise SystemExit("Bundled snapshot differs from the source CSVs")
    count = sum(len(quotes) for market in series.values() for quotes in market.values())
    print(f"Verified {count} prices across {len(markets)} premises and {len(items)} item codes.")
else:
    output.write_text(json.dumps(snapshot, indent=2, allow_nan=False) + "\n")
