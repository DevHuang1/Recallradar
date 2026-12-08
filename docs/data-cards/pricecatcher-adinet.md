# Data Card — Malaysia PriceCatcher and ADINet

## Sources

- **PriceCatcher** — Malaysia KPDN daily retail price observations, October 2025 extract.
- **ADINet / AHA Centre** — dated flood incident reports for 4 October and 23 October 2025.

## Observed data

- Four markets in Kedah: Pasar Besar Alor Star, Pasar Basah Kuala Kedah, Pasar Basah Pokok Sena, Pasar Awam Jitra.
- 239 selected item–market–day observations from 248 possible combinations.
- Runnable items include imported onions; units are RM/kg in the selected comparison.
- Missing quotes are left blank, not imputed.

## Method

- Pre-report baseline: mean of reported prices in the three days before the report date.
- Follow-up: seven days after the report date, excluding the report date itself.
- The report date is a common regional reference, not a shop-level flood onset.
- The comparison is observational. It does not estimate causation, exposure at a specific shop, or affordability.

## Known limitations

- District-level incident reporting cannot establish which shop was flooded.
- Other supply, demand, policy, and seasonal factors can move prices.
- The extract is fixed; the publisher may revise files or lookup tables.
- Missing combinations are real gaps, not zeros.
- Prices are not a complete food basket or a household cost-of-living measure.

## License

Price data © Government of Malaysia, CC BY 4.0. Preserve attribution and source links. ADINet report links are shown beside the comparison.

## Reproduce

```bash
curl -fLO https://storage.data.gov.my/pricecatcher/pricecatcher_2025-10.csv
curl -fLO https://storage.data.gov.my/pricecatcher/lookup_item.csv
curl -fLO https://storage.data.gov.my/pricecatcher/lookup_premise.csv
python3 scripts/build_price_snapshot.py --check pricecatcher_2025-10.csv lookup_item.csv lookup_premise.csv
```
