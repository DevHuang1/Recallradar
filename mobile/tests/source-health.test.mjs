import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  formatAgeHours,
  sourceHealthLine,
  sourceNeedsAttention,
  sourceProvenanceLine,
  sourceStatusLabel,
  sourceStatusTone,
} from "../src/source-health.js";

test("formats freshness ages without inventing a retrieval time", () => {
  assert.equal(formatAgeHours(null), "no successful retrieval recorded");
  assert.equal(formatAgeHours(0.4), "less than an hour ago");
  assert.equal(formatAgeHours(5), "5h ago");
  assert.equal(formatAgeHours(49), "2d ago");
});

test("labels every source-health status", () => {
  assert.equal(sourceStatusLabel("healthy"), "Healthy");
  assert.equal(sourceStatusLabel("stale"), "Stale");
  assert.equal(sourceStatusLabel("failed"), "Failed");
  assert.equal(sourceStatusLabel("degraded"), "Degraded");
  assert.equal(sourceStatusLabel("not_configured"), "Not configured");
  assert.equal(sourceStatusLabel("something_else"), "Unknown");
});

test("maps status to accessible tones", () => {
  assert.equal(sourceStatusTone("healthy"), "ok");
  assert.equal(sourceStatusTone("failed"), "bad");
  assert.equal(sourceStatusTone("stale"), "warn");
  assert.equal(sourceStatusTone("degraded"), "warn");
  assert.equal(sourceStatusTone("not_configured"), "warn");
  assert.equal(sourceStatusTone("unknown"), "muted");
});

test("source line surfaces record count, age, and freshness SLA", () => {
  const line = sourceHealthLine({
    record_count: 2,
    freshness_age_hours: 49,
    freshness_sla_hours: 72,
  });
  assert.match(line, /2 records/);
  assert.match(line, /2d ago/);
  assert.match(line, /SLA 72h/);
});

test("missing retrieval and provenance are stated, not hidden", () => {
  const line = sourceHealthLine({
    record_count: 0,
    freshness_age_hours: null,
    freshness_sla_hours: 48,
  });
  assert.match(line, /no successful retrieval recorded/);
  const provenance = sourceProvenanceLine({ snapshot_id: null, parser_version: null });
  assert.match(provenance, /Snapshot: none/);
  assert.match(provenance, /Parser: unknown/);
});

test("attention is required for stale, failed, degraded, and unconfigured sources", () => {
  assert.equal(sourceNeedsAttention({ status: "healthy" }), false);
  assert.equal(sourceNeedsAttention({ status: "stale" }), true);
  assert.equal(sourceNeedsAttention({ status: "failed" }), true);
  assert.equal(sourceNeedsAttention({ status: "degraded" }), true);
  assert.equal(sourceNeedsAttention({ status: "not_configured" }), true);
});

test("renders the shared source-health fixture without dropping provenance", () => {
  const fixture = JSON.parse(
    readFileSync(new URL("../../fixtures/source_health/sample.json", import.meta.url), "utf8")
  );
  const healthy = fixture.sources.find((source) => source.status === "healthy");
  const stale = fixture.sources.find((source) => source.status === "stale");
  assert.ok(healthy);
  assert.ok(stale);
  assert.equal(sourceStatusLabel(healthy.status), "Healthy");
  assert.equal(sourceStatusLabel(stale.status), "Stale");
  assert.match(sourceHealthLine(healthy), /8 records/);
  assert.match(sourceHealthLine(healthy), /1h ago/);
  assert.match(sourceHealthLine(stale), /7d ago/);
  assert.match(sourceProvenanceLine(stale), /snap-fixture-singapore-hsa/);
  assert.equal(sourceNeedsAttention(healthy), false);
  assert.equal(sourceNeedsAttention(stale), true);
});
