import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

test("mobile heat model matches the web source", () => {
  assert.equal(read("../src/heat-model.js"), read("../../frontend/heat/heat-model.mjs"));
});

test("mobile official alert links match the web source", () => {
  assert.equal(
    read("../src/official-alerts.json"),
    read("../../frontend/heat/official-alerts.json")
  );
});

test("mobile escalation model matches the web source", () => {
  assert.equal(
    read("../src/escalation-model.js"),
    read("../../frontend/escalation-model.mjs")
  );
});
