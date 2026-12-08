import test from "node:test";
import assert from "node:assert/strict";

import {
  initialEscalation,
  nextStates,
  transition,
} from "../src/escalation-model.js";

test("mobile escalation starts detected and advances locally", () => {
  const initial = initialEscalation("PMAS-TEST-1", 1000);
  assert.equal(initial.state, "detected");
  const next = transition(initial, "action_started", 2000);
  assert.equal(next.state, "action_started");
  assert.equal(next.history.length, 2);
  assert.deepEqual(nextStates("resolved"), []);
});

test("mobile escalation rejects backward transitions", () => {
  const initial = initialEscalation("PMAS-TEST-1", 1000);
  const submitted = transition(initial, "report_submitted", 2000);
  assert.throws(() => transition(submitted, "action_started", 3000), /Cannot move/);
});
