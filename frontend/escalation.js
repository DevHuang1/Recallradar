import { initialEscalation, transition } from "./escalation-model.mjs";

const ESCALATION_KEY = "recallradar_escalation_v1";
let cache = null;

function readStore() {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(ESCALATION_KEY) || "{}");
    cache = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    cache = {};
  }
  return cache;
}

function writeStore(store) {
  cache = store;
  try {
    localStorage.setItem(ESCALATION_KEY, JSON.stringify(store));
  } catch {
    // Keep the in-memory state for this page when storage is unavailable.
  }
}

export function getEscalation(recordId) {
  if (!recordId) return null;
  const store = readStore();
  return store[recordId] || initialEscalation(recordId);
}

export function advanceEscalation(recordId, next) {
  if (!recordId) return null;
  const store = readStore();
  const current = store[recordId] || initialEscalation(recordId);
  const updated = transition(current, next);
  store[recordId] = updated;
  writeStore(store);
  return updated;
}

export function resetEscalation(recordId) {
  const store = readStore();
  delete store[recordId];
  writeStore(store);
}

export function listEscalations() {
  return Object.values(readStore());
}
