# Expanding ASEAN Public Tools into a Regional, Award-Level Platform

The project should expand from a feature-rich prototype into a **trusted public-alert and resilience network for ASEAN households and local planners**. The goal is not to add more AI features. The goal is to prove that one focused system can prevent harm, work under weak connectivity, and be adopted by institutions in more than one country.

## What “award level” means

There is an important benchmark distinction. The 2026 UNDP–Tencent Youth AI4SDGs Impact Challenge is focused on responsible AI that moves early prototypes toward real-world use, with priority areas including digital public services, climate adaptation, disaster risk reduction, and accessibility and inclusion. Its stated support model combines training, grants, mentorship, and routes into real-world pilots. [UNDP announcement](https://www.undp.org/asia-pacific/news/undp-and-tencent-youth-ai4sdgs-impact-challenge) [UN Innovation Network listing](https://www.uninnovation.network/challenges-calls/youth-ai4sdgs-impact-challenge)

The closest public “previous-year” benchmark I found is the 2025 UNU AI for SDGs Global Youth AI Future Innovation Competition, which was a related but separate competition. It received 131 proposals from 47 countries, selected 12 international finalists plus 3 local teams, and emphasized projects grounded in local context, strong technical capability, high technology readiness, commercialization potential, and real-world pilot opportunities. The competition required projects to be above TRL 6, meaning validated beyond the lab and close to deployment. [UNU 2025 competition announcement](https://unu.edu/macau/news/ai-sdgs-global-youth-ai-future-innovation-competition-2025-0) [UNU competition requirements](https://unu.edu/macau/youthaicompetition)

That means the winning standard is likely to reward five things: a serious problem, a working system, evidence from real users, institutional deployment, and replication beyond the first community.

## The sharper product direction

Position the project as:

> **ASEAN Trust & Resilience Network: a low-bandwidth public service that helps families verify dangerous products and helps communities act on food and flood risk using official data.**

RecallRadar and Food prices & floods should remain two modules, but they need one shared promise: **turn fragmented official information into a safe, understandable action for people who cannot rely on fast internet, English-only portals, or expert interpretation.**

Do not present it as “many tools in one app.” Present it as a regional trust layer with two proven starting use cases.

## The three expansions that matter most

### 1. From app to distribution network

Add channels where people already communicate: WhatsApp, Viber, LINE, SMS, IVR, community health workers, schools, clinics, local governments, and market associations. The PWA remains the core product, but every verified alert should be deliverable through multiple channels.

Build a multilingual alert protocol with a stable message format: product or hazard, location, date, confidence, official source, recommended action, and correction for forwarded rumors. This makes the system reusable for recalls, floods, food shortages, heat warnings, and disease-related public-health notices.

### 2. From demo data to measurable field evidence

The current repository already documents 239 Malaysia price observations, a Myanmar snapshot covering 205 markets, and recall records across four regulators. Those are useful evidence assets, but they are not yet impact evidence.

Run a 60-day pilot with three groups:

- 100–200 households across two language communities for recall verification and forwarded-message checking.
- 10–20 community health workers, pharmacists, or consumer-protection volunteers for escalation and family-warning workflows.
- 5–10 planners or NGOs for the flood-price monitor and missing-data workflow.

Measure outcomes that a judge can verify: time to verify a product, false-forward corrections, percentage of users who choose the right action, successful offline use, alert delivery rate, planner time saved, and number of records corrected by citizen reports. Publish a short methods note and anonymized results dashboard.

### 3. From four-country coverage to a replicable country kit

Do not manually build every country integration. Create a **Country Launch Kit** with five contracts:

1. agency source adapter;
2. schema and provenance rules;
3. translation pack;
4. offline data package;
5. local partner and escalation directory.

Show one successful implementation in Malaysia and one in Myanmar or the Philippines. Then demonstrate that a third country can be configured in days, not months. This is the proof of regional scalability.

## The “big leap” feature to add

Add a **Community Resilience Brief** generated on a schedule for a selected district. It should combine:

- current verified recalls;
- flood or weather alerts;
- staple-price movement and missing observations;
- vulnerable household profiles;
- recommended actions;
- source freshness and confidence.

The AI may summarize and translate the brief, but every claim must link to a source record. A local planner should be able to export a one-page brief for a village, school, clinic, or market committee. This turns the project from a consumer checker into an operational public-service tool while preserving the existing responsible-AI architecture.

## What to build next

**First 30 days:** freeze the product narrative, add event logging with privacy safeguards, create the alert schema, recruit two pilot partners, and instrument the existing flows.

**Days 31–60:** run the household and planner pilots, ship WhatsApp/Viber/LINE message templates, add the Community Resilience Brief, and publish source freshness and confidence indicators.

**Days 61–90:** launch the second country kit, release anonymized impact results, obtain letters of support from regulators or NGOs, and record a two-minute demo that shows one household journey and one planner journey from alert to action.

## What to remove from the pitch

Avoid leading with the long feature list, generic “AI assistant” language, or unsupported claims about impact. Avoid claiming that Malaysia prices were caused by flooding; the current documentation correctly says the comparison is observational and non-causal. Avoid presenting modeled Myanmar estimates as retail quotes. These distinctions increase credibility.

The pitch should lead with one human consequence: a family receives a forwarded warning and can verify it before using or sharing a product. Then show the institutional consequence: a planner receives the same trusted data in a district brief and can act despite missing observations or weak connectivity.

## The target award-level story

The strongest final story would be:

> “We built a low-bandwidth regional trust layer for public warnings. In 60 days, households in two ASEAN language communities verified products faster and corrected forwarded rumors, while local planners used the same source-grounded system to monitor flood-related food-price signals. The platform is offline-first, multilingual, privacy-preserving, and deployable through a repeatable country kit. We are ready to scale from two pilots to five priority countries.”

That story is closer to the prior winner profile than adding another dashboard or chatbot. It shows a real system, real users, measurable outcomes, institutional partners, responsible AI, and a path to regional replication.
