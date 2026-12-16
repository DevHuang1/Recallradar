#!/usr/bin/env python3
"""Run OCR field extraction on perturbed versions of the real label set.

Generates deterministic image degradations (rotation, crop, blur, low light,
glare, JPEG compression, small screenshots) and evaluates each condition
against `/api/label-fields`. Writes per-condition and overall metrics.

Usage:
    python3 scripts/stress_ocr.py \
      --base-url http://127.0.0.1:8080 \
      --labels fixtures/ocr/labels.real.json \
      --images fixtures/ocr/real \
      --conditions rotate15,crop15,blur,dark,glare,jpeg30,small480 \
      --json fixtures/ocr/stress-ocr.report.json

    # Generate transformed images only, without calling the server:
    python3 scripts/stress_ocr.py --dry-run --limit 2 --conditions rotate15,blur
"""

from __future__ import annotations

import argparse
import io
import json
import re
import statistics
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

from evaluate_ocr import norm, post_image

CONDITIONS = {
    "rotate15": "rotate 15 degrees",
    "rotate30": "rotate 30 degrees",
    "crop15": "crop 12% from each edge",
    "blur": "gaussian blur radius 2.2",
    "dark": "55% brightness",
    "glare": "bright oval glare overlay",
    "jpeg30": "JPEG quality 30",
    "small480": "downscale longest side to 480 px",
    "occlude": "black rectangle over bottom-right 25% x 18%",
}


