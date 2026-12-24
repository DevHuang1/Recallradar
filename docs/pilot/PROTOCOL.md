# Pre-Registered Pilot Protocol — ASEAN Public Tools

- **Protocol version:** 1.0.0
- **Date:** 2026-12-08
- **Status:** Pre-registered template; field sessions deferred by project decision on 2026-12-08. No field results have been collected.
- **UI note:** the current clean-room `frontend/` ships RecallRadar only. The planner (Food prices & floods) and Heat & haze pages referenced below are archived and not served; restore those pages before running those test arms.
- **Source commit:** `<fill after freezing the pilot build>`
- **Protocol owner:** `<applicant name>`
- **Partner(s):** `<named partner(s), if confirmed>`

## 1. Purpose

Test whether households and local planners can use ASEAN Public Tools to make a faster, safer, and more evidence-aware decision than their current workflow.

This protocol follows the winner lessons: one narrow workflow, a real operating context, a complete action loop, offline operation, local-language review, and measured outcomes. It does **not** claim impact until data is collected with this protocol.

## 2. Scope

### Household workflow — RecallRadar

A participant checks one recalled product, one non-recalled product, and one forwarded warning. The expected loop is:

```text
check / paste / scan
  -> deterministic match
  -> source and uncertainty
  -> next action (warn family, triage, report, or stop)
```

### Planner workflow — Food prices & floods

A planner compares one documented Malaysian flood event with a second market, inspects missing observations, and distinguishes observed prices from modeled Myanmar estimates.

### Heat and haze workflow — Heat & haze

A participant uses one hot/hazy scenario, selects the relevant household profile, and explains the next action from the generated card.

## 3. Target users and sample size

| Group | Target | Minimum | Notes |
|---|---:|---:|---|
| Household participants | 15 | 5 | At least two language profiles; include one older adult or caregiver where possible |
| Community health / pharmacy / consumer volunteers | 5 | 3 | Can test escalation and family-warning workflows |
| Planners or NGO staff | 5 | 3 | Test flood-price comparison and missing-data reasoning |
| Heat/haze participants | 10 | 5 | Caregivers, older adults, or outdoor workers |

Recruit through a named community, clinic, pharmacy, school, NGO, or municipal partner. Do not claim a partner until they have agreed in writing.

## 4. Baseline workflow

Ask each participant how they currently check a product warning, a forwarded message, a flood-related price change, or a heat/haze warning. Record the baseline method and time before showing the tool. Do not compare the tool only with itself.

## 5. Test scenarios

### RecallRadar

1. Seeded recalled product: *GlowPure Whitening Night Cream* (matching batch).
2. Non-recalled product with a known registration number.
3. Forwarded Viber/WhatsApp-style warning with a real product and a false detail.
4. Offline check using the cached Cabinet.

### Food prices & floods

1. 23 October 2025 onion comparison: Pasar Besar Alor Star vs Pasar Awam Jitra.
2. A market with a missing daily quote.
3. One Myanmar monthly estimate with a low confidence score.

### Heat & haze

1. 35°C, 60% humidity, PM2.5 60 µg/m³, older adult profile.
2. A second profile selected by the participant.
3. Copy the action card and explain the first action.

## 6. Primary metrics

| Metric | Definition | Target |
|---|---|---:|
| Correct recall identification | Participant identifies the recalled product and the official source | ≥ 80% |
| Time to verify a product | Median seconds from first input to a decision | ≤ 120 s |
| Correct forwarded-message disposition | Participant chooses the right action for a partial/false claim | ≥ 75% |
| Correct heat/haze action | Participant names the first action consistent with the card | ≥ 80% |
| Offline completion | Participant completes the task with network disabled | ≥ 80% |
| Planner missing-data detection | Planner identifies at least one missing observation | ≥ 80% |
| Escalation completion | Participant generates a family warning, opens triage, or files a record report | ≥ 60% |
| Source comprehension | Participant can point to the agency/source behind the answer | ≥ 80% |

## 7. Secondary metrics

- Median time to explain the result in the participant's own words.
- Translation comprehension by language.
- Number of participants who would check the official source before forwarding.
- Number of record-quality reports or corrections submitted during the session.
- Number of failed/abandoned tasks and the reason.
- For planners: stated time saved and whether they would use the brief again.

## 8. Definitions

- **False positive:** the tool or participant treats a non-recalled product or false claim as confirmed.
- **False negative:** the tool or participant misses a documented recall or official warning that was present in the test set.
- **Abstention:** the tool declines to assert a match because evidence is insufficient; record it separately from an incorrect answer.
- **Offline success:** the task completes with the network disabled after one online warm-up.
- **Language comprehension:** participant can explain the result in the session language without switching to English.

## 9. Data handling and privacy

- Do not record names, phone numbers, addresses, health conditions, or raw label images in the pilot dataset.
- Use a random participant code; keep the linkage key offline and separate.
- Record only task outcomes, timings, language, profile category, offline status, and aggregate feedback.
- Obtain informed consent before the session. Explain that this is a prototype, not medical advice.
- Delete raw notes after the anonymized summary is checked.
- The app's local Cabinet, alerts, and impact counts stay on the device.

## 10. Session procedure

1. Read the consent script from `PARTNER_KIT.md`.
2. Record baseline method and language.
3. Run the assigned scenarios without coaching; note prompts and failures.
4. Ask the participant to explain the answer and the next action.
5. Record timings, outcome, confidence, and any confusion.
6. Ask what they would change; do not defend the design.
7. Thank the participant and provide the official source/agency route.

## 11. Analysis plan

- Report denominators, not just percentages.
- Report median and interquartile range for time-to-verify; do not hide long tails.
- Stratify by language, profile, and offline/online.
- Include failed tasks and false positives/negatives.
- Do not infer causation from the flood-price comparison; report it as an observational comparison.
- If the sample is below the minimum, label results as a usability test, not impact evidence.

## 12. Exclusion criteria

Exclude a session if:

- the participant is a project team member;
- consent is not recorded;
- the task is interrupted before the decision point by an unrelated event;
- the device cannot render the app and no replacement device is available.

Record exclusions and reasons.

## 13. Limitations

- Small convenience sample; not representative of ASEAN.
- Lab or community-room settings may not reflect real market/emergency conditions.
- The tool covers a limited source set and a limited date range.
- Heat/haze guidance is screening, not an official alert or medical diagnosis.
- The pilot cannot prove that a product is safe or that a price change was caused by flooding.

## 14. Results and evidence

Publish:

- anonymized results using `RESULTS_TEMPLATE.md`;
- the protocol version and source commit;
- the tested manifest ID and source-health snapshot;
- representative failure cases;
- the partner confirmation and date.

Do not claim field impact until this package exists.
