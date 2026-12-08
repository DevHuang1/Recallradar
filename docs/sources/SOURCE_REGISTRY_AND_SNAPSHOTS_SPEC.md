# Source Registry and Immutable Snapshots Specification

- **Status:** Partially implemented specification. Manifest resolution, hash verification, Evidence Passport, source-health API, recorded-decision replay, and correction proposal/resolution/publication are implemented; translation provenance, escalation states, and the full offline cabinet remain roadmap items.
- **Repository:** `recallradar-asean`
- **Scope:** Official recall, safety-alert, food-price, flood, and related public-data sources used by ASEAN Public Tools.

## 1. Goals

The layer must make every imported fact traceable to a source, retrieval event, parser version, normalized record, and immutable snapshot. It must support the current Rust/Axum backend, Python scraper pipeline, offline PWA/mobile bundles, and future Food prices & floods adapters.

A reviewer must be able to answer:

1. Which official source produced this record?
2. When was it retrieved and published?
3. Which parser and schema version transformed it?
4. Which exact bytes were used by the application?
5. Which manifest was active when the user saw the answer?
6. Can the result be replayed offline without network access?

## 2. Non-goals

This layer is not a blockchain, a legal certification system, or a guarantee that an upstream source is correct. Hashes prove content identity and change detection; they do not prove truth. The system must retain the original source URL, licensing/access note, and freshness limitations.

## 3. Canonical directory layout

```text
sources/
  registry.json
  source-registry.schema.json
  adapters/
    myanmar-fda.yaml
    malaysia-npra.yaml
    philippines-fda.yaml
    singapore-hsa.yaml
    pricecatcher.yaml
    adinet.yaml
    world-bank-rtfp.yaml
  contracts/
    recall-record.schema.json
    price-observation.schema.json

data/
  snapshots/
    <snapshot_id>/
      records.jsonl
      raw/
      manifest.json
      checksums.sha256
  manifests/
    <manifest_id>.json
  live/
    active_manifest.json

benchmarks/
  ...
```

The current `data/asean_recalls.json` and `data/live_recalls.json` remain supported during migration. The adapter writer must first write a new snapshot and manifest, then atomically replace `data/live/active_manifest.json`.

## 4. Source registry contract

`source-registry.json` is a reviewed catalog of permitted upstream sources. It is configuration, not runtime state. Changes require code review.

Each source entry contains:

- stable `source_id`;
- agency/provider and country code;
- dataset kind;
- canonical URL and optional feed/detail URLs;
- access method and parser entrypoint;
- expected format and schema version;
- allowed freshness interval;
- licensing/access note;
- PII and retention classification;
- enabled flag.

A source ID must never be reused for a different agency or dataset. If an agency changes its feed contract, increment `contract_version` and keep the old adapter for historical replay.

## 5. Import pipeline

```text
registry validation
      ↓
fetch raw response(s)
      ↓
record request metadata + response hash
      ↓
parse with pinned adapter
      ↓
normalize into canonical contract
      ↓
validate records
      ↓
write snapshot directory
      ↓
write manifest and checksums
      ↓
run benchmark/regression checks
      ↓
atomic activate manifest
```

### 5.1 Fetch rules

- Use HTTPS unless an explicit reviewed exception exists.
- Record URL, HTTP status, content type, retrieval timestamp, ETag, Last-Modified, and response hash when available.
- Store raw bytes only when licensing and retention policy permit it. Otherwise store the URL, metadata, and normalized record hash.
- A failed source must never delete its previous successful records.
- A partial run may activate only if the manifest explicitly records the failed source and the application exposes stale-data status.
- If every selected source fails, leave the active manifest untouched.

### 5.2 Normalization rules

Every normalized record receives:

- stable `record_id`;
- `source_id`;
- canonical source URL;
- publication and retrieval timestamps;
- parser and normalization versions;
- content hash;
- source snapshot ID;
- original-language text where available;
- explicit missing/unknown values rather than fabricated values.

