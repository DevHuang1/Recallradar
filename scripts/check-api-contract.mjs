#!/usr/bin/env node
// Offline contract check for the frontend's runtime response validators.
// Run from benchmarks/run.sh so response-shape drift fails the gate.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  API_CONTRACT_VERSION,
  validateMetaResponse,
  validateMatchResponse,
  validatePassportResponse,
} from "../frontend/js/app-api.mjs";

const hash = (char) => char.repeat(64);
const samples = {
  meta: {
    record_count: 1,
    last_synced_unix: 1,
    data_mode: "demo",
    manifest_id: null,
    manifest_status: "legacy",
    agencies: ["Malaysia NPRA"],
    source_coverage: [],
  },
  match: {
    verdict: "RED",
    verdict_label: "Matched recall",
    guardrail_notice: "",
    final_score: 1,
    active_weight_sum: 1,
    field_breakdown: [],
    matched_record: { id: "PMAS-2026-MY-001" },
    extracted_input: {},
    plain_language_summary: "Stop using",
    reporting_steps: [],
    manifest_id: "manifest-1",
    evidence_record_ids: ["PMAS-2026-MY-001"],
  },
  passport: {
    code: "pp_123456789012345678901234",
    created_at_unix: 1,
    manifest_id: "manifest-1",
    manifest_status: "ok",
    input_hash: hash("a"),
    output_hash: hash("b"),
    verdict: "RED",
    verdict_label: "Matched recall",
    evidence_record_ids: ["PMAS-2026-MY-001"],
    agencies: ["Malaysia NPRA"],
    source_urls: ["https://example.test/notice"],
    rule_version: "match-rules@1.0.0",
    model_version: null,
    uncertainty: "tied to manifest",
    signoff_status: "not_reviewed",
    matched_record: null,
  },
};

assert.equal(validateMetaResponse(samples.meta).ok, true);
assert.equal(validateMatchResponse(samples.match).ok, true);
assert.equal(validatePassportResponse(samples.passport).ok, true);
assert.equal(validateMetaResponse({ ...samples.meta, agencies: "x" }).ok, false);
assert.equal(validateMatchResponse({ ...samples.match, evidence_record_ids: "x" }).ok, false);
assert.equal(validatePassportResponse({ ...samples.passport, code: "nope" }).ok, false);

const app = readFileSync(new URL("../frontend/js/app.js", import.meta.url), "utf8");
for (const symbol of ["isValidMeta", "isValidMatchResponse", "isValidPassport"]) {
  assert.ok(app.includes(symbol), `app.js uses ${symbol}`);
}
const html = readFileSync(new URL("../frontend/recall.html", import.meta.url), "utf8");
assert.ok(html.includes('type="module" src="/js/app.js"'), "recall.html loads app.js as a module");

console.log(JSON.stringify({ status: "pass", contract: API_CONTRACT_VERSION, endpoints: 3 }));
