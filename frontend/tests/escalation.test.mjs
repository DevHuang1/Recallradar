import test from "node:test";
import assert from "node:assert/strict";
import {
  ESCALATION_LABELS,
  canTransition,
  initialEscalation,
  isResolved,
  nextStates,
  transition,
} from "../escalation-model.mjs";

test("initial escalation starts detected with history", () => {
  const escalation = initialEscalation("PMAS-2026-MY-001", 1_796_608_800_000);
  assert.equal(escalation.state, "detected");
  assert.equal(escalation.record_id, "PMAS-2026-MY-001");
  assert.equal(escalation.history.length, 1);
  assert.equal(escalation.history[0].state, "detected");
});

test("allowed transitions include direct action jumps", () => {
  assert.equal(canTransition("detected", "user_acknowledged"), true);
  assert.equal(canTransition("detected", "family_notified"), true);
  assert.equal(canTransition("detected", "report_submitted"), true);
  assert.equal(canTransition("action_started", "family_notified"), true);
  assert.equal(canTransition("report_submitted", "resolved"), true);
});

test("terminal and backward transitions are rejected", () => {
  assert.equal(canTransition("resolved", "detected"), false);
  assert.equal(canTransition("family_notified", "detected"), false);
  assert.deepEqual(nextStates("resolved"), []);
});

test("transition appends immutable history", () => {
  const first = initialEscalation("record-1", 1_000_000);
  const second = transition(first, "user_acknowledged", 1_001_000);
  const third = transition(second, "family_notified", 1_002_000);
  assert.equal(third.state, "family_notified");
  assert.deepEqual(
    third.history.map((entry) => entry.state),
    ["detected", "user_acknowledged", "family_notified"]
  );
  assert.equal(first.history.length, 1, "original object must not be mutated");
});

test("resolved is terminal", () => {
  const resolved = transition(initialEscalation("record-2"), "resolved");
  assert.equal(isResolved(resolved), true);
  assert.throws(() => transition(resolved, "report_submitted"));
});

test("labels cover every state", () => {
  for (const state of ["detected", "user_acknowledged", "action_started", "family_notified", "report_submitted", "resolved"]) {
    assert.ok(ESCALATION_LABELS[state]);
  }
});
