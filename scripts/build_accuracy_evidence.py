#!/usr/bin/env python3
"""Build the per-language, per-field accuracy evidence pack.

Reads the captured provider-output snapshot, the evaluation fixtures, and the
deterministic Rust evaluation report, then writes a machine-readable JSON pack
plus Markdown summaries for reviewers. Offline; no network or API keys.

Usage:
  python3 scripts/build_accuracy_evidence.py
  python3 scripts/build_accuracy_evidence.py --check   # fail on drift
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SNAPSHOT = ROOT / "fixtures/evaluation/provider-output/2026-12-08.json"
DEFAULT_CASES = ROOT / "fixtures/evaluation/provider-cases.json"
DEFAULT_DETERMINISTIC = ROOT / "docs/evidence/deterministic-evaluation-2026-12-18.json"
DEFAULT_RETRIEVAL = ROOT / "docs/evidence/retrieval-evaluation-2026-12-18.json"
DEFAULT_OUT_JSON = ROOT / "docs/evidence/accuracy-evidence-2026-12-18.json"
DEFAULT_OUT_MD = ROOT / "docs/evidence/accuracy-evidence-2026-12-18.md"
DEFAULT_OUT_SUBMISSION = ROOT / "submission/ACCURACY_EVIDENCE.md"

LANG_PREFIX = {"en": "en", "ms": "ms", "th": "th", "fil": "fil"}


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


def provider_source(body: dict | None) -> str:
    if not isinstance(body, dict):
        return ""
    return str(body.get("source") or "")


def rate(ok: int, total: int) -> str:
    return f"{ok}/{total}" if total else "n/a"


def pct(ok: int, total: int) -> str:
    return f"{round(100 * ok / total, 1)}%" if total else "n/a"


def rows_by_id(snapshot: dict, kind: str) -> dict:
    return {row["case_id"]: row for row in snapshot.get("cases", {}).get(kind, [])}


def build_pack(snapshot: dict, cases: dict, deterministic: dict, retrieval: dict | None = None) -> dict:
    pack: dict = {
        "pack": "accuracy-evidence",
        "generated_by": "scripts/build_accuracy_evidence.py",
        "source_snapshot": "fixtures/evaluation/provider-output/2026-12-08.json",
        "snapshot": {
            "captured_at": snapshot.get("captured_at"),
            "data_mode": snapshot.get("data_mode"),
            "record_count": snapshot.get("record_count"),
            "manifest_id": snapshot.get("manifest_id"),
        },
        "deterministic_report": "docs/evidence/deterministic-evaluation-2026-12-18.json",
        "scope": {
            "text_inputs": "synthetic, non-personal fixtures",
            "ocr_synthetic": "one clean generated label image",
            "ocr_real": "three Open Food Facts front-of-pack food photos (CC BY-SA 3.0); no medicine/cosmetic recall labels",
            "not_measured": [
                "real-world medicine or cosmetic recall-label OCR",
                "visible registration/batch extraction from real photos",
                "blur, glare, rotation, crop, and non-Latin script OCR accuracy",
                "translation fidelity",
                "latency and cost distributions",
                "field or population impact",
            ],
            "note": "Synthetic and small fixture evidence only; it is not a claim of regulatory or population accuracy.",
        },
    }

    # --- Text extraction: per language, per field ---
    extraction_rows = rows_by_id(snapshot, "text_extraction")
    languages: dict[str, dict] = {}
    total_fields = 0
    total_correct = 0
    invented = 0
    for case in cases.get("text_extraction", []):
        case_id = case["case_id"]
        row = extraction_rows.get(case_id, {})
        actual = (row.get("final") or {}).get("extracted_input") or {}
        prefix = case_id.split("_")[0]
        lang = LANG_PREFIX.get(prefix, "unrelated")
        bucket = languages.setdefault(
            lang,
            {"cases": 0, "fields_correct": 0, "fields_total": 0, "fields": {}},
        )
        bucket["cases"] += 1
        for field, expected in case["expected"].items():
            ok = field_ok(field, expected, actual.get(field))
            total_fields += 1
            total_correct += int(ok)
            bucket["fields_total"] += 1
            bucket["fields_correct"] += int(ok)
            field_bucket = bucket["fields"].setdefault(field, {"correct": 0, "total": 0})
            field_bucket["total"] += 1
            field_bucket["correct"] += int(ok)
            if expected in (None, "") and actual.get(field) not in (None, ""):
                invented += 1
    for bucket in languages.values():
        bucket["accuracy"] = round(bucket["fields_correct"] / bucket["fields_total"], 4) if bucket["fields_total"] else None
    pack["text_extraction"] = {
        "cases": len(cases.get("text_extraction", [])),
        "fields_correct": total_correct,
        "fields_total": total_fields,
        "accuracy": round(total_correct / total_fields, 4) if total_fields else None,
        "invented_fields": invented,
        "by_language": {key: languages[key] for key in ["en", "ms", "th", "fil", "unrelated"] if key in languages},
    }

    # --- OCR: synthetic clean label + real food-pack photos ---
    ocr = {"synthetic": None, "real": None}
    synthetic_cases = cases.get("ocr_synthetic", [])
    if synthetic_cases:
        case = synthetic_cases[0]
        row = rows_by_id(snapshot, "ocr_synthetic").get(case["case_id"], {})
        actual = (row.get("final") or {}).get("extracted_input") or {}
        by_field = {}
        correct = 0
        for field, expected in case["expected"].items():
            ok = field_ok(field, expected, actual.get(field))
            correct += int(ok)
            by_field[field] = {"expected": expected, "actual": actual.get(field), "correct": ok}
        ocr["synthetic"] = {
            "case_id": case["case_id"],
            "fields_correct": correct,
            "fields_total": len(case["expected"]),
            "by_field": by_field,
            "note": case.get("note", ""),
        }

    real_rows = rows_by_id(snapshot, "real_ocr")
    real_cases = cases.get("real_ocr", [])
    if real_cases:
        images = []
        product_ok = 0
        reg_abstained = 0
        batch_abstained = 0
        for case in real_cases:
            row = real_rows.get(case["case_id"], {})
            actual = (row.get("final") or {}).get("extracted_input") or {}
            expected = case["expected"]
            p_ok = normalized_text(expected.get("product_name_contains", "")) in normalized_text(actual.get("product_name"))
            r_ok = actual.get("registration_no") in (None, "")
            b_ok = actual.get("batch_no") in (None, "")
            product_ok += int(p_ok)
            reg_abstained += int(r_ok)
            batch_abstained += int(b_ok)
            images.append(
                {
                    "case_id": case["case_id"],
                    "image": case.get("image"),
                    "product_name": actual.get("product_name"),
                    "product_name_ok": p_ok,
                    "registration_abstained": r_ok,
                    "batch_abstained": b_ok,
                    "note": case.get("note", ""),
                }
            )
        ocr["real"] = {
            "cases": len(real_cases),
            "product_name_recall": rate(product_ok, len(real_cases)),
            "registration_abstained": rate(reg_abstained, len(real_cases)),
            "batch_abstained": rate(batch_abstained, len(real_cases)),
            "images": images,
        }
    pack["ocr"] = ocr

    # --- Claim verification ---
    claim_rows = rows_by_id(snapshot, "claim_verification")
    verdict_ok = record_ok = false_positive = provider_final = 0
    claim_cases = cases.get("claim_verification", [])
    for case in claim_cases:
        final = claim_rows.get(case["case_id"], {}).get("final") or {}
        expected = case["expected"]
        allowed = expected.get("allowed_verdicts") or [expected["verdict"]]
        verdict_ok += int(final.get("verdict") in allowed)
        record_ok += int(claim_record(final) == expected.get("record_id"))
        if expected.get("record_id") is None and claim_record(final) is not None:
            false_positive += 1
        provider_final += int(provider_source(final).startswith("groq:"))
    total = len(claim_cases)
    pack["claim_verification"] = {
        "cases": total,
        "verdict_accuracy": rate(verdict_ok, total),
        "record_accuracy": rate(record_ok, total),
        "false_positive_records": false_positive,
        "provider_final": rate(provider_final, total),
    }

    # --- Explanation guardrails ---
    exp_rows = rows_by_id(snapshot, "explanation")
    exp_pass = exp_provider = 0
    exp_cases = cases.get("explanation", [])
    for case in exp_cases:
        final = exp_rows.get(case["case_id"], {}).get("final") or {}
        bullets = final.get("bullets") if isinstance(final.get("bullets"), list) else []
        joined = " ".join(str(item) for item in bullets).lower()
        expected = case["expected"]
        ok = (
            len(bullets) >= expected.get("min_bullets", 1)
            and any(term.lower() in joined for term in expected.get("must_include_any", []))
            and not any(term.lower() in joined for term in expected.get("must_not_include", []))
        )
        exp_pass += int(ok)
        exp_provider += int(provider_source(final).startswith("groq:"))
    total = len(exp_cases)
    pack["explanation"] = {
        "cases": total,
        "guardrail_pass": rate(exp_pass, total),
        "provider_final": rate(exp_provider, total),
    }

    # --- Market planner ---
    market_rows = rows_by_id(snapshot, "market_planner")
    market_ok = market_provider = 0
    market_cases = cases.get("market_planner", [])
    for case in market_cases:
        final = market_rows.get(case["case_id"], {}).get("final") or {}
        expected = case["expected"]
        if expected.get("accepted"):
            markets = {str(final.get("market")), str(final.get("compare"))}
            ok = (
                final.get("event") == expected.get("event")
                and final.get("item") == expected.get("item")
                and final.get("metric") == expected.get("metric")
                and markets == set(expected.get("markets", []))
            )
        else:
            ok = final.get("unsupported") is True
        market_ok += int(ok)
        market_provider += int(bool(final.get("model")))
    total = len(market_cases)
    pack["market_planner"] = {
        "cases": total,
        "plan_accuracy": rate(market_ok, total),
        "provider_final": rate(market_provider, total),
    }

    # --- Deterministic Rust evaluation (matcher + deterministic paths) ---
    matching = deterministic.get("matching", {})
    pack["matcher"] = {
        "suite": deterministic.get("suite"),
        "fixtures": deterministic.get("fixtures"),
        "matching": {
            "cases": matching.get("cases"),
            "verdict_accuracy": matching.get("verdict_accuracy"),
            "record_accuracy": matching.get("record_accuracy"),
            "false_red_on_negative": matching.get("false_red_on_negative"),
            "misses": matching.get("misses", []),
        },
        "deterministic_extraction": deterministic.get("extraction", {}),
        "deterministic_claim_grounding": deterministic.get("claim_grounding", {}),
        "deterministic_explanation_guardrails": deterministic.get("explanation_guardrails", {}),
        "deterministic_market_plan_guardrails": deterministic.get("market_plan_guardrails", {}),
    }

    if retrieval:
        pack["retrieval"] = {
            "fixture": retrieval.get("fixture"),
            "records": retrieval.get("records"),
            "cases": retrieval.get("cases"),
            "baseline_before_upgrade": retrieval.get("baseline_before_upgrade"),
            "current": retrieval.get("current"),
            "command": retrieval.get("command"),
            "note": retrieval.get("note"),
        }

    pack["provider_model"] = next(
        (
            provider_source((rows_by_id(snapshot, "explanation").get(case_id, {}).get("final") or {}))
            for case_id in rows_by_id(snapshot, "explanation")
        ),
        "",
    )
    return pack


def render_markdown(pack: dict, *, submission: bool = False) -> str:
    snapshot = pack["snapshot"]
    ext = pack["text_extraction"]
    ocr = pack["ocr"]
    claim = pack["claim_verification"]
    exp = pack["explanation"]
    market = pack["market_planner"]
    matcher = pack["matcher"]
    lines: list[str] = []
    if not submission:
        lines.append("# Accuracy Evidence Pack — RecallRadar (ASEAN Public Tools)")
        lines.append("")
        lines.append(
            "Generated by `scripts/build_accuracy_evidence.py` from the captured provider "
            "snapshot, the evaluation fixtures, and the deterministic Rust report. Offline and "
            "reproducible; it measures fixture paths only, not population impact."
        )
        lines.append("")
    else:
        lines.append("# Accuracy evidence — RecallRadar")
        lines.append("")
        lines.append(
            "Reviewer summary generated from `docs/evidence/accuracy-evidence-2026-12-18.json` "
            "(`scripts/build_accuracy_evidence.py`). Full notes and limitations are in "
            "`docs/evidence/accuracy-evidence-2026-12-18.md`."
        )
        lines.append("")

    lines.append("## Provenance")
    lines.append("")
    lines.append("| Field | Value |")
    lines.append("|---|---|")
    lines.append(f"| Provider snapshot | `{pack['source_snapshot']}` |")
    lines.append(f"| Captured at | {snapshot.get('captured_at')} |")
    lines.append(f"| Data mode | {snapshot.get('data_mode')} |")
    lines.append(f"| Registry records | {snapshot.get('record_count')} |")
    lines.append(f"| Manifest id | {snapshot.get('manifest_id') or 'none recorded (demo registry)'} |")
    lines.append(f"| Model path | `{pack.get('provider_model') or 'n/a'}` |")
    lines.append(f"| Deterministic report | `{pack['deterministic_report']}` |")
    lines.append("")

    lines.append("## Headline metrics")
    lines.append("")
    lines.append("| Path | Metric | Result |")
    lines.append("|---|---|---|")
    lines.append(f"| Text extraction (all languages) | fields | **{rate(ext['fields_correct'], ext['fields_total'])}** ({pct(ext['fields_correct'], ext['fields_total'])}) |")
    lines.append(f"| Text extraction | invented fields | {ext['invented_fields']} |")
    lines.append(f"| OCR — synthetic clean label | fields | **{rate(ocr['synthetic']['fields_correct'], ocr['synthetic']['fields_total'])}** |")
    lines.append(f"| OCR — real food packs | product name recall | **{ocr['real']['product_name_recall']}** |")
    lines.append(f"| OCR — real food packs | registration abstained | {ocr['real']['registration_abstained']} |")
    lines.append(f"| OCR — real food packs | batch abstained | {ocr['real']['batch_abstained']} |")
    lines.append(f"| Claim grounding | verdicts | **{claim['verdict_accuracy']}** |")
    lines.append(f"| Claim grounding | records | **{claim['record_accuracy']}** |")
    lines.append(f"| Claim grounding | false-positive records | {claim['false_positive_records']} |")
    lines.append(f"| Explanation guardrails | pass | **{exp['guardrail_pass']}** |")
    lines.append(f"| Market query plan | plan accuracy | **{market['plan_accuracy']}** |")
    lines.append(f"| Deterministic matcher | verdict / record | **{matcher['matching']['verdict_accuracy']} / {matcher['matching']['record_accuracy']}** |")
    lines.append(f"| Deterministic matcher | false RED on negatives | {matcher['matching']['false_red_on_negative']} |")
    lines.append(f"| Deterministic extraction | product / registration / batch recall | {matcher['deterministic_extraction'].get('product_recall')} / {matcher['deterministic_extraction'].get('registration_recall')} / {matcher['deterministic_extraction'].get('batch_recall')} |")
    retrieval = pack.get("retrieval")
    if retrieval:
        current = retrieval.get("current", {})
        baseline = retrieval.get("baseline_before_upgrade", {})
        lines.append(
            f"| AI grounding retrieval | top-1 / hit@5 (English/Malay/Thai/Chinese) | **{current.get('top1')} / {current.get('hit_at_5')}** (was {baseline.get('top1')} / {baseline.get('hit_at_5')}) |"
        )
    lines.append("")

    lines.append("## Text extraction by language and field")
    lines.append("")
    lines.append("| Language | Cases | Fields | Accuracy | Product name | Registration | Batch |")
    lines.append("|---|---|---|---|---|---|---|")
    display = {"en": "English (en)", "ms": "Malay (ms)", "th": "Thai (th)", "fil": "Filipino (fil)", "unrelated": "Unrelated text (abstain)"}
    for lang in ["en", "ms", "th", "fil", "unrelated"]:
        bucket = ext["by_language"].get(lang)
        if not bucket:
            continue
        fields = bucket["fields"]
        cell = lambda name: rate(fields[name]["correct"], fields[name]["total"]) if name in fields else "—"
        lines.append(
            f"| {display.get(lang, lang)} | {bucket['cases']} | {rate(bucket['fields_correct'], bucket['fields_total'])} | {pct(bucket['fields_correct'], bucket['fields_total'])} | {cell('product_name')} | {cell('registration_no')} | {cell('batch_no')} |"
        )
    lines.append("")

    lines.append("## OCR by field")
    lines.append("")
    lines.append("| Case | Product name | Registration | Batch | Note |")
    lines.append("|---|---|---|---|---|")
    synth = ocr["synthetic"]
    bf = synth["by_field"]
    cell = lambda name: ("pass" if bf[name]["correct"] else "fail") if name in bf else "—"
    lines.append(f"| Synthetic `{synth['case_id']}` | {cell('product_name')} | {cell('registration_no')} | {cell('batch_no')} | {synth['note']} |")
    for image in ocr["real"]["images"]:
        lines.append(
            f"| Real `{image['case_id']}` | {'pass' if image['product_name_ok'] else 'fail'} (`{image.get('product_name') or ''}`) | {'abstained' if image['registration_abstained'] else 'invented'} | {'abstained' if image['batch_abstained'] else 'invented'} | {image['note']} |"
        )
    lines.append("")

    lines.append("## Scope and limitations")
    lines.append("")
    lines.append("- Text cases are synthetic and non-personal; they are not a representative ASEAN sample.")
    lines.append("- The synthetic OCR case is one clean generated image. The real OCR set is three Open Food Facts food front-of-pack photos (CC BY-SA 3.0), not medicine or cosmetic recall labels, and has no visible registration/batch ground truth.")
    lines.append("- Blur, glare, rotation, crop, non-Latin script OCR, translation fidelity, latency and cost are not measured.")
    lines.append("- The provider snapshot used the 6-record demo registry with `manifest_id: null`; the 14,697-record live registry is measured separately by the deterministic matcher suite and runtime evidence, not this snapshot.")
    lines.append("- No pilot or field-impact result is claimed. This pack supports reproducibility, not population accuracy.")
    lines.append("")

    lines.append("## Reproduce")
    lines.append("")
    lines.append("```bash")
    lines.append("python3 scripts/capture_provider_evaluation.py          # offline verify of snapshot thresholds")
    lines.append("cargo test --locked deterministic_evaluation_report -- --nocapture")
    lines.append("python3 scripts/build_accuracy_evidence.py              # rebuild this pack")
    lines.append("python3 scripts/build_accuracy_evidence.py --check      # fail on drift")
    lines.append("```")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", default=str(DEFAULT_SNAPSHOT))
    parser.add_argument("--cases", default=str(DEFAULT_CASES))
    parser.add_argument("--deterministic", default=str(DEFAULT_DETERMINISTIC))
    parser.add_argument("--retrieval", default=str(DEFAULT_RETRIEVAL))
    parser.add_argument("--out-json", default=str(DEFAULT_OUT_JSON))
    parser.add_argument("--out-md", default=str(DEFAULT_OUT_MD))
    parser.add_argument("--out-submission", default=str(DEFAULT_OUT_SUBMISSION))
    parser.add_argument("--check", action="store_true", help="verify committed outputs match")
    args = parser.parse_args()

    snapshot = json.loads(Path(args.snapshot).read_text(encoding="utf-8"))
    cases = json.loads(Path(args.cases).read_text(encoding="utf-8"))
    deterministic = json.loads(Path(args.deterministic).read_text(encoding="utf-8"))
    retrieval = None
    if Path(args.retrieval).exists():
        retrieval = json.loads(Path(args.retrieval).read_text(encoding="utf-8"))
    pack = build_pack(snapshot, cases, deterministic, retrieval)

    outputs = {
        Path(args.out_json): json.dumps(pack, indent=2, ensure_ascii=False) + "\n",
        Path(args.out_md): render_markdown(pack) + "\n",
        Path(args.out_submission): render_markdown(pack, submission=True) + "\n",
    }

    if args.check:
        drift = [str(path) for path, text in outputs.items() if not path.exists() or path.read_text(encoding="utf-8") != text]
        if drift:
            print("FAIL: accuracy evidence is out of date: " + ", ".join(drift))
            return 1
        print("PASS: accuracy evidence pack matches committed files")
        return 0

    for path, text in outputs.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        print(f"wrote {path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
