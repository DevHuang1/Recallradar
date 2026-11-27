# ASEAN Regulatory Scraper Pipeline

`sync_recalls.py` fetches official recall notices, normalizes them into the
`RecallRecord` schema in `../src/models.rs`, and writes `../data/live_recalls.json`.
It uses only the Python standard library by default.

## Target Official Sources

1. **Myanmar FDA** — recall announcements from `https://www.fda.gov.mm/`. Alerts are PDF-based, so install the optional `pypdf` dependency to extract text.
2. **Malaysia NPRA** — cancelled notified cosmetic tables from the NPRA safety-information page.
3. **Philippines FDA** — the official WordPress RSS feed (`https://www.fda.gov.ph/feed/`), filtered to recall and safety advisories.
4. **Singapore HSA** — product recall and safety alert cards from `https://www.hsa.gov.sg/announcements`. The importer reads each notice's detail table when present, preserving recall dates and registration numbers and creating a record for each listed batch.

ASEAN PMAS and WHO alerts can be added as further `Source` entries in `sync_recalls.py`.

## Usage

```bash
# Preview without writing data or sync_status.json
python3 scrapers/sync_recalls.py --dry-run --only "Malaysia NPRA" --verbose

# Full run
python3 scrapers/sync_recalls.py

# Only specific agencies (agency names or country codes)
python3 scrapers/sync_recalls.py --only MY,SG

# Myanmar PDF extraction (optional)
python3 -m pip install -r scrapers/requirements.txt

# Only if a government site presents an incomplete certificate chain
python3 scrapers/sync_recalls.py --dry-run --only "Myanmar FDA" --insecure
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
HSA announcement cards, Myanmar listing/detail extraction, and Myanmar alert text.
