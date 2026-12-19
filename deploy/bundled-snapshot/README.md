# Bundled recall snapshot

This directory carries a compressed copy of the active immutable snapshot so a
git-based deployment can update recall records without uploading server state.

- Manifest: `manifest.json` (`manifest-20261219T125125Z-fc9ab6e3`, 23,696 records)
- Compressed records: `files/snapshots/snap-mixed-3da258aba53f3ebf/records.jsonl.gz`
- Runtime activation: `scripts/activate_bundled_snapshot.py` is called by
  `deploy/start-app.sh`. It verifies the manifest id, SHA-256, byte size and row
  count before atomically updating `data/snapshots/`, `data/manifests/` and
  `data/live/active_manifest.json`. It never overwrites a newer active manifest.
- The uncompressed `data/` snapshot files stay gitignored.
