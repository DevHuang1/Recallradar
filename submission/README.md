# ASEAN public tools

## Application summary

Households need to identify official product warnings and act on heat and haze risks, while local planners need to see how staple prices move around a flood or regional shock. A single low-bandwidth, offline-first web entry point offers three tools aligned with the **UNDP & Tencent Youth AI4SDGs Impact Challenge** (*Digital Public Services*, *Climate Adaptation*, *Disaster Risk Reduction*, and *Accessibility & Inclusion*):

1. **RecallRadar** uses optional AI to extract label fields or check forwarded Viber/WhatsApp/LINE messages for a person to verify before matching them deterministically against three ASEAN regulators (Malaysia NPRA, Philippines FDA, Singapore HSA).
2. **Food prices & floods** pairs dated ADINet disaster reports with observed PriceCatcher retail prices in Malaysia, and pairs a 24-month World Bank RTFP snapshot across 205 Myanmar markets with data-coverage and confidence indicators. A planner can ask a natural-language question; a language model selects a supported flood, staple, pair of markets and calculation, and the app validates that selection before computing the answer from recorded observations.
3. **Heat & haze** estimates heat index, screens PM2.5 against WHO guideline bands, and generates profile-aware action cards for children, older adults, pregnant people, and outdoor workers. It runs offline and does not send location or health data.

