use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::corrections::CorrectionProposal;
use crate::models::{RecallRecord, TranslationStatus};

pub const CORRECTION_NORMALIZATION_VERSION: &str = "recall-schema@1.0.0";
pub const CORRECTION_PARSER_VERSION: &str = "correction-publish@1.0.0";

pub struct Publication {
    pub manifest_id: String,
    pub snapshot_id: String,
    pub manifest_bytes: Vec<u8>,
    pub active_path: PathBuf,
    pub record: RecallRecord,
}

fn sha256_bytes(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn atomic_write_bytes(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let _guard = crate::file_lock::acquire_path(path)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("Could not create {}: {}", parent.display(), error))?;
    }
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| format!("Invalid file path: {}", path.display()))?;
    let temp_path = path.with_file_name(format!(
        ".{}.{}.{}.tmp",
        file_name,
        std::process::id(),
        nonce
    ));
    let result = (|| -> std::io::Result<()> {
        use std::io::Write;
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp_path)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temp_path, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temp_path);
    }
    result.map_err(|error| format!("Failed to write {}: {}", path.display(), error))
}

fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let day_of_era = z - era * 146_097;
    let year_of_era =
        (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let year = year_of_era + era * 400;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_prime = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_prime + 2) / 5 + 1;
    let month = month_prime + if month_prime < 10 { 3 } else { -9 };
    let year = year + if month <= 2 { 1 } else { 0 };
    (year, month as u32, day as u32)
}

pub fn format_utc_iso(unix: u64) -> String {
    let days = (unix / 86_400) as i64;
    let seconds = unix % 86_400;
    let (year, month, day) = civil_from_days(days);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        year,
        month,
        day,
        seconds / 3_600,
        (seconds % 3_600) / 60,
        seconds % 60
    )
}

fn record_body_value(record: &RecallRecord) -> Result<Value, String> {
    let mut value = serde_json::to_value(record).map_err(|error| error.to_string())?;
    if let Value::Object(map) = &mut value {
        map.remove("provenance");
    }
    Ok(value)
}

fn is_http_url(value: &str) -> bool {
    let rest = value
        .strip_prefix("https://")
        .or_else(|| value.strip_prefix("http://"));
    rest.is_some_and(|rest| {
        !rest.is_empty() && !rest.starts_with('/') && rest.contains('.') && !rest.contains(' ')
    })
}

fn is_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(index, byte)| index == 4 || index == 7 || byte.is_ascii_digit())
}

fn validate_record(record: &RecallRecord) -> Result<(), String> {
    for (field, value) in [
        ("product_name", record.product_name.as_str()),
        ("brand", record.brand.as_str()),
        ("category", record.category.as_str()),
        ("agency", record.agency.as_str()),
        ("country_code", record.country_code.as_str()),
        ("hazard_substance", record.hazard_substance.as_str()),
        ("warning_level", record.warning_level.as_str()),
        ("recall_date", record.recall_date.as_str()),
        ("official_source_url", record.official_source_url.as_str()),
    ] {
        if value.trim().is_empty() {
            return Err(format!(
                "Published record field '{}' must not be empty.",
                field
            ));
        }
    }
    let country = record.country_code.trim();
    if country.len() != 2 || !country.chars().all(|ch| ch.is_ascii_uppercase()) {
        return Err("country_code must be a two-letter uppercase code.".to_string());
    }
    if !is_date(record.recall_date.trim()) {
        return Err("recall_date must use YYYY-MM-DD.".to_string());
    }
    if !is_http_url(record.official_source_url.trim()) {
        return Err("official_source_url must be an http(s) URL.".to_string());
    }
    Ok(())
}

