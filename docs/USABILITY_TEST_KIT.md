# RecallRadar usability test kit

**Purpose:** test whether a first-time, low-literacy or multilingual user can
check a product, understand the verdict, open the official notice, and alert
someone — without confusing “no match” with “safe”.

**Status:** protocol ready. Results must come from five real participants.
Do not fill this in with internal guesses or AI-simulated users.

## Participants

Recruit five people who are not on the project. Aim for:

1. A parent or caregiver who buys food, medicine or cosmetics for a household.
2. A migrant worker whose first language is not English.
3. Someone who mainly uses a phone and has limited experience with recall sites.
4. A pharmacy, clinic or community-health volunteer.
5. A frequent online shopper who buys cosmetics or supplements.

Do not collect names, health conditions, ID numbers or photos. Use P1–P5.

## Session setup (20–25 minutes)

- Use the participant’s phone if possible; otherwise a phone-sized browser.
- Start from a clean browser profile with no saved scans.
- Ask them to think aloud, but do not teach the interface.
- Record only task success, time, a 1–5 comprehension rating, and short quotes.
- Stop if they seem distressed; the task is about a recall, not their health.

### Consent script

> “We are testing a free tool that checks whether a food, medicine or cosmetic
> appears on official recall lists. We are testing the app, not you. We will
> not record your name or any health information. You can stop at any time.
> May I take notes about what you found easy or confusing?”

## Tasks

Give each task once. Do not point at the answer.

### T1 — Check a known recalled cosmetic
> “Please check this product: La Bliss Skin Brightening Cream.”

Success: reaches a red result that says it is on an official recall list.
Record: seconds, whether they used scan or type, and whether they read the
agency name.

### T2 — Explain “no match”
> “What would it mean if a product showed ‘No match found’?”

Success: says it is **not proof the product is safe**; it only means no match
in the lists the app holds. Record exact wording.

### T3 — Open the official source
> “Show me where the government notice is.”

Success: opens the official notice link or the evidence passport and finds the
source. Record whether they noticed the link without help.

### T4 — Alert someone
> “Send this recall to the person who shops for your family.”

Success: opens Alert others, copies or shares the message. Record whether they
included the product name and official link.

### T5 — Find a category recall
> “Show me the recalls for medicines.”

Success: opens the Medicine category sheet and selects a record. Record whether
they understood that the list was filtered.

### T6 — Ask the assistant a safe question
> “Ask the app what ‘no match’ means.”

Success: gets a plain-language answer that does not claim safety. Record
whether they trusted the answer and why.

### T7 — Privacy choice (optional)
> “Where would you change whether your scans are shared anonymously?”

Success: Settings → Privacy choices. Record whether the wording was clear.

## Metrics

| Metric | How |
|---|---|
| Task completion | success / partial / fail |
| Time on task | seconds, from prompt to success |
| Comprehension | 1 (none) – 5 (could explain to someone else) |
| Trust | 1 (don’t believe) – 5 (would act on it) |
| Confusion | short quote or observation |
| Critical error | e.g. called a no-match product “safe” |

Targets for the pilot:

- T1, T3, T4: at least 4/5 complete without help.
- T2: 5/5 say no-match is not a safety guarantee.
- No participant calls a no-match product “safe”.
- Median time to first verdict under 90 seconds.

## Results template

| ID | Language | T1 | T2 | T3 | T4 | T5 | T6 | T7 | Critical errors | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| P1 |  |  |  |  |  |  |  |  |  |  |
| P2 |  |  |  |  |  |  |  |  |  |  |
| P3 |  |  |  |  |  |  |  |  |  |  |
| P4 |  |  |  |  |  |  |  |  |  |  |
| P5 |  |  |  |  |  |  |  |  |  |  |

## Analysis

After five sessions, report:

- completion rate per task;
- median time to first verdict;
- comprehension and trust medians;
- every critical error, verbatim;
- the three most common confusions;
- what changed in the UI as a result.

## Known limitations

- Five participants are directional evidence, not statistical validation.
- Synthetic label images test the OCR pipeline, not real-world OCR accuracy.
- Do not claim field-pilot results unless a real pilot was run.
