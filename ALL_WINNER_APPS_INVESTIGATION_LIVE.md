# AI for SDGs Global Youth AI Winners: Live-Verified Investigation

**Evidence status:** This report synthesizes the supplied live-verified research record. It distinguishes **independently verified** facts (accessible institutional, app-store, media, patent, or project pages) from **claimed** evidence (vendor, team, competition, or self-reported statements). Absence of evidence is not evidence of absence, but no claim is upgraded beyond the supplied record.

**Scope:** HUNU Climate Tech (Mongolia), Green Leaf AI (Morocco), Delibera (Singapore), VRAI AI (France), and the Plant Nutrition Auto-Dosing System (Macao). The Singapore winner is **not** attributed to bearing-research, similarly named repositories, or unrelated deliberation projects without proof.

## Executive summary

The five winners cover off-grid climate adaptation, agricultural diagnosis, AI-supported deliberation, counterfeit-medicine authentication, and student precision agriculture. Their public evidence is uneven. HUNU has the strongest evidence of a live product: official iOS/Android listings, a real user account in independent reporting, and an operating hardware model. Green Leaf AI has a live organizational presence and reported pilot/data-collection activity, but no verified app binary or benchmark. VRAI AI has patents and independent evidence of fashion anti-counterfeiting activity, but medicine deployment and headline accuracy claims remain largely vendor- or award-announcement claims. Delibera and the Macao student project are publicly presented prototypes or competition entries without a verified production endpoint, repository, or measured field outcome.

Across the set, recognition and pitch-level technical descriptions substantially exceed reproducible evidence. No project has a clearly attributable public source repository with code, model weights, data documentation, deployment runbook, and benchmark protocol. The most transferable lesson is therefore not to copy a named model, but to reproduce the evidence chain: local data, explicit failure limits, offline operation where needed, human escalation, measurable outcomes, and documented governance.

## Comparison table

