use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::OpenOptions;
use std::io::Write;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEvent {
    pub event_id: String,
    pub event_type: String,
    pub actor_type: String,
    pub input_hash: String,
    pub output_hash: String,
    pub dataset_manifest: Option<String>,
    pub record_ids: Vec<String>,
    pub rule_version: String,
    pub model_version: Option<String>,
    pub human_review: String,
    pub created_at_unix: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub verdict: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub passport_code: Option<String>,
}

static ID_COUNTER: AtomicU64 = AtomicU64::new(0);

pub fn hash_json<T: Serialize>(value: &T) -> Result<String, String> {
    let bytes = serde_json::to_vec(value).map_err(|error| error.to_string())?;
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    Ok(format!("{:x}", hasher.finalize()))
}

pub fn append_event(path: impl AsRef<Path>, event: &AuditEvent) -> Result<(), String> {
    let path = path.as_ref();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let line = serde_json::to_string(event).map_err(|error| error.to_string())?;
    // Serialize appends across replicas sharing this log file.
    let _guard = crate::file_lock::acquire_path(path)?;
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .map_err(|error| format!("failed to open audit log: {}", error))?;
    writeln!(file, "{}", line)
        .map_err(|error| format!("failed to append audit event: {}", error))?;
    file.sync_data()
        .map_err(|error| format!("failed to sync audit log: {}", error))
}

pub fn new_unique_id(prefix: &str) -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let counter = ID_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!(
        "{}_{:x}_{:x}_{:x}",
        prefix,
        nanos,
        std::process::id(),
        counter
    )
}

pub fn new_event_id() -> String {
    new_unique_id("evt")
}
