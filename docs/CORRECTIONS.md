# Regulator Correction Workflow

This workflow records a regulator or operator correction proposal and can publish an **approved**
proposal as a new immutable record version, snapshot, and manifest. It never overwrites the active
record or previous snapshot in place.

## Status model

```text
proposed
  -> under_review
  -> needs_changes
  -> under_review
  -> approved | rejected
  -> published          (only from approved, through the dedicated publish endpoint)
```

- `rejected` and `published` are terminal.
- The resolve endpoint accepts `under_review`, `needs_changes`, `approved`, and `rejected`.
- It rejects `published`; publication has its own endpoint and explicit official-source check.
- Every proposal starts with `publication_state: "not_published"` and
  `resulting_manifest_id: null`.

## Data captured

- correction ID and record ID
- one or more allowed field changes
- reason
- official supporting URL
- submitting agency/reviewer
- active manifest at proposal time
- creation and resolution timestamps
- resolution note and reviewer
- append-only resolution history
- resulting manifest ID and `publication_state: "published"` after publication

Allowed fields are limited to simple record fields: product name, brand, category, registration
number, batch number, agency, country code, hazard, warning level, recall date, and official
source URL. Free-form localized summaries and reporting steps are excluded.

## API

```text
POST /api/admin/records/:id/corrections
GET  /api/admin/corrections
POST /api/admin/corrections/:id/resolve
POST /api/admin/corrections/:id/publish
GET  /api/records/:id/history
```

The first four require `X-Admin-Token`. The public history endpoint omits reviewer identities,
submission names, and resolution notes; it returns status, proposed changes, reason, supporting
URL, manifest IDs, timestamps, and publication state.

## Publication requirements

`POST /api/admin/corrections/:id/publish` requires:

- an **approved** proposal that is still `not_published`
- the exact active manifest recorded when the proposal was reviewed
- a reviewer and publication note
- `official_source_checked: true`
- a corrected record that passes publication validation

Publication:

1. Applies the approved field changes to a **new record version**.
2. Writes a new immutable `records.jsonl` snapshot.
3. Writes a new manifest with `parent_manifest_id` lineage and hashes.
4. Atomically replaces `data/live/active_manifest.json`.
5. Reloads the active registry.
6. Updates the proposal to `published` with `resulting_manifest_id`.
7. Appends a `correction_published` audit event.

The previous snapshot, manifest, record version, and Evidence Passports remain on disk and
replayable. A failed proposal save after activation restores the previous active manifest.
A correction that changes content fields (product name, brand, category, hazard, or warning level)
marks non-English translation metadata as `not_available` with a review-required note.

## Publication restrictions

- `agency` and `country_code` changes require a new source adapter and snapshot; they are rejected
  at publication even though they can be recorded in a proposal.
- `plain_language_summary` and `reporting_steps` are excluded from the publication slice.
- A proposal whose recorded manifest is no longer active must be re-reviewed before publication.
- The corrected record must have source provenance; rebuild the active snapshot if it does not.

## Safety rules

- A proposal cannot reference a record absent from the active registry.
- A proposal never mutates the active record; only the dedicated publish operation creates a new
  snapshot and manifest.
- A resolution cannot move a terminal proposal.
- The resolve endpoint cannot claim publication.
- Publication requires explicit official-source confirmation and an approved proposal.
- Malformed correction state fails closed instead of being overwritten.
- Proposal, resolution, and publication actions emit append-only audit events.
- The admin console displays `not_published` or `published` and the resulting manifest ID.

## Tests

`scripts/test_audit_bundle_flow.py` covers:

- proposal creation
- blocked fields and URLs
- admin and public listing
- transition history
- terminal-state rejection
- resolution-level publication rejection
- publication without official-source confirmation
- successful publication
- corrected-record matching under the new manifest
- old-record matching returning a non-exact verdict
- old Evidence Passport remaining bound to the old manifest
- new Evidence Passport binding to the new manifest
- old and new manifest hash verification
- repeat-publication rejection
- unchanged records before publication
- audit events
