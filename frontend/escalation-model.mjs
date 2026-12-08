export const ESCALATION_STATES = [
  "detected",
  "user_acknowledged",
  "action_started",
  "family_notified",
  "report_submitted",
  "resolved",
];

export const ESCALATION_LABELS = {
  detected: "Recall detected",
  user_acknowledged: "Acknowledged",
  action_started: "Action started",
  family_notified: "Family notified",
  report_submitted: "Report submitted",
  resolved: "Resolved",
};

export const ESCALATION_ACTION_LABELS = {
  user_acknowledged: "I understand",
  action_started: "Start action",
  family_notified: "Family notified",
  report_submitted: "Report submitted",
  resolved: "Mark resolved",
};

const NEXT_STATES = {
  detected: ["user_acknowledged", "action_started", "family_notified", "report_submitted", "resolved"],
  user_acknowledged: ["action_started", "family_notified", "report_submitted", "resolved"],
  action_started: ["family_notified", "report_submitted", "resolved"],
  family_notified: ["report_submitted", "resolved"],
  report_submitted: ["resolved"],
  resolved: [],
};

export function nextStates(state) {
  return [...(NEXT_STATES[state] || [])];
}

export function canTransition(from, to) {
  return nextStates(from).includes(to);
}

export function initialEscalation(recordId, now = Date.now()) {
  const at = Math.floor(now / 1000);
  return {
    record_id: recordId,
    state: "detected",
    updated_at_unix: at,
    history: [{ state: "detected", at_unix: at }],
  };
}

export function transition(escalation, next, now = Date.now()) {
  if (!escalation || !nextStates(escalation.state).includes(next)) {
    throw new Error(`Cannot move escalation from ${escalation?.state || "unknown"} to ${next}`);
  }
  const at = Math.floor(now / 1000);
  return {
    ...escalation,
    state: next,
    updated_at_unix: at,
    history: [...escalation.history, { state: next, at_unix: at }],
  };
}

export function isResolved(escalation) {
  return escalation?.state === "resolved";
}
