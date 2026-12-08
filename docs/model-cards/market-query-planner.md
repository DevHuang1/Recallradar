# Model Card — Market Query Planner

## Purpose

Map a planner's natural-language question to a supported event, staple, market pair, and metric, then let the deterministic app compute the answer from recorded observations.

## Non-purpose

- Do not compute or invent prices.
- Do not estimate causation between a flood and a price change.
- Do not select an unsupported country, market, item, or event.
- Do not turn modeled Myanmar estimates into observed retail quotes.

## Provider and version

- Provider: Groq chat-completions API.
- Model: `GROQ_MODEL`, default `openai/gpt-oss-120b`.
- Fallback: the manual filters always work without a model key.

## Inputs and outputs

- Input: a question of 1–400 characters plus four public filter identifiers.
- Output: a JSON plan with `event`, `item`, `market`, `compare`, and `metric`.
- The server validates every identifier against bundled observations before using it.

## Decision boundary

The model selects parameters only. The chart, means, gaps, and caveats are computed deterministically from `frontend/monitor/prices.json` and the country snapshots.

## Known failure modes

- Selecting a market pair with insufficient observations.
- Confusing the 4 October and 23 October reports.
- Treating a modeled monthly estimate as a daily quote.
- Returning a plausible but unsupported identifier.
- Overclaiming causality in the answer.

## Mitigations

- Strict allow-list validation of every returned identifier.
- Deterministic calculation after selection.
- Visible three-day baseline, seven-day follow-up, missing dates, and source links.
- Non-causation caveat and modeled-vs-observed labels.

## Evaluation status

**Deterministic allow-list guard measured on 2026-12-08** with
`cargo test --locked deterministic_evaluation_report -- --nocapture`
(`fixtures/evaluation/market-plan-cases.json`): 9/9 plans classified correctly
(4 supported plans accepted, 5 unsupported or malformed plans rejected).

**Provider path measured on 2026-12-08** with
`python3 scripts/capture_provider_evaluation.py` against Groq
`openai/gpt-oss-120b`: 4/4 plans correct on the first attempt. Supported onion
change and chicken duration questions selected the expected event, item, markets,
and metric; causation and Bangkok questions were rejected as unsupported.

This is a small synthetic question set, not a field evaluation of planner
decision quality.

## Human review

A planner should inspect the selected parameters, missing observations, and caveats before using a brief in a decision.

## Privacy

Only the question and four public filter identifiers are sent. No user identity or account is required.
