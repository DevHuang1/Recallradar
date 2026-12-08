# Data Card — World Bank Myanmar RTFP

## Source

World Bank Microdata Library, `MMR_2021_RTFP_v02_M`, built from WFP and FAO market data. Snapshot used by the monitor: `frontend/monitor/myanmar.json`.

## What the data is

Modeled monthly food-price estimates by product and market. It is **not** observed retail quotes.

## Coverage in the app

- 301 markets in the source release.
- 205 markets with estimates.
- 6 staples.
- 24 months from October 2024 through September 2026.
- Latest value month: September 2026.
- 71,939 source rows in the release.

## Fields

`data_coverage_recent` and `index_confidence_score` accompany each market. Lower coverage/confidence should be read as weaker evidence, not as a precise price.

## Known limitations

- Imputation/modeling can smooth or miss local shocks.
- Gaps mean no estimate for that market, commodity, and month.
- Monthly cadence is not comparable to daily PriceCatcher quotes.
- The estimates cannot establish flood exposure, causation, or household affordability.
- Market boundaries and product definitions may change between releases.

## License and access

Open bulk release; see the World Bank catalog and DOI. Label outputs as modeled and cite the source/version.

## Reproduce

```bash
python3 scripts/build_myanmar_snapshot.py
# or: python3 scripts/build_myanmar_snapshot.py --csv path/to/MMR_2021_RTFP_v02_M.csv
```