For recall records, preserve the existing fields in `src/models.rs` and add provenance as a nested object to avoid breaking the mobile/PWA clients during migration.

## 6. Snapshot and manifest rules

A snapshot is immutable once written. Its directory name is a content-addressed or UUID-like stable `snapshot_id`; its manifest includes hashes for every file.

The manifest must include:

- `manifest_id` and creation time;
- schema and application version;
- source entries with status, counts, retrieval metadata, parser version, and hash;
- files with path, byte count, SHA-256, media type, and row count where applicable;
- validation summary;
- failed sources and retained-stale sources;
- optional parent manifest for lineage;
- activation status and operator/automation identity.

Use canonical JSON serialization for hashes: UTF-8, sorted object keys, no insignificant whitespace, and UTF-8 LF line endings. For JSONL, hash the exact file bytes after final newline normalization.

## 7. Atomic activation

1. Create the snapshot in a new directory.
2. Validate every file against its schema.
3. Compute all hashes.
4. Write `data/manifests/<manifest_id>.json`.
5. `fsync` the manifest and containing directory where supported.
6. Write `data/live/active_manifest.json.tmp`.
7. Validate the temporary pointer.
8. Rename it to `active_manifest.json` with atomic replace.
9. Keep the previous manifest ID in `parent_manifest_id`.

Readers load the active pointer once per request or cache it with an explicit reload operation. They never read a partially written snapshot.

## 8. Failure, freshness, and stale-data behavior

Each source has `freshness_sla_hours`. The API must expose:

- `ok` when the latest successful import is within SLA;
- `stale` when the last successful import exists but exceeds SLA;
- `error` when no successful import exists;
- `partial` when some sources succeeded and others failed.

The user interface must show the status beside the source name. A stale record may remain usable for verification, but the response must say that the source is stale and show its last successful retrieval.

## 9. API integration

Extend `GET /api/meta` with:

```json
{
  "active_manifest_id": "manifest-2026-12-07T020000Z",
  "manifest_sha256": "...",
  "snapshot_count": 42,
  "sources": [
    {
      "source_id": "malaysia_npra",
      "status": "ok",
      "last_success_at": "2026-12-07T02:00:00Z",
      "record_count": 12,
      "snapshot_id": "snap-...",
      "parser_version": "malaysia-npra@1.2.0",
      "source_url": "https://..."
    }
  ]
}
```

Extend match responses with `manifest_id`, `record_ids`, and provenance objects. Existing clients may ignore the new fields.

## 10. Security and privacy

- Never put API keys, cookies, bearer tokens, or personal data in manifests.
- Hash session/input identifiers with a rotating server-side salt.
- Do not retain original label images by default.
- Treat upstream HTML/PDF as untrusted input.
- Sanitize rendered source text before inserting it into HTML or A2UI payloads.
- Maintain `SECURITY.md` and a documented retention schedule.

## 11. Testing and acceptance criteria

The implementation is accepted when:

- registry and manifest files validate against the published schemas;
- a clean clone can build a fixture snapshot without network access;
- two runs over identical bytes produce identical file hashes;
- changing one source byte changes the expected hash and manifest lineage;
- a failed adapter leaves the last successful source records active;
- a partial run exposes stale/error status in `/api/meta`;
- `POST /api/match` returns the manifest ID and exact record IDs used;
- offline PWA/mobile fixtures can replay a match from a pinned manifest;
- CI rejects malformed records, unknown source IDs, duplicate record IDs, and unverifiable hashes.

## 12. Migration sequence

1. Add schemas and provenance fields as optional fields in Rust models.
2. Add a registry loader and validator.
3. Wrap each Python scraper output in a snapshot writer.
4. Generate a manifest for the current demo dataset.
5. Change the server to resolve the active manifest while preserving `DATA_MODE=demo`.
6. Add provenance to `/api/meta`, `/api/match`, and scan responses.
7. Add offline fixtures and replay tests.
8. Remove direct reads of loose live files only after the migration tests pass.
