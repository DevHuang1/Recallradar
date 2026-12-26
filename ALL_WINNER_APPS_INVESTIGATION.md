# Comparative Investigation of the 2025 AI for SDGs Global Youth AI Future Innovation Competition Winners

## Executive summary

The available workspace contains one consolidated benchmark, not five separate structured investigation files. This report therefore treats `AWARD_WINNER_REPO_BENCHMARK.md` as the supplied evidence record and does **not** invent missing facts. The official competition announcement identifies five winners: HUNU Climate Tech (Mongolia), Green Leaf AI (Morocco), Delibera (Singapore), VRAI AI (France), and the Plant Nutrition Auto-Dosing System (Macao SAR).

The strongest comparative finding is that award-level performance was associated with a **specific user, a real-world operating context, a complete action loop, and a plausible partner-led path to scale**—not necessarily with an open-source repository. HUNU has the strongest publicly described end-user deployment evidence; VRAI has the strongest publicly claimed operational and commercial framing, although its claims require independent verification; Green Leaf has a focused, pilot-oriented product narrative; Delibera has a compelling governance/participation concept but limited publicly verified implementation evidence in the supplied materials; and the Macao project has insufficient public evidence for a technical or deployment assessment.

ASEAN Public Tools is already comparatively strong on reproducibility, responsible-AI boundaries, offline/low-bandwidth access, source provenance, and a documented deployment kit. It is weaker on independently evidenced field adoption, partner validation, measured outcomes, and a verified reachable production endpoint. Its next 90 days should prioritize a small, instrumented pilot and public audit artifacts over adding more features.

## 1. Methodology and scope

