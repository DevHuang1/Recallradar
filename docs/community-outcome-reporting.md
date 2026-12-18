# Community Outcome Reporting — Implementation Plan

## Purpose

Community Outcome Reporting will let people and planners record what happened after using ASEAN Public Tools. The feature should measure real-world action and usefulness without collecting names, contact details, health information, or unnecessary location data.

The first release should support four outcome types:

1. **Recall action** — a user verified a product warning, stopped using a product, contacted a professional, or shared an official warning.
2. **Message correction** — a forwarded warning was confirmed, corrected, or reported as unverified.
3. **Planner follow-up** — a planner flagged a market, investigated a price signal, or recorded that no action was possible.
4. **Tool feedback** — the result was useful, confusing, incorrect, unavailable, or too slow.

The feature must measure usefulness and action, not diagnose health conditions or claim that the tool caused an SDG outcome.

## Product principles

- **Anonymous by default.** Do not require an account, name, phone number, email address, or free-text personal story.
- **Minimal data.** Store event category, tool context, coarse geography if voluntarily supplied, language, connectivity mode, action selected, and timestamp. Avoid exact addresses and precise location.
- **Local first.** Save a report locally when offline and transmit only after the user explicitly enables submission or when the report is clearly framed as a non-sensitive operational report.
- **No health records.** Do not ask for symptoms, diagnoses, medication history, pregnancy details, or identifiable household information. For high-risk health situations, link to professional or emergency help instead of collecting details.
- **Evidence discipline.** A submitted report is a self-reported outcome signal, not verified causal evidence. Show this distinction in the UI and in exports.
- **Human review.** Reports must be reviewable, redacted where necessary, and markable as accepted, duplicate, needs clarification, or rejected.
- **Accessible and multilingual.** Use the existing English, Burmese, Malay, Thai, Filipino, and Mandarin translation structure, with short choices suitable for voice and low-literacy flows.

## Existing repository integration points

- **Frontend PWA:** `frontend/recall.html`, `frontend/app.js`, `frontend/styles.css`
- **Food monitor:** `frontend/monitor/index.html`, `frontend/monitor/monitor.js`, `frontend/suite.css`
- **Rust API and persistence:** `src/main.rs`, `src/models.rs`
- **Operations console:** `frontend/admin.html`, `frontend/admin.js`, existing admin state and report review APIs
- **Existing related feature:** Recall record issue reports use `POST /api/record-reports` and `data/record_reports.json`. Community outcome reports should use a separate endpoint and file so operational data quality reports are not mixed with user outcome data.
- **Offline shell:** `frontend/sw.js`, local storage keys, and existing cache/network behavior

## Phase 1 — Define the outcome taxonomy and consent copy

### 1.1 Add a small, fixed schema