Malaysia is the primary worked flood-price example (directly matching the challenge's focus on Indonesia, Malaysia, the Philippines, Singapore and Thailand). Myanmar loads a compact 24-month snapshot of World Bank modeled estimates for 205 markets and six staples; Cambodia, Indonesia, Lao PDR, the Philippines and Timor-Leste link to monthly World Bank estimates. Those modeled estimates have a different cadence from Malaysia’s daily observed prices.

## Responsible AI & data governance

- **Deterministic grounding:** AI is never allowed to invent prices, recall statuses, or health advice. All recall matches and price calculations execute deterministically against official datasets (`PriceCatcher`, `ADINet`, `NPRA`, `HSA`, `FDA`, `World Bank RTFP`).
- **Transparency & uncertainty:** Every Malaysia comparison exposes missing daily quotes (`Daily prices and gaps`); every Myanmar market exposes its `data_coverage_recent` percentage and `index_confidence_score` (`Monthly estimates and gaps`) alongside explicit non-causation caveats.
- **Low-bandwidth & accessibility:** Zero-login PWA (`sw.js`), local-only Home Cabinet watchlist, voice input/read-aloud, `A+` text scaling, and support for English, Malay, Filipino, Burmese, and Thai.

## Verify-and-act journey

RecallRadar is intentionally organized around one bounded beneficiary decision rather than an open-ended AI answer. A person captures, types, forwards, or speaks a label; the app shows the extracted fields and matched-field evidence; deterministic matching against the synced official registry produces a RED, AMBER, or SLATE_GRAY outcome; and the result immediately presents the next safe action. The result keeps the official notice, source coverage, family-warning, already-used triage, and record-issue reporting paths visible together.

When a person is unsure, the app gives a trusted handoff rather than a diagnosis: use local emergency or health services for illness or urgent advice, follow the regulator's official notice for a record question, or report a record issue for review. No local hotline or regulator contact is invented. The web and Expo result views also state that AI is limited to label reading or question routing; it does not decide whether a product is safe.

Reviewers can select **Try a seeded demo** to run the existing official *GlowPure Whitening Night Cream* recall record through the same evidence-to-action flow. The demo reuses the saved official API cache for an offline replay and does not fabricate a product, status, or impact result. Anonymous local counters record demo starts, official-notice opens, and source-coverage opens as usability signals only.

## Pilot runbook (deferred)

Field sessions are deferred by project decision on 2026-12-08. No pilot results or field-impact claims are made. If the pilot is resumed, use this protocol:

1. **Household test (5–15 participants):** Have users scan or enter 2 products (including a seeded recall like *GlowPure Whitening Night Cream*), check 1 forwarded message, and generate a 1-tap family warning card. Record: % who correctly identify a recalled product, time-to-verify, official-source recognition, next-action selection, and any false-confidence finding.
2. **Planner test (3–5 NGO/local planners):** Have planners run the *Food prices & floods* example, inspect missing-quote gaps, and compare one Myanmar market against the national median. Record: % who can identify a missing observation, explain the 3-day baseline, and flag a market for follow-up.
3. **Accessibility and language test:** Repeat the critical journey with large text, keyboard, screen reader, 320 CSS-pixel layouts, and English, Burmese, Malay, Thai, and Filipino fixtures. Record completion, terminology confusion, and translation defects by language and device class.
4. **Heat & haze test (5–10 participants):** Ask caregivers, older adults, or outdoor workers to use a hot/hazy scenario, read the action card, and explain the next action. Record: comprehension, correct profile selection, copy completion, and whether they would check an official alert.
5. **Log results** in `docs/pilot/RESULTS_TEMPLATE.md` and slide 7 (*Traction & Pilot Evidence*). Do not present local counters as population impact or causal health outcomes, and do not put placeholder or simulated numbers in the deck.

## 10-slide pitch deck outline (challenge limit: max 10 slides)

1. **Title & Track:** ASEAN Public Tools — Digital Public Services & Disaster Risk Reduction.
2. **Problem:** Fragmented, PDF/portal-siloed recall warnings and delayed food-price visibility during floods.
3. **Users & Local Context:** ASEAN households/migrants (multi-language, messaging-app rumors) + local food-security planners.
4. **Solution Overview:** Three low-bandwidth tools in one offline-first PWA + Rust/A2UI backend.
5. **Responsible AI Architecture:** AI as bounded parameter/label extractor; deterministic registry & price math.
6. **Live Demo Highlights:** Malaysia PriceCatcher + ADINet flood comparison, RecallRadar 2-tap triage, and the Heat & haze action card.
7. **Implementation & Evaluation Evidence:** Working MVP, 239 verified Malaysia quotes, 205 Myanmar markets, 14,697 recall notices, synthetic provider evaluation (15/15 extraction fields, 5/5 grounded claim verdicts, 4/4 market plans, one synthetic OCR contract check), real food-pack OCR (3/3 product names, no invented reg/batch), and an Android emulator full-suite smoke test covering RecallRadar, Heat & haze, Food prices & floods, the Evidence Passport summary and source health. No pilot/field metrics are claimed.
8. **SDG Impact & Inclusion:** SDG 2 (Zero Hunger), SDG 3 (Good Health), SDG 11 (Resilient Cities), SDG 13 (Climate Action), SDG 16 (Transparent Institutions).
9. **Sustainability & Scaling:** Open government/World Bank feeds, zero-login privacy, municipal/NGO adoption path.
10. **Team & Ask:** Youth founders (18–35), March 2027 learning program readiness, US$5k–$10k grant use for Malaysia/ASEAN field pilots.

## Two-minute product walkthrough

- **0:00–0:20** Open RecallRadar. Explain the household decision it supports. Then open Food prices & floods directly (`/monitor/`) for the planner decision.
- **0:20–0:55** Press **Ask AI** with the example onion question. Show how the model selects the 23 October 2025 report, imported onions, Pasar Besar Alor Star and Pasar Awam Jitra. Point to the three-day baseline and the seven-day follow-up. Alor Star falls from RM4.50 to RM4.29/kg. Jitra stays at RM4.50/kg.
- **0:55–1:15** Expand the daily table. Follow the ADINet report and PriceCatcher source links. These are prices observed around a regional flood. Establishing the cause or measuring affordability would require additional evidence.
- **1:15–1:40** Return to RecallRadar (`/`). Type a product name. Show the matched fields and registry mode. In a demo deployment use the seeded GlowPure Whitening Night Cream example.
- **1:40–2:00** Explain that field piloting is deferred and describe the next step: matching events and market records in another country. Add the applicant’s own motivation and team experience for the video essay.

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

## Application improvements from the AI4SDG landscape review

The application should present ASEAN Public Tools as a **cross-cutting public-value and responsible-AI project**, not as two unrelated demos. The new in-app [Impact, evidence & safeguards page](../frontend/impact.html) makes this framing visible to reviewers and users.

Use the following claims and evidence discipline in the form and pitch:

- **Primary outcome:** help households verify official product warnings and help local planners act on food-price and shock signals through source-grounded, low-bandwidth tools.
- **Additionality:** AI is bounded to label extraction, question routing, and language assistance. Recall matching, price calculations, source links, and uncertainty labels are deterministic and inspectable.
- **Current evidence:** working prototype; three regulator sources; 239 verified Malaysian price observations; a 24-month Myanmar market snapshot; multilingual and offline-first workflows. These are prototype and reach indicators, not causal impact claims.
- **Impact proof still needed:** household time-to-verify and correct identification; planner ability to interpret missing observations and compare markets; subgroup and language performance; action completion; privacy and safety incidents; and evidence that a local institution will own recurring operations.
- **Safeguards:** source coverage is shown; modeled estimates are separated from observed prices; missingness and non-causation are disclosed; users can inspect sources, re-check extracted fields, report record issues, and use human escalation paths.
- **Scale model:** combine public or development-partner ownership of outcomes and data governance with local implementation partners and open interfaces. Budget for maintenance, documentation, security, training, monitoring, and an exit plan—not only model development.

Avoid saying that the prototype reduces illness, food insecurity, or flood losses until a comparison or field evaluation supports those claims. This evidence discipline aligns the application with the main lesson from comparable AI-for-development initiatives: a model, dashboard, or number of countries covered is not the same as verified SDG impact.
