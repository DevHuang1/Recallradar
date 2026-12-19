use std::collections::HashSet;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::models::RecallRecord;

#[derive(Debug, Clone)]
pub struct RecallRegistry {
    records: Vec<RecallRecord>,
    source_path: PathBuf,
    last_synced_unix: u64,
    manifest_id: Option<String>,
    manifest_status: String,
    manifest_sources: Vec<Value>,
}

fn safe_relative_path(value: &str) -> Result<PathBuf, String> {
    let candidate = Path::new(value);
    if candidate.is_absolute() {
        return Err(format!("Manifest file path must be relative: {}", value));
    }
    let mut resolved = PathBuf::new();
    for component in candidate.components() {
        match component {
            Component::Normal(part) => resolved.push(part),
            Component::CurDir => {}
            _ => {
                return Err(format!(
                    "Manifest file path must not contain '..': {}",
                    value
                ))
            }
        }
    }
    if resolved.as_os_str().is_empty() {
        return Err("Manifest file path must not be empty".to_string());
    }
    Ok(resolved)
}

/// Verify every file referenced by an active manifest before trusting it.
/// A manifest proves which bytes were active; it does not prove the upstream
/// source is truthful, so this check is deliberately limited to hash and row
/// count integrity.
fn verify_manifest_files(data_root: &Path, manifest: &Value) -> Result<(), String> {
    let files = manifest
        .get("files")
        .and_then(Value::as_array)
        .ok_or_else(|| "Active manifest contains no files array".to_string())?;
    if files.is_empty() {
        return Err("Active manifest contains an empty files array".to_string());
    }

    for entry in files {
        let relative = entry
            .get("path")
            .and_then(Value::as_str)
            .ok_or_else(|| "Manifest file entry is missing a path".to_string())?;
        let expected_hash = entry
            .get("sha256")
            .and_then(Value::as_str)
            .ok_or_else(|| format!("Manifest file entry {} is missing sha256", relative))?;
        let relative_path = safe_relative_path(relative)?;
        let path = data_root.join(&relative_path);
        let bytes = fs::read(&path).map_err(|error| {
            format!(
                "Active manifest references missing snapshot file {:?}: {}",
                path, error
            )
        })?;
        let actual_hash = format!("{:x}", Sha256::digest(&bytes));
        if actual_hash != expected_hash {
            return Err(format!(
                "Snapshot hash mismatch for {}: manifest expected {}, file hashes {}",
                relative,
                &expected_hash[..expected_hash.len().min(12)],
                &actual_hash[..actual_hash.len().min(12)]
            ));
        }
        if let Some(expected_rows) = entry.get("row_count").and_then(Value::as_u64) {
            if relative.ends_with(".jsonl") {
                let rows = bytes
                    .split(|byte| *byte == b'\n')
                    .filter(|line| !line.iter().all(u8::is_ascii_whitespace))
                    .count() as u64;
                if rows != expected_rows {
                    return Err(format!(
                        "Snapshot row count mismatch for {}: manifest expected {}, file has {}",
                        relative, expected_rows, rows
                    ));
                }
            }
        }
    }
    Ok(())
}

const SEARCH_CATEGORY_ALIASES: &[(&str, &[&str])] = &[
    (
        "Medicine",
        &[
            "medicine",
            "medicines",
            "drug",
            "drugs",
            "ubat",
            "gamot",
            "药",
            "药品",
            "药物",
            "ยา",
        ],
    ),
    (
        "Food",
        &[
            "food",
            "foods",
            "makanan",
            "pagkain",
            "食品",
            "食物",
            "อาหาร",
        ],
    ),
    (
        "Cosmetic",
        &[
            "cosmetic",
            "cosmetics",
            "kosmetik",
            "kosmetiko",
            "化妆品",
            "美容",
            "เครื่องสำอาง",
        ],
    ),
    (
        "Medical Devices",
        &[
            "medical device",
            "medical devices",
            "device",
            "devices",
            "peranti",
            "医疗器械",
            "อุปกรณ์การแพทย์",
        ],
    ),
];