Add the following Rust types to `src/models.rs`:

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutcomeReport {
    pub id: String,
    pub context: OutcomeContext,
    pub outcome: OutcomeType,
    pub action: OutcomeAction,
    pub usefulness: Option<UsefulnessRating>,
    pub language: String,
    pub mode: String,
    pub country_code: Option<String>,
    pub region_code: Option<String>,
    pub source_record_id: Option<String>,
    pub created_at_unix: u64,
    pub received_at_unix: u64,
    pub status: String,
    pub reviewed_at_unix: Option<u64>,
}
```

Recommended enumerations:

- `OutcomeContext`: `RecallCheck`, `ClaimCheck`, `PriceMonitor`, `PilotFeedback`
- `OutcomeType`: `VerifiedWarning`, `CorrectedMessage`, `PlannerFollowUp`, `ToolFeedback`
- `OutcomeAction`: `NoAction`, `StoppedUsing`, `SharedOfficialWarning`, `ContactedProfessional`, `CheckedAnotherSource`, `FlaggedMarket`, `InvestigatedMarket`, `SavedForLater`, `CouldNotAct`, `ReportedProblem`
- `UsefulnessRating`: `Helpful`, `SomewhatHelpful`, `NotHelpful`, `Incorrect`, `CouldNotUse`

Keep the first version closed-choice. Do not add a free-text field to the public report schema.

### 1.2 Define consent language

Use a short, explicit explanation before submission:

> “This anonymous report helps us measure whether the tool was useful. Do not include your name, contact details, symptoms, diagnosis, or other personal information. Your report is not medical advice and does not prove that the tool caused an outcome.”

Provide two choices:

- `Send anonymous report`
- `Not now`

For local-only pilot mode, allow the user to save the event on the device without sending it.

### 1.3 Define retention and access rules

Document the following policy in the repository:

- Retain raw outcome reports only for the pilot period plus a defined review window.
- Aggregate counts for reporting; do not publish individual records.
- Restrict admin access to the existing admin token and review console.
- Do not include report IDs, timestamps, or combinations of fields that could identify a household in public exports.
- Delete raw reports after aggregation and quality review according to the project’s deployment policy.

## Phase 2 — Backend API and persistence

### 2.1 Add request and response types

Add to `src/models.rs`:

```rust
#[derive(Debug, Deserialize)]
pub struct OutcomeReportRequest {
    pub context: String,
    pub outcome: String,
    pub action: String,
    pub usefulness: Option<String>,
    pub language: Option<String>,
    pub mode: Option<String>,
    pub country_code: Option<String>,
    pub region_code: Option<String>,
    pub source_record_id: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct OutcomeReportStatusRequest {
    pub status: String,
}
```

Validate all enum-like values server-side. Reject unknown values, oversized fields, exact coordinates, contact-like strings, and any request containing a free-text message. The endpoint should return a generic validation error without echoing sensitive input.

### 2.2 Add persistence helpers

In `src/main.rs` or a small persistence module:

- Load `data/outcome_reports.json` if present; otherwise use an empty list.
- Append reports atomically using the same safe-write pattern already used for admin and record-report files.
- Generate a server-side random or cryptographically strong opaque ID. Do not use personally meaningful IDs.
- Set `created_at_unix` from the client only for offline event ordering if needed, but set `received_at_unix` on the server.
- Default status to `new`.
- Keep the file outside the tracked demo dataset and add it to `.gitignore`.

Suggested statuses:

- `new`
- `reviewed`
- `accepted`
- `duplicate`
- `needs_followup`
- `rejected`

### 2.3 Add public endpoint

Add:

```text
POST /api/outcome-reports
```

Expected behavior:

- Accept one validated anonymous outcome report.
- Apply rate limiting or a simple per-IP/request throttle if the deployment already supports it.
- Do not require the admin token.
- Return only `{ "ok": true, "report_id": "..." }`.
- Never return stored reports from the public endpoint.
- Add `Cache-Control: no-store`.

### 2.4 Add admin endpoints

Add token-protected endpoints:

```text
GET  /api/admin/outcome-reports
POST /api/admin/outcome-reports/:id/status
GET  /api/admin/outcome-summary
```

`GET /api/admin/outcome-summary` should return aggregated counts by context, action, usefulness, language, mode, country, and review status. The response should suppress small cells below a configurable threshold, such as fewer than five reports, to reduce re-identification risk.

Do not expose raw reports in a public export. Admin raw access should be deliberate and clearly labeled as sensitive pilot data.

## Phase 3 — RecallRadar user flow

### 3.1 Add a post-result feedback card

After a deterministic product match or claim verification, show a compact card with a heading such as:

> “What did you do next?”

Use large, one-tap choices:

- I checked the official notice
- I stopped using the product
- I shared the official warning
- I contacted a professional
- I could not act yet
- I only wanted to check the result

Then ask:

> “Was this result useful?”

Choices:

- Helpful
- Somewhat helpful
- Not helpful
- Incorrect

Do not show the feedback card before the result is rendered. Do not imply that a “stopped using” response proves the product caused harm.

### 3.2 Add explicit safety language

For medical or health-related triage, place the feedback card after the safety guidance and before the source link. Include:

> “This report is anonymous and is not a medical record. If someone has serious symptoms, contact a qualified professional or emergency service.”

The existing profile-specific caution text must not be copied into the outcome record.

### 3.3 Track local pilot counters

Extend the existing privacy-preserving impact statistics with local-only counters:

- `outcome_prompts_shown`
- `outcome_reports_saved`
- `outcome_reports_sent`
- `outcome_reports_pending`
- `outcome_reports_failed`

Keep the existing `localStorage` model. Do not transmit these counters automatically.

## Phase 4 — Food prices & floods planner flow

### 4.1 Add a “Record follow-up” action

After a planner views a price comparison or market anomaly, add a button:

> “Record what happened”

Choices:

- Flagged this market for follow-up
- Investigated the market
- Checked another data source
- Shared the planner brief
- No action possible
- This result was not useful

Include the selected country, market or comparison ID, staple, data mode, and confidence category. Do not store a free-form note in the first release.

### 4.2 Add action state to the current session

Store the selected action locally so users can see:

- `Not recorded`
- `Saved on this device`
- `Waiting to sync`
- `Submitted`
- `Could not submit`

The UI should make clear that an observed price change is not proof of flood causation.

## Phase 5 — Offline queue and synchronization

### 5.1 Local queue format

Add a versioned local storage key:

```text
ai4sdg_outcome_queue_v1
```

Each queued item should contain:

- `client_id`
- `schema_version`
- sanitized report payload
- `created_at_client`
- `attempts`
- `last_attempt_at`
- `state` (`pending`, `sent`, `failed`)

Never queue raw text, screenshots, OCR images, health details, or contact information.

### 5.2 Sync behavior

- Save locally immediately after the user selects a response.
- Offer “Send anonymous report” as the explicit submission action.
- Attempt sync when the app is open and online.
- Use exponential backoff for temporary failures.
- Remove successfully submitted items after receiving `{ ok: true }`.
- Keep failed items locally with a visible retry option.
- Never block product matching, claim checking, or price exploration because the reporting endpoint is unavailable.

### 5.3 Service-worker behavior

Do not submit outcome reports from the service worker background. The current product promise is that important checks work offline and the prototype does not run background checks while closed. Synchronization should be initiated by the open page so the user can see state and errors.

## Phase 6 — Admin review console

Add an “Outcome reports” section to `frontend/admin.html` and `frontend/admin.js`.

The first view should show:

- total reports received;
- reports by context;
- action distribution;
- usefulness distribution;
- language and country coverage;
- offline versus online mode;
- review-status counts;
- reports below the small-cell suppression threshold.

The raw review table should show:

- received date, rounded to day;
- context and outcome;
- action;
- usefulness;
- language and coarse country/region;
- source record or market key;
- review status.

Do not show IP addresses, user agents, exact timestamps, or local storage identifiers in the normal table. If operational debugging needs those fields, keep them in server logs rather than the outcome dataset and document the retention period.

## Phase 7 — Evaluation and reporting

### 7.1 Pilot metrics

Track the following separately:

**Reach and engagement**

- Outcome prompts shown;
- reports saved;
- reports submitted;
- submission completion rate;
- offline queue completion rate.

**Usefulness and action**

- proportion selecting each action;
- helpful or somewhat helpful rate;
- incorrect-result rate;
- time from result to feedback;
- planner follow-up completion rate.

**Inclusion**

- language distribution;
- online versus offline usage;
- low-bandwidth completion rate;
- subgroup results where collection is lawful, voluntary, and sufficiently aggregated.

**Safety and quality**

- reports marked incorrect;
- record issues linked to an outcome report;
- review reversals;
- privacy or security incidents;
- duplicate and spam rate;
- unresolved reports.

Do not describe these metrics as reduced illness, improved food security, or avoided disaster losses without an independent comparison or a stronger evaluation design.

### 7.2 Export format

Add an admin-only aggregate export containing:

- reporting period;
- schema version;
- number of reports;
- suppressed-cell policy;
- counts by context, action, usefulness, language, mode, and country;
- limitations and missing-data note;
- statement that reports are self-reported and not causal evidence.

CSV and JSON are sufficient for the first release. A PDF export can be added later if needed for funders.

## Phase 8 — Tests

### Rust tests

Add unit tests for:

- valid outcome report acceptance;
- rejection of unknown enum values;
- rejection of oversized or unexpected fields;
- rejection of free-text and contact-like content if validation is implemented;
- atomic append and recovery from a missing file;
- admin status transition validation;
- small-cell suppression in the aggregate summary;
- public response not returning stored report contents.

### Frontend tests

Add browser or lightweight integration coverage for:

- post-result card appears after a product match;
- planner follow-up card appears after a monitor result;
- selecting “Not now” creates no queue item;
- offline submission becomes `pending`;
- reconnecting sends a sanitized payload;
- failed submission remains retryable;
- no screenshot, OCR text, profile name, or health caution is sent in the payload;
- language labels render for all supported languages.

### Manual acceptance tests

1. Submit a recall outcome while online and verify it appears in the admin summary.
2. Submit a recall outcome while offline, close and reopen the page, reconnect, and verify one submission only.
3. Submit a planner action for a modeled estimate and confirm the report labels it as modeled context.
4. Verify that a user cannot see another user’s report.
5. Verify that a report containing personal health information is not requested or stored by the public UI.
6. Verify that the application remains fully usable when the reporting endpoint returns an error.

## Suggested implementation order

1. Add schemas, validation, persistence, and the public POST endpoint.
2. Add the RecallRadar feedback card and local queue.
3. Add the planner follow-up action.
4. Add admin summary and review status controls.
5. Add multilingual strings and accessibility review.
6. Add aggregate export and pilot metrics.
7. Run the Rust, scraper, and frontend/manual acceptance tests.
8. Update the application deck with measured pilot results only after the first review cycle.

## Definition of done

The feature is ready for a pilot when:

- anonymous closed-choice reports work for both RecallRadar and Food prices & floods;
- offline reports can be queued and retried without blocking core features;
- the server validates and atomically stores sanitized reports;
- admin users can review and aggregate reports with small-cell suppression;
- all supported languages have usable labels;
- no public endpoint exposes raw reports;
- the feature has explicit non-causal and health-safety language;
- Rust and frontend tests cover validation, privacy, sync, and failure behavior;
- the submission materials distinguish prototype evidence, self-reported outcomes, and independently verified impact.
