use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::registry::RecallRegistry;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SourceHealth {
    pub source_id: String,
    pub agency: String,
    pub country_code: String,
    pub dataset_kind: String,
    pub source_url: String,
    pub status: String,
    pub last_success_unix: Option<u64>,
    pub last_success_at: Option<String>,
    pub freshness_age_hours: Option<u64>,
    pub freshness_sla_hours: u64,
    pub snapshot_id: Option<String>,
    pub record_count: u64,
    pub parser_version: Option<String>,
    pub errors: Vec<String>,
    pub limitation: String,
}

/// Parse the UTC ISO-8601 timestamps written by scripts/snapshot.py.
/// This intentionally accepts only the stable subset used by manifests:
/// `YYYY-MM-DDTHH:MM:SSZ`, optionally with fractional seconds.
pub fn parse_utc_iso(value: &str) -> Option<u64> {
    let value = value.trim();
    let value = value
        .strip_suffix('Z')
        .or_else(|| value.strip_suffix("+00:00"))?;
    let value = value.split('.').next()?;
    let bytes = value.as_bytes();
    if bytes.len() != 19
        || bytes[4] != b'-'
        || bytes[7] != b'-'
        || bytes[10] != b'T'
        || bytes[13] != b':'
        || bytes[16] != b':'
    {
        return None;
    }
    let year: i64 = value.get(0..4)?.parse().ok()?;
    let month: u32 = value.get(5..7)?.parse().ok()?;
    let day: u32 = value.get(8..10)?.parse().ok()?;
    let hour: u64 = value.get(11..13)?.parse().ok()?;
    let minute: u64 = value.get(14..16)?.parse().ok()?;
    let second: u64 = value.get(17..19)?.parse().ok()?;
    if !(1..=12).contains(&month)
        || !(1..=31).contains(&day)
        || hour > 23
        || minute > 59
        || second > 60
    {
        return None;
    }
    let days = days_from_civil(year, month, day);
    Some((days * 86_400 + (hour * 3_600 + minute * 60 + second) as i64) as u64)
}

fn days_from_civil(year: i64, month: u32, day: u32) -> i64 {
    // Howard Hinnant's civil-from-days inverse, valid for Gregorian dates.
    let year = if month <= 2 { year - 1 } else { year };
    let era = if year >= 0 { year } else { year - 399 } / 400;
    let year_of_era = year - era * 400;
    let month = month as i64;
    let day_of_year = (153 * (month + if month > 2 { -3 } else { 9 }) + 2) / 5 + day as i64 - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    era * 146_097 + day_of_era - 719_468
}

pub fn classify_health(
    source_status: Option<&str>,
    last_success_unix: Option<u64>,
    sla_hours: u64,
    now_unix: u64,
    record_count: u64,
    errors: &[String],
    demo: bool,
) -> &'static str {
    if demo {
        return "not_configured";
    }
    match source_status.unwrap_or("") {
        "failed" | "error" => return "failed",
        "retained_stale" | "stale" => return "stale",
        _ => {}
    }
    let Some(last_success) = last_success_unix else {
        return "not_configured";
    };
    let age_hours = now_unix.saturating_sub(last_success) / 3_600;
    if age_hours > sla_hours {
        return "stale";
    }
    if !errors.is_empty() || source_status == Some("partial") || record_count == 0 {
        return "degraded";
    }
    "healthy"
}

fn json_u64(value: Option<&Value>) -> Option<u64> {
    value.and_then(Value::as_u64)
}

fn sync_source<'a>(sync: &'a Value, source_id: &str, agency: &str) -> Option<&'a Value> {
    let sources = sync
        .get("sources")
        .or_else(|| sync.get("agencies"))
        .and_then(Value::as_object)?;
    let agency_lower = agency.to_lowercase();
    sources.get(source_id).or_else(|| {
        sources.values().find(|value| {
            value.get("source_id").and_then(Value::as_str) == Some(source_id)
                || value
                    .get("agency")
                    .and_then(Value::as_str)
                    .is_some_and(|name| agency_lower.starts_with(&name.to_lowercase()))
        })
    })
}

fn manifest_source<'a>(registry: &'a RecallRegistry, source_id: &str) -> Option<&'a Value> {
    registry
        .manifest_sources()
        .iter()
        .find(|value| value.get("source_id").and_then(Value::as_str) == Some(source_id))
}

