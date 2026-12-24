// Frozen localStorage keys for the RecallRadar app shell and its lazy
// modules. Shapes stay compatible with earlier releases: never rename a key
// without a migration, and never drop a field existing clients read.
export const STORAGE_KEYS = Object.freeze({
  prefs: "recallradar_app_v1",
  chat: "recallradar_chat_v1",
  shares: "recallradar_shares_v1",
  memory: "recallradar_assistant_memory_v1",
  scans: "recallradar_scans_v1",
  alerts: "recallradar_alerts_v1",
  alertCheck: "recallradar_alert_check_v1",
  alertManifest: "recallradar_alert_manifest_v1",
});
