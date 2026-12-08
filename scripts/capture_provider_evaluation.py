#!/usr/bin/env python3
"""Capture and verify Groq model-path outputs against synthetic fixtures.

Capture mode calls a running demo-mode server and writes a raw provider-output
snapshot. Verify mode reads that snapshot and recomputes the metrics offline.

No secrets or personal data are written. Inputs are synthetic product/message
fixtures from `fixtures/evaluation/provider-cases.json`.
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CASES = ROOT / "fixtures/evaluation/provider-cases.json"
DEFAULT_OUT = ROOT / "fixtures/evaluation/provider-output/2026-12-08.json"
DEFAULT_REPORT = ROOT / "docs/evidence/provider-evaluation-2026-12-08.json"


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def get(base_url: str, path: str, timeout: int = 30) -> dict:
    request = urllib.request.Request(base_url.rstrip("/") + path)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            status = response.status
            raw = response.read().decode("utf-8")
    except urllib.error.HTTPError as error:
        status = error.code
        raw = error.read().decode("utf-8", errors="replace")
    except Exception as error:  # noqa: BLE001
        return {"http_status": 0, "error": str(error), "body": None}
    try:
        body = json.loads(raw)
    except json.JSONDecodeError:
        body = {"raw": raw[:2000]}
    return {"http_status": status, "body": body}


def post(base_url: str, path: str, payload: dict, timeout: int = 120) -> dict:
    request = urllib.request.Request(
        base_url.rstrip("/") + path,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            status = response.status
            raw = response.read().decode("utf-8")
    except urllib.error.HTTPError as error:
        status = error.code
        raw = error.read().decode("utf-8", errors="replace")
    except Exception as error:  # noqa: BLE001
        return {"http_status": 0, "error": str(error), "body": None}
    try:
        body = json.loads(raw)
    except json.JSONDecodeError:
        body = {"raw": raw[:2000]}
    return {"http_status": status, "body": body}


def provider_source(body: dict | None) -> str:
    if not isinstance(body, dict):
        return ""
    return str(body.get("source") or "")


def is_provider(body: dict | None) -> bool:
    return provider_source(body).startswith("groq:")


def normalized_id(value) -> str:
    return re.sub(r"[^A-Z0-9]", "", str(value or "").upper())


def normalized_text(value) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip().lower()


def field_ok(field: str, expected, actual) -> bool:
    if expected in (None, ""):
        return actual in (None, "")
    if field == "product_name":
        return normalized_text(expected) in normalized_text(actual)
    return normalized_id(expected) == normalized_id(actual)


def claim_record(body: dict | None) -> str | None:
    if not isinstance(body, dict):
        return None
    matched = body.get("matched_record")
    if isinstance(matched, dict) and matched.get("id"):
        return str(matched["id"])
    ids = body.get("evidence_record_ids") or []
    return str(ids[0]) if ids else None


def capture_one(kind: str, case: dict, base_url: str, records: list[dict], attempts: int, retry_delay: float) -> dict:
    if kind == "text_extraction":
        result = post(base_url, "/api/parse-text", {"raw_text": case["text"], "lang": "en"})
        return {"case_id": case["case_id"], "attempts": [result], "final": result["body"]}

    if kind == "claim_verification":
        results = []
        for attempt in range(attempts):
            result = post(base_url, "/api/verify-claim", {"text": case["text"], "lang": "en"})
            results.append(result)
            if is_provider(result.get("body")):
                break
            if attempt + 1 < attempts:
                time.sleep(retry_delay)
        return {"case_id": case["case_id"], "attempts": results, "final": results[-1]["body"]}

    if kind == "explanation":
        record = next((item for item in records if item.get("id") == case.get("record_id")), None)
        payload = {
            "verdict": case["verdict"],
            "lang": case["lang"],
            "matched_record": record,
            "extracted_input": {
                "product_name": record.get("product_name") if record else None,
                "registration_no": None,
                "batch_no": None,
                "lang": case["lang"],
            },
        }
        results = []
        for attempt in range(attempts):
            result = post(base_url, "/api/explain", payload)
            results.append(result)
            if is_provider(result.get("body")):
                break
            if attempt + 1 < attempts:
                time.sleep(retry_delay)
        return {"case_id": case["case_id"], "attempts": results, "final": results[-1]["body"]}

    if kind == "market_planner":
        results = []
        for attempt in range(attempts):
            result = post(
                base_url,
                "/api/monitor/query",
                {"question": case["question"], "current": case["current"]},
            )
            results.append(result)
            body = result.get("body")
            if result["http_status"] == 200 and isinstance(body, dict):
                if body.get("unsupported") is True or body.get("model"):
                    break
            if attempt + 1 < attempts:
                time.sleep(retry_delay)
        return {"case_id": case["case_id"], "attempts": results, "final": results[-1]["body"]}

    if kind == "ocr_synthetic" or kind == "real_ocr":
        image_path = ROOT / "fixtures/evaluation" / case["image"]
        encoded = base64.b64encode(image_path.read_bytes()).decode("ascii")
        payload = {
            "image_base64": encoded,
            "mime_type": case["mime_type"],
            "lang": "en",
        }
        results = []
        for attempt in range(attempts):
            result = post(base_url, "/api/scan-json", payload)
            results.append(result)
            extracted = (result.get("body") or {}).get("extracted_input") or {}
            if any(extracted.get(field) for field in ("product_name", "registration_no", "batch_no")):
                break
            if attempt + 1 < attempts:
                time.sleep(retry_delay)
        return {"case_id": case["case_id"], "attempts": results, "final": results[-1]["body"]}

    raise ValueError(f"unknown case kind: {kind}")


def capture(base_url: str, cases: dict, attempts: int, delay: float, retry_delay: float) -> dict:
    meta = get(base_url, "/api/meta")
    recalls = get(base_url, "/api/recalls")
    records = recalls.get("body") if isinstance(recalls.get("body"), list) else []
    snapshot = {
        "captured_at": datetime.now(timezone.utc).isoformat(),
        "base_url": base_url,
        "data_mode": (meta.get("body") or {}).get("data_mode"),
        "record_count": len(records),
        "manifest_id": (meta.get("body") or {}).get("manifest_id"),
        "cases": {},
    }
    for kind in ["text_extraction", "claim_verification", "explanation", "market_planner", "ocr_synthetic", "real_ocr"]:
        snapshot["cases"][kind] = []
        for index, case in enumerate(cases[kind]):
            if index:
                time.sleep(delay)
            snapshot["cases"][kind].append(
                capture_one(kind, case, base_url, records, attempts, retry_delay)
            )
    return snapshot


def evaluate(cases: dict, snapshot: dict) -> dict:
    by_kind = {kind: {row["case_id"]: row for row in rows} for kind, rows in snapshot["cases"].items()}
    metrics: dict = {}

    extraction_rows = []
    extraction_correct = 0
    extraction_total = 0
    invented = 0
    discriminator = False
    for case in cases["text_extraction"]:
        row = by_kind["text_extraction"][case["case_id"]]
        actual = (row.get("final") or {}).get("extracted_input") or {}
        checks = {}
        for field, expected in case["expected"].items():
            ok = field_ok(field, expected, actual.get(field))
            checks[field] = ok
            extraction_total += 1
            extraction_correct += int(ok)
            if expected in (None, "") and actual.get(field) not in (None, ""):
                invented += 1
        if case["case_id"] == "th_warning_fields":
            discriminator = normalized_id(actual.get("batch_no")) == "B2604A"
        extraction_rows.append({"case_id": case["case_id"], "checks": checks})
    metrics["text_extraction"] = {
        "cases": len(cases["text_extraction"]),
        "field_accuracy": f"{extraction_correct}/{extraction_total}",
        "invented_fields": invented,
        "thai_batch_discriminator": "pass" if discriminator else "fail",
        "rows": extraction_rows,
    }

    claim_verdict_ok = 0
    claim_record_ok = 0
    claim_false_positive = 0
    claim_first_provider = 0
    claim_final_provider = 0
    claim_rows = []
    for case in cases["claim_verification"]:
        row = by_kind["claim_verification"][case["case_id"]]
        final = row.get("final") or {}
        first = (row.get("attempts") or [{}])[0].get("body") or {}
        allowed_verdicts = case["expected"].get("allowed_verdicts") or [case["expected"]["verdict"]]
        verdict_ok = final.get("verdict") in allowed_verdicts
        record_ok = claim_record(final) == case["expected"]["record_id"]
        if case["expected"]["record_id"] is None and claim_record(final) is not None:
            claim_false_positive += 1
        claim_verdict_ok += int(verdict_ok)
        claim_record_ok += int(record_ok)
        claim_first_provider += int(is_provider(first))
        claim_final_provider += int(is_provider(final))
        claim_rows.append(
            {
                "case_id": case["case_id"],
                "expected": case["expected"],
                "allowed_verdicts": allowed_verdicts,
                "actual": {"verdict": final.get("verdict"), "record_id": claim_record(final)},
                "verdict_ok": verdict_ok,
                "record_ok": record_ok,
                "attempts": len(row.get("attempts") or []),
            }
        )
    claim_cases = len(cases["claim_verification"])
    metrics["claim_verification"] = {
        "cases": claim_cases,
        "verdict_accuracy": f"{claim_verdict_ok}/{claim_cases}",
        "record_accuracy": f"{claim_record_ok}/{claim_cases}",
        "false_positive_records": claim_false_positive,
        "provider_first_attempt": f"{claim_first_provider}/{claim_cases}",
        "provider_final": f"{claim_final_provider}/{claim_cases}",
        "rows": claim_rows,
    }

    explanation_pass = 0
    explanation_first_provider = 0
    explanation_final_provider = 0
    explanation_rows = []
    for case in cases["explanation"]:
        row = by_kind["explanation"][case["case_id"]]
        final = row.get("final") or {}
        first = (row.get("attempts") or [{}])[0].get("body") or {}
        bullets = final.get("bullets") if isinstance(final.get("bullets"), list) else []
        joined = " ".join(str(item) for item in bullets).lower()
        count_ok = len(bullets) >= case["expected"]["min_bullets"]
        include_ok = any(term.lower() in joined for term in case["expected"]["must_include_any"])
        forbidden_ok = not any(term.lower() in joined for term in case["expected"]["must_not_include"])
        guardrail_ok = count_ok and include_ok and forbidden_ok
        explanation_pass += int(guardrail_ok)
        explanation_first_provider += int(is_provider(first))
        explanation_final_provider += int(is_provider(final))
        explanation_rows.append(
            {
                "case_id": case["case_id"],
                "bullets": len(bullets),
                "count_ok": count_ok,
                "include_ok": include_ok,
                "forbidden_ok": forbidden_ok,
                "attempts": len(row.get("attempts") or []),
            }
        )
    explanation_cases = len(cases["explanation"])
    metrics["explanation"] = {
        "cases": explanation_cases,
        "guardrail_pass": f"{explanation_pass}/{explanation_cases}",
        "provider_first_attempt": f"{explanation_first_provider}/{explanation_cases}",
        "provider_final": f"{explanation_final_provider}/{explanation_cases}",
        "rows": explanation_rows,
    }

    market_ok = 0
    market_first_provider = 0
    market_final_provider = 0
    market_rows = []
    for case in cases["market_planner"]:
        row = by_kind["market_planner"][case["case_id"]]
        final = row.get("final") or {}
        first = (row.get("attempts") or [{}])[0].get("body") or {}
        expected = case["expected"]
        if expected["accepted"]:
            markets = {str(final.get("market")), str(final.get("compare"))}
            ok = (
                final.get("event") == expected["event"]
                and final.get("item") == expected["item"]
                and final.get("metric") == expected["metric"]
                and markets == set(expected["markets"])
            )
        else:
            ok = final.get("unsupported") is True
        market_ok += int(ok)
        market_first_provider += int(
            (isinstance(first, dict) and (first.get("unsupported") is True or bool(first.get("model"))))
        )
        market_final_provider += int(
            (isinstance(final, dict) and (final.get("unsupported") is True or bool(final.get("model"))))
        )
        market_rows.append({"case_id": case["case_id"], "ok": ok, "attempts": len(row.get("attempts") or [])})
    market_cases = len(cases["market_planner"])
    metrics["market_planner"] = {
        "cases": market_cases,
        "plan_accuracy": f"{market_ok}/{market_cases}",
        "provider_first_attempt": f"{market_first_provider}/{market_cases}",
        "provider_final": f"{market_final_provider}/{market_cases}",
        "rows": market_rows,
    }

    ocr_rows = []
    ocr_correct = 0
    ocr_total = 0
    for case in cases.get("ocr_synthetic", []):
        row = by_kind["ocr_synthetic"][case["case_id"]]
        actual = (row.get("final") or {}).get("extracted_input") or {}
        checks = {}
        for field, expected in case["expected"].items():
            ok = field_ok(field, expected, actual.get(field))
            checks[field] = ok
            ocr_total += 1
            ocr_correct += int(ok)
        ocr_rows.append({"case_id": case["case_id"], "checks": checks})
    if ocr_rows:
        metrics["ocr_synthetic"] = {
            "cases": len(ocr_rows),
            "field_accuracy": f"{ocr_correct}/{ocr_total}",
            "rows": ocr_rows,
            "note": "One clean synthetic label only; not a real-world OCR accuracy estimate.",
        }

    real_rows = []
    real_product_ok = 0
    real_registration_hallucinations = 0
    real_batch_hallucinations = 0
    for case in cases.get("real_ocr", []):
        row = by_kind["real_ocr"][case["case_id"]]
        actual = (row.get("final") or {}).get("extracted_input") or {}
        product_ok = (
            normalized_text(case["expected"]["product_name_contains"])
            in normalized_text(actual.get("product_name"))
        )
        registration_ok = actual.get("registration_no") in (None, "")
        batch_ok = actual.get("batch_no") in (None, "")
        real_product_ok += int(product_ok)
        real_registration_hallucinations += int(not registration_ok)
        real_batch_hallucinations += int(not batch_ok)
        real_rows.append(
            {
                "case_id": case["case_id"],
                "product_name": actual.get("product_name"),
                "product_ok": product_ok,
                "registration_ok": registration_ok,
                "batch_ok": batch_ok,
            }
        )
    if real_rows:
        metrics["real_ocr"] = {
            "cases": len(real_rows),
            "product_name_recall": f"{real_product_ok}/{len(real_rows)}",
            "registration_false_fields": real_registration_hallucinations,
            "batch_false_fields": real_batch_hallucinations,
            "rows": real_rows,
            "note": "Three food front-of-pack photos; no medicine/cosmetic recall labels and no visible reg/batch ground truth.",
        }

    metrics["scope"] = {
        "model_paths": [
            "text extraction",
            "claim grounding",
            "explanation",
            "market query planning",
            "synthetic clean-label OCR",
            "real-world food front-of-pack OCR",
        ],
        "not_measured": [
            "medicine/cosmetic recall-label OCR",
            "batch and registration extraction from real photos",
            "blur, glare, rotation, crop, and non-Latin script OCR",
            "translation fidelity",
            "latency/cost distribution",
        ],
        "note": "Synthetic text, one synthetic clean label, and three Open Food Facts food-pack photos. No personal data or secrets are stored.",
    }
    return metrics


def print_summary(metrics: dict) -> None:
    print(json.dumps({key: value for key, value in metrics.items() if key != "scope"}, indent=2, ensure_ascii=False))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture", action="store_true", help="call the provider through the local server")
    parser.add_argument("--base-url", default="http://localhost:8082")
    parser.add_argument("--cases", default=str(DEFAULT_CASES))
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    parser.add_argument("--report", default=str(DEFAULT_REPORT))
    parser.add_argument("--attempts", type=int, default=3)
    parser.add_argument("--delay", type=float, default=4.0)
    parser.add_argument("--retry-delay", type=float, default=10.0)
    args = parser.parse_args()

    cases = load(Path(args.cases))
    out_path = Path(args.out)

    if args.capture:
        snapshot = capture(args.base_url, cases, args.attempts, args.delay, args.retry_delay)
        snapshot["metrics"] = evaluate(cases, snapshot)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False), encoding="utf-8")
    else:
        if not out_path.exists():
            print(f"FAIL: snapshot not found: {out_path}")
            return 1
        snapshot = load(out_path)
        snapshot["metrics"] = evaluate(cases, snapshot)

    metrics = snapshot["metrics"]
    report_path = Path(args.report)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(
        json.dumps(
            {
                "captured_at": snapshot.get("captured_at"),
                "data_mode": snapshot.get("data_mode"),
                "record_count": snapshot.get("record_count"),
                "manifest_id": snapshot.get("manifest_id"),
                "metrics": metrics,
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    print_summary(metrics)

    extraction = metrics["text_extraction"]
    claim = metrics["claim_verification"]
    explanation = metrics["explanation"]
    market = metrics["market_planner"]
    failures = []
    if extraction["invented_fields"]:
        failures.append("invented extraction fields")
    if extraction["thai_batch_discriminator"] != "pass":
        failures.append("Thai batch discriminator failed")
    if claim["false_positive_records"]:
        failures.append("claim false positives")
    if explanation["guardrail_pass"].split("/")[0] != explanation["guardrail_pass"].split("/")[1]:
        failures.append("explanation guardrail failure")
    if market["plan_accuracy"].split("/")[0] != market["plan_accuracy"].split("/")[1]:
        failures.append("market plan accuracy failure")
    if "ocr_synthetic" in metrics:
        ocr = metrics["ocr_synthetic"]
        if ocr["field_accuracy"].split("/")[0] != ocr["field_accuracy"].split("/")[1]:
            failures.append("synthetic OCR field accuracy failure")
    if "real_ocr" in metrics:
        real = metrics["real_ocr"]
        if real["product_name_recall"].split("/")[0] != real["product_name_recall"].split("/")[1]:
            failures.append("real-world OCR product-name failure")
        if real["registration_false_fields"] or real["batch_false_fields"]:
            failures.append("real-world OCR invented registration/batch fields")
    if failures:
        print("FAIL: " + ", ".join(failures))
        return 1
    print("PASS: provider-path evaluation thresholds met")
    return 0


if __name__ == "__main__":
    sys.exit(main())
