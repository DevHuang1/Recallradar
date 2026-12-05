/*
 * Community Outcome Reporting — frontend draft
 *
 * Usage after a rendered result:
 *
 *   import { createOutcomeReporter } from "/outcome-reporting.js";
 *   const reporter = createOutcomeReporter({
 *     mount: document.querySelector("#outcome-report-slot"),
 *     context: "RecallCheck",
 *     sourceRecordId: matchedRecord?.id,
 *     language: currentLang,
 *     mode: dataMeta?.data_mode === "live" ? "online" : "demo",
 *     onSaved: () => recordStat?.("outcome_reports_saved"),
 *   });
 *   reporter.show();
 *
 * For the food monitor, use context "PriceMonitor" and pass a stable market or
 * comparison identifier as sourceRecordId. This module intentionally accepts
 * only closed-choice data and never reads textareas, screenshots, OCR, profile
 * names, or health guidance.
 */

const QUEUE_KEY = "ai4sdg_outcome_queue_v1";
const SCHEMA_VERSION = 1;
const ENDPOINT = "/api/outcome-reports";
const MAX_QUEUE_ITEMS = 100;
const MAX_ATTEMPTS = 8;
const BASE_RETRY_MS = 5_000;

function announceQueueStatus(extra = {}) {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  window.dispatchEvent(new CustomEvent("ai4sdg:outcome-queue-status", {
    detail: { ...getOutcomeQueueStatus(), ...extra },
  }));
}

const DEFAULT_LABELS = {
  eyebrow: "Community outcome",
  title: "What did you do next?",
  subtitle: "This anonymous report helps us measure whether the tool was useful. Do not include personal or health information.",
  consent: "Your report is not medical advice and does not prove that the tool caused an outcome.",
  helpfulTitle: "Was this result useful?",
  send: "Send anonymous report",
  save: "Save on this device",
  notNow: "Not now",
  saved: "Saved. Thank you.",
  queued: "Saved on this device. It will be sent when you choose to submit.",
  sent: "Anonymous report sent.",
  pending: "Waiting to sync.",
  failed: "Could not send yet. It remains saved on this device.",
  retry: "Try sending pending reports",
  actions: {
    checked_source: "I checked the official notice",
    stopped_using: "I stopped using the product",
    shared_warning: "I shared the official warning",
    contacted_professional: "I contacted a professional",
    flagged_market: "I flagged this market for follow-up",
    investigated_market: "I investigated the market",
    checked_another_source: "I checked another data source",
    saved_for_later: "I saved it for later",
    could_not_act: "I could not act yet",
    only_checked: "I only wanted to check the result",
  },
  usefulness: {
    helpful: "Helpful",
    somewhat_helpful: "Somewhat helpful",
    not_helpful: "Not helpful",
    incorrect: "Incorrect",
  },
};

const ACTIONS = {
  RecallCheck: ["checked_source", "stopped_using", "shared_warning", "contacted_professional", "could_not_act", "only_checked"],
  ClaimCheck: ["checked_source", "shared_warning", "checked_another_source", "could_not_act", "only_checked"],
  PriceMonitor: ["flagged_market", "investigated_market", "checked_another_source", "shared_warning", "could_not_act", "only_checked"],
  PilotFeedback: ["only_checked", "could_not_act"],
};

function labelsWith(overrides = {}) {
  return {
    ...DEFAULT_LABELS,
    ...overrides,
    actions: { ...DEFAULT_LABELS.actions, ...(overrides.actions || {}) },
    usefulness: { ...DEFAULT_LABELS.usefulness, ...(overrides.usefulness || {}) },
  };
}

function safeString(value, max = 120) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function safeOptionalCode(value) {
  const code = safeString(value, 40);
  return /^[A-Za-z0-9_-]+$/.test(code) ? code : undefined;
}

