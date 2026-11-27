#!/usr/bin/env python3
"""
Zero-dependency local preview & test server for RecallRadar ASEAN.
Uses Python standard library only so you can test frontend/, data/asean_recalls.json,
Groq Vision OCR (qwen/qwen3.8-27b), and A2UI Helper immediately without waiting on Rustup.
"""

import base64
import cgi
import http.server
import json
import os
import re
import socketserver
import urllib.error
import urllib.parse
import urllib.request

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")
DATA_FILE = os.path.join(ROOT_DIR, "data", "asean_recalls.json")
ENV_FILE = os.path.join(ROOT_DIR, ".env")

WEIGHT_REG = 0.45
WEIGHT_NAME = 0.35
WEIGHT_BATCH = 0.20
THRESHOLD_RED = 0.85
THRESHOLD_AMBER = 0.60


def load_env():
    if not os.path.exists(ENV_FILE):
        return
    with open(ENV_FILE, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def load_recalls():
    with open(DATA_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def jaro_winkler(a: str, b: str) -> float:
    la, lb = len(a), len(b)
    if la == 0 and lb == 0:
        return 1.0
    if la == 0 or lb == 0:
        return 0.0
    dist = max(0, max(la, lb) // 2 - 1)
    a_m = [False] * la
    b_m = [False] * lb
    matches = 0
    for i in range(la):
        start, end = max(0, i - dist), min(lb, i + dist + 1)
        for j in range(start, end):
            if not b_m[j] and a[i] == b[j]:
                a_m[i] = b_m[j] = True
                matches += 1
                break
    if matches == 0:
        return 0.0
    trans = 0
    k = 0
    for i in range(la):
        if not a_m[i]:
            continue
        while not b_m[k]:
            k += 1
        if a[i] != b[k]:
            trans += 1
        k += 1
    jaro = (matches / la + matches / lb + (matches - trans / 2.0) / matches) / 3.0
    prefix = 0
    for ca, cb in zip(a[:4], b[:4]):
        if ca == cb:
            prefix += 1
        else:
            break
    return min(1.0, jaro + prefix * 0.1 * (1.0 - jaro)) if jaro >= 0.7 else jaro


def norm_lev(a: str, b: str) -> float:
    la, lb = len(a), len(b)
    if la == 0 and lb == 0:
        return 1.0
    if la == 0 or lb == 0:
        return 0.0
    prev = list(range(lb + 1))
    for i, ca in enumerate(a, 1):
        curr = [i] + [0] * lb
        for j, cb in enumerate(b, 1):
            curr[j] = min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (0 if ca == cb else 1))
        prev = curr
    return max(0.0, 1.0 - prev[lb] / max(la, lb))


def norm_id(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9]", "", s or "").upper()


def norm_name(s: str) -> str:
    return " ".join((s or "").strip().lower().split())


def match_against_registry(scan_input: dict, records: list) -> dict:
    lang = scan_input.get("lang") or "en"
    reg_in = (scan_input.get("registration_no") or "").strip()
    name_in = (scan_input.get("product_name") or "").strip()
    batch_in = (scan_input.get("batch_no") or "").strip()

    active_w = (WEIGHT_REG if reg_in else 0.0) + (WEIGHT_NAME if name_in else 0.0) + (WEIGHT_BATCH if batch_in else 0.0)
    if active_w == 0.0 or not records:
        return {
            "verdict": "SLATE_GRAY",
            "verdict_label": "No Active Recall Found in Synced Registries (Unverified)",
            "guardrail_notice": "Zero-Hallucination Guardrail: Absence from synced lists does not guarantee safety.",
            "final_score": 0.0,
            "active_weight_sum": 0.0,
            "field_breakdown": [],
            "matched_record": None,
            "extracted_input": scan_input,
            "plain_language_summary": "No active recall found in synced ASEAN registries. Absence from these lists does not guarantee product safety or authenticity.",
            "reporting_steps": [],
        }

    best_score, best_rec, best_bd = -1.0, None, []
    for rec in records:
        bd, total = [], 0.0
        for field, val, target, w, fn in [
            ("registration_no", reg_in, rec["registration_no"], WEIGHT_REG, norm_id),
            ("product_name", name_in, rec["product_name"], WEIGHT_NAME, norm_name),
            ("batch_no", batch_in, rec["batch_no"], WEIGHT_BATCH, norm_id),
        ]:
            if not val:
                continue
            a, b = fn(val), fn(target)
            jw, lv = jaro_winkler(a, b), norm_lev(a, b)
            blended = 0.5 * jw + 0.5 * lv
            eff_w = w / active_w
            contrib = eff_w * blended
            total += contrib
            bd.append({
                "field": field,
                "input_value": val,
                "matched_value": target,
                "jaro_winkler": round(jw, 4),
                "levenshtein": round(lv, 4),
                "blended_score": round(blended, 4),
                "base_weight": w,
                "effective_weight": round(eff_w, 4),
                "weighted_contribution": round(contrib, 4),
            })
        if total > best_score:
            best_score, best_rec, best_bd = total, rec, bd

    final_score = round(max(0.0, best_score), 4)
    record_batch = norm_id(best_rec["batch_no"])
    batch_confirmed = not record_batch or norm_id(batch_in) == record_batch
    if final_score >= THRESHOLD_RED and batch_confirmed:
        return {
            "verdict": "RED",
            "verdict_label": "Official Recall Match",
            "guardrail_notice": f"Official Recall Match verified deterministically against {best_rec['agency']} ({best_rec['id']}).",
            "final_score": final_score,
            "active_weight_sum": round(active_w, 4),
            "field_breakdown": best_bd,
            "matched_record": best_rec,
            "extracted_input": scan_input,
            "plain_language_summary": best_rec["plain_language_summary"].get(lang, best_rec["plain_language_summary"]["en"]),
            "reporting_steps": best_rec["reporting_steps"],
        }
    if final_score >= THRESHOLD_AMBER:
        if not batch_confirmed:
            notice = ("The batch you entered differs from the batch in this record."
                      if batch_in else "This record lists a batch. Enter the code from your package.")
        else:
            notice = "Some label details resemble this record. Compare them with the official notice."
        return {
            "verdict": "AMBER",
            "verdict_label": "Possible Match — Verify Batch & Label",
            "guardrail_notice": notice,
            "final_score": final_score,
            "active_weight_sum": round(active_w, 4),
            "field_breakdown": best_bd,
            "matched_record": best_rec,
            "extracted_input": scan_input,
            "plain_language_summary": best_rec["plain_language_summary"].get(lang, best_rec["plain_language_summary"]["en"]),
            "reporting_steps": best_rec["reporting_steps"],
        }
    return {
        "verdict": "SLATE_GRAY",
        "verdict_label": "No Active Recall Found in Synced Registries (Unverified)",
        "guardrail_notice": "Zero-Hallucination Guardrail: Absence from synced lists does not guarantee authenticity or safety.",
        "final_score": final_score,
        "active_weight_sum": round(active_w, 4),
        "field_breakdown": best_bd,
        "matched_record": None,
        "extracted_input": scan_input,
        "plain_language_summary": "No active recall found in synced ASEAN registries. Absence from these lists does not guarantee product safety or authenticity.",
        "reporting_steps": [],
    }


def groq_vision_extract(image_bytes: bytes, mime_type: str, lang: str) -> dict:
    api_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not set in .env. Tap 'or type product name' to check manually.")
    model = os.environ.get("GROQ_VISION_MODEL", "").strip() or "qwen/qwen3.8-27b"
    data_url = f"data:{mime_type};base64,{base64.b64encode(image_bytes).decode('ascii')}"
    payload = {
        "model": model,
        "temperature": 0.0,
        "response_format": {"type": "json_object"},
        "messages": [{
            "role": "user",
            "content": [
                {"type": "text", "text": "Extract packaging label fields from this photo. Return ONLY valid JSON with keys: \"product_name\", \"registration_no\", \"batch_no\". Use null if not visible."},
                {"type": "image_url", "image_url": {"url": data_url}},
            ],
        }],
    }
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "RecallRadarASEAN/0.1",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        parsed = json.loads(body["choices"][0]["message"]["content"])
        return {
            "product_name": parsed.get("product_name"),
            "registration_no": parsed.get("registration_no"),
            "batch_no": parsed.get("batch_no"),
            "lang": lang,
        }
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Groq Vision API error ({e.code}): {e.read().decode('utf-8', errors='ignore')}")


def handle_a2ui(body: dict, records: list) -> dict:
    lang = body.get("lang") or "en"
    action = body.get("action") or {}
    if action.get("name") in ("triage_used", "triage_unused"):
        rec_id = (action.get("context") or {}).get("record_id", "")
        rec = next((r for r in records if r["id"] == rec_id), records[0])
        used = action["name"] == "triage_used"
        title = "If you already used this product" if used else f"Safe disposal for {rec['product_name']}"
        steps = [
            "Stop using the product right away and keep the package.",
            "Consult a local clinic or pharmacist with the label photo.",
            f"Report to {rec['agency']} via their official portal.",
        ] if used else rec["reporting_steps"]
        comps = [
            {"id": "root", "component": {"Column": {"children": {"explicitList": ["card"]}}}},
            {"id": "card", "component": {"Card": {"child": "col", "tone": "red" if used else "amber"}}},
            {"id": "col", "component": {"Column": {"children": {"explicitList": ["t", "s1", "s2", "s3", "r"]}}}},
            {"id": "t", "component": {"Text": {"text": {"literalString": title}, "usageHint": "h3"}}},
            {"id": "s1", "component": {"Text": {"text": {"literalString": f"1. {steps[0]}"}, "usageHint": "body"}}},
            {"id": "s2", "component": {"Text": {"text": {"literalString": f"2. {steps[1] if len(steps)>1 else ''}"}, "usageHint": "body"}}},
            {"id": "s3", "component": {"Text": {"text": {"literalString": f"3. {steps[2] if len(steps)>2 else ''}"}, "usageHint": "body"}}},
            {"id": "r", "component": {"Row": {"children": {"explicitList": ["b_speak", "b_share"]}}}},
            {"id": "b_speak", "component": {"Button": {"label": {"literalString": "Read aloud"}, "variant": "secondary", "action": {"name": "speak_text", "context": {"text": f"{title}. {' '.join(steps)}"}}}}},
            {"id": "b_share", "component": {"Button": {"label": {"literalString": "Warn my family"}, "variant": "primary", "action": {"name": "share_family", "context": {"text": f"[RECALL ALERT - {rec['agency']}] {rec['product_name']} ({rec['hazard_substance']}) {rec['official_source_url']}"}}}}},
        ]
        return {"protocol": "a2ui/v0.8", "surface_id": "triage", "messages": [{"beginRendering": {"surfaceId": "triage", "root": "root"}}, {"dataModelUpdate": {"surfaceId": "triage", "contents": []}}, {"surfaceUpdate": {"surfaceId": "triage", "components": comps}}]}

    msg = (body.get("message") or "").strip()
    lower = msg.lower()
    if not lower or lower in ("help", "hi", "hello"):
        comps = [
            {"id": "root", "component": {"Column": {"children": {"explicitList": ["wc"]}}}},
            {"id": "wc", "component": {"Card": {"child": "wcol", "tone": "neutral"}}},
            {"id": "wcol", "component": {"Column": {"children": {"explicitList": ["wt", "wb", "wr1", "wr2"]}}}},
            {"id": "wt", "component": {"Text": {"text": {"literalString": "What kind of product are you checking?"}, "usageHint": "h3"}}},
            {"id": "wb", "component": {"Text": {"text": {"literalString": "Tap a category below or type a product name."}, "usageHint": "body"}}},
            {"id": "wr1", "component": {"Row": {"children": {"explicitList": ["b1", "b2", "b3"]}}}},
            {"id": "wr2", "component": {"Row": {"children": {"explicitList": ["b4", "b5"]}}}},
            {"id": "b1", "component": {"Button": {"label": {"literalString": "Skin Cream"}, "variant": "secondary", "action": {"name": "send_prompt", "context": {"message": "GlowPure Whitening Night Cream"}}}}},
            {"id": "b2", "component": {"Button": {"label": {"literalString": "Herbal Pills"}, "variant": "secondary", "action": {"name": "send_prompt", "context": {"message": "Shwe Yee Herbal Pain Relief Capsules"}}}}},
            {"id": "b3", "component": {"Button": {"label": {"literalString": "Baby Milk"}, "variant": "secondary", "action": {"name": "send_prompt", "context": {"message": "VitaKids Infant Milk Formula Stage 1"}}}}},
            {"id": "b4", "component": {"Button": {"label": {"literalString": "Take Photo"}, "variant": "primary", "action": {"name": "open_tab", "context": {"tab": "scanner"}}}}},
            {"id": "b5", "component": {"Button": {"label": {"literalString": "How to Report"}, "variant": "secondary", "action": {"name": "triage_unused", "context": {"record_id": records[0]["id"]}}}}},
        ]
        return {"protocol": "a2ui/v0.8", "surface_id": "welcome", "messages": [{"beginRendering": {"surfaceId": "welcome", "root": "root"}}, {"dataModelUpdate": {"surfaceId": "welcome", "contents": []}}, {"surfaceUpdate": {"surfaceId": "welcome", "components": comps}}]}

    res = match_against_registry({"product_name": msg, "lang": lang}, records)
    rec = res["matched_record"]
    tone = "red" if res["verdict"] == "RED" else "amber" if res["verdict"] == "AMBER" else "gray"
    children = ["vb", "vt", "vs"]
    comps = [
        {"id": "vb", "component": {"Badge": {"label": {"literalString": res["verdict"].replace("_", " ")}, "tone": tone}}},
        {"id": "vt", "component": {"Text": {"text": {"literalString": res["verdict_label"]}, "usageHint": "h3"}}},
        {"id": "vs", "component": {"Text": {"text": {"literalString": res["plain_language_summary"]}, "usageHint": "body"}}},
    ]
    if rec:
        children.extend(["tq", "tr"])
        comps.extend([
            {"id": "tq", "component": {"Text": {"text": {"literalString": "Have you already used this product?"}, "usageHint": "h3"}}},
            {"id": "tr", "component": {"Row": {"children": {"explicitList": ["bu", "bn"]}}}},
            {"id": "bu", "component": {"Button": {"label": {"literalString": "Yes, already used it"}, "variant": "primary", "action": {"name": "triage_used", "context": {"record_id": rec["id"]}}}}},
            {"id": "bn", "component": {"Button": {"label": {"literalString": "No, not opened yet"}, "variant": "secondary", "action": {"name": "triage_unused", "context": {"record_id": rec["id"]}}}}},
        ])
    comps.insert(0, {"id": "root", "component": {"Column": {"children": {"explicitList": ["vc"]}}}})
    comps.insert(1, {"id": "vc", "component": {"Card": {"child": "vcol", "tone": tone}}})
    comps.insert(2, {"id": "vcol", "component": {"Column": {"children": {"explicitList": children}}}})
    return {"protocol": "a2ui/v0.8", "surface_id": "verdict", "messages": [{"beginRendering": {"surfaceId": "verdict", "root": "root"}}, {"dataModelUpdate": {"surfaceId": "verdict", "contents": []}}, {"surfaceUpdate": {"surfaceId": "verdict", "components": comps}}]}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=FRONTEND_DIR, **kwargs)

    def send_error(self, code, message=None, explain=None):
        if getattr(self, "command", None) not in {"GET", "HEAD"} or not hasattr(self, "headers"):
            return super().send_error(code, message, explain)
        path = urllib.parse.urlsplit(self.path).path
        is_page = (
            path != "/api"
            and not path.startswith("/api/")
            and (
                self.headers.get("Sec-Fetch-Dest") == "document"
                or "text/html" in self.headers.get("Accept", "")
            )
        )
        if is_page and (code == 404 or code >= 500):
            template = "not-found.html" if code == 404 else "server-error.html"
            try:
                with open(os.path.join(FRONTEND_DIR, "status", template), "rb") as page:
                    data = page.read()
            except OSError:
                return super().send_error(code, message, explain)
            self.send_response(code)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(data)
            return
        super().send_error(code, message, explain)

    def send_json(self, code: int, payload):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        records = load_recalls()
        if parsed.path == "/api/health":
            self.send_json(200, {
                "status": "ok",
                "service": "recallradar-asean-python-preview",
                "records_loaded": len(records),
                "groq_enabled": bool(os.environ.get("GROQ_API_KEY", "").strip()),
                "groq_model": os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b"),
                "groq_vision_model": os.environ.get("GROQ_VISION_MODEL", "qwen/qwen3.8-27b"),
            })
            return
        if parsed.path == "/api/recalls":
            qs = urllib.parse.parse_qs(parsed.query)
            q = (qs.get("q", [""])[0]).lower().strip()
            agency = (qs.get("agency", [""])[0]).lower().strip()
            out = [
                r for r in records
                if (not agency or agency in r["agency"].lower())
                and (not q or q in json.dumps(r).lower())
            ]
            self.send_json(200, out)
            return
        super().do_GET()

    def do_POST(self):
        records = load_recalls()
        if self.path == "/api/scan":
            form = cgi.FieldStorage(fp=self.rfile, headers=self.headers, environ={"REQUEST_METHOD": "POST", "CONTENT_TYPE": self.headers["Content-Type"]})
            if "image" not in form:
                self.send_json(400, {"error": "Missing image field"})
                return
            item = form["image"]
            img_bytes = item.file.read()
            mime = item.type or "image/jpeg"
            lang = form.getvalue("lang") or "en"
            try:
                extracted = groq_vision_extract(img_bytes, mime, lang)
                self.send_json(200, match_against_registry(extracted, records))
            except Exception as e:
                self.send_json(503, {"error": str(e)})
            return

        length = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(length) or b"{}")
        if self.path in {"/api/label-fields", "/api/scan-json"}:
            raw_b64 = (body.get("image_base64") or "").split(",")[-1].strip()
            mime = body.get("mime_type") or "image/jpeg"
            lang = body.get("lang") or "en"
            try:
                img_bytes = base64.b64decode(raw_b64)
                extracted = groq_vision_extract(img_bytes, mime, lang)
                result = extracted if self.path == "/api/label-fields" else match_against_registry(extracted, records)
                self.send_json(200, result)
            except Exception as e:
                self.send_json(503, {"error": str(e)})
        elif self.path == "/api/match":
            self.send_json(200, match_against_registry(body, records))
        elif self.path == "/api/a2ui/chat":
            self.send_json(200, handle_a2ui(body, records))
        else:
            self.send_json(404, {"error": "Unknown endpoint"})


if __name__ == "__main__":
    load_env()
    port = int(os.environ.get("PORT", "8080"))
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("0.0.0.0", port), Handler) as httpd:
        print(f"RecallRadar ASEAN preview running at http://localhost:{port}", flush=True)
        httpd.serve_forever()