| Winner | Country/track | Core use case | Verified product/demo surface | Deployment maturity | Technical openness | Strongest evidence | Main evidence gap |
|---|---|---|---|---|---|---|---|
| [HUNU Climate Tech](https://hunu.mn/) | Mongolia; Climate Change Adaptation | Herder companion app, satellite GPS tracking, weather/pasture alerts, livestock vision, pasture verification | Live [iOS](https://apps.apple.com/us/app/hunu-%D0%BD%D2%AF%D2%AF%D0%B4%D1%8D%D0%BB%D1%87%D0%B8%D0%BD%D0%B9-%D1%82%D1%83%D1%81%D0%BB%D0%B0%D1%85-%D0%B0%D0%BF%D0%BF/id6752340733) and [Android](https://play.google.com/store/apps/details?id=mn.hunu.hunuapp); [vision demo](https://www.youtube.com/watch?v=LOhriylpA5c) | **Pilot/live product, early scale** | Low; high-level architecture only | Store listings; AFP/France 24 user account; official workshop figures | No public code, data, benchmark, uptime/coverage, or independent validation |
| [Green Leaf AI](https://greenleafai.org/) | Morocco; Environmental Protection and Conservation | Smartphone date-palm disease detection and climate/resource guidance | [Devpost project](https://devpost.com/software/green-leaf-ai); no verified app binary; [Instagram](https://www.instagram.com/greenleafai_org/) | **Pilot/MVP, scale-up claimed** | Low/unverified | Reported Erfoud pilot, 2,200 annotated images, 28 interviews | No app link, model benchmark, disease taxonomy, water/pesticide results, or repository |
| [Delibera](https://civictechlab.org/) | Singapore; AI for Less Developed Countries | AI personas, multilingual deliberation, negotiation training and simulation | [Pitch video](https://www.youtube.com/watch?v=YaZxnoPyvec); no verified live app | **Prototype/pilot-ready claimed** | Very low | NUS CivicTech Lab affiliation; UNU award record; team presentation | No live URL, code, evaluation, participant outcomes, or pilot report |
| [VRAI AI](https://vrai-ai.com/) | France; AI for Less Developed Countries | Smartphone visual counterfeit detection, especially medicines | [Demo request](https://vrai-ai.com/contact); patent publications; no public scanner/app | **Commercial capability claimed; independently evidenced fashion activity** | Low; patents provide disclosures | Lacoste/Cypheme coverage; patent family; official product pages | No named medicine deployments, dataset, API, weights, or independent medicine benchmark |
| Plant Nutrition Auto-Dosing System | Macao; Special Macau Prize | Image recognition for nutrient deficiency and automated irrigation | Competition presentation/news only; no public demo or repo | **Competition prototype/presentation** | Not reproducible from public materials | UNU/Macao Computer Society award records; public final presentation | No hardware, model, dataset, control logic, pilot, or measured water/yield results |

**Maturity key:** “Verified” refers to the existence of the public artifact, not to efficacy. “Claimed” means the source states the capability but the supplied record lacks independent operational validation.

## 1. HUNU Climate Tech — Mongolia

### Product and verified links

HUNU describes a Mongolian herder companion app combining livestock location, pasture/grass-cover and snow-depth layers, weather forecasts, AI warnings, geofencing, and offline/satellite-connected operation. Verified public surfaces include the [official site](https://hunu.mn/), [solution page](https://hunu.mn/solution/), [GPS tracker page](https://hunu.mn/products/gps-tracker/), [Apple listing](https://apps.apple.com/us/app/hunu-%D0%BD%D2%AF%D2%AF%D0%B4%D1%8D%D0%BB%D1%87%D0%B8%D0%BD%D0%B9-%D1%82%D1%83%D1%81%D0%BB%D0%B0%D1%85-%D0%B0%D0%BF%D0%BF/id6752340733), [Google Play listing](https://play.google.com/store/apps/details?id=mn.hunu.hunuapp), and [computer-vision demonstration](https://www.youtube.com/watch?v=LOhriylpA5c). No attributable public repository was verified; the [exact-name GitHub search](https://github.com/search?q=%22Hunu+Climate+Tech%22&type=repositories) returned no repository suitable for attribution.

### Technical architecture

**Claimed by official/product sources:** a solar-powered satellite GPS tracker, normally one per herd or lead animal; configurable update times/intervals; IP67 protection; -40°C to +60°C operating range; a 9,000 mAh battery rated at 6–8 months without solar assistance; satellite transmission when cellular/internet service is unavailable; virtual geofences; smart ear tags measuring body temperature and step count with an 80 m connection radius; local 10-day forecasts; pasture/grass-cover and snow-depth satellite layers; and AI warnings for dzud, storms, heat, straying, and possible theft. IRCAI describes an AI agent using herding knowledge, tracker data, weather, YOLOv10 for object detection, Vertex AI for reasoning, and app/SMS alerts.

**Independently verified or directly observed:** live iOS and Android listings exist; the official vision channel publishes a livestock-counting demo. The computer-vision page explicitly labels counting as **in development**, so the demo is not production accuracy evidence.

### Deployment maturity and impact evidence

**Assessment: pilot/live product, early scale.** The app is publicly distributed. Google Play reports 100+ downloads and Apple reports version 1.0.5, July 16, 2026, with GPS firmware/map-layer release notes; these are availability signals, not nationwide adoption. AFP/France 24 reports a herder household using the tracker to prevent sheep reaching dangerous salty water, providing concrete outcome-level user evidence. HUNU reports 80+ young nomadic herders reached through STEPP workshops in two provinces, with an ambition to reach 21 aimags. UNU officially named HUNU the 2025 Climate Change Adaptation winner. The homepage displays partner/supporter logos, but roles, contracts, grants, and integrations are not detailed.

### Caveats

The official site is the strongest source for product claims, but quantitative accuracy, uptime, coverage, and independent evaluation are not supplied. Pasture verification is a concept/operational direction rather than independently validated certification: no buyer adoption, audit protocol, verified-product case, or income premium was found. No HUNU patent was verified. IOM’s related Otorchin account is founder/context evidence and must not be treated as proof that Otorchin and HUNU are legally or technically identical.

## 2. Green Leaf AI — Morocco

### Product and verified links

[Green Leaf AI’s official site](https://greenleafai.org/), [about page](https://greenleafai.org/about-us/), [contact page](https://greenleafai.org/contact/), [IRCAI profile](https://ircai.org/top100/entry/green-leaf-ai/), [ITU profile](https://aiforgood.itu.int/speaker/green-leaf-ai/), [AYCH project page](https://youthclimatehub.org/projects/green-leaf-ai/), and [Devpost](https://devpost.com/software/green-leaf-ai) are verified public project surfaces. No verified Android/iOS binary, public scanner, or attributable repository was found. Unrelated similarly named GitHub projects are excluded.

### Technical architecture

**Claimed:** a mobile workflow in which a farmer photographs a date palm/leaf, a YOLO-based model analyzes the image using local agricultural data, and the system returns disease/treatment guidance. The broader direction combines image analysis with environmental and climate data for water-use insights, reduced pesticide use, biodiversity protection, and sustainable farming. AYCH reports 2,200 annotated field images; ClimateLaunchpad describes locally built datasets.

**Not publicly verified:** exact YOLO version, disease classes, split design, sensitivity/specificity, calibration, inference hosting, offline behavior, sensor integration, API, or safety controls. A related 2025 open-access paper concerns oil-palm disease detection in Benin; it must not be conflated with the Morocco date-palm product or treated as its benchmark.

### Deployment maturity and impact evidence

**Assessment: pilot/MVP; scale-up claimed.** Devpost says a successful Erfoud pilot was completed and the team sought scale-up. AYCH reports 28 interviews, the annotated-image count, partnerships, and USD 15,850 mobilized; these are self-reported project-page figures. The official site is live and identifies the organization and Morocco base, but its impact counters render as zero/blank in the supplied record. No controlled evaluation, verified farmer adoption, measured water or pesticide reduction, or yield result was found. The project received UNU recognition and other awards, which establish visibility rather than agronomic efficacy.

### Caveats

The “Download APP” text does not expose a functional store URL. Water optimization is a stated direction without algorithm, instrumentation, or measured intervention. Claims about reduced pesticide use, improved yields, and resilience remain unverified. No patent directly attributable to Green Leaf AI Morocco was located.

## 3. Delibera — Singapore

### Product and verified links

The canonical identity is **Delibera: AI for Inclusive Deliberation and Sustainable Adaptation**, associated with the [NUS CivicTech Lab](https://civictechlab.org/). The strongest records are the [UNU winner announcement](https://unu.edu/macau/news/five-youth-teams-recognized-ai-sdgs-global-innovation-competition-macau), [CivicTech Lab award announcement](https://civictechlab.org/news/civictech-lab-graduate-students-won-local-and-international-awards/), [competition page](https://unu.edu/macau/youthaicompetition), and [team pitch video](https://www.youtube.com/watch?v=YaZxnoPyvec). No verified official product domain, live app, app-store listing, or attributable repository was found.

### Technical architecture

**Claimed in the team presentation:** AI country/organization personas built from national data, historical positions, cultural communication patterns, configurable goals, keywords, and red lines; human and AI participants in structured multilingual debates; AI moderation/translation; negotiation-training scenarios with an AI coach/opponent and feedback; and proposal simulation for consensus/disagreement insight.

**Not publicly verified:** model names, prompts, source data, persona-construction method, moderation protocol, security/privacy design, APIs, evaluation metrics, or pilot results. Related research by CivicTech Lab leadership on AI and democratic deliberation provides context, not proof of Delibera’s implementation. **No bearing-research work, unrelated “Delibera” repository, or other similarly named deliberation system is attributed to this winner without direct evidence.**

### Deployment maturity and impact evidence

**Assessment: prototype; pilot readiness claimed.** The pitch states a functional prototype was available and ready for pilot deployment, but no independently accessible endpoint was provided. UNU’s competition page describes possible follow-up pilot opportunities from November 2025 to October 2026; this is an opportunity, not confirmation of completion. UNU recognition and NUS institutional affiliation are verified. No quantified participation, deliberative-quality improvement, policy adoption, climate outcome, revenue, or end-user count was found.

### Caveats

The public record is institutional announcements, social posts, and a pitch. “Functional prototype” and “pilot-ready” remain self-reported. AI delegates representing countries create serious risks of false representativeness, hallucination, privacy exposure, and policy distortion; any adaptation should begin with human-supervised training rather than autonomous diplomatic representation.

## 4. VRAI AI — France

### Product and verified links

[VRAI AI](https://vrai-ai.com/) markets smartphone visual anti-counterfeiting for pharmaceuticals, brands, and government/customs. Public pages include [About](https://vrai-ai.com/about), [Pharma](https://vrai-ai.com/pharma), [Government](https://vrai-ai.com/government), and a [demo-request form](https://vrai-ai.com/contact). Technical disclosures are available in [US20230281951A1](https://patents.google.com/patent/US20230281951A1/en), [FR3111218A1](https://patents.google.com/patent/FR3111218A1/fr), and [FR3111214A1](https://patents.google.com/patent/FR3111214A1/fr). No public scanner, Android/iOS listing, API, or attributable repository was verified.

### Technical architecture

**Claimed by official material:** a proprietary 133-million-parameter Vision Transformer analyzes one package image and microscopic printing inconsistencies, returning Genuine/Counterfeit in seconds. Pharma pages describe image evidence, PASS/FLAG, quarantine/escalation, traceability, dashboards, ERP/WMS hooks, audit export, and GDPR/HIPAA-oriented processing.

**Patent-disclosed architecture:** server-side analysis of a phone/tablet image; region-of-interest selection; comparison against stored reference/training data; image-feature extraction; preprocessing/alignment and contrast/brightness/saturation changes; analysis of colors, gradients, drawings, fonts, halftone patterns, and printing errors; CNN or Bayesian neural-network options; and optional location/user-ID fraud context. These disclosures do not prove the current commercial implementation.

### Deployment maturity and impact evidence

**Assessment: commercial capability claimed; independently evidenced fashion/brand activity.** Dark Reading reports Cypheme/VRAI-related anti-counterfeiting activity and Lacoste adoption/near-99.7% accuracy in the brand context, while AFP/Relaxnews reporting describes Lacoste internal testing and customs interest in Cameroon and Senegal. The UNU announcement claims service to millions of patients worldwide; VRAI’s pages claim three-continent operation, government pilots, and 99.71% accuracy. No named medicine ministry/customer, accessible medicine deployment, underlying dataset, or independent medicine benchmark was found.

### Caveats

The current site identifies Vrai AI, Inc. in Delaware, while patents identify Cypheme SAS; the exact corporate relationship is not established. Patent publications/applications must not be called granted patents; US20230281951A1 is shown as pending, and Google Patents cautions that its status field is not a legal conclusion. Lacoste evidence cannot be generalized to medicine. Marketing claims such as 1,000x ROI, millions of patients, and 99.71% accuracy require named deployments and inspectable evaluation before reuse.

## 5. Plant Nutrition Auto-Dosing System — Macao

### Product and verified links

The project is identified by the [UNU announcement](https://unu.edu/macau/news/five-youth-teams-recognized-ai-sdgs-global-innovation-competition-macau), the [official UNU Macau announcement](https://x.com/UNUMACAU/status/1982041951303291248), the [Macao Computer Society listing](https://www.mcs.mo/articles/93), and the [Affiliated School of the University of Macau](https://www.asum.edu.mo/). Contemporary final-event coverage includes [Huacheng](https://huacheng.gz-cmc.com/pages/2025/10/23/88c4322fbbdd431eb806adc7c1ec9055.html?channel=weixin) and [Click2Macao](https://www.click2macao.com/2025/10/24/2025ai/). No public demo, app, API, repository, or technical package was found.

### Technical architecture

**Verified at description level:** image recognition is intended to identify plant nutrient deficiencies and an automated irrigation function is part of the project description.

**Not publicly verified:** camera/sensor hardware, plant species, deficiency taxonomy, dataset, model, inference device, pump/valve design, nutrient dosing, connectivity, control algorithm, UI, backend, safety interlocks, or evaluation. The competition’s general TRL language is not evidence of this entry’s actual TRL.

### Deployment maturity and impact evidence

**Assessment: competition prototype/presentation.** The team presented at the 2025 Macao final, received the Special Macau Prize in the UNU announcement, and was listed as a local-track Gold Award project by the Macao Computer Society. These establish recognition and public presentation, not operational deployment. No field site, named user, pilot completion, water saving, yield gain, or accuracy result was found.

### Caveats

“Automate irrigation” does not establish nutrient dosing, closed-loop fertigation, or a specific control method. Unrelated plant-nutrition software, patents, hydroponics projects, and other school projects are excluded absent direct attribution.

## Cross-winner patterns

1. **Public recognition exceeds reproducibility.** Every winner has an award or institutional recognition, but none has a fully attributable public implementation package. Awards are useful identity evidence, not efficacy evidence.
2. **The evidence ladder matters.** A live app listing (HUNU) is stronger deployment evidence than a pitch video (Delibera/Macao), but neither establishes outcome effectiveness. Independent reporting and named users strengthen claims; unnamed “millions served” claims do not substitute for deployment records.
3. **Local data is central.** HUNU depends on herding knowledge and remote-sensing context; Green Leaf AI reports local field imagery; VRAI requires product-specific genuine/fake references; deliberation personas require accountable source corpora; plant diagnosis requires locally labeled deficiency imagery.
4. **Offline and low-connectivity design is a differentiator.** HUNU’s satellite/SMS model is the clearest example. Other adaptations should explicitly specify offline capture, synchronization, retry, and human escalation rather than assuming continuous broadband.
5. **Human-in-the-loop safety is non-negotiable.** Medicine FLAG results need pharmacist/regulator review; agronomic diagnosis needs uncertainty and safe recommendations; AI diplomacy needs human authorship and auditability; irrigation needs fail-safe manual override.
6. **Claims need stratified benchmarks.** Accuracy must be reported by species, terrain, device, lighting, geography, product class, disease stage, and deployment mode—not as a single headline.
7. **Training and feedback are product components.** HUNU’s STEPP workshops show the value of local-language digital literacy, intergenerational knowledge exchange, and province-specific training.

## Direct comparison to ASEAN Public Tools

The supplied winner record does not identify a single ASEAN Public Tools product, repository, or benchmark to compare against. Accordingly, this section uses a **public-tool baseline** rather than inventing an attribution. A public ASEAN tool should be assessed on the same dimensions below.

| Dimension | Winners’ observed position | ASEAN public-tool baseline to meet or exceed |
|---|---|---|
| Public access | HUNU has app-store access; others mainly have pages/videos/forms | Public URL or package, documented version and access conditions |
| Source openness | No directly attributable full repository verified | Source code or at least API/schema, model card, license, issue tracker, and release history |
| Local fit | Strongly local use cases; data often claimed rather than released | Local-language UX, local data cards, geography-specific evaluation |
| Offline operation | Explicitly central for HUNU; unverified for most others | Offline capture/inference where feasible, sync semantics, SMS/low-bandwidth fallback |
| Evidence | Mixed award, vendor, media, and pilot claims | Named deployments, denominators, dates, baselines, confidence intervals, failure analysis |
| Governance | Mostly high-level privacy/safety language | Consent, retention, audit logs, human escalation, model/version traceability, public incident process |
| Adaptability | Conceptually high, technically low due to missing artifacts | Reproducible installation, BOM, deployment runbook, test data, evaluation scripts |

**Bottom line:** A genuinely open ASEAN public tool could outperform these winners on reproducibility even with a smaller user base. Conversely, HUNU demonstrates that practical field deployment and offline resilience can be more valuable than a polished public repository. Any direct ASEAN comparison should name the exact tool and cite its live endpoint, source repository, user evidence, and benchmark.

## Prioritized 90-day adaptation plan

### Days 0–15: choose one bounded use case and establish evidence controls

- Select a single workflow with a measurable decision: e.g., offline livestock geofence alert, date-palm image triage, medicine package FLAG, or irrigation recommendation.
- Define users, geography, languages, connectivity, intervention owner, and harm boundaries.
- Create a claim register separating verified facts, vendor claims, hypotheses, and adaptation assumptions.
- Define minimum safety requirements: human review, confidence thresholds, escalation, manual override, retention, and consent.
- Freeze a data dictionary and publish a preliminary model/data card.

### Days 16–35: collect local data and build a reproducible baseline

- Collect representative images/telemetry across devices, lighting, terrain, seasons, species/products, and failure cases.
- Label provenance, consent, geography, class definitions, and annotator agreement; reserve a held-out geographic/time split.
- Build a simple baseline before selecting a larger model; record latency, energy, bandwidth, and calibration.
- Implement offline-first capture, durable local queueing, retry/synchronization, and explicit stale-data indicators.
- Publish a minimal repository or reproducible package with schema, sample/synthetic data, and setup instructions.

### Days 36–60: connect the model to an accountable workflow

- Add the intervention path: who receives an alert, channel, response time, and action checklist.
- For health, medicine, or agriculture, label outputs as decision support—not diagnosis, prescription, or disposal authorization.
- Add audit records containing original input, timestamp, device/context metadata, model/version hash, output, confidence, reviewer action, and correction.
- Run red-team tests for false negatives, distribution shift, adversarial or degraded inputs, translation errors, and network loss.
- Conduct structured user testing with local practitioners, farmers, herders, regulators, or students as appropriate.

### Days 61–90: pilot, measure, and decide whether to scale

- Pre-register pilot endpoints: sensitivity/specificity or task accuracy, false-negative rate, response time, uptime, bandwidth/energy, adoption, and human outcome.
- Compare against current practice and a simple non-AI baseline; report subgroup and geography results with uncertainty.
- Measure intervention outcomes separately: water use, pesticide use, prevented loss, response time, or verified safety action.
- Publish a pilot report, known limitations, incident log, and go/no-go criteria. Do not claim production readiness without passing the criteria.
- Secure deployment ownership, maintenance budget, procurement path, and a versioned update process before expanding geography.

## References

### Winner and institutional sources

- HUNU: [official site](https://hunu.mn/), [solution](https://hunu.mn/solution/), [products](https://hunu.mn/products/), [GPS tracker](https://hunu.mn/products/gps-tracker/).
- HUNU apps: [Apple](https://apps.apple.com/us/app/hunu-%D0%BD%D2%AF%D2%AF%D0%B4%D1%8D%D0%BB%D1%87%D0%B8%D0%BD%D0%B9-%D1%82%D1%83%D1%81%D0%BB%D0%B0%D1%85-%D0%B0%D0%BF%D0%BF/id6752340733), [Google Play](https://play.google.com/store/apps/details?id=mn.hunu.hunuapp).
- HUNU external/context: [IRCAI](https://ircai.org/top100/entry/hunu-nomadic-herder-companion-app-powered-by-ai/), [UNU](https://unu.edu/macau/news/five-youth-teams-recognized-ai-sdgs-global-innovation-competition-macau), [France 24/AFP](https://www.france24.com/en/live-news/20260923-mongolian-herders-enlist-new-tech-against-harsher-drier-climate), [IOM](https://mongolia.iom.int/stories/combating-traditional-challenges-technology-ioms-cop29-youth-delegate-mongolia-bilgudei-gankhulug).
- Green Leaf AI: [official site](https://greenleafai.org/), [about](https://greenleafai.org/about-us/), [IRCAI](https://ircai.org/top100/entry/green-leaf-ai/), [ITU](https://aiforgood.itu.int/speaker/green-leaf-ai/), [AYCH](https://youthclimatehub.org/projects/green-leaf-ai/), [Devpost](https://devpost.com/software/green-leaf-ai).
- Delibera: [UNU](https://unu.edu/macau/news/five-youth-teams-recognized-ai-sdgs-global-innovation-competition-macau), [CivicTech Lab](https://civictechlab.org/news/civictech-lab-graduate-students-won-local-and-international-awards/), [lab](https://civictechlab.org/), [pitch](https://www.youtube.com/watch?v=YaZxnoPyvec).
- VRAI AI: [official site](https://vrai-ai.com/), [pharma](https://vrai-ai.com/pharma), [government](https://vrai-ai.com/government), [contact/demo](https://vrai-ai.com/contact), [Dark Reading](https://www.darkreading.com/cybersecurity-operations/lacoste-first-to-use-new-ai-powered-anti-counterfeiting-solution), [Doctissimo/AFP-Relaxnews](https://www.doctissimo.fr/sante/grands-dossiers-sante/que-nous-reserve-la-medecine-du-futur/a-vivatech-robots-chaussures-et-detecteur-de-contrefacon-dopes-a-lia-388159.htm).
- VRAI patents: [US20230281951A1](https://patents.google.com/patent/US20230281951A1/en), [FR3111218A1](https://patents.google.com/patent/FR3111218A1/fr), [FR3111214A1](https://patents.google.com/patent/FR3111214A1/fr).
- Macao project: [UNU](https://unu.edu/macau/news/five-youth-teams-recognized-ai-sdgs-global-innovation-competition-macau), [UNU announcement](https://x.com/UNUMACAU/status/1982041951303291248), [Macao Computer Society](https://www.mcs.mo/articles/93), [school](https://www.asum.edu.mo/), [final coverage](https://www.click2macao.com/2025/10/24/2025ai/).

### Evidence and attribution rules applied

- Institutional or app-store pages verify that a product/page/listing exists; they do not independently verify performance.
- Media reports with a named user or partner strengthen deployment evidence but remain bounded to the reported context.
- Awards verify recognition and project identity, not field efficacy or TRL.
- Patent publications disclose possible methods and inventorship/assignee records; they do not prove current implementation, grant status, or product performance.
- Similar names, search-result repositories, founder-adjacent projects, and broad research papers are excluded unless a direct attribution link is present.
