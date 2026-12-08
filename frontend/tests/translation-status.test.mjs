import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  needsReviewNotice,
  translationLabel,
  translationMetadataFor,
  translationNotice,
  translationStatusFor,
} from "../translation-status.mjs";

const fixture = JSON.parse(
  readFileSync(new URL("../../fixtures/translations/record-with-statuses.json", import.meta.url), "utf8")
);

test("returns all explicit translation statuses", () => {
  assert.equal(translationStatusFor(fixture, "en"), "official");
  assert.equal(translationStatusFor(fixture, "fil"), "human_reviewed");
  assert.equal(translationStatusFor(fixture, "my"), "machine_translated");
  assert.equal(translationStatusFor(fixture, "ms"), "fallback");
  assert.equal(translationStatusFor(fixture, "th"), "not_available");
});

test("defaults safely when metadata is absent", () => {
  const record = { plain_language_summary: { en: "Summary" } };
  assert.equal(translationStatusFor(record, "en"), "official");
  assert.equal(translationStatusFor(record, "my"), "not_available");
  assert.equal(translationMetadataFor(record, "my"), null);
});

test("labels and notices explain unreviewed translations", () => {
  assert.equal(translationLabel(fixture, "fil"), "Human-reviewed translation");
  assert.match(translationNotice(fixture, "my"), /machine translation/i);
  assert.match(translationNotice(fixture, "ms"), /English is shown/i);
  assert.match(translationNotice(fixture, "th"), /metadata is not available/i);
});

test("review notice only applies to unreviewed or missing provenance", () => {
  assert.equal(needsReviewNotice(fixture, "en"), false);
  assert.equal(needsReviewNotice(fixture, "fil"), false);
  assert.equal(needsReviewNotice(fixture, "my"), true);
  assert.equal(needsReviewNotice(fixture, "ms"), true);
  assert.equal(needsReviewNotice(fixture, "th"), true);
});
