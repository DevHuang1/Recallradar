#!/usr/bin/env python3
"""Export and verify a self-contained offline audit bundle.

Examples:
  python3 scripts/audit_bundle.py export --root . --out /tmp/asean-bundle
  python3 scripts/audit_bundle.py verify --bundle /tmp/asean-bundle
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def safe_relative(value: str) -> Path:
    path = Path(value)
    if path.is_absolute() or ".." in path.parts:
        raise SystemExit(f"unsafe bundle-relative path: {value}")
    return path


def copy_file(src: Path, bundle: Path, relative: str, required: bool = False) -> dict | None:
    if not src.exists():
        if required:
            raise SystemExit(f"required audit artifact is missing: {src}")
        return None
    destination = bundle / safe_relative(relative)
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, destination)
    return {"path": relative, "sha256": sha256(destination), "bytes": destination.stat().st_size}


def load_active(root: Path) -> tuple[dict, Path]:
    path = root / "data" / "live" / "active_manifest.json"
    if not path.exists():
        raise SystemExit(f"active manifest is missing: {path}")
    return json.loads(path.read_text(encoding="utf-8")), path


def export_bundle(args: argparse.Namespace) -> int:
    root = Path(args.root).resolve()
    project = Path(args.project_root or root).resolve()
    bundle = Path(args.out).resolve()
    if bundle.exists():
        shutil.rmtree(bundle)
    bundle.mkdir(parents=True)
    manifest, manifest_path = load_active(root)
    artifacts: list[dict] = []

    def add(src: Path, relative: str, required: bool = False) -> None:
        item = copy_file(src, bundle, relative, required)
        if item:
            artifacts.append(item)

    add(manifest_path, "data/live/active_manifest.json", True)
    for entry in manifest.get("files", []):
        rel = entry["path"]
        add(root / "data" / rel, f"data/{rel}", True)
    add(root / "data" / "audit_events.jsonl", "data/audit_events.jsonl")
    add(root / "data" / "audit_journal.jsonl", "data/audit_journal.jsonl")
    add(root / "data" / "regulator_signoffs.json", "data/regulator_signoffs.json")
    add(root / "data" / "correction_proposals.json", "data/correction_proposals.json")
    add(root / "data" / "passports.json", "data/passports.json")
    add(root / "data" / "sync_status.json", "data/sync_status.json")
    add(project / "sources" / "registry.json", "sources/registry.json", True)
    add(project / "scripts" / "replay.py", "tools/replay.py")
    add(project / "scripts" / "audit_bundle.py", "tools/audit_bundle.py")
    add(project / "docs" / "REPLAY.md", "docs/REPLAY.md")

    for directory in ("schemas", "benchmarks"):
        source_dir = project / directory
        if source_dir.exists():
            for src in sorted(source_dir.rglob("*")):
                if not src.is_file():
                    continue
                if "__pycache__" in src.parts or src.name == ".DS_Store":
                    continue
                add(src, str(Path(directory) / src.relative_to(source_dir)))

    source_registry = {}
    registry_path = project / "sources" / "registry.json"
    if registry_path.exists():
        source_registry = json.loads(registry_path.read_text(encoding="utf-8"))
    country_by_source = {
        source.get("source_id"): source.get("country_code")
        for source in source_registry.get("sources", [])
    }
    slas = [
        source.get("freshness_sla_hours")
        for source in source_registry.get("sources", [])
        if isinstance(source.get("freshness_sla_hours"), int)
    ]
    manifest_bytes = manifest_path.read_bytes()
    cabinet = {
        "cabinet_version": "1.0.0",
        "created_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "expires_at": None,
        "manifest_id": manifest.get("manifest_id"),
        "manifest_sha256": hashlib.sha256(manifest_bytes).hexdigest(),
        "manifest_status": manifest.get("status"),
        "supported_countries": sorted(
            {
                country_by_source.get(source.get("source_id"))
                for source in manifest.get("sources", [])
                if country_by_source.get(source.get("source_id"))
            }
        ),
        "maximum_freshness_sla_hours": max(slas) if slas else None,
        "maximum_data_age_hours": max(slas) if slas else None,
        "hash_integrity_only": True,
        "digital_signature": None,
        "note": "Hashes prove byte identity and detect changes. This cabinet is not digitally signed.",
        "source_health": [
            {
                "source_id": source.get("source_id"),
                "status": source.get("status"),
                "record_count": source.get("record_count"),
                "parser_version": source.get("parser_version"),
                "snapshot_id": source.get("snapshot_id"),
            }
            for source in manifest.get("sources", [])
        ],
        "artifacts": artifacts,
        "verification": {
            "manifest_file": "data/live/active_manifest.json",
            "snapshot_files": [f"data/{entry['path']}" for entry in manifest.get("files", [])],
            "verify_command": "sh verify.sh",
        },
    }
    cabinet_path = bundle / "cabinet.json"
    cabinet_path.write_text(json.dumps(cabinet, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    verify_path = bundle / "verify.sh"
    verify_path.write_text(
        "#!/usr/bin/env sh\n"
        "set -eu\n"
        'DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)\n'
        'exec python3 "$DIR/tools/audit_bundle.py" verify --bundle "$DIR"\n',
        encoding="utf-8",
    )
    verify_path.chmod(0o755)
    for artifact in (cabinet_path, verify_path):
        artifacts.append(
            {
                "path": str(artifact.relative_to(bundle)),
                "sha256": sha256(artifact),
                "bytes": artifact.stat().st_size,
            }
        )

    bundle_info = {
        "bundle_version": "1.0.0",
        "manifest_id": manifest.get("manifest_id"),
        "manifest_status": manifest.get("status"),
        "artifacts": artifacts,
        "verification": {
            "manifest_file": "data/live/active_manifest.json",
            "snapshot_files": [f"data/{entry['path']}" for entry in manifest.get("files", [])],
        },
    }
    (bundle / "bundle_manifest.json").write_text(
        json.dumps(bundle_info, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    print(json.dumps({"bundle": str(bundle), "manifest_id": bundle_info["manifest_id"], "artifacts": len(artifacts)}, indent=2))
    return 0




GENESIS_HASH = "0" * 64


def verify_journal(path: Path) -> list[str]:
    errors: list[str] = []
    previous = GENESIS_HASH
    for index, line in enumerate(path.read_text(encoding="utf-8").splitlines()):
        if not line.strip():
            continue
        try:
            entry = json.loads(line)
        except json.JSONDecodeError as error:
            errors.append(f"audit journal line {index + 1} is not JSON: {error}")
            continue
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
        canonical = json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        expected = hashlib.sha256(canonical).hexdigest()
        if entry.get("seq") != index + 1 or entry.get("prev_hash") != previous or entry.get("entry_hash") != expected:
            errors.append(f"audit journal chain broken at entry {index + 1}")
        previous = expected
    return errors

def verify_bundle(args: argparse.Namespace) -> int:
    bundle = Path(args.bundle).resolve()
    errors: list[str] = []
    info_path = bundle / "bundle_manifest.json"
    if not info_path.exists():
        errors.append("bundle_manifest.json is missing")
        print(json.dumps({"ok": False, "errors": errors}, indent=2))
        return 1
    info = json.loads(info_path.read_text(encoding="utf-8"))
    for artifact in info.get("artifacts", []):
        try:
            relative = safe_relative(artifact["path"])
        except SystemExit as error:
            errors.append(str(error))
            continue
        path = bundle / relative
        if not path.exists():
            errors.append(f"missing artifact: {artifact['path']}")
        elif sha256(path) != artifact["sha256"]:
            errors.append(f"hash mismatch: {artifact['path']}")
    try:
        manifest_relative = safe_relative(info["verification"]["manifest_file"])
    except (KeyError, SystemExit) as error:
        errors.append(f"invalid manifest_file reference: {error}")
        manifest_relative = None
    manifest_path = bundle / manifest_relative if manifest_relative else None
    if manifest_path and manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest.get("manifest_id") != info.get("manifest_id"):
            errors.append("bundle manifest ID does not match active manifest")
        for entry in manifest.get("files", []):
            try:
                relative = safe_relative(entry["path"])
            except SystemExit as error:
                errors.append(str(error))
                continue
            path = bundle / "data" / relative
            if not path.exists():
                errors.append(f"manifest file missing: {entry['path']}")
            elif sha256(path) != entry.get("sha256"):
                errors.append(f"manifest hash mismatch: {entry['path']}")
    journal_path = bundle / "data" / "audit_journal.jsonl"
    if journal_path.exists():
        errors.extend(verify_journal(journal_path))
    result = {"ok": not errors, "manifest_id": info.get("manifest_id"), "errors": errors}
    print(json.dumps(result, indent=2))
    return 0 if not errors else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    export = sub.add_parser("export")
    export.add_argument("--root", default=".")
    export.add_argument("--project-root", default=None)
    export.add_argument("--out", required=True)
    export.set_defaults(func=export_bundle)
    verify = sub.add_parser("verify")
    verify.add_argument("--bundle", required=True)
    verify.set_defaults(func=verify_bundle)
    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
