//! Hash-chained append-only transaction journal.
//!
//! Writes that touch more than one store (manifest activation + correction
//! proposals + audit event, or sign-off + audit event, or passport + audit
//! event) first append an `intent` entry with enough data to finish or roll
//! back, perform the stores, then append a `commit` entry. On startup an
//! uncommitted intent is recovered deterministically and recorded as a
//! `recovery` entry. Every line links to the previous one through
//! `prev_hash`, so edits anywhere break verification from that line onward.
//!
//! Canonical JSON here is compact JSON with sorted keys and UTF-8 (not ASCII
//! escaped), matching Python's `json.dumps(..., sort_keys=True,
//! separators=(",", ":"), ensure_ascii=False)`.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs::OpenOptions;
use std::io::Write;
use std::path::Path;

pub const GENESIS_HASH: &str = "0000000000000000000000000000000000000000000000000000000000000000";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct JournalEntry {
    pub seq: u64,
    pub entry_id: String,
    pub prev_hash: String,
    pub kind: String,
    pub phase: String,
    pub tx_id: String,
    #[serde(default)]
    pub payload: Value,
    pub created_at_unix: u64,
    pub entry_hash: String,
}

fn entry_body(
    seq: u64,
    entry_id: &str,
    prev_hash: &str,
    kind: &str,
    phase: &str,
    tx_id: &str,
    payload: &Value,
    created_at_unix: u64,
) -> Value {
    json!({
        "seq": seq,
        "entry_id": entry_id,
        "prev_hash": prev_hash,
        "kind": kind,
        "phase": phase,
        "tx_id": tx_id,
        "payload": payload,
        "created_at_unix": created_at_unix,
    })
}

fn canonical_json(value: &Value) -> String {
    serde_json::to_string(value).unwrap_or_default()
}

pub fn compute_entry_hash(body: &Value) -> String {
    let mut hasher = Sha256::new();
    hasher.update(canonical_json(body).as_bytes());
    format!("{:x}", hasher.finalize())
}

pub fn verify_entries(entries: &[JournalEntry]) -> Result<String, String> {
    let mut previous = GENESIS_HASH.to_string();
    for (index, entry) in entries.iter().enumerate() {
        let expected_seq = index as u64 + 1;
        if entry.seq != expected_seq {
            return Err(format!(
                "journal entry {} has seq {}, expected {}",
                index + 1,
                entry.seq,
                expected_seq
            ));
        }
        if entry.prev_hash != previous {
            return Err(format!(
                "journal entry {} prev_hash does not match the previous entry",
                entry.seq
            ));
        }
        let body = entry_body(
            entry.seq,
            &entry.entry_id,
            &entry.prev_hash,
            &entry.kind,
            &entry.phase,
            &entry.tx_id,
            &entry.payload,
            entry.created_at_unix,
        );
        let actual = compute_entry_hash(&body);
        if actual != entry.entry_hash {
            return Err(format!(
                "journal entry {} hash mismatch (expected {}, got {})",
                entry.seq, entry.entry_hash, actual
            ));
        }
        previous = entry.entry_hash.clone();
    }
    Ok(previous)
}

pub fn read_entries(path: impl AsRef<Path>) -> Result<Vec<JournalEntry>, String> {
    let path = path.as_ref();
    let raw = match std::fs::read_to_string(path) {
        Ok(raw) => raw,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => {
            return Err(format!(
                "Could not read audit journal {}: {}",
                path.display(),
                error
            ))
        }
    };
    let mut entries = Vec::new();
    for (index, line) in raw.lines().enumerate() {
        if line.trim().is_empty() {
            continue;
        }
        let entry: JournalEntry = serde_json::from_str(line).map_err(|error| {
            format!(
                "Could not parse audit journal {} line {}: {}",
                path.display(),
                index + 1,
                error
            )
        })?;
        entries.push(entry);
    }
    Ok(entries)
}

pub fn read_verified_entries(path: impl AsRef<Path>) -> Result<Vec<JournalEntry>, String> {
    let entries = read_entries(path)?;
    verify_entries(&entries)?;
    Ok(entries)
}

pub fn head_hash(path: impl AsRef<Path>) -> Result<String, String> {
    let entries = read_verified_entries(path)?;
    Ok(entries
        .last()
        .map(|entry| entry.entry_hash.clone())
        .unwrap_or_else(|| GENESIS_HASH.to_string()))
}

pub fn append_entry(
    path: impl AsRef<Path>,
    kind: &str,
    phase: &str,
    tx_id: &str,
    payload: Value,
) -> Result<JournalEntry, String> {
    let path = path.as_ref();
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
    }
    let _guard = crate::file_lock::acquire_path(path)?;
    let entries = read_verified_entries(path)?;
    let seq = entries.len() as u64 + 1;
    let prev_hash = entries
        .last()
        .map(|entry| entry.entry_hash.clone())
        .unwrap_or_else(|| GENESIS_HASH.to_string());
    let entry_id = crate::audit::new_unique_id("jrnl");
    let created_at_unix = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    let body = entry_body(
        seq,
        &entry_id,
        &prev_hash,
        kind,
        phase,
        tx_id,
        &payload,
        created_at_unix,
    );
    let entry_hash = compute_entry_hash(&body);
    let entry = JournalEntry {
        seq,
        entry_id,
        prev_hash,
        kind: kind.to_string(),
        phase: phase.to_string(),
        tx_id: tx_id.to_string(),
        payload,
        created_at_unix,
        entry_hash,
    };
    let line = serde_json::to_string(&entry).map_err(|error| error.to_string())?;
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .map_err(|error| format!("failed to open audit journal: {}", error))?;
    writeln!(file, "{}", line).map_err(|error| format!("failed to append journal: {}", error))?;
    file.sync_data()
        .map_err(|error| format!("failed to sync audit journal: {}", error))?;
    Ok(entry)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_path(label: &str) -> std::path::PathBuf {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        std::env::temp_dir().join(format!(
            "recallradar_journal_{}_{}_{}.jsonl",
            label,
            std::process::id(),
            nonce
        ))
    }

    #[test]
    fn chain_links_entries_and_detects_tampering() {
        let path = temp_path("chain");
        let first =
            append_entry(&path, "regulator_signoff", "intent", "tx1", json!({"a": 1})).unwrap();
        assert_eq!(first.seq, 1);
        assert_eq!(first.prev_hash, GENESIS_HASH);
        let second =
            append_entry(&path, "regulator_signoff", "commit", "tx1", json!({"b": 2})).unwrap();
        assert_eq!(second.seq, 2);
        assert_eq!(second.prev_hash, first.entry_hash);
        assert_eq!(read_verified_entries(&path).unwrap().len(), 2);

        let raw = std::fs::read_to_string(&path).unwrap();
        let tampered = raw.replacen("\"kind\":\"regulator_signoff\"", "\"kind\":\"other\"", 1);
        std::fs::write(&path, tampered).unwrap();
        let error = read_verified_entries(&path).unwrap_err();
        assert!(error.contains("hash mismatch"), "{}", error);
        let _ = std::fs::remove_file(&path);
    }
}
