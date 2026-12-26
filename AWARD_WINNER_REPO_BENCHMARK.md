# Award-Winner Repository and Implementation Benchmark

## Bottom line

The 2025 AI for SDGs Global Youth AI Future Innovation Competition winners were **not selected because they were open-source projects**. The public evidence emphasizes deployment, technical readiness, local relevance, measurable use, and pilot or commercialization potential. I found no verified public GitHub repository belonging to the winning implementations themselves.

That is not a weakness for ASEAN Public Tools. It means the stronger benchmark is **publicly auditable implementation**, not necessarily public source code: documented architecture, reproducible data contracts, evaluation results, source provenance, deployment instructions, and a credible pilot partner.

## Verified 2025 winners

The official UNU Macau announcement identifies five winners:

- **HUNU Climate Tech — Mongolia**, Climate Change Adaptation. The project supports nomadic herders with GPS-enabled applications, drone-compatible livestock counting, and digital-literacy workshops.
- **Green Leaf AI — Morocco**, Environmental Protection and Conservation. The project detects date-palm diseases, optimizes resource use, and supports sustainable farming.
- **Delibera — Singapore**, AI for Less Developed Countries. The project is an AI-powered inclusive public-dialogue platform.
- **VRAI AI — France**, AI for Less Developed Countries. The project detects counterfeit medicine from mobile images and was described as already deployed at large scale.
- **Plant Nutrition Auto-Dosing System — Macao SAR**, Special Macao Prize. The student project uses image recognition to identify nutrient deficiencies and automate irrigation.

Sources: [UNU winner announcement](https://x.com/UNUMACAU/status/1982041951303291248) and [UNU competition requirements](https://unu.edu/macau/youthaicompetition).

## Repository and product investigation

### HUNU Climate Tech

I found an official product site and mobile distribution links, but no verified public source repository. HUNU's public implementation is more mature than a typical hackathon demo: the Hunu app is live on the App Store and Google Play, and its published features include offline-capable livestock location tracking, geofencing, local weather forecasts, pasture and snow-depth satellite maps, and AI-based early warnings. The wider system includes computer-vision livestock counting, GPS-based pasture verification, satellite and soil checks, and in-person workshops. The site reports workshops in two provinces with more than 80 young nomadic herders and a plan to reach 21 provinces.

Source: [HUNU solutions](https://hunu.mn/solution/).

**Lesson for ASEAN Public Tools:** HUNU combines an app, physical or field data, an operational workflow, and training. It is not just a dashboard. It gives a specific user group a repeated decision tool and connects the result to a wider policy or market outcome.

### Green Leaf AI

I found an official product site and a public Devpost profile, but no verified public GitHub repository for the award-winning product. The official site describes mobile AI for early date-palm disease detection, data-driven water-use optimization, and biodiversity-friendly agriculture. It also lists prior programmes and recognitions, including ITU AI for Climate Action Innovation Factory and Falling Walls Lab Morocco. The public site presents a pilot-oriented agricultural solution, not an open-source codebase.

Sources: [Green Leaf AI](https://greenleafai.org/) and [Green Leaf AI on Devpost](https://devpost.com/software/green-leaf-ai).

**Lesson for ASEAN Public Tools:** A narrow, visually demonstrable use case is easier to validate than a broad platform. RecallRadar should keep one flagship workflow—such as counterfeit or recalled product verification—and show accuracy, time saved, and escalation outcomes.

### Delibera — Singapore

The award announcement describes Delibera as an AI-powered platform for inclusive public dialogue. A GitHub repository named [bearing-research/delibera](https://github.com/bearing-research/delibera) is public under Apache-2.0 and contains substantial technical documentation, tests, protocols, evidence tracking, human gates, replay, and evaluation tooling. However, it is **not verified as the Singapore award winner's repository**: the repository is under `bearing-research`, was created in January 2026, and its README describes a general decision-grade AI deliberation engine rather than the award entry. It should not be presented as the winner's code without confirmation from the team.

**Lesson if the repository is related:** the important pattern is not simply “open source.” It is auditable reasoning: evidence ledgers, claim validation, objections, human approval gates, deterministic replay, evaluation suites, and clear governance. ASEAN Public Tools can adopt the equivalent pattern for public alerts and price analysis.

### VRAI AI

I found an official commercial product site, but no public source repository. VRAI AI presents a smartphone-camera counterfeit-detection system, claims real-world deployment accuracy, lists patents, and describes a workflow involving verification at supply-chain transfer points, photographic evidence, quarantine, escalation, and KPI dashboards. Its public model is proprietary and partner-led rather than open source.

Source: [VRAI AI](https://www.vrai-ai.com/).

**Lesson for ASEAN Public Tools:** The award-level feature is a complete operational loop: scan, classify, provide evidence, escalate, and measure. RecallRadar should make the post-match action and escalation pathway as concrete as the match itself.

### Plant Nutrition Auto-Dosing System

I found the official award description and general third-party agricultural dosing projects, but no verified public repository or project page for the Macao student winner. The available description is too limited to claim technical architecture, deployment scale, or openness.

**Lesson for ASEAN Public Tools:** Do not overstate projects when the public evidence is thin. The same standard should apply to our own claims: distinguish prototype, pilot, validated deployment, and scaled operation.

## What ASEAN Public Tools should publish

Instead of trying to copy a proprietary winner or claiming to be open source without a plan, publish an **open implementation layer**:

1. **Open schemas:** recall record, source coverage, match explanation, alert, citizen report, price observation, and confidence fields.
2. **Open adapters:** at least one sample regulator adapter and one sample price-data adapter using documented test fixtures.
3. **Reproducible evaluation:** OCR field extraction accuracy, deterministic match precision and recall, rumor classification results, offline sync success, alert latency, and price-gap calculations.
4. **Audit artifacts:** source URLs, timestamps, registry versions, model version, rule version, and the exact evidence behind every answer.
5. **Deployment kit:** Docker Compose, environment examples, data import instructions, admin roles, backup policy, and a country-launch checklist.
6. **Pilot evidence:** anonymized household and planner results, signed partner letters, failure cases, and correction history.
7. **Responsible-AI policy:** what AI can do, what it cannot do, when a human must review, and how a user can challenge a record.

## Strategic conclusion

The award winners show four repeatable patterns: a narrow high-value user, real-world operating context, a complete action loop, and a path to scale through partners. Some have public products; at least one similarly named project is open source; none should be assumed to be open source without direct confirmation.

For ASEAN Public Tools, the winning move is to become **openly auditable and pilot-proven**, not merely open source. If the project publishes its schemas, evaluation harness, provenance model, country adapter template, and deployment kit while keeping sensitive data private, it can be more reproducible and trustworthy than a typical closed hackathon prototype without exposing regulator or household data.
