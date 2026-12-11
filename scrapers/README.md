# ASEAN Regulatory Scraper Pipeline

`sync_recalls.py` fetches official recall notices, normalizes them into the
`RecallRecord` schema in `../src/models.rs`, and writes `../data/live_recalls.json`.
It uses only the Python standard library by default.

## Source Policy

The default live path uses **only official APIs, RSS feeds, bulk downloads, or
written permission**. Direct HTML/PDF scraping is disabled in the default sync.

| Source | Live ingestion | Reason |
|---|---|---|
| Philippines FDA | Disabled (retained snapshot) | WP-API back-catalog imported 2026-12-10 (14,492 records via Firecrawl from the official WordPress API, categories 5/6/13). RSS sync is disabled so recent-window syncs cannot overwrite the back-catalog; refresh by repeating the WP-API pull and rebuilding the snapshot. The published RSS feeds remain the fallback channel. |
| Malaysia NPRA | Disabled | HTML table scraping is not an official API/feed. Existing normalized snapshot is retained until a permitted route is verified. |
| Singapore HSA | Disabled | HTML card/detail scraping is not an official API/feed. Existing normalized snapshot is retained until a permitted route is verified. |

HTML/PDF parsers remain in the repository for fixture tests and manually
permissioned snapshot imports. They are not part of the default live run.

## Usage

```bash
# Preview without writing data or sync_status.json
python3 scrapers/sync_recalls.py --dry-run --only "Malaysia NPRA" --verbose

# Full run
python3 scrapers/sync_recalls.py

# Only the permitted live source
python3 scrapers/sync_recalls.py --only PH

# HTML/PDF parsers are retained for fixtures and manually permissioned imports.
# They are disabled in the default live selection.
# A permissioned manual import must opt in explicitly:
python3 scrapers/sync_recalls.py --only MY --allow-disabled --dry-run
```

Every run prints a JSON summary. The process exits `0` for `ok`/`partial` and `1` when every selected source failed.

## Normalization Contract

Every scraped record conforms to `RecallRecord`:

```json
{
  "id": "SYNC-MY-...",
  "product_name": "...",
  "brand": "...",
  "category": "Food | Medicine | Cosmetic",
  "registration_no": "...",
  "batch_no": "...",
  "agency": "Malaysia NPRA",
  "country_code": "MY",
  "hazard_substance": "...",
  "warning_level": "Official public alert",
  "recall_date": "2026-11-19",
  "official_source_url": "https://...",
  "plain_language_summary": {
    "en": "...", "my": "...", "ms": "...", "th": "...", "fil": "..."
  },
  "reporting_steps": ["...", "...", "..."]
}
```

Records are written with a temp-file + `os.replace` atomic write.

## Failure and merge behavior

- A source that fails to fetch or parse **never removes that agency's existing records**.
- Successful agencies replace only their own agency records.
- If every selected source fails, `data/live_recalls.json` is left untouched.
- `data/sync_status.json` is written even on failure, with per-source errors.
- `last_success_unix` for a failed source is preserved from the previous status file.
- On a partial failure, the global `last_success_unix` is not advanced.

### Status file contract

```json
{
  "status": "ok | partial | error",
  "last_run_unix": 1795440000,
  "last_success_unix": 1795440000,
  "errors": [],
  "record_count": 42,
  "sources": {
    "Philippines FDA": {
      "agency": "Philippines FDA",
      "country_code": "PH",
      "status": "ok",
      "last_success_unix": 1795440000,
      "source_url": "https://www.fda.gov.ph/feed/",
      "records": 12,
      "errors": []
    }
  }
}
```

The citizen freshness badge and `/admin.html` ops console read this file through `/api/meta`
and `/api/admin/state`.

## Tests

```bash
python3 -m unittest discover -s scrapers -p "test_*.py"
```

Fixtures under `scrapers/fixtures/` cover NPRA tables, the Philippines RSS feed,
and HSA announcement cards.
