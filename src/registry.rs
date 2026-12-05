use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use crate::models::RecallRecord;

#[derive(Debug, Clone)]
pub struct RecallRegistry {
    records: Vec<RecallRecord>,
    source_path: PathBuf,
    last_synced_unix: u64,
}

impl RecallRegistry {
    pub fn load_filtered<P: AsRef<Path>>(path: P, delisted_ids: &[String]) -> Result<Self, String> {
        let path = path.as_ref();
        let raw = fs::read_to_string(path)
            .map_err(|e| format!("Failed to read registry at {:?}: {}", path, e))?;
        let mut records: Vec<RecallRecord> = serde_json::from_str(&raw)
            .map_err(|e| format!("Failed to parse recall registry JSON: {}", e))?;
        validate_records(&records, path)?;
        records.retain(|record| !delisted_ids.iter().any(|id| id == &record.id));
        let last_synced_unix = fs::metadata(path)
            .ok()
            .and_then(|meta| meta.modified().ok())
            .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_secs())
            .unwrap_or(0);
        Ok(Self {
            records,
            source_path: path.to_path_buf(),
            last_synced_unix,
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
                    let hay = format!(
                        "{} {} {} {} {} {}",
                        rec.product_name,
                        rec.brand,
                        rec.registration_no,
                        rec.batch_no,
                        rec.hazard_substance,
                        rec.agency
                    )
                    .to_lowercase();
                    if !hay.contains(q) {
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
