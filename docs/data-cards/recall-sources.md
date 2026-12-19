# Data Card — Recall Sources

## Sources

- Malaysia NPRA — retained snapshot with **370 records** (197 cosmetic cancellation records plus 173 registered-product recall rows with batch and reason from the official NPRA Product Recall table, retrieved via web.archive.org; no direct npra.gov.my scraping). On 2026-12-19 the `data.gov.my` CC BY 4.0 `cosmetic_notifications_cancelled` dataset was reviewed (125 rows); 93 rows were already represented in the snapshot and the 32 unmatched rows were not imported because the dataset has no recall date column and a date is never invented.
- Philippines FDA — retained snapshot: back-catalog imported 2026-12-10 from the official WordPress REST API and refreshed offline on 2026-12-19 from the official `List of Unregistered Health Products` workbook. The active snapshot has **23,096 Philippines FDA product records** across **15,338 official FDA notice URLs** (2018–2026): the earlier 21,950 workbook-matched records plus **1,146 product records** (1,139 Medical Devices, 5 Medicine, 2 Cosmetic cross-posted warnings) from 846 official Device Advisories (category 11; 1,000 posts, 2018-08-15 to 2026-12-17) imported through the public WordPress REST API. Only direct recall/unregistered/unnotified/banned/adulterated/counterfeit warnings were kept; lifting, termination, clarification, expired-registration, misbranded, generic class and administrative notices were excluded. Product names are taken verbatim from official titles or numbered/bulleted content lists. Workbook rows that could not be tied to an existing official FDA notice URL (including 478 Device Advisories rows) were not imported. RSS sync disabled so recent-window syncs cannot overwrite the back-catalog.
- Singapore HSA — retained snapshot with **230 records**: 7 original batch-level recall records plus 223 HSA product recalls and direct product safety actions (2007–2026) with official HSA notice links, fetched through the non-government Pipeworx `sg-hsa-recalls` gateway; general drug-safety risk summaries were excluded. No direct hsa.gov.sg scraping was used.
- Malaysia NPRA and Singapore HSA registered-product CSVs are registration lists, not recall warnings, and are not imported as recall data.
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