def perturb(image: Image.Image, condition: str) -> Image.Image:
    image = image.convert("RGB")
    w, h = image.size
    if condition == "rotate15":
        return image.rotate(15, expand=True, fillcolor=(245, 245, 245))
    if condition == "rotate30":
        return image.rotate(30, expand=True, fillcolor=(245, 245, 245))
    if condition == "crop15":
        dx, dy = int(w * 0.12), int(h * 0.12)
        return image.crop((dx, dy, max(dx + 1, w - dx), max(dy + 1, h - dy)))
    if condition == "blur":
        return image.filter(ImageFilter.GaussianBlur(2.2))
    if condition == "dark":
        return ImageEnhance.Brightness(image).enhance(0.55)
    if condition == "glare":
        overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(overlay)
        draw.ellipse(
            (int(w * 0.45), -int(h * 0.15), int(w * 1.15), int(h * 0.55)),
            fill=(255, 255, 255, 195),
        )
        overlay = overlay.filter(ImageFilter.GaussianBlur(max(12, min(w, h) // 14)))
        return Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB")
    if condition == "jpeg30":
        buffer = io.BytesIO()
        image.save(buffer, "JPEG", quality=30)
        return Image.open(io.BytesIO(buffer.getvalue())).convert("RGB")
    if condition == "small480":
        scaled = image.copy()
        scaled.thumbnail((480, 480))
        return scaled
    if condition == "occlude":
        result = image.copy()
        draw = ImageDraw.Draw(result)
        draw.rectangle(
            (int(w * 0.75), int(h * 0.82), w, h),
            fill=(0, 0, 0),
        )
        return result
    raise ValueError(f"unknown condition: {condition}")


def score_case(case: dict, status: int, body: dict, elapsed: float) -> dict:
    expected_product = norm(case.get("product_name"))
    actual_product = norm(body.get("product_name"))
    expected_words = re.findall(r"[a-z0-9]+", (case.get("product_name") or "").lower())
    product_contains = bool(expected_product) and bool(actual_product) and (
        expected_product in actual_product or actual_product in expected_product
    )
    product_words = bool(expected_words) and all(word in actual_product for word in expected_words)
    expected_reg = norm(case.get("registration_no"))
    actual_reg = norm(body.get("registration_no"))
    expected_batch = norm(case.get("batch_no"))
    actual_batch = norm(body.get("batch_no"))
    return {
        "image": case["image"],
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
        "product_exact": bool(expected_product) and actual_product == expected_product,
        "product_contains": product_contains,
        "product_words": product_words,
        "product_match": product_contains or product_words,
        "registration_ok": not expected_reg or actual_reg == expected_reg,
        "batch_ok": not expected_batch or actual_batch == expected_batch,
        "registration_abstained": not expected_reg and not actual_reg,
        "batch_abstained": not expected_batch and not actual_batch,
        "registration_false_positive": not expected_reg and bool(actual_reg),
        "batch_false_positive": not expected_batch and bool(actual_batch),
        "error": body.get("error", ""),
    }


def summarize(rows: list[dict]) -> dict:
    if not rows:
        return {"total": 0}
    ok = [row for row in rows if row["status"] == 200]
    expected_reg = [row for row in rows if norm(row["expected"]["registration_no"])]
    expected_batch = [row for row in rows if norm(row["expected"]["batch_no"])]
    absent_reg = [row for row in rows if not norm(row["expected"]["registration_no"])]
    absent_batch = [row for row in rows if not norm(row["expected"]["batch_no"])]
    latencies = [row["latency_ms"] for row in rows]

    def ratio(count: int, total: int) -> float | None:
        return round(count / total, 3) if total else None

    return {
        "total": len(rows),
        "http_ok": len(ok),
        "errors": len(rows) - len(ok),
        "product_exact": ratio(sum(1 for row in rows if row["product_exact"]), len(rows)),
        "product_contains": ratio(sum(1 for row in rows if row["product_contains"]), len(rows)),
        "product_match": ratio(sum(1 for row in rows if row["product_match"]), len(rows)),
        "registration_checked": len(expected_reg),
        "registration_exact": ratio(sum(1 for row in expected_reg if row["registration_ok"]), len(expected_reg)),
        "registration_abstention": ratio(
            sum(1 for row in absent_reg if row["registration_abstained"]), len(absent_reg)
        ),
        "registration_false_positives": sum(1 for row in rows if row["registration_false_positive"]),
        "batch_checked": len(expected_batch),
        "batch_exact": ratio(sum(1 for row in expected_batch if row["batch_ok"]), len(expected_batch)),
        "batch_abstention": ratio(sum(1 for row in absent_batch if row["batch_abstained"]), len(absent_batch)),
        "batch_false_positives": sum(1 for row in rows if row["batch_false_positive"]),
        "latency_ms_p50": round(statistics.median(latencies)) if latencies else None,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    parser.add_argument("--labels", required=True)
    parser.add_argument("--images", required=True)
    parser.add_argument(
        "--conditions",
        default="rotate15,crop15,blur,dark,glare,jpeg30,small480",
        help="comma-separated condition names: " + ", ".join(CONDITIONS),
    )
    parser.add_argument("--limit", type=int, default=0, help="only use the first N base images")
    parser.add_argument("--timeout", type=float, default=45)
    parser.add_argument("--json", help="write full JSON report")
    parser.add_argument("--min-product", type=float, default=0.5)
    parser.add_argument("--dry-run", action="store_true", help="generate variants without API calls")
    parser.add_argument("--work-dir", help="keep generated images in this directory")
    args = parser.parse_args()

    condition_names = [name.strip() for name in args.conditions.split(",") if name.strip()]
    unknown = [name for name in condition_names if name not in CONDITIONS]
    if unknown:
        parser.error(f"unknown conditions: {', '.join(unknown)}")

    labels = json.loads(Path(args.labels).read_text())
    if args.limit > 0:
        labels = labels[: args.limit]
    source_root = Path(args.images)

    summary_rows: dict[str, list[dict]] = {name: [] for name in condition_names}
    all_rows: list[dict] = []
    generated: list[dict] = []

    tmp = None
    if args.work_dir:
        work_dir = Path(args.work_dir)
        work_dir.mkdir(parents=True, exist_ok=True)
    elif args.dry_run or args.limit:
        work_dir = Path(tempfile.mkdtemp(prefix="ocr-stress-"))
    else:
        tmp = tempfile.TemporaryDirectory(prefix="ocr-stress-")
        work_dir = Path(tmp.name)
    print(f"work_dir={work_dir}")

    try:
        for case in labels:
            base_path = source_root / case["image"]
            if not base_path.exists():
                print(f"SKIP missing base image {base_path}")
                continue
            with Image.open(base_path) as original:
                base = original.convert("RGB")
            for condition in condition_names:
                variant = perturb(base, condition)
                out_name = f"{Path(case['image']).stem}--{condition}.jpg"
                out_path = work_dir / out_name
                variant.save(out_path, "JPEG", quality=85, optimize=True)
                generated.append({"file": out_name, "condition": condition, "source": case["image"]})
                if args.dry_run:
                    print(f"DRY {condition:9} {out_name}")
                    continue
                status, body, elapsed = post_image(args.base_url, out_path, args.timeout)
                row = score_case({**case, "image": out_name}, status, body, elapsed)
                row["condition"] = condition
                row["source_image"] = case["image"]
                summary_rows[condition].append(row)
                all_rows.append(row)
                mark = "PASS" if status == 200 and row["product_match"] else "FAIL"
                print(
                    f"{mark} {condition:9} {case['image']:38} "
                    f"{row['status']} {row['latency_ms']:5}ms "
                    f"product={body.get('product_name', '')!r} error={body.get('error', '')!r}"
                )
    finally:
        if tmp is not None:
            tmp.cleanup()

    if args.dry_run:
        print(f"generated {len(generated)} variants; no API calls made")
        return

    by_condition = {name: summarize(summary_rows[name]) for name in condition_names}
    overall = summarize(all_rows)
    report = {
        "source_labels": args.labels,
        "source_images": args.images,
        "conditions": {name: CONDITIONS[name] for name in condition_names},
        "generated": len(generated),
        "overall": overall,
        "by_condition": by_condition,
        "results": all_rows,
    }
    print("\nBY CONDITION")
    print(json.dumps(by_condition, indent=2))
    print("\nOVERALL")
    print(json.dumps(overall, indent=2))
    if args.json:
        Path(args.json).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
        print(f"wrote {args.json}")
    failed = overall.get("errors", 0) > 0 or (overall.get("product_match") or 0) < args.min_product
    raise SystemExit(1 if failed else 0)


if __name__ == "__main__":
    main()
