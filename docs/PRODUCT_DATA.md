# Product data contract

Nothing publishes unless it passes `schemas/products.schema.json` and
`scripts/validate_products.py`. The validator accepts a JSON array or a CSV.

```bash
python3 scripts/validate_products.py my_products.json
python3 scripts/validate_products.py my_products.csv
```

Exit code `0` means every record is valid. Non-zero lists every problem with the
record number, so a file can be fixed in one pass.

## Required fields

| Field | Rule |
|---|---|
| `source_id` | The agency's own identifier for the notice (≤200 chars) |
| `source_url` | Must start with `https://` — the official notice |
| `agency` | e.g. Malaysia NPRA, Philippines FDA, Singapore HSA |
| `category` | `Medicine`, `Cosmetic`, `Food` or `Medical Devices` |
| `product_name` | Name as printed on the package (≤300 chars) |
| `recall_date` | `YYYY-MM-DD`, a real date |
| `retrieved_at` | ISO timestamp ending in `Z` |

## Optional fields

`brand`, `registration_no`, `batch_no`, `hazard`, `notes`, and
`counterfeit` (boolean).

**Counterfeit is only `true` when the official notice itself says the product
is counterfeit.** A missing registration number is not evidence of
counterfeiting; it becomes an amber “could not verify” state in the app.

## Category labels in the UI

The app shows friendly labels; the data always stores the schema value.

| UI label | Stored value |
|---|---|
| Drugs | `Medicine` |
| Cosmetics | `Cosmetic` |
| Food | `Food` |
| Medical Devices | `Medical Devices` |

A sample file lives at `fixtures/products/sample.json`.
