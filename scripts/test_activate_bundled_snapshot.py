import gzip
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import activate_bundled_snapshot as activator  # noqa: E402


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def write_manifest(path: Path, manifest: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(activator.canonical_bytes(manifest))


def create_bundle(root: Path, records: bytes, created_at: str = "2026-12-19T12:51:25Z") -> dict:
    relative = "snapshots/snap-test/records.jsonl"
    body = {
        "active": True,
        "created_at": created_at,
        "files": [
            {
                "path": relative,
                "sha256": sha256_bytes(records),
                "bytes": len(records),
                "row_count": records.count(b"\n"),
                "media_type": "application/jsonl",
            }
        ],
        "status": "ok",
    }
    manifest = {"manifest_id": "placeholder", **body}
    manifest["manifest_id"] = activator.expected_manifest_id(manifest)
    bundle = root / "deploy" / "bundled-snapshot"
    write_manifest(bundle / "manifest.json", manifest)
    gzip_path = bundle / "files" / (relative + ".gz")
    gzip_path.parent.mkdir(parents=True, exist_ok=True)
    gzip_path.write_bytes(gzip.compress(records, compresslevel=9, mtime=0))
    return manifest


class ActivationTests(unittest.TestCase):
    def test_activates_bundle_without_existing_active_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            records = b'{"id":"A"}\n{"id":"B"}\n'
            manifest = create_bundle(root, records)
            result = activator.activate_bundle(root)
            self.assertEqual(result["action"], "activated")
            self.assertTrue(result["changed"])
            self.assertEqual(result["manifest_id"], manifest["manifest_id"])
            self.assertEqual(
                (root / "data" / "snapshots" / "snap-test" / "records.jsonl").read_bytes(),
                records,
            )
            self.assertEqual(
                (root / "data" / "live" / "active_manifest.json").read_bytes(),
                activator.canonical_bytes(manifest),
            )
            self.assertEqual(
                json.loads(
                    (root / "data" / "manifests" / f"{manifest['manifest_id']}.json").read_text()
                ),
                manifest,
            )

    def test_repeated_activation_is_idempotent(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            manifest = create_bundle(root, b'{"id":"A"}\n')
            first = activator.activate_bundle(root)
            second = activator.activate_bundle(root)
            self.assertEqual(first["action"], "activated")
            self.assertEqual(second["action"], "already_active")
            self.assertFalse(second["changed"])

    def test_keeps_newer_server_side_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            create_bundle(root, b'{"id":"A"}\n', created_at="2026-12-19T12:51:25Z")
            newer_body = {
                "created_at": "2026-12-20T00:00:00Z",
                "files": [{"path": "snapshots/newer/records.jsonl", "sha256": "a" * 64}],
            }
            newer = {"manifest_id": "placeholder", **newer_body}
            newer["manifest_id"] = activator.expected_manifest_id(newer)
            active_path = root / "data" / "live" / "active_manifest.json"
            write_manifest(active_path, newer)
            before = active_path.read_bytes()
            result = activator.activate_bundle(root)
            self.assertEqual(result["action"], "kept_newer_active")
            self.assertEqual(result["manifest_id"], newer["manifest_id"])
            self.assertFalse(result["changed"])
            self.assertEqual(active_path.read_bytes(), before)

    def test_replaces_older_active_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            old_body = {
                "created_at": "2026-12-10T04:23:36Z",
                "files": [{"path": "snapshots/old/records.jsonl", "sha256": "a" * 64}],
            }
            old = {"manifest_id": "placeholder", **old_body}
            old["manifest_id"] = activator.expected_manifest_id(old)
            write_manifest(root / "data" / "live" / "active_manifest.json", old)
            manifest = create_bundle(root, b'{"id":"NEW"}\n')
            result = activator.activate_bundle(root)
            self.assertEqual(result["action"], "activated")
            self.assertEqual(result["previous_manifest_id"], old["manifest_id"])
            active = json.loads((root / "data" / "live" / "active_manifest.json").read_text())
            self.assertEqual(active["manifest_id"], manifest["manifest_id"])

    def test_tampered_snapshot_is_rejected_and_old_pointer_preserved(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            records = b'{"id":"A"}\n'
            create_bundle(root, records)
            active_path = root / "data" / "live" / "active_manifest.json"
            old_body = {
                "created_at": "2026-12-10T04:23:36Z",
                "files": [{"path": "snapshots/old/records.jsonl", "sha256": "a" * 64}],
            }
            old = {"manifest_id": "placeholder", **old_body}
            old["manifest_id"] = activator.expected_manifest_id(old)
            write_manifest(active_path, old)
            gzip_path = (
                root
                / "deploy"
                / "bundled-snapshot"
                / "files"
                / "snapshots"
                / "snap-test"
                / "records.jsonl.gz"
            )
            gzip_path.write_bytes(gzip.compress(b'{"id":"TAMPERED"}\n', mtime=0))
            with self.assertRaisesRegex(ValueError, "hash mismatch"):
                activator.activate_bundle(root)
            self.assertEqual(active_path.read_bytes(), activator.canonical_bytes(old))

    def test_corrupt_active_manifest_refuses_activation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            create_bundle(root, b'{"id":"A"}\n')
            active_path = root / "data" / "live" / "active_manifest.json"
            active_path.parent.mkdir(parents=True, exist_ok=True)
            active_path.write_text("{not json", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "not valid JSON"):
                activator.activate_bundle(root)
            self.assertEqual(active_path.read_text(encoding="utf-8"), "{not json")

    def test_rejects_manifest_id_mismatch_and_unsafe_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            create_bundle(root, b'{"id":"A"}\n')
            manifest_path = root / "deploy" / "bundled-snapshot" / "manifest.json"
            manifest = json.loads(manifest_path.read_text())
            manifest["manifest_id"] = "manifest-20261219T125125Z-deadbeef"
            write_manifest(manifest_path, manifest)
            with self.assertRaisesRegex(ValueError, "manifest id mismatch"):
                activator.activate_bundle(root)

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            create_bundle(root, b'{"id":"A"}\n')
            manifest_path = root / "deploy" / "bundled-snapshot" / "manifest.json"
            manifest = json.loads(manifest_path.read_text())
            manifest["files"][0]["path"] = "../escape.jsonl"
            manifest["manifest_id"] = activator.expected_manifest_id(manifest)
            write_manifest(manifest_path, manifest)
            with self.assertRaisesRegex(ValueError, "unsafe manifest path"):
                activator.activate_bundle(root)


if __name__ == "__main__":
    unittest.main()