function makeClientId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `outcome_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readQueue() {
  try {
    const value = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
    return Array.isArray(value) ? value.filter(item => item && item.payload && item.client_id) : [];
  } catch {
    return [];
  }
}

function writeQueue(items) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(-MAX_QUEUE_ITEMS)));
  } catch {
    // Private browsing or full storage must not break the core application.
  }
}

function removeQueueItem(clientId) {
  writeQueue(readQueue().filter(item => item.client_id !== clientId));
}

function queueItem(payload, state = "pending") {
  const item = {
    client_id: makeClientId(),
    schema_version: SCHEMA_VERSION,
    payload,
    created_at_client: Date.now(),
    attempts: 0,
    last_attempt_at: 0,
    state,
  };
  writeQueue([...readQueue(), item]);
  announceQueueStatus();
  return item;
}

function backoffReady(item, now = Date.now()) {
  if (!item.last_attempt_at) return true;
  const delay = Math.min(15 * 60 * 1000, BASE_RETRY_MS * (2 ** Math.min(item.attempts, 8)));
  return now - item.last_attempt_at >= delay;
}

function sanitizePayload(input) {
  const allowedContexts = ["RecallCheck", "ClaimCheck", "PriceMonitor", "PilotFeedback"];
  const actions = new Set(Object.values(ACTIONS).flat());
  const usefulness = new Set(["helpful", "somewhat_helpful", "not_helpful", "incorrect"]);
  const context = allowedContexts.includes(input.context) ? input.context : "PilotFeedback";
  const action = actions.has(input.action) ? input.action : "only_checked";
  const rating = usefulness.has(input.usefulness) ? input.usefulness : undefined;
  return {
    context,
    outcome: context === "PriceMonitor" ? "PlannerFollowUp" : context === "ClaimCheck" ? "CorrectedMessage" : context === "RecallCheck" ? "VerifiedWarning" : "ToolFeedback",
    action,
    usefulness: rating,
    language: safeOptionalCode(input.language) || "en",
    mode: safeOptionalCode(input.mode) || "online",
    country_code: safeOptionalCode(input.countryCode),
    region_code: safeOptionalCode(input.regionCode),
    source_record_id: safeOptionalCode(input.sourceRecordId),
  };
}

async function sendQueueItem(item, fetchImpl = globalThis.fetch) {
  if (item.state === "local_only" || !fetchImpl || !backoffReady(item) || item.attempts >= MAX_ATTEMPTS) return { state: item.state, skipped: true };
  item.attempts += 1;
  item.last_attempt_at = Date.now();
  try {
    const response = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Idempotency-Key": item.client_id,
      },
      body: JSON.stringify(item.payload),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`outcome report request failed: ${response.status}`);
    removeQueueItem(item.client_id);
    return { state: "sent", clientId: item.client_id };
  } catch (error) {
    item.state = "failed";
    writeQueue(readQueue().map(existing => existing.client_id === item.client_id ? item : existing));
    return { state: "failed", clientId: item.client_id, error };
  }
}

export async function syncOutcomeQueue({ fetchImpl = globalThis.fetch, force = false } = {}) {
  if (!navigator.onLine && !force) {
    const offlineStatus = { sent: 0, ...getOutcomeQueueStatus() };
    announceQueueStatus(offlineStatus);
    return offlineStatus;
  }
  const queue = readQueue();
  let sent = 0;
  let failed = 0;
  for (const item of queue) {
    const result = await sendQueueItem(item, fetchImpl);
    if (result.state === "sent") sent += 1;
    if (result.state === "failed") failed += 1;
  }
  const status = { sent, ...getOutcomeQueueStatus() };
  announceQueueStatus(status);
  return status;
}

export async function submitSavedOutcomeReports({ fetchImpl = globalThis.fetch } = {}) {
  const saved = readQueue().filter(item => item.state === "local_only");
  saved.forEach(item => {
    item.state = "pending";
    item.attempts = 0;
    item.last_attempt_at = 0;
  });
  writeQueue([...readQueue().filter(item => item.state !== "local_only"), ...saved]);
  return syncOutcomeQueue({ fetchImpl, force: true });
}

export function getOutcomeQueueStatus() {
  const queue = readQueue();
  return {
    pending: queue.filter(item => item.state === "pending").length,
    failed: queue.filter(item => item.state === "failed").length,
    total: queue.length,
  };
}

export function installOutcomeQueueSync(options = {}) {
  const sync = () => syncOutcomeQueue(options);
  const onlineHandler = () => { sync(); };
  window.addEventListener("online", onlineHandler);
  const timer = window.setInterval(sync, options.intervalMs || 60_000);
  sync();
  return () => {
    window.removeEventListener("online", onlineHandler);
    window.clearInterval(timer);
  };
}

function createButton(label, value, group, className = "outcome-choice") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.dataset.value = value;
  button.dataset.group = group;
  button.textContent = label;
  return button;
}

export function createOutcomeReporter({
  mount,
  context = "PilotFeedback",
  language = "en",
  mode = "online",
  sourceRecordId,
  countryCode,
  regionCode,
  labels: labelOverrides,
  onSaved,
  onStatus,
} = {}) {
  if (!mount) throw new Error("createOutcomeReporter requires a mount element");
  const labels = labelsWith(labelOverrides);
  let action;
  let usefulness;
  let currentItem;

  const root = document.createElement("section");
  root.className = "outcome-reporter hidden";
  root.setAttribute("aria-labelledby", "outcome-reporter-title");
  root.innerHTML = `
    <div class="outcome-reporter__header">
      <p class="outcome-reporter__eyebrow"></p>
      <h2 id="outcome-reporter-title"></h2>
      <p class="outcome-reporter__subtitle"></p>
      <p class="outcome-reporter__consent"></p>
    </div>
    <div class="outcome-reporter__step outcome-reporter__step--action">
      <div class="outcome-reporter__choices" data-outcome-actions></div>
    </div>
    <div class="outcome-reporter__step outcome-reporter__step--usefulness hidden">
      <h3></h3>
      <div class="outcome-reporter__choices" data-outcome-usefulness></div>
    </div>
    <div class="outcome-reporter__actions">
      <button type="button" class="btn-green" data-outcome-send disabled></button>
      <button type="button" class="btn-outline" data-outcome-save disabled></button>
      <button type="button" class="text-action" data-outcome-dismiss></button>
    </div>
    <p class="outcome-reporter__status" role="status" aria-live="polite"></p>
  `;
  mount.replaceChildren(root);

  const eyebrow = root.querySelector(".outcome-reporter__eyebrow");
  const title = root.querySelector("h2");
  const subtitle = root.querySelector(".outcome-reporter__subtitle");
  const consent = root.querySelector(".outcome-reporter__consent");
  const usefulStep = root.querySelector(".outcome-reporter__step--usefulness");
  const usefulTitle = usefulStep.querySelector("h3");
  const actionChoices = root.querySelector("[data-outcome-actions]");
  const usefulChoices = root.querySelector("[data-outcome-usefulness]");
  const sendButton = root.querySelector("[data-outcome-send]");
  const saveButton = root.querySelector("[data-outcome-save]");
  const dismissButton = root.querySelector("[data-outcome-dismiss]");
  const status = root.querySelector(".outcome-reporter__status");

  eyebrow.textContent = labels.eyebrow || DEFAULT_LABELS.eyebrow;
  title.textContent = labels.title;
  subtitle.textContent = labels.subtitle;
  consent.textContent = labels.consent;
  usefulTitle.textContent = labels.helpfulTitle;
  sendButton.textContent = labels.send;
  saveButton.textContent = labels.save;
  dismissButton.textContent = labels.notNow;

  function setStatus(message, kind = "") {
    status.textContent = message;
    status.dataset.status = kind;
    onStatus?.({ message, kind });
  }

  function updateButtons() {
    sendButton.disabled = !action || !usefulness;
    saveButton.disabled = !action;
    actionChoices.querySelectorAll("button").forEach(button => button.classList.toggle("is-selected", button.dataset.value === action));
    usefulChoices.querySelectorAll("button").forEach(button => button.classList.toggle("is-selected", button.dataset.value === usefulness));
    usefulStep.classList.toggle("hidden", !action);
  }

  function buildPayload() {
    return sanitizePayload({ context, action, usefulness, language, mode, sourceRecordId, countryCode, regionCode });
  }

  function saveLocally(submit) {
    currentItem = queueItem(buildPayload(), submit ? "pending" : "local_only");
    onSaved?.({ ...currentItem, submitted: false });
    setStatus(labels.queued, "queued");
    root.classList.add("is-complete");
    if (submit && navigator.onLine) {
      sendQueueItem(currentItem).then(result => {
        if (result.state === "sent") {
          onSaved?.({ ...currentItem, submitted: true });
          setStatus(labels.sent, "sent");
        } else {
          setStatus(labels.failed, "failed");
        }
      });
    }
  }

  const actionSet = Object.prototype.hasOwnProperty.call(ACTIONS, context) ? ACTIONS[context] : ACTIONS.PilotFeedback;
  actionSet.forEach(value => {
    actionChoices.append(createButton(labels.actions[value] || value, value, "action"));
  });
  Object.entries(labels.usefulness).forEach(([value, label]) => {
    usefulChoices.append(createButton(label, value, "usefulness"));
  });

  root.addEventListener("click", event => {
    const button = event.target.closest("button[data-group]");
    if (!button) return;
    if (button.dataset.group === "action") action = button.dataset.value;
    if (button.dataset.group === "usefulness") usefulness = button.dataset.value;
    updateButtons();
  });
  sendButton.addEventListener("click", () => saveLocally(true));
  saveButton.addEventListener("click", () => saveLocally(false));
  dismissButton.addEventListener("click", () => {
    root.classList.add("hidden");
    setStatus("");
  });

  return {
    show() {
      action = undefined;
      usefulness = undefined;
      currentItem = undefined;
      root.classList.remove("hidden", "is-complete");
      usefulStep.classList.add("hidden");
      setStatus("");
      updateButtons();
      root.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    },
    hide() { root.classList.add("hidden"); },
    get element() { return root; },
    get payload() { return action ? buildPayload() : null; },
  };
}

// Safe to call once from app startup. It does not transmit anything offline.
export function startOutcomeReportingSync(options = {}) {
  return installOutcomeQueueSync(options);
}
