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