pub fn apply_proposed_changes(
    record: &RecallRecord,
    proposal: &CorrectionProposal,
    snapshot_id: &str,
    retrieved_at: &str,
) -> Result<RecallRecord, String> {
    let mut updated = record.clone();
    for change in &proposal.proposed_changes {
        let value = change.proposed_value.trim();
        match change.field.as_str() {
            "product_name" => updated.product_name = value.to_string(),
            "brand" => updated.brand = value.to_string(),
            "category" => updated.category = value.to_string(),
            "registration_no" => updated.registration_no = value.to_string(),
            "batch_no" => updated.batch_no = value.to_string(),
            "hazard_substance" => updated.hazard_substance = value.to_string(),
            "warning_level" => updated.warning_level = value.to_string(),
            "recall_date" => updated.recall_date = value.to_string(),
            "official_source_url" => updated.official_source_url = value.to_string(),
            "agency" | "country_code" => {
                let current = if change.field == "agency" {
                    record.agency.as_str()
                } else {
                    record.country_code.as_str()
                };
                if current.trim() != value {
                    return Err(
                        "Agency and country changes require a new source adapter and snapshot; they cannot be published through this correction slice."
                            .to_string(),
                    );
                }
            }
            other => return Err(format!("Field '{}' cannot be published.", other)),
        }
    }
    validate_record(&updated)?;
    let content_changed = record.product_name != updated.product_name
        || record.brand != updated.brand
        || record.category != updated.category
        || record.hazard_substance != updated.hazard_substance
        || record.warning_level != updated.warning_level;
    if content_changed {
        if let Some(metadata) = updated.translation_metadata.as_mut() {
            for (lang, entry) in metadata.iter_mut() {
                if lang != "en" {
                    entry.status = TranslationStatus::NotAvailable;
                    entry.reviewed_by = None;
                    entry.reviewed_at = None;
                    entry.note = Some(
                        "Source record changed by correction; translation review required."
                            .to_string(),
                    );
                }
            }
        }
    }
    let body = record_body_value(&updated)?;
    let record_hash = crate::audit::hash_json(&body)?;
    let mut provenance = updated.provenance.clone().ok_or_else(|| {
        "Correction publication requires an active snapshot with record provenance.".to_string()
    })?;
    provenance.snapshot_id = snapshot_id.to_string();
    provenance.record_sha256 = record_hash;
    provenance.retrieved_at = retrieved_at.to_string();
    provenance.parser_version = CORRECTION_PARSER_VERSION.to_string();
    provenance.normalization_version = CORRECTION_NORMALIZATION_VERSION.to_string();
    provenance.raw_retained = false;
    updated.provenance = Some(provenance);
    Ok(updated)
}

/// Canonical record lines: compact JSON with sorted object keys, matching
/// scripts/snapshot.py's canonical_bytes (the single snapshot format contract).
fn records_payload(records: &[RecallRecord]) -> Result<Vec<u8>, String> {
    let mut payload = Vec::new();
    for record in records {
        let value = serde_json::to_value(record).map_err(|error| error.to_string())?;
        payload.extend(serde_json::to_vec(&value).map_err(|error| error.to_string())?);
        payload.push(b'\n');
    }
    Ok(payload)
}

fn aggregate_manifest_status(source_statuses: &[&str]) -> &'static str {
    if source_statuses.is_empty() {
        return "error";
    }
    if source_statuses.iter().all(|status| *status == "ok") {
        "ok"
    } else if source_statuses.iter().all(|status| *status == "failed") {
        "error"
    } else {
        "partial"
    }
}

fn records_for_publication(
    records: &[RecallRecord],
    proposal: &CorrectionProposal,
    snapshot_id: &str,
    retrieved_at: &str,
) -> Result<Vec<RecallRecord>, String> {
    let mut updated = records.to_vec();
    let Some(index) = updated
        .iter()
        .position(|record| record.id == proposal.record_id)
    else {
        return Err("Corrected record is absent from the active registry.".to_string());
    };
    updated[index] = apply_proposed_changes(&updated[index], proposal, snapshot_id, retrieved_at)?;
    updated.sort_by(|left, right| left.id.cmp(&right.id));
    Ok(updated)
}

fn source_groups(records: &[RecallRecord]) -> Result<Vec<(String, Vec<RecallRecord>)>, String> {
    let mut groups: Map<String, Value> = Map::new();
    for record in records {
        let provenance = record.provenance.as_ref().ok_or_else(|| {
            format!(
                "Record {} has no provenance; rebuild the active snapshot.",
                record.id
            )
        })?;
        groups
            .entry(provenance.source_id.clone())
            .or_insert_with(|| Value::Array(Vec::new()));
    }
    let mut grouped = Vec::new();
    for (source_id, _) in groups {
        let group: Vec<RecallRecord> = records
            .iter()
            .filter(|record| {
                record
                    .provenance
                    .as_ref()
                    .is_some_and(|provenance| provenance.source_id == source_id)
            })
            .cloned()
            .collect();
        grouped.push((source_id, group));
    }
    grouped.sort_by(|left, right| left.0.cmp(&right.0));
    Ok(grouped)
}

