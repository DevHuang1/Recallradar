#!/usr/bin/env python3
"""Activate the compressed snapshot bundled in the git repository.

The repository carries one verified snapshot bundle under
deploy/bundled-snapshot/ so a git-pull deployment can update recall records
without committing the uncompressed snapshot or copying server state. The
runtime container calls this script from deploy/start-app.sh before starting
the app; it can also be run manually on the VPS.

Safety rules:
- Never downgrade a newer server-side active manifest (for example after a
  correction publication made on the server).
- Verify the bundled manifest id, gzip file SHA-256, byte size and JSONL row
  count before replacing the active pointer.
- Refuse to hide a corrupt active manifest or a tampered active snapshot.
- Write the snapshot file, manifest copy and active pointer atomically.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATA_DIR = Path("data")
DEFAULT_BUNDLE_DIR = Path("deploy") / "bundled-snapshot"


def canonical_bytes(value) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def expected_manifest_id(manifest: dict) -> str:
    created_at = manifest.get("created_at")
    manifest_id = manifest.get("manifest_id")
    if not isinstance(created_at, str) or not created_at:
        raise ValueError("manifest is missing created_at")
    if not isinstance(manifest_id, str) or not manifest_id:
        raise ValueError("manifest is missing manifest_id")
    body = {key: value for key, value in manifest.items() if key != "manifest_id"}
    digest = sha256_bytes(canonical_bytes(body))[:8]
    compact = created_at.replace(":", "").replace("-", "")
    return f"manifest-{compact}-{digest}"


def validate_manifest(manifest: dict) -> None:
    if not isinstance(manifest, dict):
        raise ValueError("manifest must be a JSON object")
    actual = manifest.get("manifest_id")
    expected = expected_manifest_id(manifest)
    if actual != expected:
        raise ValueError(f"manifest id mismatch: expected {expected}, found {actual}")
    files = manifest.get("files")
    if not isinstance(files, list) or not files:
        raise ValueError("manifest contains no files array")
    for entry in files:
        if not isinstance(entry, dict):
            raise ValueError("manifest file entry must be an object")
        if not isinstance(entry.get("path"), str) or not entry["path"]:
            raise ValueError("manifest file entry is missing path")
        if not isinstance(entry.get("sha256"), str) or len(entry["sha256"]) != 64:
            raise ValueError(f"manifest file entry {entry.get('path')} is missing sha256")
        safe_relative_path(entry["path"])


def safe_relative_path(value: str) -> Path:
    candidate = Path(value)
    if candidate.is_absolute() or ".." in candidate.parts or not candidate.parts:
        raise ValueError(f"unsafe manifest path: {value}")
    return candidate


def atomic_write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(dir=str(path.parent), prefix=".tmp-")
    temp_path = Path(temp_name)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_path, path)
    finally:
        if temp_path.exists():
            temp_path.unlink()


def install_snapshot_file(gzip_path: Path, target_path: Path, entry: dict) -> None:
    if not gzip_path.is_file():
        raise ValueError(f"bundled snapshot file missing: {gzip_path}")
    target_path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(dir=str(target_path.parent), prefix=".tmp-")
    temp_path = Path(temp_name)
    digest = hashlib.sha256()
    byte_count = 0
    row_count = 0
    try:
        with os.fdopen(fd, "wb") as output, gzip.open(gzip_path, "rb") as source:
            while True:
                chunk = source.read(1 << 20)
                if not chunk:
                    break
                digest.update(chunk)
                byte_count += len(chunk)
                row_count += chunk.count(b"\n")
                output.write(chunk)
            output.flush()
            os.fsync(output.fileno())
        expected_hash = entry["sha256"]
        actual_hash = digest.hexdigest()
        if actual_hash != expected_hash:
            raise ValueError(
                f"snapshot hash mismatch for {entry['path']}: expected {expected_hash[:12]}, got {actual_hash[:12]}"
            )
        expected_bytes = entry.get("bytes")
        if expected_bytes is not None and byte_count != expected_bytes:
            raise ValueError(
                f"snapshot byte size mismatch for {entry['path']}: expected {expected_bytes}, got {byte_count}"
            )
        expected_rows = entry.get("row_count")
        if entry["path"].endswith(".jsonl") and expected_rows is not None and row_count != expected_rows:
            raise ValueError(
                f"snapshot row count mismatch for {entry['path']}: expected {expected_rows}, got {row_count}"
            )
        os.replace(temp_path, target_path)
    finally:
        if temp_path.exists():
            temp_path.unlink()


def read_active_manifest(root: Path) -> dict | None:
    active_path = root / DEFAULT_DATA_DIR / "live" / "active_manifest.json"
    if not active_path.exists():
        return None
    try:
        manifest = json.loads(active_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        raise ValueError(f"active manifest is not valid JSON; refusing to overwrite: {active_path}") from error
    if not isinstance(manifest, dict) or not isinstance(manifest.get("manifest_id"), str):
        raise ValueError("active manifest is missing manifest_id; refusing to overwrite")
    if not isinstance(manifest.get("created_at"), str) or not manifest["created_at"]:
        raise ValueError("active manifest is missing created_at; refusing to overwrite")
    return manifest


def verify_installed_file(root: Path, entry: dict) -> None:
    relative = safe_relative_path(entry["path"])
    target = root / DEFAULT_DATA_DIR / relative
    if not target.is_file():
        raise ValueError(f"active snapshot file is missing: {relative}")
    if sha256_file(target) != entry["sha256"]:
        raise ValueError(f"active snapshot hash mismatch: {relative}")


def activate_bundle(root: Path, bundle_dir: Path | None = None) -> dict:
    root = root.resolve()
    bundle = bundle_dir or (root / DEFAULT_BUNDLE_DIR)
    manifest_path = bundle / "manifest.json"
    if not manifest_path.is_file():
        raise ValueError(f"bundled snapshot manifest missing: {manifest_path}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    validate_manifest(manifest)
    manifest_id = manifest["manifest_id"]
    active = read_active_manifest(root)

    if active is not None:
        active_id = active["manifest_id"]
        if active_id == manifest_id:
            for entry in manifest["files"]:
                verify_installed_file(root, entry)
            return {
                "action": "already_active",
                "manifest_id": manifest_id,
                "changed": False,
            }
        if active["created_at"] >= manifest["created_at"]:
            return {
                "action": "kept_newer_active",
                "manifest_id": active_id,
                "bundle_manifest_id": manifest_id,
                "changed": False,
            }

    for entry in manifest["files"]:
        relative = safe_relative_path(entry["path"])
        bundle_file = bundle / "files" / (relative.as_posix() + ".gz")
        target_path = root / DEFAULT_DATA_DIR / relative
        install_snapshot_file(bundle_file, target_path, entry)

    manifest_bytes = canonical_bytes(manifest)
    manifest_copy = root / DEFAULT_DATA_DIR / "manifests" / f"{manifest_id}.json"
    atomic_write_bytes(manifest_copy, manifest_bytes + b"\n")
    active_path = root / DEFAULT_DATA_DIR / "live" / "active_manifest.json"
    atomic_write_bytes(active_path, manifest_bytes)

    return {
        "action": "activated",
        "manifest_id": manifest_id,
        "previous_manifest_id": active["manifest_id"] if active else None,
        "files": len(manifest["files"]),
        "changed": True,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default=str(ROOT))
    parser.add_argument("--bundle", default=None)
    args = parser.parse_args()
    root = Path(args.root).resolve()
    bundle = Path(args.bundle).resolve() if args.bundle else None
    result = activate_bundle(root, bundle)
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