fn error_list(value: Option<&Value>) -> Vec<String> {
    value
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(|item| {
                    item.as_str().map(str::to_string).or_else(|| {
                        item.get("message")
                            .and_then(Value::as_str)
                            .map(str::to_string)
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

pub fn build_source_health(
    registry: &RecallRegistry,
    source_registry: &Value,
    sync: &Value,
    now_unix: u64,
    demo: bool,
) -> Vec<SourceHealth> {
    let records = registry.records();
    let configured = source_registry
        .get("sources")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    configured
        .iter()
        .filter_map(|source| {
            let source_id = source.get("source_id")?.as_str()?.to_string();
            let country_code = source
                .get("country_code")
                .and_then(Value::as_str)
                .unwrap_or("--")
                .to_string();
            let dataset_kind = source
                .get("dataset_kind")
                .and_then(Value::as_str)
                .unwrap_or("other")
                .to_string();
            let agency = source
                .get("name")
                .and_then(Value::as_str)
                .or_else(|| source.get("provider").and_then(Value::as_str))
                .unwrap_or(&source_id)
                .to_string();
            let source_url = source
                .get("canonical_url")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            let sla_hours = source
                .get("freshness_sla_hours")
                .and_then(Value::as_u64)
                .unwrap_or(72);
            let manifest = manifest_source(registry, &source_id);
            let sync_source = sync_source(sync, &source_id, &agency);
            let manifest_status = manifest
                .and_then(|value| value.get("status"))
                .and_then(Value::as_str)
                .or_else(|| {
                    sync_source
                        .and_then(|value| value.get("status"))
                        .and_then(Value::as_str)
                });
            let last_success_at = manifest
                .and_then(|value| value.get("retrieved_at"))
                .and_then(Value::as_str)
                .map(str::to_string)
                .or_else(|| {
                    sync_source
                        .and_then(|value| value.get("last_success_at"))
                        .and_then(Value::as_str)
                        .map(str::to_string)
                });
            let last_success_unix =
                last_success_at
                    .as_deref()
                    .and_then(parse_utc_iso)
                    .or_else(|| {
                        sync_source.and_then(|value| {
                            json_u64(value.get("last_success_unix"))
                                .or_else(|| json_u64(value.get("last_successful_sync_unix")))
                                .or_else(|| json_u64(value.get("last_synced_unix")))
                        })
                    });
            let record_count = manifest
                .and_then(|value| value.get("record_count"))
                .and_then(Value::as_u64)
                .unwrap_or_else(|| {
                    if dataset_kind == "recall" {
                        records
                            .iter()
                            .filter(|record| record.country_code == country_code)
                            .count() as u64
                    } else {
                        0
                    }
                });
            let enabled = source
                .get("enabled")
                .and_then(Value::as_bool)
                .unwrap_or(true);
            let mut errors = error_list(sync_source.and_then(|value| value.get("errors")));
            // A source can be disabled for live scraping while still serving a
            // reviewed, manifest-backed retained snapshot. Only a disabled
            // source with no retained records is genuinely unconfigured.
            let retained_snapshot = !enabled && manifest.is_some() && record_count > 0;
            if !enabled && !retained_snapshot {
                errors.push(
                    source
                        .get("notes")
                        .and_then(Value::as_str)
                        .unwrap_or("Source disabled; no records are ingested from it.")
                        .to_string(),
                );
            }
            let status = if demo || (!enabled && !retained_snapshot) {
                "not_configured".to_string()
            } else {
                classify_health(
                    manifest_status,
                    last_success_unix,
                    sla_hours,
                    now_unix,
                    record_count,
                    &errors,
                    false,
                )
                .to_string()
            };
            let limitation = if !enabled && retained_snapshot {
                let policy_note = source
                    .get("notes")
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|note| !note.is_empty());
                match policy_note {
                    Some(note) => format!(
                        "Retained snapshot only; live scraping is disabled by source policy. {}",
                        note
                    ),
                    None => "Retained snapshot only; live scraping is disabled by source policy."
                        .to_string(),
                }
            } else if !enabled {
                "Source is disabled and quarantined; no records are ingested from it.".to_string()
            } else if demo {
                "Demo seed data only. This is not a live source-health claim.".to_string()
            } else if dataset_kind == "recall" {
                "Coverage is limited to notices available from the configured source page or feed."
                    .to_string()
            } else {
                "Coverage and cadence depend on the publisher's release schedule.".to_string()
            };
            Some(SourceHealth {
                source_id,
                agency,
                country_code,
                dataset_kind,
                source_url,
                status,
                last_success_unix,
                last_success_at,
                freshness_age_hours: last_success_unix
                    .map(|value| now_unix.saturating_sub(value) / 3_600),
                freshness_sla_hours: sla_hours,
                snapshot_id: manifest
                    .and_then(|value| value.get("snapshot_id"))
                    .and_then(Value::as_str)
                    .map(str::to_string),
                record_count,
                parser_version: manifest
                    .and_then(|value| value.get("parser_version"))
                    .and_then(Value::as_str)
                    .map(str::to_string)
                    .or_else(|| {
                        source
                            .get("parser")
                            .and_then(Value::as_str)
                            .map(str::to_string)
                    }),
                errors,
                limitation,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_snapshot_timestamps() {
        assert_eq!(parse_utc_iso("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(parse_utc_iso("2026-12-07T02:00:00Z"), Some(1_796_608_800));
        assert_eq!(
            parse_utc_iso("2026-12-07T02:00:00.123Z"),
            Some(1_796_608_800)
        );
        assert_eq!(parse_utc_iso("not-a-date"), None);
    }

    #[test]
    fn sync_status_matches_by_agency_not_country_code() {
        let sync = json!({
            "sources": {
                "Malaysia NPRA": {
                    "agency": "Malaysia NPRA",
                    "country_code": "MY",
                    "status": "error"
                }
            }
        });
        assert!(sync_source(&sync, "malaysia_npra", "Malaysia NPRA safety information").is_some());
        // Same country code must not match a different agency's source.
        assert!(sync_source(
            &sync,
            "malaysia_pricecatcher",
            "Malaysia PriceCatcher observations"
        )
        .is_none());
    }

    #[test]
    fn classifies_stale_and_failed_sources() {
        let now = 1_800_000_000;
        assert_eq!(
            classify_health(Some("ok"), Some(now - 3_600), 48, now, 4, &[], false),
            "healthy"
        );
        assert_eq!(
            classify_health(Some("ok"), Some(now - 49 * 3_600), 48, now, 4, &[], false),
            "stale"
        );
        assert_eq!(
            classify_health(Some("failed"), Some(now), 48, now, 4, &[], false),
            "failed"
        );
        assert_eq!(
            classify_health(None, None, 48, now, 0, &[], false),
            "not_configured"
        );
        assert_eq!(
            classify_health(Some("ok"), Some(now), 48, now, 0, &[], false),
            "degraded"
        );
    }
}
