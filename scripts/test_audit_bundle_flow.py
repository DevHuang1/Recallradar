#!/usr/bin/env python3
"""Offline integration test for the auditability path.

Exercises manifest resolution, hash verification, evidence passports, source
health, record reports, regulator sign-offs, audit events, and audit-bundle
tamper detection. Uses only local files and the already-built Rust binary. Set
SERVER_BIN when the binary is not at target/debug/recallradar-asean.
"""
from __future__ import annotations

import concurrent.futures
import json
import os
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SERVER_BIN = Path(os.environ.get("SERVER_BIN", ROOT / "target" / "debug" / "recallradar-asean"))
TOKEN = "offline-test-token"


def request(base: str, method: str, path: str, payload=None, token: str | None = None):
    body = None if payload is None else json.dumps(payload).encode()
    headers = {"Content-Type": "application/json"}
    if token:
        headers["X-Admin-Token"] = token
    for attempt in range(4):
        req = urllib.request.Request(base + path, data=body, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=10) as response:
                raw = response.read().decode() or "{}"
                return response.status, json.loads(raw)
        except urllib.error.HTTPError as error:
            raw = error.read().decode() or "{}"
            if error.code == 429 and attempt < 3:
                time.sleep(2)
                continue
            try:
                return error.code, json.loads(raw)
            except json.JSONDecodeError:
                return error.code, {"raw": raw}
    return 429, {"error": "rate limited"}


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def wait_for_server(base: str, process: subprocess.Popen) -> None:
    for _ in range(80):
        if process.poll() is not None:
            stderr = ""
            if process.stderr:
                try:
                    stderr = process.stderr.read()[-2000:]
                except Exception:
                    pass
            raise RuntimeError(f"server exited early with code {process.returncode}: {stderr}")
        try:
            status, _ = request(base, "GET", "/api/health")
            if status == 200:
                return
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            pass
        time.sleep(0.1)
    raise RuntimeError("server did not become ready")


