# Data Card — Recall Sources

## Sources

- Malaysia NPRA — retained snapshot; live HTML scraping disabled by source policy pending an official API/feed/permission.
- Philippines FDA — official RSS advisory feeds; direct requests may be blocked by the publisher WAF, and failed syncs retain existing records.
- Singapore HSA — retained snapshot; live HTML scraping disabled by source policy pending an official API/feed/permission.
- Myanmar FDA — **quarantined on 2026-12-08** after the previous domain returned unrelated content. No live records are ingested from it until an official replacement URL is verified.

The reviewed catalog is `sources/registry.json`; the active import is wrapped in an immutable snapshot and manifest.

## What the data contains

`RecallRecord` fields: ID, product name, brand, category, registration number, batch number, agency, country, hazard, warning level, recall date, official source URL, localized summary, reporting steps, and optional provenance.

## Modes

- **Demo:** 8 seeded records across four agencies; no network or key required.
- **Live:** the current `data/live_recalls.json` import. The default live path is limited to permitted official APIs/feeds; retained snapshots remain for sources whose live route is disabled.
- **Snapshot:** records with per-record provenance and a manifest hash. Snapshot mode is the auditable path.

## Freshness

Per-source SLAs are declared in `sources/registry.json` (48–72 hours). Source health is exposed at `/api/sources` and `/sources`. A missing, failed, disabled, or quarantined source must be shown, not hidden. Only permitted official APIs, RSS feeds, bulk downloads, or written-permission imports are enabled for live ingestion.

## Measured coverage (2026-12-08)

Reproduce with `python3 scripts/measure_data_card.py`:

- 8 demo records across 4 countries (2 each for MM, MY, PH, SG) and 4 agencies;
- 8/8 records contain every required field (no missing product, registration,
  batch, agency, hazard, source URL, summary, or reporting steps);
- 0/8 demo seed records carry per-record provenance; snapshot builds add it
  (the snapshot round-trip is checked by `./benchmarks/run.sh`);
- 0/8 demo seed records carry translation metadata, so the UI reports
  `not_available` for non-English summaries rather than implying review;
- 6 configured sources: 4 recall sources and 2 price sources.

These are demo-seed coverage facts, not live ASEAN coverage. Live coverage is
whatever the active manifest contains and is exposed at `/api/sources`.

## Known limitations

- Coverage is limited to notices exposed by the configured pages/feeds.
- A batch field can be empty; the matcher then cannot confirm a batch.
- Agency pages change layout and can fail parsing.
- The absence of a record does **not** prove a product is safe.
- Demo records are illustrative and must be labelled as demo.

## License and retention

Official public notices; retain normalized metadata and source links. Do not store raw label images or citizen identity. See the registry `license_or_access_note` fields.

## Provenance

Every snapshot record can carry `source_id`, `snapshot_id`, `record_sha256`, source publication/retrieval times, parser version, normalization version, and `raw_retained`.

Optional `translation_metadata` may record per-language status (`official`, `human_reviewed`, `machine_translated`, `fallback`, `not_available`), source language, reviewer, review time, and note. Missing non-English metadata defaults to `not_available`; it is not treated as reviewed.

## Verification

- `python3 scripts/snapshot.py verify --manifest data/live/active_manifest.json`
- `./benchmarks/run.sh`
- `cargo test --locked`
