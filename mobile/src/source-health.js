/**
 * Pure source-health presentation helpers shared by the mobile Sources tab and
 * its offline unit test. Kept as plain JS so `node --test` can run it without a
 * TypeScript build step.
 *
 * @typedef {Object} SourceHealth
 * @property {string} source_id
 * @property {string} agency
 * @property {string} country_code
 * @property {string} dataset_kind
 * @property {string} status
 * @property {number|null} freshness_age_hours
 * @property {number} freshness_sla_hours
 * @property {string|null} snapshot_id
 * @property {string|null} parser_version
 * @property {number} record_count
 * @property {string[]} errors
 * @property {string} limitation
 * @property {string} source_url
 */

/** @type {Record<string, string>} */
export const SOURCE_STATUS_LABELS = {
  healthy: "Healthy",
  stale: "Stale",
  failed: "Failed",
  degraded: "Degraded",
  not_configured: "Not configured",
};

/** @param {string} status */
export function sourceStatusLabel(status) {
  return SOURCE_STATUS_LABELS[status] || "Unknown";
}

/** @param {string} status */
export function sourceStatusTone(status) {
  if (status === "healthy") return "ok";
  if (status === "failed") return "bad";
  if (status === "stale" || status === "degraded" || status === "not_configured") {
    return "warn";
  }
  return "muted";
}

/** @param {number|null|undefined} hours */
export function formatAgeHours(hours) {
  if (hours == null || !Number.isFinite(hours)) {
    return "no successful retrieval recorded";
  }
  if (hours < 1) return "less than an hour ago";
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** @param {SourceHealth} source */
export function sourceHealthLine(source) {
  const parts = [
    `${source.record_count == null ? 0 : source.record_count} records`,
    formatAgeHours(source.freshness_age_hours),
  ];
  if (source.freshness_sla_hours != null) {
    parts.push(`SLA ${source.freshness_sla_hours}h`);
  }
  return parts.join(" · ");
}

/** @param {SourceHealth} source */
export function sourceProvenanceLine(source) {
  return `Snapshot: ${source.snapshot_id || "none"} · Parser: ${source.parser_version || "unknown"}`;
}

/** @param {SourceHealth} source */
export function sourceNeedsAttention(source) {
  const tone = sourceStatusTone(source.status);
  return tone === "bad" || tone === "warn";
}