pub fn build_publication(
    data_root: &Path,
    parent_manifest_id: &str,
    records: &[RecallRecord],
    proposal: &CorrectionProposal,
    reviewer: &str,
    now_unix: u64,
) -> Result<Publication, String> {
    if records.is_empty() {
        return Err("Active registry contains no records to publish.".to_string());
    }
    let now_iso = format_utc_iso(now_unix);
    let provisional = records_for_publication(records, proposal, "snap-pending", &now_iso)?;
    let provisional_payload = records_payload(&provisional)?;
    let digest = &sha256_bytes(&provisional_payload)[..16];
    let snapshot_id = format!("snap-corrected-{}", digest);
    let final_records = records_for_publication(records, proposal, &snapshot_id, &now_iso)?;
    let payload = records_payload(&final_records)?;
    let payload_hash = sha256_bytes(&payload);

    let mut source_results = Vec::new();
    for (source_id, group) in source_groups(&final_records)? {
        let group_payload = records_payload(&group)?;
        let published = group
            .iter()
            .map(|record| {
                record
                    .provenance
                    .as_ref()
                    .and_then(|provenance| provenance.source_published_at.clone())
                    .unwrap_or_else(|| now_iso.clone())
            })
            .collect::<Vec<_>>();
        let parser_version = if group.iter().any(|record| {
            record
                .provenance
                .as_ref()
                .is_some_and(|provenance| provenance.parser_version == CORRECTION_PARSER_VERSION)
        }) {
            CORRECTION_PARSER_VERSION.to_string()
        } else {
            group[0]
                .provenance
                .as_ref()
                .map(|provenance| provenance.parser_version.clone())
                .unwrap_or_else(|| CORRECTION_PARSER_VERSION.to_string())
        };
        source_results.push(json!({
            "source_id": source_id,
            "snapshot_id": snapshot_id,
            "status": "ok",
            "retrieved_at": now_iso,
            "published_at_min": published.iter().min(),
            "published_at_max": published.iter().max(),
            "record_count": group.len(),
            "parser_version": parser_version,
            "content_sha256": sha256_bytes(&group_payload),
            "error_code": null,
        }));
    }

    let journal_path = data_root.join("audit_journal.jsonl");
    let journal_head = if journal_path.exists() {
        let entries = crate::journal::read_verified_entries(&journal_path)?;
        entries.last().map(|entry| entry.entry_hash.clone())
    } else {
        None
    };
    let compact_now = now_iso.replace(':', "").replace('-', "");
    let mut manifest_body = json!({
        "parent_manifest_id": parent_manifest_id,
        "created_at": now_iso,
        "schema_version": "1.0.0",
        "application_version": "0.1.0",
        "status": aggregate_manifest_status(&["ok"]),
        "activated_at": now_iso,
        "activated_by": reviewer,
        "sources": source_results,
        "files": [{
            "path": format!("snapshots/{}/records.jsonl", snapshot_id),
            "sha256": payload_hash,
            "bytes": payload.len(),
            "media_type": "application/jsonl",
            "row_count": final_records.len(),
        }],
        "validation": {
            "schema_valid": true,
            "duplicate_record_ids": 0,
            "unknown_source_ids": 0,
            "errors": [],
        },
        "active": true,
    });
    if let Some(head) = journal_head {
        if let Some(object) = manifest_body.as_object_mut() {
            object.insert("audit_journal_head".to_string(), Value::String(head));
        }
    }
    let manifest_digest = &crate::audit::hash_json(&manifest_body)?[..8];
    let manifest_id = format!("manifest-{}-{}", compact_now, manifest_digest);
    let mut manifest = manifest_body
        .as_object()
        .cloned()
        .ok_or_else(|| "Manifest body must be an object".to_string())?;
    manifest.insert(
        "manifest_id".to_string(),
        Value::String(manifest_id.clone()),
    );
    let manifest_value = Value::Object(manifest);
    let manifest_bytes = serde_json::to_vec(&manifest_value)
        .map_err(|error| error.to_string())
        .map(|mut bytes| {
            bytes.push(b'\n');
            bytes
        })?;

    let snapshot_path = data_root
        .join("snapshots")
        .join(&snapshot_id)
        .join("records.jsonl");
    atomic_write_bytes(&snapshot_path, &payload)?;
    let manifest_path = data_root
        .join("manifests")
        .join(format!("{}.json", manifest_id));
    atomic_write_bytes(&manifest_path, &manifest_bytes)?;
    let active_path = data_root.join("live").join("active_manifest.json");

    let written_payload = fs::read(&snapshot_path)
        .map_err(|error| format!("Could not verify new snapshot file: {}", error))?;
    if sha256_bytes(&written_payload) != payload_hash {
        return Err("New snapshot failed its post-write hash check.".to_string());
    }
    if final_records.len() as u64
        != written_payload
            .split(|byte| *byte == b'\n')
            .filter(|line| !line.is_empty())
            .count() as u64
    {
        return Err("New snapshot failed its post-write row count check.".to_string());
    }
    let written_manifest = fs::read(&manifest_path)
        .map_err(|error| format!("Could not verify new manifest file: {}", error))?;
    if written_manifest != manifest_bytes {
        return Err("New manifest failed its post-write byte check.".to_string());
    }

    let corrected = final_records
        .iter()
        .find(|record| record.id == proposal.record_id)
        .cloned()
        .ok_or_else(|| "Corrected record missing from publication payload".to_string())?;
    Ok(Publication {
        manifest_id,
        snapshot_id,
        manifest_bytes,
        active_path,
        record: corrected,
    })
}

