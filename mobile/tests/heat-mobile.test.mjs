import test from "node:test";
import assert from "node:assert/strict";

import {
  buildActionPlan,
  heatCategory,
  heatIndexCelsius,
  pm25Category,
} from "../src/heat-model.js";

test("mobile heat model uses the same Rothfusz estimate", () => {
  assert.equal(heatIndexCelsius(32, 70), 40.4);
  assert.equal(heatCategory(40.4).key, "extreme_caution");
  assert.equal(pm25Category(35).key, "moderate");
});

test("mobile older-adult action plan stays focused", () => {
  const actions = buildActionPlan({
    profile: "older_adult",
    heat: heatCategory(40.4),
    haze: pm25Category(35),
  });
  assert.equal(actions.length, 3);
  assert.match(actions[0], /Limit outdoor work/);
  assert.match(actions[1], /pharmacist/);
  assert.match(actions[2], /urgent care/);
  assert.ok(!actions.some((action) => action.startsWith("Check the official")));
});
