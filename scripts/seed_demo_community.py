#!/usr/bin/env python3
"""Seed illustrative Community counts for a product demo.

This only posts to a running RecallRadar server. It adds anonymous scan and
alert-share counts for real official records so Community has something to
show during a walkthrough. Counts are illustrative, not real usage.

Each run adds to the existing counts. For a clean demo, stop the server,
reset data/community_scans.json to {"counts": {}}, and restart before seeding.

Usage:
    python3 scripts/seed_demo_community.py --base-url http://127.0.0.1:8080
"""

from __future__ import annotations

import argparse
import json
import time
import urllib.error
import urllib.request

COUNTRY = "MY"
RECORDS = [
    {
        "record_id": "SYNC-MY-007EBF7F7B07",
        "product_name": "La Bliss Skin Brightening Cream",
        "agency": "Malaysia NPRA",
        "category": "Cosmetic",
        "scans": 18,
        "alerts": 7,
    },
    {
        "record_id": "SYNC-MY-01F16CA2A173",
        "product_name": "Sahaana Fairness Cream",
        "agency": "Malaysia NPRA",
        "category": "Cosmetic",
        "scans": 11,
        "alerts": 4,
    },
    {
        "record_id": "SYNC-MY-02A42357CA97",
        "product_name": "Natasya Gold Krim Herba",
        "agency": "Malaysia NPRA",
        "category": "Cosmetic",
        "scans": 7,
        "alerts": 2,
    },
]


def post(base_url: str, path: str, body: dict) -> dict:
    request = urllib.request.Request(
        f"{base_url.rstrip('/')}{path}",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            if error.code == 429 and attempt < 3:
                time.sleep(1.2 * (attempt + 1))
                continue
            detail = error.read().decode("utf-8", "replace")
            raise SystemExit(f"{path} failed ({error.code}): {detail}") from error
        except urllib.error.URLError as error:
            raise SystemExit(f"Could not reach {base_url}: {error.reason}") from error
    raise SystemExit(f"{path} failed after retries")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    parser.add_argument("--delay", type=float, default=0.08, help="Seconds between requests")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    total_scans = 0
    total_alerts = 0
    for record in RECORDS:
        body = {
            "record_id": record["record_id"],
            "product_name": record["product_name"],
            "agency": record["agency"],
            "category": record["category"],
            "country": COUNTRY,
        }
        print(f'{record["product_name"]}: {record["scans"]} scans, {record["alerts"]} alerts')
        total_scans += record["scans"]
        total_alerts += record["alerts"]
        if args.dry_run:
            continue
        for _ in range(record["scans"]):
            post(args.base_url, "/api/community/scan", body)
            time.sleep(args.delay)
        for _ in range(record["alerts"]):
            post(args.base_url, "/api/community/alert", body)
            time.sleep(args.delay)

    if args.dry_run:
        print(f"Dry run: would add {total_scans} scans and {total_alerts} alert shares.")
        return
    print(f"Added {total_scans} scans and {total_alerts} alert shares.")
    print("Reset: stop the server, set data/community_scans.json to {\"counts\": {}}, restart.")


if __name__ == "__main__":
    main()
