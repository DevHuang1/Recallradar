import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeSuggestionText,
  rankCommunityRows,
  rankSearchSuggestions,
  recencyWeight,
  selectAssistantPromptIds,
} from "../suggest-model.mjs";

const DAY = 86400000;

test("recencyWeight decays with age and keeps a floor", () => {
  const now = 1_800_000_000_000;
  assert.ok(recencyWeight(now, now) > 0.99);
  assert.ok(recencyWeight(now - 21 * DAY, now) <= 0.51);
  assert.ok(recencyWeight(now - 400 * DAY, now) >= 0.15);
  assert.equal(recencyWeight(undefined, now), 0.6);
});

test("normalizeSuggestionText strips accents and collapses spaces", () => {
  assert.equal(normalizeSuggestionText("  Crème   Éclat "), "creme eclat");
});

test("community ranking favours recent categories, own checks and shares", () => {
  const now = 1_800_000_000_000;
  const scans = [
    { name: "My Cream", category: "Cosmetic", agency: "Malaysia NPRA", at: now - DAY },
    { name: "Old Milk", category: "Food", agency: "Philippines FDA", at: now - 200 * DAY },
  ];
  const rows = [
    { record_id: "r1", product_name: "Trending Food", category: "Food", agency: "Philippines FDA", count: 0, alerts: 0 },
    { record_id: "r2", product_name: "Cosmetic Match", category: "Cosmetic", agency: "Malaysia NPRA", count: 0, alerts: 0 },
    { record_id: "r3", product_name: "My Cream", category: "Food", agency: "Singapore HSA", count: 0, alerts: 0 },
    { record_id: "r4", product_name: "Shared Product", category: "Medicine", agency: "Singapore HSA", count: 0, alerts: 0 },
  ];
  const shares = { r4: { name: "Shared Product", count: 3, at: now } };
  const ranked = rankCommunityRows(rows, { scans, shares, nowMs: now }, (spec) => spec);
  const cosmetic = ranked.find((row) => row.record_id === "r2");
  const own = ranked.find((row) => row.record_id === "r3");
  const trendingFood = ranked.find((row) => row.record_id === "r1");
  const shared = ranked.find((row) => row.record_id === "r4");
  assert.equal(cosmetic._reason.key, "community.reasonCategory");
  assert.equal(cosmetic._reason.vars.category, "Cosmetic");
  assert.equal(own._reason.key, "community.reasonOwn");
  assert.equal(shared._reason.key, "community.reasonShared");
  assert.ok(cosmetic._score > own._score);
  assert.ok(own._score > trendingFood._score);
  // Formatter receives the raw category key; the UI translates it.
  assert.ok(ranked.every((row) => row._score >= 0));
});

test("community ranking handles empty scans without throwing", () => {
  const rows = [{ record_id: "a", product_name: "B", category: "Food", count: 1 }];
  const ranked = rankCommunityRows(rows, { scans: [], shares: {} });
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0]._reason, "");
});

test("search suggestions rank prefix over substring and tolerate typos", () => {
  const local = ["Super Glow Mask", "GlowPure Whitening Night Cream", "Other"];
  const { local: ranked } = rankSearchSuggestions({ query: "glo", local });
  assert.equal(ranked[0], "GlowPure Whitening Night Cream");

  const typo = rankSearchSuggestions({
    query: "glowpurr",
    local: ["GlowPure Whitening Night Cream", "Sahaana Fairness Cream"],
  });
  assert.deepEqual(typo.local, ["GlowPure Whitening Night Cream"]);

  const multi = rankSearchSuggestions({
    query: "whitening glwopure",
    local: ["GlowPure Whitening Night Cream", "Whitening Soap"],
  });
  assert.equal(multi.local[0], "GlowPure Whitening Night Cream");
});

test("search suggestions dedupe local from remote and keep empty-query order", () => {
  const result = rankSearchSuggestions({
    query: "cream",
    local: ["GlowPure Whitening Night Cream", "Cream A"],
    remote: ["glowpure whitening night cream", "Cream B"],
  });
  assert.deepEqual(result.local, ["Cream A", "GlowPure Whitening Night Cream"]);
  assert.deepEqual(result.remote, ["Cream B"]);

  const empty = rankSearchSuggestions({ query: "", local: ["b", "a"], remote: ["c"], limit: 2 });
  assert.deepEqual(empty.local, ["b", "a"]);
  assert.deepEqual(empty.remote, ["c"]);
});

test("assistant prompt selection is verdict-aware and capped at three", () => {
  assert.deepEqual(
    selectAssistantPromptIds({
      scans: [{ name: "X", verdict: "RED", category: "Cosmetic" }],
      trending: [1],
      consent: true,
    }),
    ["official", "alertFamily", "category"]
  );
  assert.deepEqual(
    selectAssistantPromptIds({
      scans: [{ name: "Y", verdict: "AMBER" }],
      consent: true,
    }),
    ["batch", "noMatch"]
  );
  assert.deepEqual(
    selectAssistantPromptIds({ scans: [], trending: [1, 2], consent: true }),
    ["how", "noMatch", "trending"]
  );
  assert.deepEqual(
    selectAssistantPromptIds({ scans: [{ name: "Z", verdict: "SLATE_GRAY" }], consent: false }),
    ["noMatch"]
  );
});