**Scope.** This is a comparative desk review of the five winners named in the [official UNU Macau winner announcement](https://x.com/UNUMACAU/status/1982041951303291248), compared with the current ASEAN Public Tools repository. The assessment covers product availability, public URLs, repository status, technical/operational descriptions, deployment maturity, and evidence of impact.

**Evidence hierarchy.** Claims are classified as:

- **Verified in supplied materials:** directly stated in the benchmark or project files, with a link or reproducible local artifact.
- **Publicly claimed, not independently verified here:** stated by an official product site or benchmark source, but not supported by an accessible measurement, deployment record, or independent corroboration in this review.
- **Unverified/missing:** no reliable evidence was found in the supplied materials; absence is not proof that the project does not exist.

**Important limitation.** The five structured investigations referenced in the task were supplied as an empty list. No separate investigation packets were present in the workspace. This report consequently preserves uncertainty and treats the benchmark as the only consolidated investigation record. The live ASEAN URL was also tested from this environment and returned DNS resolution failure; it remains an advertised URL, not a verified reachable demo in this run.

**Repository caution.** A similarly named repository, [`bearing-research/delibera`](https://github.com/bearing-research/delibera), must **not** be presented as the Singapore winner's code. The benchmark says it is a substantial Apache-2.0 general deliberation engine, created in January 2026, but there is no proof in the supplied evidence that it belongs to the award entry.

## 2. Comparison table

| Winner | Official URL / public product link | Live app or demo | Repo status | Deployment maturity | Strongest evidence |
|---|---|---|---|---|---|
| **HUNU Climate Tech — Mongolia** | [HUNU solutions](https://hunu.mn/solution/) | App Store and Google Play distribution links are reported in the benchmark; exact store URLs were not preserved in the supplied record. **Partly verified from supplied evidence; not live-tested here.** | No verified public source repository found. | **Deployed product, field-oriented.** Public description includes offline-capable mobile use, GPS/geofencing, satellite maps, weather, snow depth, AI warnings, livestock counting, and workshops. | The benchmark reports workshops in two provinces with 80+ young nomadic herders and a plan to reach 21 provinces. |
| **Green Leaf AI — Morocco** | [greenleafai.org](https://greenleafai.org/); [Devpost profile](https://devpost.com/software/green-leaf-ai) | No verified public live demo or downloadable app URL in the supplied record. | No verified public GitHub repository for the award-winning product. | **Pilot-oriented / pre-scale.** Focused mobile date-palm disease detection, water optimization, and biodiversity-friendly agriculture. | Official site reportedly lists ITU AI for Climate Action Innovation Factory and Falling Walls Lab Morocco recognition/programmes. |
| **Delibera — Singapore** | Official winner/product URL: **missing in supplied evidence**. Related but unproven repo: [`bearing-research/delibera`](https://github.com/bearing-research/delibera). | **Unverified.** Award description establishes an AI-powered inclusive public-dialogue platform, but no verified live demo is supplied. | No verified winner repository. The related repo is public Apache-2.0, but authorship/relationship is unproven. | **Unknown; do not infer maturity from the related repository.** | Official award description plus the conceptual fit of inclusive public dialogue. The related repository documents evidence tracking, human gates, replay, and evaluations, but cannot be attributed to the winner. |
| **VRAI AI — France** | [vrai-ai.com](https://www.vrai-ai.com/) | Official commercial site is available; a public interactive demo was not verified in the supplied record. | No public source repository found. | **Commercial/partner-led; publicly claimed large-scale deployment.** Site reportedly describes mobile-camera counterfeit detection, supply-chain checkpoints, quarantine/escalation, KPI dashboards, and patents. | Benchmark reports the award description called it already deployed at large scale. Scale, accuracy, and customer evidence remain **not independently verified here**. |
| **Plant Nutrition Auto-Dosing System — Macao SAR** | Official project URL: **missing in supplied evidence**. | **Unverified.** | No verified public repository or project page. | **Unknown; likely prototype/student project from the limited award description, but maturity must not be inferred.** | Only the award description: image recognition for nutrient deficiencies plus automated irrigation/nutrient dosing. |

## 3. Winner-by-winner assessment

### 3.1 HUNU Climate Tech — Mongolia

**Verified links and identity.** The [official UNU winner announcement](https://x.com/UNUMACAU/status/1982041951303291248) identifies HUNU Climate Tech as the Mongolia winner in Climate Change Adaptation. The benchmark links the [HUNU solutions page](https://hunu.mn/solution/). No verified public repository is recorded.

**Product flow.** The described workflow begins with a nomadic herder using a mobile app to locate livestock and pasture conditions. The system combines GPS-based location tracking and geofencing with local weather forecasts, pasture and snow-depth satellite maps, and AI-based early warnings. The wider operational loop adds computer-vision livestock counting, pasture verification, satellite/soil checks, and digital-literacy workshops. The value is therefore not merely a prediction screen: it connects field observation, decision support, and user training.

**Technical architecture (evidence-limited).** Public materials support a high-level architecture of mobile client + GPS/geospatial data + satellite/soil/weather data + computer vision + warning layer. The exact model families, APIs, hosting topology, data schemas, evaluation protocol, and offline synchronization design are **missing/unverified** in the supplied evidence.

**Deployment and impact evidence.** The benchmark reports the Hunu app as available on both App Store and Google Play, and reports workshops in two provinces reaching more than 80 young nomadic herders, with an expansion plan to 21 provinces. These are the strongest field-adoption indicators among the five cases in the supplied record. The numbers, retention, warning accuracy, livestock-loss reduction, and independent partner confirmation are **not independently verified here**.

**Caveats.** Store availability is not the same as sustained adoption. The reported workshop count is an implementation signal, not a measured impact result. The public evidence does not establish whether all described AI features are production-grade, how false alarms are handled, or whether the 21-province plan was completed.

**Transferable lesson for ASEAN Public Tools.** Pair a digital tool with a recurring field workflow and training partner. For RecallRadar, that means a real household/clinic/retailer process: check, explain, escalate, and measure—not only a registry search.

### 3.2 Green Leaf AI — Morocco

**Verified links and identity.** The [official UNU winner announcement](https://x.com/UNUMACAU/status/1982041951303291248) identifies Green Leaf AI as the Morocco winner in Environmental Protection and Conservation. Public links recorded in the benchmark are the [official site](https://greenleafai.org/) and [Devpost profile](https://devpost.com/software/green-leaf-ai).

**Product flow.** The public description is a focused agricultural workflow: a grower uses mobile AI to detect date-palm disease, receives an actionable diagnosis or risk signal, and uses data-driven recommendations to optimize water/resource use while supporting biodiversity-friendly farming. The narrow crop/problem focus makes the value proposition easy to demonstrate.

**Technical architecture (evidence-limited).** The supplied evidence supports mobile image/AI inference plus agricultural decision support and resource optimization. It does not specify the training dataset, disease taxonomy, model architecture, edge/cloud split, confidence calibration, agronomist review, or integration with irrigation equipment. Those details are **unverified/missing**.

**Deployment and impact evidence.** The official site reportedly presents prior programmes and recognitions, including the ITU AI for Climate Action Innovation Factory and Falling Walls Lab Morocco. The benchmark characterizes the public offering as pilot-oriented rather than a verified scaled deployment. No independent user count, accuracy report, yield/resource savings, or named production partner is available in the supplied record.

**Caveats.** Recognition and pilot participation are not equivalent to validated farm outcomes. Image performance may vary by cultivar, disease stage, lighting, phone quality, and geography. The current evidence cannot establish whether the system is a diagnostic aid, an agronomic recommendation engine, or a fully deployed intervention.

**Transferable lesson for ASEAN Public Tools.** A narrow flagship workflow is easier to validate than a broad platform. RecallRadar should publish a small, reproducible benchmark for product/lot matching and message verification, with precision, recall, false-positive examples, and time-to-verify.

### 3.3 Delibera — Singapore

**Verified links and identity.** The [official UNU winner announcement](https://x.com/UNUMACAU/status/1982041951303291248) identifies Delibera as the Singapore winner in AI for Less Developed Countries. The supplied benchmark does not provide an official product URL or live demo.

**Product flow.** The award description supports a high-level flow of inclusive public dialogue: people contribute views, an AI system helps organize or synthesize contributions, and decision-makers use the output to support participatory processes. Specific user roles, moderation workflow, language support, publication model, and decision handoff are **missing** from the evidence record.

**Technical architecture (strict attribution caveat).** The public [`bearing-research/delibera`](https://github.com/bearing-research/delibera) repository contains substantial documentation for a general decision-grade AI deliberation engine, including evidence tracking, claim validation, objections, human approval gates, deterministic replay, tests, and evaluation tooling. However, it is under `bearing-research`, was created in January 2026, and its README describes a general engine rather than proving a relationship to the Singapore award entry. This report therefore treats those technical details as **attributes of the related repository only**, not as attributes of the winner.

**Deployment and impact evidence.** Winner identity is verified through the award announcement; live deployment, users, partner, deliberation outcomes, and impact metrics are **unverified/missing**. The existence of the related repository is not deployment evidence for Delibera.

**Caveats.** Name similarity is not provenance. Do not cite the GitHub project as the winner's implementation without direct confirmation from the team, a matching official domain, a dated award submission, or an explicit statement from the competition organizer.

**Transferable lesson for ASEAN Public Tools.** If the underlying ideas are relevant, adopt the governance pattern independently: evidence ledger, claim-level provenance, objection handling, human approval gates, deterministic replay, and an evaluation suite. Do not copy the attribution.

### 3.4 VRAI AI — France

**Verified links and identity.** The [official UNU winner announcement](https://x.com/UNUMACAU/status/1982041951303291248) identifies VRAI AI as the France winner in AI for Less Developed Countries. The public product site recorded in the benchmark is [vrai-ai.com](https://www.vrai-ai.com/).

**Product flow.** The described operational loop is unusually complete: a user photographs a product at a supply-chain transfer point; the system classifies whether it may be counterfeit; photographic evidence is retained; suspect products can be quarantined and escalated; and operators can monitor KPIs through dashboards. This connects model output to a concrete safety and enforcement action.

**Technical architecture (evidence-limited).** The public description supports smartphone-camera image analysis, proprietary model/inference services, an evidence record, escalation/quarantine workflow, and KPI reporting. It also reportedly lists patents. Model architecture, training data, test protocol, identity/authentication controls, audit retention, and false-negative handling are **unverified/missing**.

**Deployment and impact evidence.** The benchmark reports that the award description characterized VRAI as already deployed at large scale, and that the official site claims real-world deployment accuracy and partner-led operations. These are important maturity signals but remain **public claims not independently verified here**. No verified customer list, audited accuracy by product class, throughput, or health-outcome metric is included in the supplied record.

**Caveats.** Counterfeit detection is a high-stakes domain: a false negative can harm patients, while a false positive can disrupt legitimate supply. Accuracy must be stratified by country, product, packaging variation, camera quality, and attack/adversarial condition. A proprietary model may also limit reproducibility.

**Transferable lesson for ASEAN Public Tools.** Make the post-match action explicit. A recall match should lead to a source link, safety guidance, a family warning card, a record-quality report, and a defined regulator/retailer escalation path, with timestamps and outcomes.

### 3.5 Plant Nutrition Auto-Dosing System — Macao SAR

**Verified links and identity.** The [official UNU winner announcement](https://x.com/UNUMACAU/status/1982041951303291248) identifies the Plant Nutrition Auto-Dosing System as the Special Macao Prize winner. The supplied benchmark found no verified official project page, live demo, or repository.

**Product flow.** The only supported description is: image recognition identifies plant nutrient deficiencies, then an automated dosing/irrigation system applies an intervention. This implies an image capture/classification → dosing decision → actuator loop, but sensor configuration, human override, safety limits, and feedback monitoring are **missing**.

**Technical architecture.** No architecture can be verified beyond the award-level description. The model, camera/sensor setup, control logic, dosing hardware, communications, calibration, and evaluation plan are all **unverified/missing**.

**Deployment and impact evidence.** No public deployment scale, test results, farm partner, water/fertilizer savings, yield change, or operational uptime is available in the supplied record.

**Caveats.** It would be inappropriate to label this system deployed, open source, or production-ready based only on the prize description. Automated dosing also needs safeguards against misclassification, over-application, crop-specific toxicity, and actuator failure.

**Transferable lesson for ASEAN Public Tools.** Use evidence labels consistently. A prototype, pilot, validated deployment, and scaled operation are different claims and should be reported separately.

## 4. Cross-winner patterns: what made them award-level

1. **A defined user and painful decision.** HUNU targets nomadic herders; Green Leaf targets date-palm growers; VRAI targets supply-chain actors confronting counterfeit medicines; Delibera targets inclusive public participation; the Macao project targets growers needing timely nutrient intervention. None is framed as generic AI.

2. **A real operating context.** The strongest concepts sit inside a field, supply chain, public forum, or farm-control loop. This makes the benefit legible and creates a route to repeated use.

3. **A complete action loop.** The products move beyond prediction: warning and training (HUNU), diagnosis and resource action (Green Leaf), detection/evidence/quarantine/escalation (VRAI), participation/synthesis/decision support (Delibera), and recognition/automated dosing (Macao description).

4. **Local relevance and inclusion.** The winners address regional constraints—nomadic livelihoods, agricultural disease, public dialogue, medicine safety, or resource efficiency. HUNU’s reported workshops especially show that inclusion can require human capacity-building, not only interface localization.

5. **A plausible scale mechanism.** The cases point toward app distribution, field workshops, agricultural programmes, supply-chain partners, civic institutions, or automation hardware. Award-level potential is not the same as proven scale, but a credible partner route matters.

6. **Demonstrability.** A reviewer can understand the user action and see what the AI changes. Narrow workflows and visible outputs are more persuasive than broad claims.

7. **Governance is part of the product in high-stakes settings.** VRAI’s evidence/quarantine framing and the governance ideas visible in the unrelated Delibera repository illustrate the same principle: the system needs provenance, review, escalation, and accountability around the model.

8. **Open source is not the award criterion.** The benchmark found no verified public GitHub repository belonging to the winning implementations themselves. ASEAN Public Tools should pursue an open, auditable implementation layer without falsely claiming that proprietary winners are open.

## 5. Direct comparison with ASEAN Public Tools current state

| Dimension | Award-winner pattern | ASEAN Public Tools current state | Gap / implication |
|---|---|---|---|
| User/problem focus | Narrow, high-value user decision | Two related public-interest tools: household recall checking and planner food-price/flood analysis | Strong concept, but the two-tool surface dilutes the flagship story. Choose one measured pilot workflow first. |
| End-to-end action | Detection leads to warning, intervention, escalation, or control | RecallRadar supports deterministic matching, triage, family warning cards, claim verification, watchlists, source coverage, and reports; food tool supports event/market comparisons | Functionally strong; outcome tracking after the action is still limited. |
| AI governance | High-stakes products need evidence and human controls | AI is bounded to extraction/routing/helper functions; matching and price math are deterministic; source URLs and uncertainty are exposed | A strong differentiator. Publish a formal evaluation and correction history. |
| Inclusion | Field training, local context, or accessible interfaces | Zero-login PWA, offline shell/cache, voice/read-aloud, larger text, multilingual UI, cross-border migrant mode | Feature evidence exists; user-testing evidence is still missing. |
| Data provenance | Operational systems need traceable inputs | Official regulator feeds, PriceCatcher, ADINet, World Bank RTFP; source/coverage metadata and sync status are documented | Strong reproducibility. Need public snapshots, freshness logs, and failure-case reports. |
| Technical architecture | Product + data + operations, not merely a model | Rust backend, web PWA, Expo mobile app, shared A2UI protocol, scraper adapters, Docker deployment, local storage/offline support | Mature prototype architecture; external uptime and mobile distribution are not verified here. |
| Repository/open implementation | Not consistently public among winners | Local repo includes schemas/fixtures, tests, Docker/deployment instructions, scraper tests, and source documentation | ASEAN can lead on auditability if it publishes evaluation artifacts and a launch kit. |
| Deployment | Some winners have app, field, or commercial deployment claims | README advertises `https://ai4sdg.huangbuilds.tech`; local build and VPS deployment are documented | DNS failed in this verification run. Treat production reachability as unverified until a successful health check is recorded. |
| Measured impact | Winners emphasize use/pilot/commercial potential | README proposes pilots but says field impact/adoption have yet to be measured | Largest gap. Run the pilot before adding major features. |
| Partner path | Workshops, programmes, supply-chain or civic partners | Proposed regulator/NGO/municipal path; no signed or independently verified partner evidence in supplied materials | Secure one named pilot partner and document permission, roles, and outcome measures. |

### Current implementation evidence for ASEAN Public Tools

The repository documents a lightweight Rust server serving the web PWA, a React Native/Expo mobile client, and a shared A2UI v0.8 declarative server protocol. It includes deterministic product matching, optional AI label extraction and grounded assistance, official-source recall adapters for Myanmar FDA, Malaysia NPRA, Philippines FDA, and Singapore HSA, a Malaysia PriceCatcher/ADINet comparison, a Myanmar World Bank RTFP snapshot, tests, Docker Compose, proxy configurations, scraper fixtures, and a VPS deployment guide.

The strongest local evidence is reproducibility: `cargo test`, scraper unit tests, documented data contracts, seeded demo data, explicit `DATA_MODE=demo` versus `live`, `/api/meta` freshness/coverage metadata, and documented health/meta checks. The repository also clearly states caveats: Myanmar figures are modeled monthly estimates rather than observed retail quotes; the flood comparison is not a causal estimate; and background watchlist checks run only while the app is open and online.

The production URL is documented in [README.md](README.md) and [DEPLOY.md](DEPLOY.md), but this review could not resolve `ai4sdg.huangbuilds.tech` from the current environment. Consequently, the live deployment is **advertised but not verified in this run**.

## 6. Prioritized 90-day adaptation plan

### Priority 0 — Days 1–7: evidence and reliability baseline

- Restore or verify the public host; record DNS, HTTPS, `/api/health`, and `/api/meta` results with UTC timestamps.
- Freeze a release candidate and create a public evidence index: commit, data snapshot hash, source URLs, sync timestamp, model/rule versions, and known limitations.
- Correct all pitch/deck language that says “pilot evidence” or “impact” unless participant data actually exists.
- Select one flagship pilot: **RecallRadar household verification and family warning** is the clearest award-level analog because it has a concrete scan/check → explain → warn → report loop.

**Exit evidence:** reachable demo, reproducible health/meta response, one versioned data snapshot, and a one-page evidence register.

### Priority 1 — Days 8–30: instrument a small real pilot

- Recruit 5–15 households across at least two language/user profiles and one community or health/retail partner; obtain consent and keep health/personal data out of logs.
- Run a scripted test with recalled, non-recalled, ambiguous, and forwarded-message cases.
- Measure time-to-verify, correct identification rate, false-positive rate, successful warning-card generation, offline completion rate, language/accessibility failures, and user-reported confidence.
- Add a visible correction/report loop and retain anonymized failure cases.

**Exit evidence:** anonymized pilot report with denominators, confidence intervals where appropriate, representative failure cases, and a signed partner confirmation or clearly documented participant recruitment method.

### Priority 2 — Days 31–45: publish the audit layer

- Publish JSON schemas for recall records, source coverage, match explanations, alerts, citizen reports, and price observations.
- Publish a deterministic evaluation harness with test fixtures for exact match, fuzzy/partial match, OCR extraction, forwarded-message classification, and stale-source behavior.
- Publish a model/rule card defining what AI can and cannot do, human-review triggers, and challenge/correction procedures.
- Add reproducible commands for building the demo snapshot and running all tests from a clean checkout.

**Exit evidence:** a reviewer can clone the repo, run tests, inspect a case-level provenance record, and reproduce at least one end-to-end result.

### Priority 3 — Days 46–60: strengthen operational readiness

- Make source sync observable: per-agency freshness, last success, error reason, record counts, and stale-data banner.
- Add an explicit escalation workflow for a suspected recall, record-quality report, and urgent family warning; log status transitions without personal data.
- Add backup/restore rehearsal for `data/`, deployment secrets, and admin state; document rollback.
- Run accessibility checks for keyboard use, screen-reader labels, contrast, font scaling, and low-bandwidth behavior.

**Exit evidence:** operational runbook, backup restore log, source-failure drill, and accessibility checklist with resolved issues.

### Priority 4 — Days 61–75: planner evidence track

- Run the 3–5 person planner test already proposed in the project README.
- Measure whether planners can identify missing quotes, explain the three-day baseline, distinguish observed prices from modeled estimates, and avoid causal overclaiming.
- Publish one Malaysia event/market case and one Myanmar coverage case with all source links and caveats.

**Exit evidence:** short planner usability report and two reproducible case studies.

### Priority 5 — Days 76–90: scale decision and award-grade narrative

- Compare pilot results against explicit go/no-go thresholds: match precision/recall, median verification time, offline success, source freshness, and user comprehension.
- Choose one next-country adapter only after the first pilot meets thresholds; do not expand country count merely for breadth.
- Secure a letter of intent or equivalent documented commitment from a regulator-adjacent NGO, clinic/retailer network, or municipal/planning partner.
- Update the public landing page and pitch with a strict evidence ladder: prototype, pilot, validated workflow, and deployment—each separately labeled.

**Exit evidence:** 90-day impact memo, partner commitment, release notes, public evaluation artifacts, and a defensible scale/no-scale recommendation.

## 7. URLs worth manually checking

These links should be opened manually or checked with a browser before external publication because the supplied record does not establish current reachability or full page contents:

1. [UNU Macau winner announcement](https://x.com/UNUMACAU/status/1982041951303291248) — confirm the exact winner wording, categories, and any linked project pages.
2. [UNU competition requirements](https://unu.edu/macau/youthaicompetition) — confirm judging criteria and whether deployment/impact claims are part of the requirements.
3. [HUNU solutions](https://hunu.mn/solution/) — verify current feature list, workshop numbers, partner names, and links to App Store/Google Play.
4. [Green Leaf AI](https://greenleafai.org/) — verify current product/demo, pilot partners, metrics, and organization identity.
5. [Green Leaf AI Devpost](https://devpost.com/software/green-leaf-ai) — compare project dates, team, demo, and submission artifacts.
6. [VRAI AI](https://www.vrai-ai.com/) — verify deployment customers, accuracy definitions, patents, and whether a usable demo exists.
7. [Related `bearing-research/delibera` repository](https://github.com/bearing-research/delibera) — inspect provenance, dates, authorship, and README wording, but do not attribute it to the Singapore winner without proof.
8. [ASEAN Public Tools advertised production app](https://ai4sdg.huangbuilds.tech) — verify DNS, TLS, chooser, both app paths, mobile behavior, and source coverage.
9. [ASEAN Public Tools health endpoint](https://ai4sdg.huangbuilds.tech/api/health) and [metadata endpoint](https://ai4sdg.huangbuilds.tech/api/meta) — capture a timestamped operational check.
10. [PriceCatcher catalogue](https://data.gov.my/data-catalogue/pricecatcher) — confirm current file/methodology and whether the October extract remains reproducible.
11. [ADINet 4 October report](https://adinet.ahacentre.org/report/malaysia-flooding-and-winds-in-perak-kedah-johor-and-kuala-lumpur-20251004) and [23 October report](https://adinet.ahacentre.org/report/malaysia-flooding-in-perak-kedah-pulau-pinang-and-sabah-20251023) — verify event dates and geographic scope.
12. [Google A2UI v0.8 protocol](https://github.com/google/A2UI/blob/main/specification/v0_8/docs/a2ui_protocol.md) — confirm the protocol version used by the project.

## 8. References

- [Award-winner benchmark in this workspace](AWARD_WINNER_REPO_BENCHMARK.md).
- [UNU Macau winner announcement](https://x.com/UNUMACAU/status/1982041951303291248).
- [UNU Macau Youth AI Competition](https://unu.edu/macau/youthaicompetition).
- [HUNU solutions](https://hunu.mn/solution/).
- [Green Leaf AI](https://greenleafai.org/).
- [Green Leaf AI Devpost](https://devpost.com/software/green-leaf-ai).
- [VRAI AI](https://www.vrai-ai.com/).
- [Related, not winner-verified, Delibera repository](https://github.com/bearing-research/delibera).
- [ASEAN Public Tools README](README.md) and [submission brief](submission/README.md).
- [ASEAN Public Tools deployment guide](DEPLOY.md).
- [Malaysia PriceCatcher catalogue](https://data.gov.my/data-catalogue/pricecatcher).
- [ADINet October 2025 flood reports](https://adinet.ahacentre.org/report/malaysia-flooding-and-winds-in-perak-kedah-johor-and-kuala-lumpur-20251004) and [23 October report](https://adinet.ahacentre.org/report/malaysia-flooding-in-perak-kedah-pulau-pinang-and-sabah-20251023).
- [Google A2UI v0.8 specification](https://github.com/google/A2UI/blob/main/specification/v0_8/docs/a2ui_protocol.md).

## Bottom line

ASEAN Public Tools does not need to imitate a proprietary winner or make an unsupported open-source claim. Its comparative advantage can be **openly auditable implementation plus measured local pilot evidence**: source-grounded records, deterministic decisions, reproducible tests, offline inclusion, transparent uncertainty, and a documented deployment kit. The decisive next step is not another feature; it is a reachable demo, one named pilot partner, and a 90-day evidence package showing that real users can make safer or better-informed decisions with the system.
