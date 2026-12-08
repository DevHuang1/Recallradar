import test from "node:test";
import assert from "node:assert/strict";
import {
  actionCardText,
  buildActionPlan,
  heatCategory,
  heatIndexCelsius,
  pm25Category,
} from "../heat/heat-model.mjs";

test("heat index uses the Rothfusz regression and returns Celsius", () => {
  assert.equal(heatIndexCelsius(30, 80), 37.7);
  assert.equal(heatIndexCelsius(32, 70), 40.4);
  assert.equal(heatIndexCelsius(35, 60), 45.1);
  assert.equal(heatIndexCelsius(25, 60), 25);
});

test("heat index rejects out-of-range inputs", () => {
  assert.equal(heatIndexCelsius("not a number", 60), null);
  assert.equal(heatIndexCelsius(5, 60), null);
  assert.equal(heatIndexCelsius(30, 5), null);
});

test("heat categories switch at expected thresholds", () => {
  assert.equal(heatCategory(26.9).key, "low");
  assert.equal(heatCategory(27).key, "caution");
  assert.equal(heatCategory(32).key, "extreme_caution");
  assert.equal(heatCategory(41).key, "danger");
  assert.equal(heatCategory(54).key, "extreme_danger");
});

test("PM2.5 screening bands switch at expected thresholds", () => {
  assert.equal(pm25Category(15).key, "good");
  assert.equal(pm25Category(15.1).key, "moderate");
  assert.equal(pm25Category(35.1).key, "sensitive");
  assert.equal(pm25Category(55.1).key, "unhealthy");
  assert.equal(pm25Category(151).key, "very_unhealthy");
});

test("action plan stays focused and combines hazard and profile guidance", () => {
  const actions = buildActionPlan({
    profile: "outdoor_worker",
    heat: heatCategory(45),
    haze: pm25Category(60),
  });
  assert.ok(actions.length <= 3);
  assert.ok(actions.some((action) => action.includes("work-rest cycles")));
  assert.ok(actions.some((action) => action.includes("Avoid outdoor")));
  assert.ok(actions.some((action) => action.includes("urgent care")));
  assert.ok(!actions.some((action) => action.includes("official")));
});

test("older-adult action plan has three prioritized actions", () => {
  const actions = buildActionPlan({
    profile: "older_adult",
    heat: heatCategory(40.4),
    haze: pm25Category(35),
  });
  assert.equal(actions.length, 3);
  assert.match(actions[0], /Limit outdoor work/);
  assert.match(actions[0], /Keep outdoor time short/);
  assert.match(actions[1], /neighbours/);
  assert.match(actions[1], /pharmacist/);
  assert.match(actions[2], /urgent care/);
  assert.ok(!actions.some((action) => action.startsWith("Check the official")));
});

test("action card text is explicit that this is screening guidance", () => {
  const text = actionCardText({
    temperatureC: 35,
    humidity: 60,
    pm25: 60,
    profile: "older_adult",
  });
  assert.match(text, /Estimated heat index: 45\.1°C/);
  assert.match(text, /PM2\.5 screening band: Unhealthy/);
  assert.match(text, /not an official warning/);
  assert.match(text, /neighbours/);
});
