# ASEAN public tools

## Application summary

Households need to identify official product warnings, while local planners need to see how staple prices move around a flood. A single low-bandwidth web entry point offers two tools. RecallRadar uses optional AI to extract label fields for a person to check before matching them to a registry. Food prices & floods pairs dated disaster reports with observed prices for the same staple at the same reporting premise. A planner can ask a natural-language question. A language model selects a supported flood, staple, pair of markets and calculation. The app validates that selection, shows it in the filters, and computes the answer from observed prices. Users can inspect every quote behind the comparison.

Malaysia is the first worked example. Myanmar loads a compact 24-month snapshot of World Bank modeled estimates for 205 markets and six staples; Cambodia, Indonesia, Lao PDR, the Philippines and Timor-Leste have links to monthly World Bank estimates. Those estimates have a different cadence from Malaysia’s daily observed prices. Planned evaluation will measure whether planners can identify a missing observation, explain the baseline and choose a market for follow-up. Field impact and adoption have yet to be measured.

## Two-minute product walkthrough

- **0:00–0:20** Open the chooser. Explain the household and planner decisions. Enter the monitor.
- **0:20–0:55** Press **Ask AI** with the example onion question. Show how the model selects the 23 October 2025 report, imported onions, Pasar Besar Alor Star and Pasar Awam Jitra. Point to the three-day baseline and the seven-day follow-up. Alor Star falls from RM4.50 to RM4.29/kg. Jitra stays at RM4.50/kg.
- **0:55–1:15** Expand the daily table. Follow the ADINet report and PriceCatcher source links. These are prices observed around a regional flood. Establishing the cause or measuring affordability would require additional evidence.
- **1:15–1:40** Return to the chooser. In RecallRadar, type a product name. Show the matched fields and registry mode. In a demo deployment use the seeded GlowPure Whitening Night Cream example.
- **1:40–2:00** Explain the proposed pilot with local planners and the next step of matching events and market records in another country. Add the applicant’s own motivation and team experience for the video essay.

## Validate the Malaysian extract

Download the October file and lookup tables to a scratch directory, then run the checker from the download directory. The tables can be revised by the publisher. This check compares the complete selected subset, including every reported date and both lookup mappings.

```bash
curl -fLO https://storage.data.gov.my/pricecatcher/pricecatcher_2025-10.csv
curl -fLO https://storage.data.gov.my/pricecatcher/lookup_item.csv
curl -fLO https://storage.data.gov.my/pricecatcher/lookup_premise.csv
python3 /path/to/repository/scripts/build_price_snapshot.py --check pricecatcher_2025-10.csv lookup_item.csv lookup_premise.csv
```

The extract contains 239 of 248 possible item–market–day observations in October. Unreported combinations remain empty. The comparison excludes the report date from both means. Each daily price carries equal weight. The report date is a common reference for a multi-location incident. Local flood onset and shop-level exposure can differ. [PriceCatcher methodology](https://data.gov.my/data-catalogue/pricecatcher) · [4 October report](https://adinet.ahacentre.org/report/malaysia-flooding-and-winds-in-perak-kedah-johor-and-kuala-lumpur-20251004) · [23 October report](https://adinet.ahacentre.org/report/malaysia-flooding-in-perak-kedah-pulau-pinang-and-sabah-20251023)

## Applicant handoff

Use the accompanying pitch PDF as the technical project deck. The applicant supplies organization and team information, eligibility details, personal video answers and a verified public demo URL where requested. Review the current form before sending. [Official application form](https://forms.cloud.microsoft/e/Np0Rntt5VF)
