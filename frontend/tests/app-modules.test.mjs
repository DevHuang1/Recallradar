import test from "node:test";
import assert from "node:assert/strict";
import { STORAGE_KEYS } from "../js/app-storage.mjs";
import {
  CATEGORY_LABELS,
  COUNTRIES,
  PREFS_DEFAULTS,
  categoryLabel,
  loadPrefs,
  normalizePrefs,
  savePrefs,
} from "../js/app-prefs.mjs";
import { fmt, freshnessAge, freshnessState } from "../js/app-format.mjs";
import {
  API_CONTRACT_VERSION,
  fetchWithTimeout,
  isValidMatchResponse,
  isValidMeta,
  isValidPassport,
  validateMetaResponse,
  validateMatchResponse,
  validatePassportResponse,
} from "../js/app-api.mjs";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

test("localStorage keys are frozen and preserve existing names", () => {
  assert.equal(Object.isFrozen(STORAGE_KEYS), true);
  assert.deepEqual(STORAGE_KEYS, {
    prefs: "recallradar_app_v1",
    chat: "recallradar_chat_v1",
    shares: "recallradar_shares_v1",
    memory: "recallradar_assistant_memory_v1",
    scans: "recallradar_scans_v1",
    alerts: "recallradar_alerts_v1",
    alertCheck: "recallradar_alert_check_v1",
    alertManifest: "recallradar_alert_manifest_v1",
  });
  assert.equal(Object.isFrozen(PREFS_DEFAULTS), true);
  assert.equal(Object.isFrozen(COUNTRIES), true);
  assert.equal(Object.isFrozen(CATEGORY_LABELS), true);
});

test("prefs load, normalize legacy values, and round-trip", () => {
  const storage = memoryStorage();
  assert.deepEqual(loadPrefs(storage), { ...PREFS_DEFAULTS });
  const normalized = normalizePrefs({ category: "Cosmetics", country: "XX", lang: "de", easyRead: true });
  assert.equal(normalized.category, "Cosmetic");
  assert.equal(normalized.country, "SG");
  assert.equal(normalized.lang, "en-SG");
  assert.equal(normalized.easyRead, true);
  storage.setItem(STORAGE_KEYS.prefs, JSON.stringify({ country: "MY", lang: "ms", notify: true }));
  const loaded = loadPrefs(storage);
  assert.equal(loaded.country, "MY");
  assert.equal(loaded.lang, "ms");
  assert.equal(loaded.notify, true);
  assert.equal(loaded.textSize, "normal");
  assert.equal(loaded.highContrast, false);
  assert.equal(loaded.autoRead, false);
  assert.equal(loaded.speechRate, "normal");
  assert.equal(normalizePrefs({ textSize: "huge", speechRate: "fast" }).textSize, "normal");
  assert.equal(normalizePrefs({ textSize: "huge", speechRate: "fast" }).speechRate, "normal");
  assert.equal(savePrefs(storage, loaded), true);
  assert.equal(categoryLabel("ms", "Medicine"), "Ubat");
  assert.equal(categoryLabel("fil", "Medical Devices"), "Mga medikal na device");
  assert.equal(categoryLabel("en-SG", "Unknown"), "Unknown");
});

test("freshness tiers and formatting are deterministic", () => {
  const now = 1_800_000_000;
  assert.equal(freshnessState({ data_mode: "demo", last_synced_unix: now }, now), "demo");
  assert.equal(freshnessState({ data_mode: "live", last_synced_unix: now - 3600 }, now), "fresh");
  assert.equal(freshnessState({ data_mode: "live", last_synced_unix: now - 3 * 86400 }, now), "aging");
  assert.equal(freshnessState({ data_mode: "live", last_synced_unix: now - 9 * 86400 }, now), "stale");
  assert.equal(freshnessAge({ last_synced_unix: now - 120 }, now), 120);
  assert.equal(fmt("{n} records from {a}", { n: 10, a: 3 }), "10 records from 3");
});

test("runtime validators accept valid payloads and reject drifted ones", () => {
  assert.equal(typeof API_CONTRACT_VERSION, "string");
  const meta = {
    record_count: 3,
    last_synced_unix: 1,
    data_mode: "demo",
    manifest_id: null,
    manifest_status: "legacy",
    agencies: ["A"],
    source_coverage: [],
  };
  assert.equal(validateMetaResponse(meta).ok, true);
  assert.equal(isValidMeta({ ...meta, agencies: "nope" }), false);

  const match = {
    verdict: "RED",
    final_score: 1,
    plain_language_summary: "Stop using",
    field_breakdown: [],
    reporting_steps: [],
    evidence_record_ids: ["r1"],
    matched_record: { id: "r1" },
  };
  assert.equal(validateMatchResponse(match).ok, true);
  assert.equal(isValidMatchResponse({ ...match, verdict: 5 }), false);

  const passport = {
    code: "pp_123456789012345678901234",
    verdict: "RED",
    evidence_record_ids: ["r1"],
    agencies: ["A"],
    rule_version: "match-rules@1.0.0",
    output_hash: "a".repeat(64),
    input_hash: "b".repeat(64),
    created_at_unix: 1,
    manifest_id: "m1",
  };
  assert.equal(validatePassportResponse(passport).ok, true);
  assert.equal(isValidPassport({ ...passport, code: "bad" }), false);
  assert.equal(isValidPassport(null), false);
});

test("fetchWithTimeout aborts and surfaces timeout errors", async () => {
  const response = await fetchWithTimeout("https://example.test", {}, 100, async () => ({ ok: true }));
  assert.equal(response.ok, true);
  await assert.rejects(
    fetchWithTimeout(
      "https://example.test",
      {},
      5,
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        })
    ),
    (error) => error.code === "timeout"
  );
});
