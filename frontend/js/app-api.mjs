// API transport + lightweight runtime response validators.
// Contract version matches the server's JSON shapes; bump when a required
// response field changes and update scripts/check-api-contract.mjs with it.
export const API_CONTRACT_VERSION = "2026-12-24";

export async function fetchWithTimeout(url, options = {}, timeoutMs = 40000, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === "AbortError") {
      const timeout = new Error("timeout");
      timeout.code = "timeout";
      throw timeout;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isStringArray = (value) => Array.isArray(value) && value.every((item) => typeof item === "string");

export function validateMetaResponse(data) {
  const errors = [];
  if (!isObject(data)) return { ok: false, errors: ["meta response is not an object"] };
  if (typeof data.record_count !== "number") errors.push("record_count must be a number");
  if (typeof data.last_synced_unix !== "number") errors.push("last_synced_unix must be a number");
  if (typeof data.data_mode !== "string") errors.push("data_mode must be a string");
  if (!isStringArray(data.agencies)) errors.push("agencies must be a string array");
  if (!Array.isArray(data.source_coverage)) errors.push("source_coverage must be an array");
  if (typeof data.manifest_status !== "string") errors.push("manifest_status must be a string");
  if (data.manifest_id !== null && data.manifest_id !== undefined && typeof data.manifest_id !== "string") {
    errors.push("manifest_id must be a string or null");
  }
  return { ok: errors.length === 0, errors };
}

export function validateMatchResponse(data) {
  const errors = [];
  if (!isObject(data)) return { ok: false, errors: ["match response is not an object"] };
  if (typeof data.verdict !== "string") errors.push("verdict must be a string");
  if (typeof data.final_score !== "number") errors.push("final_score must be a number");
  if (typeof data.plain_language_summary !== "string") errors.push("plain_language_summary must be a string");
  if (!Array.isArray(data.field_breakdown)) errors.push("field_breakdown must be an array");
  if (!isStringArray(data.reporting_steps)) errors.push("reporting_steps must be a string array");
  if (!isStringArray(data.evidence_record_ids)) errors.push("evidence_record_ids must be a string array");
  if (
    data.matched_record !== null &&
    data.matched_record !== undefined &&
    (!isObject(data.matched_record) || typeof data.matched_record.id !== "string")
  ) {
    errors.push("matched_record must be null or an object with a string id");
  }
  return { ok: errors.length === 0, errors };
}

export function validatePassportResponse(data) {
  const errors = [];
  if (!isObject(data)) return { ok: false, errors: ["passport response is not an object"] };
  if (typeof data.code !== "string" || !data.code.startsWith("pp_")) errors.push("code must be a pp_ string");
  if (typeof data.verdict !== "string") errors.push("verdict must be a string");
  if (!isStringArray(data.evidence_record_ids)) errors.push("evidence_record_ids must be a string array");
  if (!isStringArray(data.agencies)) errors.push("agencies must be a string array");
  if (typeof data.rule_version !== "string") errors.push("rule_version must be a string");
  if (typeof data.output_hash !== "string") errors.push("output_hash must be a string");
  if (typeof data.input_hash !== "string") errors.push("input_hash must be a string");
  if (typeof data.created_at_unix !== "number") errors.push("created_at_unix must be a number");
  if (data.manifest_id !== null && data.manifest_id !== undefined && typeof data.manifest_id !== "string") {
    errors.push("manifest_id must be a string or null");
  }
  return { ok: errors.length === 0, errors };
}

export const isValidMeta = (data) => validateMetaResponse(data).ok;
export const isValidMatchResponse = (data) => validateMatchResponse(data).ok;
export const isValidPassport = (data) => validatePassportResponse(data).ok;
