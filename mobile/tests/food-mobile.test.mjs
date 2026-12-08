import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { buildComparison, dayList } from "../src/food-model.js";

const prices = JSON.parse(
  readFileSync(new URL("../../frontend/monitor/prices.json", import.meta.url), "utf8")
);

test("food model builds the same 11-day window as the web monitor", () => {
  assert.deepEqual(dayList("4"), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(dayList("23"), [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]);
});

test("food model compares recorded prices against the real snapshot", () => {
  const result = buildComparison(prices, {
    event: "23",
    item: "1440",
    market: "354",
    compare: "2678",
  });
  assert.ok(result);
  assert.ok(Math.abs(result.before[0] - 4.5) < 1e-9);
  assert.ok(Math.abs(result.after[0] - 4.285714285714286) < 1e-9);
  assert.equal(result.missing[0], 1);
  assert.equal(result.above, 0);
  assert.equal(result.observed, 7);
  assert.equal(result.postMissing, 0);
  assert.ok(Math.abs(result.before[1] - 4.5) < 1e-9);
  assert.ok(Math.abs(result.after[1] - 4.5) < 1e-9);
});

test("food model leaves missing quotes out of the mean", () => {
  const result = buildComparison(
    {
      series: {
        a: {
          x: {
            "2025-10-01": 1,
            "2025-10-02": null,
            "2025-10-03": 3,
            "2025-10-04": 4,
            "2025-10-05": 5,
            "2025-10-06": 5,
            "2025-10-07": 5,
          },
        },
        b: {},
      },
    },
    { event: "4", item: "x", market: "a", compare: "b" }
  );
  assert.ok(result);
  assert.ok(Math.abs(result.before[0] - 2) < 1e-9);
  assert.ok(Math.abs(result.after[0] - 5) < 1e-9);
  assert.equal(result.missing[0], 5);
  assert.equal(result.missing[1], 11);
});
