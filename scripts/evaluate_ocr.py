#!/usr/bin/env python3
"""Evaluate label-field extraction against a labelled image set.

Expected labels file: a JSON array of
  {"image": "label.png", "product_name": "...", "registration_no": "...", "batch_no": "..."}

Usage:
    python3 scripts/evaluate_ocr.py \
      --base-url http://127.0.0.1:8080 \
      --labels fixtures/ocr/labels.synthetic.json \
      --images fixtures/ocr/synthetic \
      --json report.json
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import re
import statistics
import time
import urllib.error
import urllib.request
from pathlib import Path


def norm(value: str | None) -> str:
    return "".join(ch for ch in (value or "").lower() if ch.isalnum())


def post_image(base: str, path: Path, timeout: float) -> tuple[int, dict, float]:
    raw = base64.b64encode(path.read_bytes()).decode()
    mime = mimetypes.guess_type(path.name)[0] or "image/png"
    body = json.dumps(
        {"image_base64": raw, "mime_type": mime, "lang": "en"}
    ).encode()
    request = urllib.request.Request(
        base.rstrip("/") + "/api/label-fields",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    started = time.time()
    for attempt in range(8):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.status, json.loads(response.read()), time.time() - started
        except urllib.error.HTTPError as error:
            raw_body = error.read().decode("utf-8", "replace")
            if error.code == 429 and attempt < 7:
                retry_after = error.headers.get("Retry-After", "")
                try:
                    wait = float(retry_after)
                except ValueError:
                    match = re.search(r"try again in ([\d.]+)s", raw_body)
                    wait = float(match.group(1)) if match else 5.0
                time.sleep(max(2.0, wait + 1.0))
                continue
            if attempt < 7 and ("rate_limit" in raw_body or "429" in raw_body):
                match = re.search(r"try again in ([\d.]+)s", raw_body)
                wait = float(match.group(1)) + 2 if match else 20
                time.sleep(wait)
                continue
            try:
                parsed = json.loads(raw_body)
            except json.JSONDecodeError:
                parsed = {"raw": raw_body}
            return error.code, parsed, time.time() - started
    return 429, {"error": "rate limited"}, time.time() - started


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    parser.add_argument("--labels", required=True)
    parser.add_argument("--images", required=True)
    parser.add_argument("--timeout", type=float, default=40)
    parser.add_argument("--json", help="Write the full report to this path")
    parser.add_argument("--min-product", type=float, default=0.6)
    args = parser.parse_args()

    labels = json.loads(Path(args.labels).read_text())
    root = Path(args.images)
    results = []
    for case in labels:
        image = root / case["image"]
        status, body, elapsed = post_image(args.base_url, image, args.timeout)
        expected_product = norm(case.get("product_name"))
        actual_product = norm(body.get("product_name"))
        expected_reg = norm(case.get("registration_no"))
        actual_reg = norm(body.get("registration_no"))
        expected_batch = norm(case.get("batch_no"))
        actual_batch = norm(body.get("batch_no"))
        product_exact = bool(expected_product) and actual_product == expected_product
        product_contains = bool(expected_product) and bool(actual_product) and (
            expected_product in actual_product or actual_product in expected_product
        )
        expected_words = re.findall(r"[a-z0-9]+", (case.get("product_name") or "").lower())
        product_words = bool(expected_words) and all(word in actual_product for word in expected_words)
        reg_ok = not expected_reg or actual_reg == expected_reg
        batch_ok = not expected_batch or actual_batch == expected_batch
        results.append(
            {
                "image": case["image"],
                "category": case.get("category", ""),
                "status": status,
                "latency_ms": round(elapsed * 1000),
                "expected": {
                    "product_name": case.get("product_name", ""),
                    "registration_no": case.get("registration_no", ""),
                    "batch_no": case.get("batch_no", ""),
                },
                "actual": {
                    "product_name": body.get("product_name", ""),
                    "registration_no": body.get("registration_no", ""),
                    "batch_no": body.get("batch_no", ""),
                },
                "product_exact": product_exact,
                "product_contains": product_contains,
                "product_words": product_words,
                "product_match": product_contains or product_words,
                "registration_ok": reg_ok,
                "batch_ok": batch_ok,
                "registration_abstained": not expected_reg and not actual_reg,
                "batch_abstained": not expected_batch and not actual_batch,
                "registration_false_positive": not expected_reg and bool(actual_reg),
                "batch_false_positive": not expected_batch and bool(actual_batch),
                "error": body.get("error", ""),
            }
        )
        print(
            f"{'PASS' if status == 200 and product_contains and reg_ok and batch_ok else 'FAIL'} "
            f"{case['image']:30} {round(elapsed*1000):5}ms "
            f"product={body.get('product_name','')!r} error={body.get('error','')!r}"
        )

    ok = [item for item in results if item["status"] == 200]
    product_contains = sum(1 for item in results if item["product_contains"])
    product_exact = sum(1 for item in results if item["product_exact"])
    product_words = sum(1 for item in results if item["product_words"])
    reg_ok = sum(1 for item in results if item["registration_ok"])
    batch_ok = sum(1 for item in results if item["batch_ok"])
    expected_reg_cases = [item for item in results if norm(item["expected"]["registration_no"])]
    expected_batch_cases = [item for item in results if norm(item["expected"]["batch_no"])]
    absent_reg_cases = [item for item in results if not norm(item["expected"]["registration_no"])]
    absent_batch_cases = [item for item in results if not norm(item["expected"]["batch_no"])]
    latencies = [item["latency_ms"] for item in results]
    by_category = {}
    for category in sorted({item["category"] for item in results if item["category"]}):
        rows = [item for item in results if item["category"] == category]
        by_category[category] = {
            "total": len(rows),
            "product_contains": round(sum(1 for item in rows if item["product_contains"]) / len(rows), 3),
            "product_match": round(sum(1 for item in rows if item["product_match"]) / len(rows), 3),
            "product_exact": round(sum(1 for item in rows if item["product_exact"]) / len(rows), 3),
        }
    report = {
        "total": len(results),
        "http_ok": len(ok),
        "errors": len(results) - len(ok),
        "product_exact": round(product_exact / len(results), 3),
        "product_contains": round(product_contains / len(results), 3),
        "product_words": round(product_words / len(results), 3),
        "product_match": round(sum(1 for item in results if item["product_match"]) / len(results), 3),
        "registration_ok": round(reg_ok / len(results), 3),
        "batch_ok": round(batch_ok / len(results), 3),
        "registration_checked": len(expected_reg_cases),
        "registration_exact": (
            round(sum(1 for item in expected_reg_cases if item["registration_ok"]) / len(expected_reg_cases), 3)
            if expected_reg_cases else None
        ),
        "registration_abstention": (
            round(sum(1 for item in absent_reg_cases if item["registration_abstained"]) / len(absent_reg_cases), 3)
            if absent_reg_cases else None
        ),
        "registration_false_positives": sum(1 for item in results if item["registration_false_positive"]),
        "batch_checked": len(expected_batch_cases),
        "batch_exact": (
            round(sum(1 for item in expected_batch_cases if item["batch_ok"]) / len(expected_batch_cases), 3)
            if expected_batch_cases else None
        ),
        "batch_abstention": (
            round(sum(1 for item in absent_batch_cases if item["batch_abstained"]) / len(absent_batch_cases), 3)
            if absent_batch_cases else None
        ),
        "batch_false_positives": sum(1 for item in results if item["batch_false_positive"]),
        "latency_ms_p50": round(statistics.median(latencies)) if latencies else None,
        "by_category": by_category,
        "results": results,
    }
    print("\nSUMMARY")
    print(json.dumps({key: value for key, value in report.items() if key != "results"}, indent=2))
    if args.json:
        Path(args.json).write_text(json.dumps(report, ensure_ascii=False, indent=2))
        print(f"wrote {args.json}")
    failed = report["errors"] > 0 or report["product_contains"] < args.min_product
    raise SystemExit(1 if failed else 0)


if __name__ == "__main__":
    main()