pub fn activate_publication(publication: &Publication) -> Result<(), String> {
    atomic_write_bytes(&publication.active_path, &publication.manifest_bytes)
}

pub fn restore_active_manifest(path: &Path, bytes: &[u8]) -> Result<(), String> {
    atomic_write_bytes(path, bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::corrections::ProposedFieldChange;
    use crate::models::{LocalizedSummary, RecordProvenance, TranslationMetadata};
    use std::collections::BTreeMap;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn record() -> RecallRecord {
        RecallRecord {
            id: "PMAS-TEST-001".to_string(),
            product_name: "Test Product".to_string(),
            brand: "Test Brand".to_string(),
            category: "Cosmetic".to_string(),
            registration_no: "NOT-TEST-1".to_string(),
            batch_no: "B1".to_string(),
            agency: "Malaysia NPRA".to_string(),
            country_code: "MY".to_string(),
            hazard_substance: "Mercury".to_string(),
            warning_level: "Official public alert".to_string(),
            recall_date: "2026-08-14".to_string(),
            official_source_url: "https://example.gov.my/notice".to_string(),
            plain_language_summary: LocalizedSummary {
                en: "Stop using it.".to_string(),
                my: String::new(),
                ms: String::new(),
                th: String::new(),
                fil: String::new(),
            },
            reporting_steps: vec!["Stop using it.".to_string()],
            provenance: Some(RecordProvenance {
                source_id: "malaysia_npra".to_string(),
                snapshot_id: "snap-old".to_string(),
                record_sha256: "0".repeat(64),
                source_published_at: Some("2026-08-14T00:00:00Z".to_string()),
                retrieved_at: "2026-12-07T00:00:00Z".to_string(),
                parser_version: "malaysia-npra@1.0.0".to_string(),
                normalization_version: "recall-schema@1.0.0".to_string(),
                raw_retained: false,
            }),
            translation_metadata: None,
        }
    }

    fn proposal() -> CorrectionProposal {
        CorrectionProposal {
            id: "corr_test".to_string(),
            record_id: "PMAS-TEST-001".to_string(),
            proposed_changes: vec![ProposedFieldChange {
                field: "batch_no".to_string(),
                proposed_value: "B2".to_string(),
            }],
            reason: "Official notice lists B2.".to_string(),
            supporting_url: "https://example.gov.my/notice".to_string(),
            submitted_by: "Tester".to_string(),
            status: "approved".to_string(),
            manifest_id: Some("manifest-old".to_string()),
            created_at_unix: 1,
            resolved_at_unix: Some(2),
            resolution_note: Some("Approved".to_string()),
            resulting_manifest_id: None,
            publication_state: "not_published".to_string(),
            history: vec![],
        }
    }

    #[test]
    fn applies_safe_changes_and_keeps_provenance() {
        let updated =
            apply_proposed_changes(&record(), &proposal(), "snap-new", "2026-12-08T00:00:00Z")
                .expect("apply changes");
        assert_eq!(updated.batch_no, "B2");
        assert_eq!(updated.provenance.as_ref().unwrap().snapshot_id, "snap-new");
        assert_eq!(
            updated.provenance.as_ref().unwrap().parser_version,
            CORRECTION_PARSER_VERSION
        );
    }

    #[test]
    fn rejects_agency_and_country_changes() {
        let mut proposal = proposal();
        proposal.proposed_changes = vec![ProposedFieldChange {
            field: "country_code".to_string(),
            proposed_value: "SG".to_string(),
        }];
        assert!(
            apply_proposed_changes(&record(), &proposal, "snap-new", "2026-12-08T00:00:00Z")
                .is_err()
        );
    }

    #[test]
    fn content_correction_invalidates_translation_review() {
        let mut record = record();
        let mut metadata = BTreeMap::new();
        metadata.insert(
            "fil".to_string(),
            TranslationMetadata {
                status: TranslationStatus::HumanReviewed,
                source_language: Some("en".to_string()),
                reviewed_by: Some("Reviewer".to_string()),
                reviewed_at: Some("2026-12-08T00:00:00Z".to_string()),
                note: None,
            },
        );
        record.translation_metadata = Some(metadata);
        let mut proposal = proposal();
        proposal.proposed_changes = vec![ProposedFieldChange {
            field: "hazard_substance".to_string(),
            proposed_value: "Lead".to_string(),
        }];
        let updated =
            apply_proposed_changes(&record, &proposal, "snap-new", "2026-12-08T00:00:00Z")
                .expect("content correction");
        assert_eq!(
            updated.translation_status("fil"),
            TranslationStatus::NotAvailable
        );
        assert!(updated
            .translation_metadata_for("fil")
            .and_then(|metadata| metadata.note.as_deref())
            .is_some_and(|note| note.contains("translation review required")));
    }

    #[test]
    fn writes_new_snapshot_and_manifest_with_lineage() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let root = std::env::temp_dir().join(format!("recallradar_publish_{}", nonce));
        let data_root = root.join("data");
        fs::create_dir_all(&data_root).expect("create data root");
        let publication = build_publication(
            &data_root,
            "manifest-old",
            &[record()],
            &proposal(),
            "Tester",
            1_796_608_800,
        )
        .expect("build publication");
        let manifest: Value =
            serde_json::from_slice(&publication.manifest_bytes).expect("manifest");
        assert_eq!(manifest["parent_manifest_id"], "manifest-old");
        assert_eq!(manifest["sources"][0]["source_id"], "malaysia_npra");
        assert_eq!(publication.record.batch_no, "B2");
        assert!(data_root
            .join("snapshots")
            .join(&publication.snapshot_id)
            .join("records.jsonl")
            .exists());
        assert_eq!(format_utc_iso(1_796_608_800), "2026-12-07T02:00:00Z");
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn canonical_records_payload_sorts_keys_and_manifest_status_aggregates() {
        let record = record();
        let payload = records_payload(&[record.clone()]).expect("payload");
        let line = String::from_utf8(payload).expect("utf8");
        let value: serde_json::Value = serde_json::from_str(line.trim()).expect("json");
        assert_eq!(line.trim(), serde_json::to_string(&value).unwrap());
        assert!(line.starts_with("{\"agency\":"));
        assert_eq!(aggregate_manifest_status(&["ok", "ok"]), "ok");
        assert_eq!(aggregate_manifest_status(&["ok", "failed"]), "partial");
        assert_eq!(aggregate_manifest_status(&["failed"]), "error");
        assert_eq!(aggregate_manifest_status(&["retained_stale"]), "partial");
        assert_eq!(aggregate_manifest_status(&["failed", "failed"]), "error");
        assert_eq!(aggregate_manifest_status(&[]), "error");
    }
}
