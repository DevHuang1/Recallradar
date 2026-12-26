# Improved Ideas: What the Five Winners Change About Our Plan

This note turns the winner investigation and the auditability work into product decisions. It is the bridge between `ALL_WINNER_APPS_INVESTIGATION_LIVE.md`, `AUDITABLE_ARCHITECTURE_AND_WINNING_PITCH.md`, and what we actually build next.

## 1. The five lessons, stated as design rules

| Winner | Transferable strength | Design rule we adopt |
|---|---|---|
| HUNU (Mongolia) | Live app, real hardware, a named user with an outcome | Ship one narrow flow with real users before widening scope; treat offline and low-signal use as a first-class path |
| VRAI AI (France) | Scan → evidence → quarantine → escalation → KPI | Make the operational loop explicit and measurable, not just the detection step |
| Green Leaf AI (Morocco) | Narrow agricultural workflow with annotated field images | Publish dataset and model cards for every AI component; keep scope honest |
| Delibera (Singapore) | Governance, multilingual deliberation, negotiation design | Treat governance and multilingual review as product surfaces, not documentation |
| Macao auto-dosing | Image-based diagnosis plus physical actuation | If a claim needs hardware or control logic, publish the spec or do not claim the outcome |

The shared gap is not ambition. It is **reproducibility**: no winner had a public package that let an outsider replay input → decision → evidence → outcome.

## 2. Five upgraded ideas

### 2.1 Evidence Passport

Every answer gets a short code (and QR) that reopens the exact answer, manifest ID, record IDs, rule version and timestamp. A forwarded family warning can carry the passport code, so a recipient can check the claim instead of trusting the forward.

Why it matters: this directly attacks the forwarded-rumor problem, and it makes our auditability visible to a non-technical user in one interaction.

Minimum build: `GET /p/{code}` resolving to a signed, read-only answer page; code stored with the audit event, no personal data.

### 2.2 Source Health Score

A public per-agency page: last success, freshness against SLA, record count, failure history, parser version. Generated from manifests, not hand-written.

Why it matters: HUNU and Green Leaf both depend on upstream institutions; nobody publishes the health of that dependency. This also gives regulators a reason to engage.

Minimum build: `/health` page plus `/api/sources` reading the active manifest chain.

### 2.3 Audit Bundle Export

One command produces an archive a reviewer or regulator can verify offline: snapshot files, manifest, checksums, rule versions, benchmark report, verification instructions.

Why it matters: “open source” is not the same as “auditable”. A bundle is the artifact that makes the claim concrete, and it is the thing a ministry can actually accept.

Minimum build: `scripts/audit_bundle.py --manifest ... --out bundle.tar.gz` plus `verify.sh` inside the bundle.

### 2.4 Regulator Review Console

A partner-facing view where an agency can see which of its records we hold, flag an error, and sign a correction — without seeing any citizen data.

Why it matters: Delibera’s governance instinct is right, but governance needs an interface. This turns our ops console into a shared correction loop.

Minimum build: token-scoped record view, correction proposal, signed resolution, versioned history.

### 2.5 Pre-registered Pilot

Publish metrics, thresholds, sample size and analysis plan before enrolment. Then publish the result, including the misses.

Why it matters: it converts “impact” from a slide claim into a testable protocol, and it is the cleanest contrast with winners whose outcomes are asserted rather than measured.

Minimum build: `docs/pilot/PROTOCOL.md` with a version, a date, and a signed commit hash before fieldwork starts.

## 3. What this changes in the product

**Scope discipline.** One household flow (product check with evidence and next action) and one planner flow (price/flood question with gaps and caveats). Resist adding categories until both have replay and benchmark coverage.

**Channel discipline.** Web PWA, mobile app, and messaging bots share the same deterministic core. Bots matter because Viber, WhatsApp and LINE are where the rumor already travels.

**Language discipline.** Translation is a communication layer with review status. A summary without a reviewed translation is shown in English, with that stated.

**Offline discipline.** The offline cabinet is not a fallback feature; it is the deployment mode for low-signal areas. Offline bundles must be signed and carry a manifest ID.

## 4. What we should stop claiming

- Stop implying breadth of coverage. Six sources with visible health beats twenty unverified ones.
- Stop describing AI as the decision-maker. It extracts and routes.
- Stop reporting adoption numbers without a denominator and a date.
- Stop treating “open source” as the differentiator. The differentiator is reproducible evidence.

## 5. The 90-day build order

| Window | Ship | Proof artifact |
|---|---|---|
| Days 1–15 | Manifest resolver in the Rust server; provenance in match responses | `/api/meta` returns manifest ID; replay test |
| Days 16–30 | Evidence drawer + “Why am I seeing this?” on web and mobile | Recorded demo; screenshot in README |
| Days 31–45 | Audit events + Evidence Passport | Passport page resolving a seeded answer |
| Days 46–60 | Public benchmark run in CI + source health page | CI badge; `/health` page |
| Days 61–75 | Regulator review console + audit bundle export | Bundle verified on a clean machine |
| Days 76–90 | Pilot with pre-registered protocol | Published results with limitations |

## 6. How this sharpens the pitch

The pitch is no longer “we built more features than last year’s winners”. It is:

> They proved these problems matter. We are proving our answers can be checked.

Three sentences to keep:

1. “AI can help us understand the question. It cannot invent the record.”
2. “Replay, don’t trust.”
3. “Fund the evidence, not the demo.”

And one rule for every future slide: if a claim has no command, file or live page behind it, it does not go in.
