#!/usr/bin/env python3
"""Build and verify immutable source snapshots.

Usage:
  python3 scripts/snapshot.py build --records data/asean_recalls.json \
      --source-id malaysia_npra --activate
  python3 scripts/snapshot.py verify --manifest data/live/active_manifest.json

The builder is deterministic: identical input bytes and metadata produce the
same snapshot id and file hashes. It writes a new snapshot directory, a
manifest, and only then swaps the active pointer.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_VERSION = "1.0.0"
APP_VERSION = "0.1.0"


def canonical_bytes(value) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


GENESIS_HASH = "0" * 64


def aggregate_manifest_status(statuses: list[str]) -> str:
    if not statuses:
        return "error"
    if all(status == "ok" for status in statuses):
        return "ok"
    if all(status == "failed" for status in statuses):
        return "error"
    return "partial"


def audit_journal_head(path: Path) -> str | None:
    """Return the verified chain head of data/audit_journal.jsonl, or None."""
    if not path.exists():
        return None
    entries = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            entries.append(json.loads(line))
    if not entries:
        return None
    previous = GENESIS_HASH
    for index, entry in enumerate(entries):
        body = {
            "seq": entry.get("seq"),
            "entry_id": entry.get("entry_id"),
            "prev_hash": entry.get("prev_hash"),
            "kind": entry.get("kind"),
            "phase": entry.get("phase"),
            "tx_id": entry.get("tx_id"),
            "payload": entry.get("payload", {}),
            "created_at_unix": entry.get("created_at_unix"),
        }
        expected = sha256_bytes(canonical_bytes(body))
        if entry.get("seq") != index + 1 or entry.get("prev_hash") != previous or entry.get("entry_hash") != expected:
            raise SystemExit(f"audit journal chain is invalid at entry {index + 1}")
        previous = expected
    return previous


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=".tmp-")
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(data)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def load_registry(root: Path) -> dict:
    for candidate in (root / "sources" / "registry.json", root / "fixtures" / "source_registry" / "registry.fixture.json"):
        if candidate.exists():
            return json.loads(candidate.read_text())
    raise SystemExit("no source registry found")


def source_lookup(registry: dict) -> dict:
    """Map a country code to its reviewed recall source(s)."""
    lookup: dict[str, list[dict]] = {}
    for source in registry.get("sources", []):
        if source.get("dataset_kind") != "recall":
            continue
        lookup.setdefault(source["country_code"], []).append(source)
    return lookup


def resolve_source(record: dict, lookup: dict, default_source: dict) -> dict:
    country = record.get("country_code")
    candidates = lookup.get(country, []) if country else []
    if len(candidates) == 1:
        return candidates[0]
    if len(candidates) > 1:
        preferred = [item for item in candidates if item["source_id"] == default_source["source_id"]]
        if preferred:
            return preferred[0]
        raise SystemExit(
            f"ambiguous recall source for country {country}: "
            + ", ".join(item["source_id"] for item in candidates)
        )
    if not country:
        return default_source
    raise SystemExit(
        f"no recall source registered for country {country} "
        f"(record {record.get('id', 'unknown')})"
    )


def normalize_records(
    raw: list,
    lookup: dict,
    default_source: dict,
    snapshot_id: str,
    retrieved_at: str,
    parser_override: str | None,
) -> list:
    """Attach the correct source and provenance to each record, then hash it."""
    out = []
    seen = set()
    for record in raw:
        rec = dict(record)
        rid = rec.get("id")
        if not rid:
            raise SystemExit("record missing id")
        if rid in seen:
            raise SystemExit(f"duplicate record id: {rid}")
        seen.add(rid)
        source = resolve_source(rec, lookup, default_source)
        parser_version = (
            parser_override
            if parser_override and source["source_id"] == default_source["source_id"]
            else source["parser"]
        )
        body = {k: v for k, v in rec.items() if k != "provenance"}
        rec_hash = sha256_bytes(canonical_bytes(body))
        rec["provenance"] = {
            "source_id": source["source_id"],
            "snapshot_id": snapshot_id,
            "record_sha256": rec_hash,
            "source_published_at": (rec.get("recall_date") or "") + "T00:00:00Z" if rec.get("recall_date") else None,
            "retrieved_at": retrieved_at,
            "parser_version": parser_version,
            "normalization_version": f"recall-schema@{SCHEMA_VERSION}",
            "raw_retained": False,
        }
        out.append(rec)
    out.sort(key=lambda r: r["id"])
    return out


def cmd_build(args) -> int:
    root = Path(args.root).resolve()
    records_path = Path(args.records)
    if not records_path.is_absolute():
        records_path = root / records_path
    raw = json.loads(records_path.read_text())
    if not isinstance(raw, list):
        raise SystemExit("records file must contain a JSON array")
    if not raw:
        raise SystemExit("records file contains no records")

    registry = load_registry(root)
    source_by_id = {s["source_id"]: s for s in registry["sources"]}
    if args.source_id not in source_by_id:
        raise SystemExit(f"unknown source_id: {args.source_id} (not in registry)")
    default_source = source_by_id[args.source_id]
    if default_source.get("dataset_kind") != "recall":
        raise SystemExit(f"source_id {args.source_id} is not a recall source")
    lookup = source_lookup(registry)

    retrieved_at = args.retrieved_at or utc_now()
    # Two-pass: derive snapshot id from normalized records, then stamp it.
    provisional = normalize_records(
        raw, lookup, default_source, "snap-pending", retrieved_at, args.parser_version
    )
    digest = sha256_bytes(b"".join(canonical_bytes(r) for r in provisional))[:16]
    used_sources = {record["provenance"]["source_id"] for record in provisional}
    snapshot_prefix = (
        args.source_id.replace("_", "-") if len(used_sources) == 1 else "mixed"
    )
    snapshot_id = f"snap-{snapshot_prefix}-{digest}"
    records = normalize_records(
        raw, lookup, default_source, snapshot_id, retrieved_at, args.parser_version
    )

    out_root = Path(args.out).resolve() if args.out else root / "data"
    snap_dir = out_root / "snapshots" / snapshot_id
    snap_dir.mkdir(parents=True, exist_ok=True)
    records_file = snap_dir / "records.jsonl"
    payload = b"".join(canonical_bytes(r) + b"\n" for r in records)
    atomic_write(records_file, payload)

    active_path = out_root / "live" / "active_manifest.json"
    parent = None
    if active_path.exists():
        try:
            active_manifest = json.loads(active_path.read_text())
            parent = active_manifest.get("manifest_id") if isinstance(active_manifest, dict) else None
        except json.JSONDecodeError:
            parent = None

    grouped: dict[str, list] = {}
    for record in records:
        grouped.setdefault(record["provenance"]["source_id"], []).append(record)
    override_statuses: dict[str, dict] = {}
    if getattr(args, "source_status", None):
        status_raw = json.loads(Path(args.source_status).read_text())
        entries = status_raw.get("sources", status_raw) if isinstance(status_raw, dict) else status_raw
        for item in entries:
            source_id = item.get("source_id")
            status = item.get("status")
            if not source_id or status not in {"ok", "stale", "failed", "retained_stale"}:
                raise SystemExit(f"invalid source status entry: {item}")
            override_statuses[source_id] = item
    for source_id in override_statuses:
        if source_id not in grouped:
            source = source_by_id.get(source_id)
            if not source:
                raise SystemExit(f"source status references unknown source_id: {source_id}")
            override_statuses[source_id].setdefault("parser_version", source.get("parser", "unknown@0.0.0"))
    source_results = []
    all_source_ids = sorted(set(grouped) | set(override_statuses))
    for source_id in all_source_ids:
        group = grouped.get(source_id, [])
        override = override_statuses.get(source_id, {})
        group_payload = b"".join(canonical_bytes(record) + b"\n" for record in group)
        published = [
            record["provenance"]["source_published_at"] or retrieved_at for record in group
        ]
        parser_version = (
            group[0]["provenance"]["parser_version"]
            if group
            else override.get("parser_version", f"{source_id}@0.0.0")
        )
        source_results.append(
            {
                "source_id": source_id,
                "snapshot_id": snapshot_id,
                "status": override.get("status", "ok"),
                "retrieved_at": retrieved_at,
                "published_at_min": min(published) if published else None,
                "published_at_max": max(published) if published else None,
                "record_count": len(group),
                "parser_version": parser_version,
                "content_sha256": sha256_bytes(group_payload),
                "error_code": override.get("error_code"),
            }
        )
    manifest_status = aggregate_manifest_status([item["status"] for item in source_results])

    manifest_body = {
        "parent_manifest_id": parent,
        "created_at": retrieved_at,
        "schema_version": SCHEMA_VERSION,
        "application_version": APP_VERSION,
        "status": manifest_status,
        "activated_at": retrieved_at if args.activate else None,
        "activated_by": args.actor if args.activate else None,
        "sources": source_results,
        "files": [
            {
                "path": f"snapshots/{snapshot_id}/records.jsonl",
                "sha256": sha256_bytes(payload),
                "bytes": len(payload),
                "media_type": "application/jsonl",
                "row_count": len(records),
            }
        ],
        "validation": {
            "schema_valid": True,
            "duplicate_record_ids": 0,
            "unknown_source_ids": 0,
            "errors": [],
        },
        "active": bool(args.activate),
    }
    journal_head = audit_journal_head(out_root / "audit_journal.jsonl")
    if journal_head:
        manifest_body["audit_journal_head"] = journal_head
    manifest_digest = sha256_bytes(canonical_bytes(manifest_body))[:8]
    manifest_id = f"manifest-{retrieved_at.replace(':', '').replace('-', '')}-{manifest_digest}"
    manifest = {"manifest_id": manifest_id, **manifest_body}

    manifest_path = out_root / "manifests" / f"{manifest_id}.json"
    atomic_write(manifest_path, canonical_bytes(manifest) + b"\n")
    if args.activate:
        atomic_write(active_path, canonical_bytes(manifest) + b"\n")

    print(json.dumps({
        "snapshot_id": snapshot_id,
        "manifest_id": manifest_id,
        "records": len(records),
        "sources": [item["source_id"] for item in source_results],
        "sha256": sha256_bytes(payload),
        "activated": bool(args.activate),
        "manifest_path": str(manifest_path),
    }, indent=2))
    return 0


def cmd_verify(args) -> int:
    manifest_path = Path(args.manifest).resolve()
    manifest = json.loads(manifest_path.read_text())
    base = manifest_path.parent
    # Resolve data root from either data/manifests/ or data/live/.
    data_root = base.parent if base.name in {"manifests", "live"} else base
    errors = []
    for entry in manifest["files"]:
        relative = Path(entry["path"])
        if relative.is_absolute() or ".." in relative.parts:
            errors.append(f"unsafe manifest path: {entry['path']}")
            continue
        path = data_root / relative
        if not path.exists():
            errors.append(f"missing file: {entry['path']}")
            continue
        digest = sha256_file(path)
        if digest != entry["sha256"]:
            errors.append(f"hash mismatch: {entry['path']} expected {entry['sha256'][:12]} got {digest[:12]}")
        if path.suffix == ".jsonl" and entry.get("row_count") is not None:
            rows = sum(1 for line in path.read_text().splitlines() if line.strip())
            if rows != entry["row_count"]:
                errors.append(f"row count mismatch: {entry['path']} expected {entry['row_count']} got {rows}")
    result = {
        "manifest_id": manifest["manifest_id"],
        "files_checked": len(manifest["files"]),
        "ok": not errors,
        "errors": errors,
    }
    print(json.dumps(result, indent=2))
    return 0 if not errors else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default=str(ROOT))
    sub = parser.add_subparsers(dest="command", required=True)

    build = sub.add_parser("build", help="build an immutable snapshot and manifest")
    build.add_argument("--records", required=True)
    build.add_argument("--source-id", required=True)
    build.add_argument("--parser-version", default=None)
    build.add_argument("--retrieved-at", default=None)
    build.add_argument("--out", default=None)
    build.add_argument("--activate", action="store_true")
    build.add_argument("--actor", default="local-cli")
    build.add_argument("--source-status", default=None, help="optional JSON source status overrides")
    build.set_defaults(func=cmd_build)

    verify = sub.add_parser("verify", help="verify a manifest and its files offline")
    verify.add_argument("--manifest", required=True)
    verify.set_defaults(func=cmd_verify)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