fn is_placeholder_product_name(name: &str) -> bool {
    let normalized = name
        .trim()
        .trim_matches(|ch: char| !ch.is_alphanumeric())
        .to_lowercase();
    matches!(
        normalized.as_str(),
        "tiada gambar ditemui"
            | "no image found"
            | "image not available"
            | "no image"
            | "tiada imej"
            | "gambar tidak dijumpai"
            | "n/a"
            | "na"
            | "null"
            | "unknown"
            | "untitled"
    )
}

fn search_tokens(value: &str) -> Vec<String> {
    value
        .split(|ch: char| !ch.is_alphanumeric())
        .filter(|token| !token.is_empty())
        .map(|token| token.to_lowercase())
        .collect()
}

fn search_alnum(value: &str) -> String {
    value
        .chars()
        .filter(|ch| ch.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

fn query_category(query: &str) -> Option<&'static str> {
    let normalized = query.trim().to_lowercase();
    SEARCH_CATEGORY_ALIASES
        .iter()
        .find(|(_, aliases)| aliases.contains(&normalized.as_str()))
        .map(|(category, _)| *category)
}

fn category_matches(record_category: &str, canonical: &str) -> bool {
    let record_category = record_category.trim().to_lowercase();
    match canonical {
        "Medicine" => matches!(record_category.as_str(), "medicine" | "drugs" | "drug"),
        "Food" => matches!(record_category.as_str(), "food" | "foods"),
        "Cosmetic" => matches!(
            record_category.as_str(),
            "cosmetic" | "cosmetics" | "kosmetik"
        ),
        "Medical Devices" => matches!(
            record_category.as_str(),
            "medical device" | "medical devices" | "devices" | "device"
        ),
        other => record_category == other.to_lowercase(),
    }
}

fn record_matches_query(record: &RecallRecord, query: &str) -> bool {
    let query = query.trim().to_lowercase();
    if query.is_empty() {
        return true;
    }
    if let Some(category) = query_category(&query) {
        if category_matches(&record.category, category) {
            return true;
        }
    }
    let hay = format!(
        "{} {} {} {} {} {} {}",
        record.product_name,
        record.brand,
        record.registration_no,
        record.batch_no,
        record.hazard_substance,
        record.agency,
        record.category
    )
    .to_lowercase();
    let hay_alnum = search_alnum(&hay);
    let query_alnum = search_alnum(&query);
    if query_alnum.chars().count() >= 6 && hay_alnum.contains(&query_alnum) {
        return true;
    }
    let tokens = search_tokens(&query);
    if tokens.is_empty() {
        return false;
    }
    if !query.is_ascii() && hay.contains(&query) {
        return true;
    }
    let hay_tokens = search_tokens(&hay);
    tokens.iter().all(|token| {
        if !token.is_ascii() {
            return hay.contains(token.as_str());
        }
        hay_tokens.iter().any(|candidate| {
            candidate == token
                || (token.chars().count() >= 3 && candidate.starts_with(token.as_str()))
        })
    })
}

impl RecallRegistry {
    pub fn load_filtered<P: AsRef<Path>>(path: P, delisted_ids: &[String]) -> Result<Self, String> {
        Self::load_records(path.as_ref(), delisted_ids, None, "legacy", Vec::new())
    }

    pub fn load_active_or_fallback<P: AsRef<Path>, Q: AsRef<Path>>(
        data_root: P,
        fallback_path: Q,
        delisted_ids: &[String],
    ) -> Result<Self, String> {
        let data_root = data_root.as_ref();
        let active_path = data_root.join("live").join("active_manifest.json");
        if active_path.exists() {
            let raw = fs::read_to_string(&active_path).map_err(|e| {
                format!("Failed to read active manifest at {:?}: {}", active_path, e)
            })?;
            let manifest: serde_json::Value = serde_json::from_str(&raw)
                .map_err(|e| format!("Failed to parse active manifest JSON: {}", e))?;
            let manifest_id = manifest
                .get("manifest_id")
                .and_then(|value| value.as_str())
                .filter(|value| !value.is_empty())
                .ok_or_else(|| "Active manifest is missing manifest_id".to_string())?
                .to_string();
            let status = manifest
                .get("status")
                .and_then(|value| value.as_str())
                .unwrap_or("unknown")
                .to_string();
            verify_manifest_files(data_root, &manifest)?;
            let manifest_sources = manifest
                .get("sources")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let mut record_paths: Vec<PathBuf> = manifest
                .get("files")
                .and_then(Value::as_array)
                .map(|files| {
                    files
                        .iter()
                        .filter_map(|file| {
                            let path = file.get("path")?.as_str()?;
                            path.ends_with(".jsonl").then(|| {
                                safe_relative_path(path).map(|relative| data_root.join(relative))
                            })
                        })
                        .collect::<Result<Vec<_>, _>>()
                })
                .transpose()?
                .unwrap_or_default();
            if record_paths.is_empty() {
                // Older manifests may point at a JSON array instead of JSONL.
                record_paths = manifest
                    .get("files")
                    .and_then(Value::as_array)
                    .map(|files| {
                        files
                            .iter()
                            .filter_map(|file| {
                                let path = file.get("path")?.as_str()?;
                                path.ends_with(".json").then(|| {
                                    safe_relative_path(path)
                                        .map(|relative| data_root.join(relative))
                                })
                            })
                            .collect::<Result<Vec<_>, _>>()
                    })
                    .transpose()?
                    .unwrap_or_default();
            }
            if record_paths.is_empty() {
                return Err("Active manifest contains no records file".to_string());
            }
            return Self::load_records_from_paths(
                &record_paths,
                delisted_ids,
                Some(manifest_id),
                &status,
                manifest_sources,
            );
        }
        Self::load_filtered(fallback_path, delisted_ids)
    }

    fn load_records(
        path: &Path,
        delisted_ids: &[String],
        manifest_id: Option<String>,
        manifest_status: &str,
        manifest_sources: Vec<Value>,
    ) -> Result<Self, String> {
        Self::load_records_from_paths(
            &[path.to_path_buf()],
            delisted_ids,
            manifest_id,
            manifest_status,
            manifest_sources,
        )
    }

    fn load_records_from_paths(
        paths: &[PathBuf],
        delisted_ids: &[String],
        manifest_id: Option<String>,
        manifest_status: &str,
        manifest_sources: Vec<Value>,
    ) -> Result<Self, String> {
        let mut records: Vec<RecallRecord> = Vec::new();
        let mut seen = HashSet::new();
        let mut last_synced_unix = 0;
        for path in paths {
            let raw = fs::read_to_string(path)
                .map_err(|e| format!("Failed to read registry at {:?}: {}", path, e))?;
            let parsed: Vec<RecallRecord> =
                if path.extension().and_then(|ext| ext.to_str()) == Some("jsonl") {
                    raw.lines()
                        .filter(|line| !line.trim().is_empty())
                        .map(|line| {
                            serde_json::from_str(line)
                                .map_err(|e| format!("Failed to parse recall JSONL: {}", e))
                        })
                        .collect::<Result<Vec<_>, _>>()?
                } else {
                    serde_json::from_str(&raw)
                        .map_err(|e| format!("Failed to parse recall registry JSON: {}", e))?
                };
            let synced = fs::metadata(path)
                .ok()
                .and_then(|meta| meta.modified().ok())
                .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
                .map(|duration| duration.as_secs())
                .unwrap_or(0);
            last_synced_unix = last_synced_unix.max(synced);
            for record in parsed {
                if !seen.insert(record.id.clone()) {
                    return Err(format!(
                        "Duplicate record id {} across active snapshot files",
                        record.id
                    ));
                }
                records.push(record);
            }
        }
        // Some scraped rows leak layout alt-text ("Tiada gambar ditemui") into
        // product_name. Keep the immutable snapshot untouched, but never serve
        // such placeholders as if they were real recalled products.
        records.retain(|record| !is_placeholder_product_name(&record.product_name));
        records.retain(|record| !delisted_ids.iter().any(|id| id == &record.id));
        let source_path = paths
            .first()
            .cloned()
            .unwrap_or_else(|| PathBuf::from("active_manifest.json"));
        Ok(Self {
            records,
            source_path,
            last_synced_unix,
            manifest_id,
            manifest_status: manifest_status.to_string(),
            manifest_sources,
        })
    }

    pub fn len(&self) -> usize {
        self.records.len()
    }
    pub fn last_synced_unix(&self) -> u64 {
        self.last_synced_unix
    }
    pub fn source_path(&self) -> String {
        self.source_path.display().to_string()
    }
    pub fn manifest_id(&self) -> Option<String> {
        self.manifest_id.clone()
    }
    pub fn manifest_status(&self) -> &str {
        &self.manifest_status
    }
    pub fn manifest_sources(&self) -> &[Value] {
        &self.manifest_sources
    }
    pub fn has_record(&self, id: &str) -> bool {
        self.records.iter().any(|record| record.id == id)
    }

    pub fn agencies(&self) -> Vec<String> {
        let mut agencies: Vec<String> = self
            .records
            .iter()
            .map(|record| record.agency.clone())
            .collect();
        agencies.sort();
        agencies.dedup();
        agencies
    }

    pub fn all(&self) -> Vec<RecallRecord> {
        self.records.clone()
    }

    pub fn filter(
        &self,
        agency: Option<&str>,
        category: Option<&str>,
        query: Option<&str>,
    ) -> Vec<RecallRecord> {
        let agency_q = agency
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty());
        let category_q = category
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty());
        let text_q = query
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty());
        self.records
            .iter()
            .filter(|rec| {
                if let Some(ref a) = agency_q {
                    if !rec.agency.to_lowercase().contains(a) {
                        return false;
                    }
                }
                if let Some(ref c) = category_q {
                    if rec.category.to_lowercase() != *c {
                        return false;
                    }
                }
                if let Some(ref q) = text_q {
                    if !record_matches_query(rec, q) {
                        return false;
                    }
                }
                true
            })
            .cloned()
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    use crate::models::LocalizedSummary;

    fn valid_record() -> RecallRecord {
        RecallRecord {
            id: "fixture-1".to_string(),
            product_name: "Fixture product".to_string(),
            brand: "Fixture brand".to_string(),
            category: "food".to_string(),
            registration_no: "REG-1".to_string(),
            batch_no: "BATCH-1".to_string(),
            agency: "Test agency".to_string(),
            country_code: "XX".to_string(),
            hazard_substance: "Test hazard".to_string(),
            warning_level: "red".to_string(),
            recall_date: "2026-01-01".to_string(),
            official_source_url: "https://example.test/recall".to_string(),
            plain_language_summary: LocalizedSummary {
                en: "Fixture summary".to_string(),
                my: "Fixture summary".to_string(),
                ms: "Fixture summary".to_string(),
                th: "Fixture summary".to_string(),
                fil: "Fixture summary".to_string(),
            },
            reporting_steps: vec!["Check the official notice".to_string()],
            provenance: None,
            translation_metadata: None,
        }
    }

    #[test]
    fn rejects_duplicate_ids_missing_fields_and_non_https_sources() {
        let path = Path::new("synthetic-registry.json");
        let record = valid_record();
        let duplicate_error = validate_records(&[record.clone(), record], path).unwrap_err();
        assert!(duplicate_error.contains("duplicate record id"));

        let mut missing_field = valid_record();
        missing_field.product_name.clear();
        let missing_error = validate_records(&[missing_field], path).unwrap_err();
        assert!(missing_error.contains("missing required field product_name"));

        let mut insecure_source = valid_record();
        insecure_source.official_source_url = "http://example.test/recall".to_string();
        let source_error = validate_records(&[insecure_source], path).unwrap_err();
        assert!(source_error.contains("non-HTTPS official source URL"));
    }

    use serde_json::json;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_root(label: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let root = std::env::temp_dir().join(format!(
            "recallradar_registry_{}_{}_{}",
            label,
            std::process::id(),
            nonce
        ));
        fs::create_dir_all(root.join("data").join("live")).expect("create temp data root");
        root
    }

    fn sample_record() -> Value {
        json!({
            "id": "PMAS-TEST-001",
            "product_name": "Test Product",
            "brand": "Test Brand",
            "category": "Cosmetic",
            "registration_no": "TEST-123",
            "batch_no": "B1",
            "agency": "Malaysia NPRA",
            "country_code": "MY",
            "hazard_substance": "mercury",
            "warning_level": "Official public alert",
            "recall_date": "2026-12-01",
            "official_source_url": "https://example.gov.my/notice",
            "plain_language_summary": {"en":"Test summary","my":"","ms":"","th":"","fil":""},
            "reporting_steps": ["Stop using the product."]
        })
    }

    fn write_snapshot(root: &Path) -> (PathBuf, Vec<u8>) {
        let records_dir = root.join("data").join("snapshots").join("snap-test");
        fs::create_dir_all(&records_dir).expect("create snapshot dir");
        let records_path = records_dir.join("records.jsonl");
        let line = format!("{}\n", serde_json::to_string(&sample_record()).unwrap());
        fs::write(&records_path, line.as_bytes()).expect("write records");
        let hash = format!("{:x}", Sha256::digest(line.as_bytes()));
        let manifest = json!({
            "manifest_id": "manifest-test-2026-12-07",
            "status": "ok",
            "sources": [{"source_id": "malaysia_npra", "snapshot_id": "snap-test"}],
            "files": [{
                "path": "snapshots/snap-test/records.jsonl",
                "sha256": hash,
                "row_count": 1
            }]
        });
        let active = root.join("data").join("live").join("active_manifest.json");
        fs::write(&active, serde_json::to_string(&manifest).unwrap()).expect("write manifest");
        (records_path, line.into_bytes())
    }

    #[test]
    fn active_manifest_loads_only_after_hash_verification() {
        let root = temp_root("active");
        let (records_path, _) = write_snapshot(&root);
        let registry = RecallRegistry::load_active_or_fallback(
            root.join("data"),
            root.join("data").join("missing.json"),
            &[],
        )
        .expect("valid manifest should load");
        assert_eq!(
            registry.manifest_id().as_deref(),
            Some("manifest-test-2026-12-07")
        );
        assert_eq!(registry.len(), 1);

        fs::write(&records_path, b"{\"id\":\"tampered\"}\n").expect("tamper snapshot");
        let error = RecallRegistry::load_active_or_fallback(
            root.join("data"),
            root.join("data").join("missing.json"),
            &[],
        )
        .expect_err("tampered snapshot must fail");
        assert!(error.contains("hash mismatch"), "{}", error);
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn malformed_or_missing_snapshot_is_rejected() {
        let root = temp_root("missing");
        let active = root.join("data").join("live").join("active_manifest.json");
        fs::write(&active, b"not json").expect("write malformed manifest");
        let error = RecallRegistry::load_active_or_fallback(
            root.join("data"),
            root.join("data").join("missing.json"),
            &[],
        )
        .expect_err("malformed manifest must fail");
        assert!(error.contains("parse active manifest"), "{}", error);

        let manifest = json!({
            "manifest_id": "manifest-test-missing",
            "status": "ok",
            "files": [{"path": "snapshots/missing/records.jsonl", "sha256": "00", "row_count": 1}]
        });
        fs::write(&active, serde_json::to_string(&manifest).unwrap()).expect("write manifest");
        let error = RecallRegistry::load_active_or_fallback(
            root.join("data"),
            root.join("data").join("missing.json"),
            &[],
        )
        .expect_err("missing snapshot must fail");
        assert!(error.contains("missing snapshot file"), "{}", error);
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn path_traversal_and_legacy_fallback_are_handled() {
        let root = temp_root("paths");
        let active = root.join("data").join("live").join("active_manifest.json");
        let manifest = json!({
            "manifest_id": "manifest-test-paths",
            "status": "ok",
            "files": [{"path": "../outside.jsonl", "sha256": "00", "row_count": 1}]
        });
        fs::write(&active, serde_json::to_string(&manifest).unwrap()).expect("write manifest");
        let error = RecallRegistry::load_active_or_fallback(
            root.join("data"),
            root.join("data").join("missing.json"),
            &[],
        )
        .expect_err("path traversal must fail");
        assert!(error.contains("must not contain"), "{}", error);

        fs::remove_file(&active).expect("remove active manifest");
        let fallback = root.join("data").join("legacy.json");
        fs::write(
            &fallback,
            serde_json::to_string(&vec![sample_record()]).unwrap(),
        )
        .expect("write legacy registry");
        let registry = RecallRegistry::load_active_or_fallback(root.join("data"), &fallback, &[])
            .expect("legacy fallback");
        assert!(registry.manifest_id().is_none());
        assert_eq!(registry.len(), 1);
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn placeholder_scraper_product_names_are_filtered_on_load() {
        assert!(is_placeholder_product_name("Tiada gambar ditemui"));
        assert!(is_placeholder_product_name("  Tiada Gambar Ditemui!  "));
        assert!(!is_placeholder_product_name("GlowPure Cream"));

        let root = temp_root("placeholder");
        let mut placeholder = valid_record();
        placeholder.id = "placeholder-1".to_string();
        placeholder.product_name = "Tiada gambar ditemui".to_string();
        let mut real = valid_record();
        real.id = "real-1".to_string();
        let path = root.join("records.json");
        fs::write(
            &path,
            serde_json::to_string(&vec![placeholder, real]).unwrap(),
        )
        .expect("write records");
        let registry = RecallRegistry::load_filtered(&path, &[]).expect("load records");
        assert_eq!(registry.len(), 1);
        assert_eq!(registry.all()[0].id, "real-1");
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn search_understands_category_aliases_without_midword_false_hits() {
        let mut medicine = valid_record();
        medicine.id = "med-1".to_string();
        medicine.product_name = "Paracetamol 500mg".to_string();
        medicine.category = "Medicine".to_string();
        let mut cosmetic = valid_record();
        cosmetic.id = "cosm-1".to_string();
        cosmetic.product_name = "RUBATO VITAMIN B5 CREAM".to_string();
        cosmetic.category = "Cosmetic".to_string();
        let root = temp_root("search");
        let path = root.join("records.json");
        fs::write(
            &path,
            serde_json::to_string(&vec![medicine, cosmetic]).unwrap(),
        )
        .expect("write records");
        let registry = RecallRegistry::load_filtered(&path, &[]).expect("load records");

        let ubat = registry.filter(None, None, Some("ubat"));
        assert_eq!(ubat.len(), 1);
        assert_eq!(ubat[0].id, "med-1");

        let kosmetik = registry.filter(None, None, Some("kosmetik"));
        assert_eq!(kosmetik.len(), 1);
        assert_eq!(kosmetik[0].id, "cosm-1");

        let chinese = registry.filter(None, None, Some("化妆品"));
        assert_eq!(chinese.len(), 1);
        assert_eq!(chinese[0].id, "cosm-1");

        // Typo/prefix tolerance on a product token still works.
        let mut bliss = valid_record();
        bliss.id = "bliss-1".to_string();
        bliss.product_name = "La Bliss Skin Brightening Cream".to_string();
        fs::write(&path, serde_json::to_string(&vec![bliss]).unwrap()).expect("rewrite records");
        let registry = RecallRegistry::load_filtered(&path, &[]).expect("reload records");
        let hits = registry.filter(None, None, Some("la blis"));
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].id, "bliss-1");
        assert!(registry.filter(None, None, Some("药品")).is_empty());
        let _ = fs::remove_dir_all(root);
    }
}

fn validate_records(records: &[RecallRecord], path: &Path) -> Result<(), String> {
    let mut ids = HashSet::new();
    for (index, record) in records.iter().enumerate() {
        if !ids.insert(&record.id) {
            return Err(format!(
                "Registry {:?} contains duplicate record id {:?} at index {}",
                path, record.id, index
            ));
        }
        let required = [
            ("id", &record.id),
            ("product_name", &record.product_name),
            ("category", &record.category),
            ("agency", &record.agency),
            ("country_code", &record.country_code),
            ("hazard_substance", &record.hazard_substance),
            ("warning_level", &record.warning_level),
            ("recall_date", &record.recall_date),
            ("official_source_url", &record.official_source_url),
        ];
        if let Some((field, _)) = required.iter().find(|(_, value)| value.trim().is_empty()) {
            return Err(format!(
                "Registry {:?} record {} is missing required field {}",
                path, index, field
            ));
        }
        if !record.official_source_url.starts_with("https://") {
            return Err(format!(
                "Registry {:?} record {} has a non-HTTPS official source URL",
                path, index
            ));
        }
    }
    Ok(())
}