def start_server(root: Path, data_mode: str):
    port = free_port()
    env = os.environ.copy()
    env.update(
        {
            "ADMIN_TOKEN": TOKEN,
            "DATA_MODE": data_mode,
            "RUST_LOG": "warn",
            "PORT": str(port),
            "BIND_IP": "127.0.0.1",
        }
    )
    process = subprocess.Popen(
        [str(SERVER_BIN)],
        cwd=root,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    base = f"http://127.0.0.1:{port}"
    try:
        wait_for_server(base, process)
    except Exception:
        if process.poll() is None:
            process.terminate()
        raise
    return process, base


def stop_server(process: subprocess.Popen) -> None:
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()


def prepare_root(temp: str, with_manifest: bool) -> Path:
    root = Path(temp)
    (root / "data").mkdir()
    (root / "sources").mkdir()
    shutil.copy2(ROOT / "data" / "asean_recalls.json", root / "data" / "asean_recalls.json")
    records_path = root / "data" / "asean_recalls.json"
    records = json.loads(records_path.read_text(encoding="utf-8"))
    for record in records:
        if record.get("id") == "PMAS-2026-MY-001":
            record["translation_metadata"] = {
                "en": {"status": "official", "source_language": "en"},
                "fil": {
                    "status": "human_reviewed",
                    "source_language": "en",
                    "reviewed_by": "Fixture reviewer",
                    "reviewed_at": "2026-12-08T00:00:00Z"
                },
                "my": {"status": "machine_translated", "source_language": "en"},
                "ms": {"status": "fallback", "source_language": "en"},
                "th": {"status": "not_available", "source_language": "en"}
            }
    records_path.write_text(json.dumps(records, ensure_ascii=False), encoding="utf-8")
    shutil.copy2(ROOT / "sources" / "registry.json", root / "sources" / "registry.json")
    shutil.copytree(ROOT / "frontend", root / "frontend")
    if with_manifest:
        subprocess.run(
            [
                "python3",
                str(ROOT / "scripts" / "snapshot.py"),
                "--root",
                str(root),
                "build",
                "--records",
                "data/asean_recalls.json",
                "--source-id",
                "malaysia_npra",
                "--parser-version",
                "test-parser@1.0.0",
                "--retrieved-at",
                "2026-12-07T00:00:00Z",
                "--activate",
            ],
            check=True,
            capture_output=True,
            text=True,
        )
    return root


def main() -> int:
    if not SERVER_BIN.exists():
        raise SystemExit(f"server binary not found: {SERVER_BIN}; run cargo build first")

    with tempfile.TemporaryDirectory(prefix="asean-audit-flow-") as temp:
        root = prepare_root(temp, with_manifest=True)
        active = root / "data" / "live" / "active_manifest.json"
        manifest_id = json.loads(active.read_text())["manifest_id"]
        original_manifest_id = manifest_id

        subprocess.run(
            ["python3", str(ROOT / "scripts" / "snapshot.py"), "verify", "--manifest", str(active)],
            check=True,
            capture_output=True,
            text=True,
        )

        bundle = root / "audit-bundle"
        subprocess.run(
            [
                "python3",
                str(ROOT / "scripts" / "audit_bundle.py"),
                "export",
                "--root",
                str(root),
                "--project-root",
                str(ROOT),
                "--out",
                str(bundle),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        subprocess.run(
            ["python3", str(ROOT / "scripts" / "audit_bundle.py"), "verify", "--bundle", str(bundle)],
            check=True,
            capture_output=True,
            text=True,
        )
        assert (bundle / "cabinet.json").exists()
        assert (bundle / "verify.sh").exists()
        subprocess.run(["sh", str(bundle / "verify.sh")], check=True, capture_output=True, text=True)

        # Tampering with a bundle artifact must be detectable.
        bundled_records = next(bundle.glob("data/snapshots/*/records.jsonl"))
        with bundled_records.open("ab") as handle:
            handle.write(b"\n")
        tampered = subprocess.run(
            ["python3", str(ROOT / "scripts" / "audit_bundle.py"), "verify", "--bundle", str(bundle)],
            capture_output=True,
            text=True,
        )
        assert tampered.returncode != 0, tampered.stdout

        process, base = start_server(root, "live")
        try:
            _, meta = request(base, "GET", "/api/meta")
            assert meta["manifest_id"] == manifest_id, meta

            _, match = request(
                base,
                "POST",
                "/api/match",
                {"registration_no": "NOT230104567K", "batch_no": "B2604A"},
            )
            assert match["manifest_id"] == manifest_id, match
            assert "PMAS-2026-MY-001" in match["evidence_record_ids"], match
            assert (
                match["matched_record"]["translation_metadata"]["fil"]["status"]
                == "human_reviewed"
            ), match

            _, unmatched = request(
                base,
                "POST",
                "/api/match",
                {"product_name": "Completely Unknown Product 9000", "batch_no": "ZZZ"},
            )
            assert unmatched["evidence_record_ids"] == [], unmatched
            assert unmatched["manifest_id"] == manifest_id, unmatched

            status, claim = request(
                base,
                "POST",
                "/api/verify-claim",
                {
                    "text": "GlowPure Whitening Night Cream contains mercury. Reg No: NOT230104567K Batch B2604A. Please forward this warning.",
                    "lang": "en",
                },
            )
            assert status == 200, (status, claim)
            assert claim["manifest_id"] == manifest_id, claim
            assert "PMAS-2026-MY-001" in claim["evidence_record_ids"], claim

            status, chat = request(
                base,
                "POST",
                "/api/a2ui/chat",
                {"message": "GlowPure Whitening Night Cream", "lang": "en"},
            )
            assert status == 200, (status, chat)
            assert chat.get("protocol") == "a2ui/v0.8", chat
            assert "PMAS-2026-MY-001" in json.dumps(chat), chat

            status, explanation = request(
                base,
                "POST",
                "/api/explain",
                {
                    "verdict": "SLATE_GRAY",
                    "lang": "en",
                    "matched_record": None,
                    "extracted_input": {
                        "product_name": "Unknown Product",
                        "registration_no": None,
                        "batch_no": None,
                        "lang": "en"
                    },
                },
            )
            assert status == 200, (status, explanation)
            assert explanation.get("guardrail_enforced") is True, explanation

            # Record reports must validate against the active manifest, not a
            # legacy file that may be absent in live mode.
            status, report = request(
                base,
                "POST",
                "/api/record-reports",
                {
                    "record_id": "PMAS-2026-MY-001",
                    "category": "wrong_match",
                    "message": "Manifest-backed record report regression test.",
                },
            )
            assert status == 200 and report.get("ok"), (status, report)
            report_id = report["report_id"]

            status, signoff = request(
                base,
                "POST",
                "/api/admin/records/PMAS-2026-MY-001/signoff",
                {
                    "reviewer": "ASEAN regulator test reviewer",
                    "decision": "verified",
                    "note": "Evidence and active snapshot verified offline.",
                },
                TOKEN,
            )
            assert status == 200, (status, signoff)
            assert signoff["signoff"]["manifest_id"] == manifest_id, signoff

            status, passport = request(
                base,
                "POST",
                "/api/passports",
                {
                    "registration_no": "NOT230104567K",
                    "batch_no": "B2604A",
                    "lang": "en",
                },
            )
            assert status == 200, (status, passport)
            assert passport["manifest_id"] == manifest_id, passport
            assert passport["evidence_record_ids"] == ["PMAS-2026-MY-001"], passport
            assert passport["signoff_status"] == "verified", passport
            code = passport["code"]

            status, passport_again = request(base, "GET", f"/api/passports/{code}")
            assert status == 200 and passport_again["code"] == code, (status, passport_again)
            status, same = request(
                base,
                "POST",
                "/api/passports",
                {
                    "registration_no": "NOT230104567K",
                    "batch_no": "B2604A",
                    "lang": "en",
                },
            )
            assert status == 200 and same["code"] == code, (status, same)

            status, no_match = request(
                base,
                "POST",
                "/api/passports",
                {"product_name": "Completely Unknown Product 9000", "lang": "en"},
            )
            assert status == 200, (status, no_match)
            assert no_match["evidence_record_ids"] == [], no_match
            assert no_match["signoff_status"] == "not_applicable", no_match
            assert "does not prove" in no_match["uncertainty"], no_match

            status, second_signoff = request(
                base,
                "POST",
                "/api/admin/records/PMAS-2026-MY-001/signoff",
                {
                    "reviewer": "Second reviewer",
                    "decision": "rejected",
                    "note": "Rejected decision must be persisted.",
                },
                TOKEN,
            )
            assert status == 200, (status, second_signoff)
            status, third_signoff = request(
                base,
                "POST",
                "/api/admin/records/PMAS-2026-MY-001/signoff",
                {
                    "reviewer": "Third reviewer",
                    "decision": "needs_changes",
                    "note": "Needs-changes decision must be persisted.",
                },
                TOKEN,
            )
            assert status == 200, (status, third_signoff)
            assert len(
                {
                    signoff["signoff"]["id"],
                    second_signoff["signoff"]["id"],
                    third_signoff["signoff"]["id"],
                }
            ) == 3, "sign-off IDs must be unique within the same second"
            status, passport_after = request(base, "GET", f"/api/passports/{code}")
            assert status == 200, (status, passport_after)
            assert passport_after["signoff_status"] == "verified", passport_after

            status, correction = request(
                base,
                "POST",
                "/api/admin/records/PMAS-2026-MY-001/corrections",
                {
                    "proposed_changes": [
                        {"field": "batch_no", "proposed_value": "B2604B"}
                    ],
                    "reason": "The official notice lists a different batch code for this record.",
                    "supporting_url": "https://example.gov.my/notice",
                    "submitted_by": "Correction test reviewer",
                },
                TOKEN,
            )
            assert status == 200, (status, correction)
            proposal = correction["correction"]
            correction_id = proposal["id"]
            assert proposal["status"] == "proposed", proposal
            assert proposal["manifest_id"] == manifest_id, proposal
            assert proposal["publication_state"] == "not_published", proposal
            assert proposal["resulting_manifest_id"] is None, proposal
            assert len(proposal["history"]) == 1, proposal

            status, bad_field = request(
                base,
                "POST",
                "/api/admin/records/PMAS-2026-MY-001/corrections",
                {
                    "proposed_changes": [
                        {"field": "plain_language_summary", "proposed_value": "replacement"}
                    ],
                    "reason": "Attempting to correct a blocked field.",
                    "supporting_url": "https://example.gov.my/notice",
                    "submitted_by": "Correction test reviewer",
                },
                TOKEN,
            )
            assert status == 400, (status, bad_field)

            status, bad_url = request(
                base,
                "POST",
                "/api/admin/records/PMAS-2026-MY-001/corrections",
                {
                    "proposed_changes": [
                        {"field": "batch_no", "proposed_value": "B2604B"}
                    ],
                    "reason": "Attempting a non-official supporting URL.",
                    "supporting_url": "javascript:alert(1)",
                    "submitted_by": "Correction test reviewer",
                },
                TOKEN,
            )
            assert status == 400, (status, bad_url)

            _, correction_list = request(base, "GET", "/api/admin/corrections", token=TOKEN)
            assert any(
                item["id"] == correction_id for item in correction_list["corrections"]
            ), correction_list

            _, public_history = request(
                base, "GET", "/api/records/PMAS-2026-MY-001/history"
            )
            assert any(
                item["id"] == correction_id for item in public_history["corrections"]
            ), public_history
            public_entry = next(
                item
                for item in public_history["corrections"]
                if item["id"] == correction_id
            )
            assert "submitted_by" not in public_entry, public_entry
            assert "reviewer" not in str(public_entry.get("history", [])), public_entry

            history_length = 1
            for next_status in ("under_review", "needs_changes", "under_review", "approved"):
                status, resolved = request(
                    base,
                    "POST",
                    f"/api/admin/corrections/{correction_id}/resolve",
                    {
                        "status": next_status,
                        "note": f"Resolution test: {next_status}.",
                        "reviewer": "Correction test regulator",
                    },
                    TOKEN,
                )
                assert status == 200, (status, resolved)
                history_length += 1
                assert resolved["correction"]["status"] == next_status, resolved
                assert resolved["correction"]["publication_state"] == "not_published", resolved
                assert resolved["correction"]["resulting_manifest_id"] is None, resolved
                assert len(resolved["correction"]["history"]) == history_length, resolved

            status, terminal = request(
                base,
                "POST",
                f"/api/admin/corrections/{correction_id}/resolve",
                {
                    "status": "rejected",
                    "note": "Terminal proposals must not be rewritten.",
                    "reviewer": "Correction test regulator",
                },
                TOKEN,
            )
            assert status == 409, (status, terminal)

            status, publish_attempt = request(
                base,
                "POST",
                f"/api/admin/corrections/{correction_id}/resolve",
                {
                    "status": "published",
                    "note": "Publication is deliberately unimplemented.",
                    "reviewer": "Correction test regulator",
                },
                TOKEN,
            )
            assert status == 400, (status, publish_attempt)

            _, unchanged = request(
                base,
                "POST",
                "/api/match",
                {"registration_no": "NOT230104567K", "batch_no": "B2604A"},
            )
            assert unchanged["manifest_id"] == manifest_id, unchanged
            assert unchanged["matched_record"]["batch_no"] == "B2604A", unchanged

            status, bad_decision = request(
                base,
                "POST",
                "/api/admin/records/PMAS-2026-MY-001/signoff",
                {"reviewer": "Reviewer", "decision": "bogus", "note": "invalid decision"},
                TOKEN,
            )
            assert status == 400, (status, bad_decision)

            _, state = request(base, "GET", "/api/admin/state", token=TOKEN)
            signoffs = state["signoffs"]
            assert any(
                item["record_id"] == "PMAS-2026-MY-001" and item["manifest_id"] == manifest_id
                for item in signoffs
            ), signoffs
            assert len({item["id"] for item in signoffs}) == len(signoffs), signoffs
            assert any(
                item["id"] == correction_id for item in state["corrections"]
            ), state["corrections"]

            _, health = request(base, "GET", "/api/sources")
            assert health["manifest_id"] == manifest_id, health
            assert any(item["source_id"] == "malaysia_npra" for item in health["sources"]), health
            assert all(
                item["status"] in {"healthy", "stale", "degraded", "failed", "not_configured"}
                for item in health["sources"]
            ), health

            for path in (f"/p/{code}", "/sources", "/about.html", "/recall.html"):
                req = urllib.request.Request(base + path)
                with urllib.request.urlopen(req, timeout=5) as response:
                    assert response.status == 200
                    assert b"<html" in response.read().lower()
            for asset in ("/js/app.js", "/js/i18n.js", "/css/app.css", "/assets/icons.svg"):
                req = urllib.request.Request(base + asset)
                with urllib.request.urlopen(req, timeout=5) as response:
                    assert response.status == 200
                    assert len(response.read()) > 20
            req = urllib.request.Request(base + "/recall.html")
            with urllib.request.urlopen(req, timeout=5) as response:
                recall_html = response.read()
                assert b'id="check-form"' in recall_html
                assert b'id="v-title"' in recall_html
                assert b'id="demo-banner"' in recall_html

            status, _ = request(
                base,
                "POST",
                f"/api/admin/reports/{report_id}/status",
                {"status": "resolved"},
                TOKEN,
            )
            assert status == 200, status
            status, _ = request(base, "POST", "/api/admin/reload", token=TOKEN)
            assert status == 200, status
            status, _ = request(
                base, "POST", "/api/admin/records/PMAS-2026-MY-001/delist", token=TOKEN
            )
            assert status == 200, status
            status, _ = request(
                base, "POST", "/api/admin/records/PMAS-2026-MY-001/approve", token=TOKEN
            )
            assert status == 200, status

            def burst_match(_):
                for _ in range(4):
                    status, _ = request(
                        base,
                        "POST",
                        "/api/match",
                        {"product_name": "GlowPure Whitening Night Cream"},
                    )
                    if status != 429:
                        return status
                    time.sleep(2)
                return status

            with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
                futures = [pool.submit(burst_match, _) for _ in range(3)]
                assert all(future.result() == 200 for future in futures)

            status, missing_check = request(
                base,
                "POST",
                f"/api/admin/corrections/{correction_id}/publish",
                {
                    "reviewer": "Correction test regulator",
                    "note": "Attempting publication without source confirmation.",
                    "official_source_checked": False,
                },
                TOKEN,
            )
            assert status == 400, (status, missing_check)

            status, published = request(
                base,
                "POST",
                f"/api/admin/corrections/{correction_id}/publish",
                {
                    "reviewer": "Correction test regulator",
                    "note": "Official source checked; publish the approved batch correction.",
                    "official_source_checked": True,
                },
                TOKEN,
            )
            assert status == 200, (status, published)
            published_correction = published["correction"]
            new_manifest_id = published["publication"]["manifest_id"]
            assert new_manifest_id != original_manifest_id, published
            assert published_correction["status"] == "published", published
            assert published_correction["publication_state"] == "published", published
            assert published_correction["resulting_manifest_id"] == new_manifest_id, published
            assert published_correction["history"][-1]["status"] == "published", published
            manifest_id = new_manifest_id

            _, new_meta = request(base, "GET", "/api/meta")
            assert new_meta["manifest_id"] == new_manifest_id, new_meta
            assert new_meta["record_count"] == 6, new_meta

            _, published_history = request(
                base, "GET", "/api/records/PMAS-2026-MY-001/history"
            )
            published_entry = next(
                item
                for item in published_history["corrections"]
                if item["id"] == correction_id
            )
            assert published_entry["status"] == "published", published_entry
            assert published_entry["publication_state"] == "published", published_entry
            assert (
                published_entry["resulting_manifest_id"] == new_manifest_id
            ), published_entry

            _, new_match = request(
                base,
                "POST",
                "/api/match",
                {"registration_no": "NOT230104567K", "batch_no": "B2604B"},
            )
            assert new_match["verdict"] == "RED", new_match
            assert new_match["manifest_id"] == new_manifest_id, new_match
            assert new_match["matched_record"]["batch_no"] == "B2604B", new_match

            _, old_batch_match = request(
                base,
                "POST",
                "/api/match",
                {"registration_no": "NOT230104567K", "batch_no": "B2604A"},
            )
            assert old_batch_match["verdict"] != "RED", old_batch_match
            assert old_batch_match["manifest_id"] == new_manifest_id, old_batch_match

            _, old_passport = request(base, "GET", f"/api/passports/{code}")
            assert old_passport["manifest_id"] == original_manifest_id, old_passport
            assert old_passport["matched_record"]["batch_no"] == "B2604A", old_passport

            _, new_passport = request(
                base,
                "POST",
                "/api/passports",
                {"registration_no": "NOT230104567K", "batch_no": "B2604B"},
            )
            assert new_passport["manifest_id"] == new_manifest_id, new_passport
            assert new_passport["matched_record"]["batch_no"] == "B2604B", new_passport

            subprocess.run(
                [
                    "python3",
                    str(ROOT / "scripts" / "snapshot.py"),
                    "verify",
                    "--manifest",
                    str(root / "data" / "live" / "active_manifest.json"),
                ],
                check=True,
                capture_output=True,
                text=True,
            )
            subprocess.run(
                [
                    "python3",
                    str(ROOT / "scripts" / "snapshot.py"),
                    "verify",
                    "--manifest",
                    str(root / "data" / "manifests" / f"{original_manifest_id}.json"),
                ],
                check=True,
                capture_output=True,
                text=True,
            )

            status, republish = request(
                base,
                "POST",
                f"/api/admin/corrections/{correction_id}/publish",
                {
                    "reviewer": "Correction test regulator",
                    "note": "Second publication attempt must fail.",
                    "official_source_checked": True,
                },
                TOKEN,
            )
            assert status == 409, (status, republish)
        finally:
            stop_server(process)

        events = [
            json.loads(line)
            for line in (root / "data" / "audit_events.jsonl").read_text().splitlines()
            if line.strip()
        ]
        assert any(
            event["event_type"] == "recall_match_completed"
            and event["dataset_manifest"] == original_manifest_id
            for event in events
        ), events
        assert any(
            event["event_type"] == "regulator_signoff_recorded"
            and event["dataset_manifest"] == original_manifest_id
            for event in events
        ), events
        assert any(
            event["event_type"] == "evidence_passport_created"
            and event["dataset_manifest"] == original_manifest_id
            and event["record_ids"] == ["PMAS-2026-MY-001"]
            and event.get("passport_code") == code
            for event in events
        ), events
        for event_type in (
            "citizen_report_status_changed",
            "record_delisted",
            "record_approved",
            "registry_reloaded",
            "correction_proposed",
            "correction_resolved",
            "correction_published",
            "claim_verification_completed",
            "a2ui_chat_completed",
            "verdict_explained",
        ):
            assert any(event["event_type"] == event_type for event in events), (event_type, events)
        assert any(
            event["event_type"] == "correction_published"
            and event["dataset_manifest"] == new_manifest_id
            for event in events
        ), events
        assert any(
            event["event_type"] == "claim_verification_completed"
            and event["dataset_manifest"] == original_manifest_id
            and "PMAS-2026-MY-001" in event.get("record_ids", [])
            for event in events
        ), events
        assert len([event for event in events if event["event_type"] == "recall_match_completed"]) >= 6, events
        for event in events:
            assert event.get("event_id"), event
            assert len(event.get("input_hash") or "") == 64, event
            assert len(event.get("output_hash") or "") == 64, event

        # A tampered snapshot must be rejected by the server at startup.
        active_manifest = json.loads(active.read_text())
        records_path = root / "data" / active_manifest["files"][0]["path"]
        with records_path.open("a", encoding="utf-8") as handle:
            handle.write('{"id":"tampered"}\n')
        verify = subprocess.run(
            ["python3", str(ROOT / "scripts" / "snapshot.py"), "verify", "--manifest", str(active)],
            capture_output=True,
            text=True,
        )
        assert verify.returncode != 0, verify.stdout
        try:
            tampered_process, _ = start_server(root, "live")
        except RuntimeError:
            pass
        else:
            stop_server(tampered_process)
            raise AssertionError("server accepted a tampered active snapshot")

    with tempfile.TemporaryDirectory(prefix="asean-legacy-flow-") as temp:
        root = prepare_root(temp, with_manifest=False)
        process, base = start_server(root, "demo")
        try:
            _, meta = request(base, "GET", "/api/meta")
            assert meta["manifest_id"] is None, meta
            _, match = request(
                base,
                "POST",
                "/api/match",
                {"registration_no": "NOT230104567K", "batch_no": "B2604A"},
            )
            assert match["verdict"] == "RED", match
            assert match["manifest_id"] is None, match
            status, report = request(
                base,
                "POST",
                "/api/record-reports",
                {
                    "record_id": "PMAS-2026-MY-001",
                    "category": "wrong_match",
                    "message": "Legacy fallback report regression test.",
                },
            )
            assert status == 200 and report.get("ok"), (status, report)
        finally:
            stop_server(process)

    print("audit bundle, passport, source health, sign-off, and fallback flow: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
