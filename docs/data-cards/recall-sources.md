# Data Card — Recall Sources

## Sources

- Malaysia NPRA — retained snapshot; live HTML scraping disabled by source policy pending an official API/feed/permission.
- Philippines FDA — retained snapshot imported 2026-12-10 from the official WordPress REST API (14,492 advisory records, 2018–2026, fetched via Firecrawl); RSS sync disabled so recent-window syncs cannot overwrite the back-catalog.
- Singapore HSA — retained snapshot; live HTML scraping disabled by source policy pending an official API/feed/permission.
- Myanmar FDA — **recall coverage removed entirely on 2026-12-10**: the registry entry, demo records, and scraper parser were deleted, and MM is dropped from the citizen coverage list in `src/main.rs`. The source was quarantined on 2026-12-08 after a probe found hidden casino-spam links injected into the `fda.gov.mm` homepage and an incomplete TLS chain, and it never loaded a live record. Reintroduction requires a verified official source under the policy in `scrapers/README.md`. The World Bank Myanmar RTFP price source (`world_bank_mmr_rtfp`, MM) is a separate food-price source and is unaffected.

The reviewed catalog is `sources/registry.json`; the active import is wrapped in an immutable snapshot and manifest.

## What the data contains

`RecallRecord` fields: ID, product name, brand, category, registration number, batch number, agency, country, hazard, warning level, recall date, official source URL, localized summary, reporting steps, and optional provenance.

## Modes

- **Demo:** 6 seeded records across three agencies; no network or key required.
- **Live:** the current `data/live_recalls.json` import. The default live path is limited to permitted official APIs/feeds; retained snapshots remain for sources whose live route is disabled.
- **Snapshot:** records with per-record provenance and a manifest hash. Snapshot mode is the auditable path.

## Freshness

Per-source SLAs are declared in `sources/registry.json` (48–72 hours). Source health is exposed at `/api/sources` and `/sources`. A failed or disabled source must be shown, not hidden. Only permitted official APIs, RSS feeds, bulk downloads, or written-permission imports are enabled for live ingestion.

## Measured coverage (2026-12-10)

Reproduce with `python3 scripts/measure_data_card.py`:

- 6 demo records across 3 countries (2 each for MY, PH, SG) and 3 agencies;
- 6/6 records contain every required field (no missing product, registration,
  batch, agency, hazard, source URL, summary, or reporting steps);
- 0/6 demo seed records carry per-record provenance; snapshot builds add it
  (the snapshot round-trip is checked by `./benchmarks/run.sh`);
- 0/6 demo seed records carry translation metadata, so the UI reports
  `not_available` for non-English summaries rather than implying review;
- 5 configured sources: 3 recall sources and 2 price sources. The demo
  record counts above describe the offline demo seed file, not current
  public coverage.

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
