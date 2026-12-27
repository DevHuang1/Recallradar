mod a2ui;
mod admin;
mod ai_intake;
mod ai_retrieval;
mod assistant;
mod audit;
mod bots;
mod community;
mod corrections;
mod db;
mod evidence_passport;
mod file_lock;
mod groq;
mod http;
mod journal;
mod matcher;
mod models;
mod passport;
mod publish;
mod registry;
mod sources;
mod state;

use std::collections::{BTreeMap, HashMap, HashSet};
use std::convert::Infallible;
use std::io::Write;
use std::net::SocketAddr;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use regex::Regex;

use axum::{
    body::{to_bytes, Body, Bytes},
    extract::{DefaultBodyLimit, Multipart, Path as AxumPath, Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{Html, IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::sync::RwLock;
use tower::limit::ConcurrencyLimitLayer;
use tower_http::{compression::CompressionLayer, services::ServeDir};
use tracing::{info, warn};

use crate::a2ui::{A2uiChatRequest, A2uiChatResponse};
use crate::admin::*;
use crate::audit::{append_event, hash_json, new_event_id, new_unique_id, AuditEvent};
use crate::corrections::{
    can_transition, validate_proposal, validate_resolution, CorrectionHistoryEntry,
    CorrectionProposal, CorrectionProposalRequest, CorrectionResolutionRequest,
};
use crate::http::*;
use crate::matcher::match_against_registry;
use crate::models::{
    AdminState, AndroidRatingRequest, ClaimVerificationResponse, CommunityFlag,
    CommunityFlagRequest, CommunityFlagStatusRequest, CommunityStore, CommunityVote,
    CommunityVoteRequest, ExplainRequest, ExplainResponse, MatchResponse, OutcomeReport,
    OutcomeReportRequest,
    OutcomeReportStatusRequest, RecallRecord, RecordReport, RecordReportRequest, RegulatorSignoff,
    RegulatorSignoffRequest, ReportStatusRequest, ScanInput, VerifyClaimRequest,
};
use crate::passport::EvidencePassport;
use crate::publish::{activate_publication, build_publication, restore_active_manifest};
use crate::registry::RecallRegistry;
use crate::state::*;

const DATA_FILE: &str = "data/asean_recalls.json";
const LIVE_DATA_FILE: &str = "data/live_recalls.json";
const ADMIN_STATE_FILE: &str = "data/admin_state.json";
const SYNC_STATUS_FILE: &str = "data/sync_status.json";
const ANDROID_APK_LATEST_URL: &str =
    "https://github.com/DevHuang1/Recallradar/releases/latest/download/recallradar-latest.apk";
const ANDROID_APK_LOCAL_PATH: &str = "frontend/downloads/recallradar-latest.apk";
const ANDROID_PAGE: &str = "frontend/android.html";
const ANDROID_STATS_FILE: &str = "data/android_downloads.json";
const ANDROID_RATINGS_FILE: &str = "data/android_ratings.json";
const ANDROID_APP_VERSION: &str = "0.4.2";
const ANDROID_APP_VERSION_CODE: u64 = 11;
const ANDROID_UPDATE_APK_PATH: &str = "/downloads/recallradar-latest.apk";
const ANDROID_APK_FALLBACK_BYTES: u64 = 12_669_719;
const REPORTS_FILE: &str = "data/record_reports.json";
const OUTCOME_REPORTS_FILE: &str = "data/outcome_reports.json";
const SIGNOFFS_FILE: &str = "data/regulator_signoffs.json";
const AUDIT_EVENTS_FILE: &str = "data/audit_events.jsonl";
const AUDIT_JOURNAL_FILE: &str = "data/audit_journal.jsonl";
const PASSPORTS_FILE: &str = "data/passports.json";
const CORRECTIONS_FILE: &str = "data/correction_proposals.json";
const COMMUNITY_FILE: &str = "data/community_flags.json";
const SOURCE_REGISTRY_FILE: &str = "sources/registry.json";
const SOURCE_HEALTH_PAGE: &str = "frontend/sources/index.html";
const PASSPORT_PAGE: &str = "frontend/passport.html";
const SMALL_JSON_BODY_LIMIT: usize = 64 * 1024;
const TEXT_BODY_LIMIT: usize = 128 * 1024;
// Base64-encoded photos/screenshots are larger than text JSON. Keep a
// bounded image budget so real phone photos pass while abuse remains limited.
const IMAGE_JSON_BODY_LIMIT: usize = 6 * 1024 * 1024;
const MAX_DECODED_IMAGE_BYTES: usize = 4 * 1024 * 1024;
const MAX_CLAIM_TEXT_CHARS: usize = 8_000;
const EXPENSIVE_CONCURRENCY_LIMIT: usize = 4;
const REPORT_CONCURRENCY_LIMIT: usize = 16;

fn sniff_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some("image/jpeg");
    }
    if bytes.len() >= 8 && bytes[..8] == [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] {
        return Some("image/png");
    }
    if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    None
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ImageInputError {
    BadData,
    UnsupportedType,
    TypeMismatch,
    TooLarge,
}

impl ImageInputError {
    fn into_api_error(self) -> Response {
        let (status, code, message) = match self {
            ImageInputError::BadData => (
                StatusCode::BAD_REQUEST,
                "invalid_image",
                "The image data could not be read. Choose the photo again.",
            ),
            ImageInputError::UnsupportedType => (
                StatusCode::UNSUPPORTED_MEDIA_TYPE,
                "unsupported_image_type",
                "Unsupported image type. Use a JPEG, PNG or WebP photo.",
            ),
            ImageInputError::TypeMismatch => (
                StatusCode::BAD_REQUEST,
                "image_type_mismatch",
                "The image type does not match the photo. Choose the photo again.",
            ),
            ImageInputError::TooLarge => (
                StatusCode::PAYLOAD_TOO_LARGE,
                "image_too_large",
                "The image is too large. Choose a smaller photo.",
            ),
        };
        (status, Json(json!({"error": message, "code": code}))).into_response()
    }
}

fn normalize_image_mime(value: &str) -> String {
    let base = value
        .split(';')
        .next()
        .unwrap_or(value)
        .trim()
        .to_ascii_lowercase();
    if base == "image/jpg" || base == "image/pjpeg" {
        "image/jpeg".to_string()
    } else {
        base
    }
}

fn validate_image_bytes(
    bytes: &[u8],
    declared_mime: Option<&str>,
) -> Result<&'static str, ImageInputError> {
    if bytes.is_empty() {
        return Err(ImageInputError::BadData);
    }
    if bytes.len() > MAX_DECODED_IMAGE_BYTES {
        return Err(ImageInputError::TooLarge);
    }
    let sniffed = sniff_image_mime(bytes).ok_or(ImageInputError::UnsupportedType)?;
    if let Some(declared) = declared_mime.filter(|value| !value.trim().is_empty()) {
        let declared = normalize_image_mime(declared);
        if !matches!(declared.as_str(), "image/jpeg" | "image/png" | "image/webp") {
            return Err(ImageInputError::UnsupportedType);
        }
        if declared != sniffed {
            return Err(ImageInputError::TypeMismatch);
        }
    }
    Ok(sniffed)
}

fn decode_image_input(
    raw: &str,
    declared_mime: Option<&str>,
) -> Result<(Vec<u8>, &'static str), ImageInputError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(ImageInputError::BadData);
    }
    let (payload, prefix_mime) = if trimmed.starts_with("data:") {
        let (meta, data) = trimmed.split_once(',').ok_or(ImageInputError::BadData)?;
        if !meta.to_ascii_lowercase().contains(";base64") {
            return Err(ImageInputError::BadData);
        }
        let mime = meta
            .trim_start_matches("data:")
            .split(';')
            .next()
            .filter(|value| !value.trim().is_empty());
        (data.trim(), mime)
    } else {
        (trimmed, None)
    };
    let declared = declared_mime.or(prefix_mime);
    // Reject absurd base64 payloads before decoding/allocation.
    if payload.len() > (MAX_DECODED_IMAGE_BYTES / 3 + 8) * 4 + 1024 {
        return Err(ImageInputError::TooLarge);
    }
    let compact: String = payload
        .chars()
        .filter(|ch| !ch.is_ascii_whitespace())
        .collect();
    let bytes = STANDARD
        .decode(compact.as_bytes())
        .map_err(|_| ImageInputError::BadData)?;
    let mime = validate_image_bytes(&bytes, declared)?;
    Ok((bytes, mime))
}

fn ocr_failure_response(failure: &groq::OcrFailure, screenshot: bool) -> Response {
    use groq::OcrFailureKind;
    let retry = failure.retry_after;
    let (status, code, message) = match failure.kind {
        OcrFailureKind::Busy => {
            let wait = retry.unwrap_or(5);
            let message = if screenshot {
                format!(
                    "The screenshot reader is busy. Please try again in {} seconds, or paste the message text instead.",
                    wait
                )
            } else {
                format!(
                    "The photo reader is busy. Please try again in {} seconds, or type the details instead.",
                    wait
                )
            };
            (StatusCode::SERVICE_UNAVAILABLE, "ocr_busy", message)
        }
        OcrFailureKind::Unreadable => (
            StatusCode::UNPROCESSABLE_ENTITY,
            "ocr_unreadable",
            if screenshot {
                "We could not read that screenshot. Try a clearer image, or paste the message text instead."
                    .to_string()
            } else {
                "We could not read that photo. Try a clearer photo, or type the details instead."
                    .to_string()
            },
        ),
        OcrFailureKind::Unavailable | OcrFailureKind::Unconfigured => (
            StatusCode::SERVICE_UNAVAILABLE,
            "ocr_unavailable",
            if screenshot {
                "Screenshot reading is unavailable right now. Paste the message text instead."
                    .to_string()
            } else {
                "Photo reading is unavailable right now. Type the details instead.".to_string()
            },
        ),
    };
    let mut payload = json!({"error": message, "code": code});
    if let Some(wait) = retry {
        payload["retry_after"] = json!(wait);
    }
    let mut response = (status, Json(payload)).into_response();
    if let Some(wait) = retry {
        if let Ok(value) = HeaderValue::from_str(&wait.to_string()) {
            response.headers_mut().insert(header::RETRY_AFTER, value);
        }
    }
    response
}

fn sync_status_is_healthy(sync: &Value) -> bool {
    if sync.get("status").and_then(Value::as_str) == Some("ok") {
        return true;
    }
    // A legacy/rolling sync_status may say "partial" while every covered
    // agency source is ok; trust the per-source checks in that case.
    let sources = sync
        .get("sources")
        .or_else(|| sync.get("agencies"))
        .and_then(Value::as_object);
    let Some(sources) = sources else {
        return false;
    };
    COVERED_AGENCIES.iter().all(|(agency, country_code)| {
        let source = sources
            .get(*agency)
            .or_else(|| sources.get(*country_code))
            .or_else(|| {
                sources.values().find(|value| {
                    value.get("agency").and_then(Value::as_str) == Some(*agency)
                        || value.get("country_code").and_then(Value::as_str) == Some(*country_code)
                })
            });
        let status = source
            .and_then(|value| value.get("status"))
            .and_then(Value::as_str);
        let has_errors = source
            .and_then(|value| value.get("errors"))
            .and_then(Value::as_array)
            .is_some_and(|errors| !errors.is_empty());
        status == Some("ok") && !has_errors
    })
}

#[derive(Debug, Deserialize)]
struct RecallFilterQuery {
    agency: Option<String>,
    category: Option<String>,
    q: Option<String>,
    limit: Option<usize>,
    offset: Option<usize>,
}

#[derive(Debug, Deserialize)]
struct ParseTextRequest {
    raw_text: String,
    lang: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ScanJsonRequest {
    image_base64: String,
    mime_type: Option<String>,
    lang: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BotPreviewRequest {
    text: String,
    lang: Option<String>,
}

#[derive(Debug, Deserialize)]
struct PublishCorrectionRequest {
    reviewer: String,
    note: String,
    #[serde(default)]
    official_source_checked: bool,
}

fn env_or(key: &str, fallback: &str) -> String {
    std::env::var(key)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| fallback.to_string())
}

fn data_mode() -> String {
    if env_or("DATA_MODE", "demo").eq_ignore_ascii_case("live") {
        "live".to_string()
    } else {
        "demo".to_string()
    }
}

fn registry_path() -> &'static str {
    if data_mode() == "live" {
        LIVE_DATA_FILE
    } else {
        DATA_FILE
    }
}

fn data_source_label() -> String {
    env_or(
        "DATA_SOURCE_LABEL",
        if data_mode() == "demo" {
            "Demo seed data"
        } else {
            "Official recall sources"
        },
    )
}

/// Agencies with live record coverage, shown in the citizen coverage list.
/// Myanmar FDA recall coverage was removed entirely on 2026-12-10 (the
/// quarantined fda.gov.mm source never loaded a live record). Re-add an
/// agency here only together with a verified source and first snapshot.
const COVERED_AGENCIES: [(&str, &str); 3] = [
    ("Malaysia NPRA", "MY"),
    ("Philippines FDA", "PH"),
    ("Singapore HSA", "SG"),
];

fn source_coverage_json(registry: &RecallRegistry) -> Value {
    let sync = sync_status_json();
    let demo_data = data_mode() == "demo";
    let source_registry = load_source_registry().unwrap_or_else(|_| json!({ "sources": [] }));
    let health =
        sources::build_source_health(registry, &source_registry, &sync, now_unix(), demo_data);
    let source_states = sync
        .get("sources")
        .or_else(|| sync.get("agencies"))
        .and_then(Value::as_object);
    let global_status = sync
        .get("status")
        .and_then(Value::as_str)
        .unwrap_or("not_configured");
    let global_last_run = sync.get("last_run_unix").and_then(Value::as_u64);
    let all_records = registry.records();

    Value::Array(
        COVERED_AGENCIES
            .iter()
            .map(|(agency, country_code)| {
                // Prefer the manifest-aware source health view so a verified
                // snapshot reports its real counts, timestamp and freshness
                // even when no scraper sync_status.json was written.
                if let Some(item) = health
                    .iter()
                    .find(|item| item.country_code == *country_code && item.dataset_kind == "recall")
                {
                    let status = if demo_data {
                        "demo".to_string()
                    } else {
                        item.status.clone()
                    };
                    return json!({
                        "agency": agency,
                        "country_code": country_code,
                        "record_count": item.record_count,
                        "status": status,
                        "last_success_unix": if demo_data { None } else { item.last_success_unix },
                        "source_url": if item.source_url.is_empty() { None } else { Some(item.source_url.clone()) },
                        "errors": if demo_data { json!([]) } else { json!(item.errors) },
                    });
                }
                let source = source_states.and_then(|sources| {
                    sources
                        .get(*agency)
                        .or_else(|| sources.get(*country_code))
                        .or_else(|| {
                            sources.values().find(|value| {
                                value.get("agency").and_then(Value::as_str) == Some(*agency)
                                    || value.get("country_code").and_then(Value::as_str)
                                        == Some(*country_code)
                            })
                        })
                });
                let records: Vec<&RecallRecord> = all_records
                    .iter()
                    .filter(|record| record.agency == *agency)
                    .collect();
                let source_status = source
                    .and_then(|value| value.get("status"))
                    .and_then(Value::as_str);
                let status = if demo_data {
                    "demo"
                } else if source_status.is_none() {
                    "not_configured"
                } else {
                    source_status.unwrap_or(global_status)
                };
                let last_success_unix = if demo_data {
                    None
                } else {
                    source
                        .and_then(|value| {
                            [
                                "last_success_unix",
                                "last_successful_sync_unix",
                                "last_synced_unix",
                            ]
                            .iter()
                            .find_map(|key| value.get(*key).and_then(Value::as_u64))
                        })
                        .or_else(|| (status == "ok").then_some(global_last_run).flatten())
                };
                let errors = source
                    .and_then(|value| value.get("errors"))
                    .cloned()
                    .or_else(|| {
                        (status == "error" || status == "failed")
                            .then(|| sync.get("errors").cloned())
                            .flatten()
                    })
                    .unwrap_or_else(|| json!([]));
                let source_url = source
                    .and_then(|value| value.get("source_url"))
                    .and_then(Value::as_str)
                    .map(str::to_string);
                json!({
                    "agency": agency,
                    "country_code": country_code,
                    "record_count": records.len(),
                    "status": status,
                    "last_success_unix": last_success_unix,
                    "source_url": source_url,
                    "errors": errors,
                })
            })
            .collect(),
    )
}

fn now_unix() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0)
}

fn load_admin_state() -> AdminState {
    std::fs::read_to_string(ADMIN_STATE_FILE)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

/// Write a file through a unique sibling temp file, then rename it into place.
/// A crash or failed write never leaves a partially written JSON document behind.
fn atomic_write_file(path: &str, contents: &str) -> Result<(), String> {
    // Serialize writers across load-balanced replicas sharing this
    // filesystem; reentrant within a process (see file_lock module).
    let _guard = crate::file_lock::acquire(path)?;
    atomic_write_unlocked(path, contents)
}

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

fn atomic_write_unlocked(path: &str, contents: &str) -> Result<(), String> {
    let target = Path::new(path);
    let parent = target.parent().unwrap_or_else(|| Path::new("."));
    let file_name = target
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| format!("Invalid file path: {}", path))?;
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    let temp_path = parent.join(format!(
        ".{}.{}.{}.{}.tmp",
        file_name,
        std::process::id(),
        nonce,
        TEMP_COUNTER.fetch_add(1, Ordering::Relaxed)
    ));

    let write_result = (|| -> std::io::Result<()> {
        std::fs::create_dir_all(parent)?;
        let mut file = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp_path)?;
        file.write_all(contents.as_bytes())?;
        file.sync_all()?;
        drop(file);
        std::fs::rename(&temp_path, target)
    })();

    if write_result.is_err() {
        let _ = std::fs::remove_file(&temp_path);
    }
    write_result.map_err(|error| format!("Failed to write {}: {}", path, error))
}

fn save_admin_state(state: &AdminState) -> Result<(), String> {
    let raw = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    atomic_write_file(ADMIN_STATE_FILE, &raw)
        .map_err(|error| format!("Failed to save admin state: {}", error))
}

fn data_meta_json(registry: &RecallRegistry) -> Value {
    json!({
        "record_count": registry.len(),
        "last_synced_unix": registry.last_synced_unix(),
        "data_mode": data_mode(),
        "source_label": data_source_label(),
        "manifest_id": registry.manifest_id(),
        "manifest_status": registry.manifest_status(),
        "default_lang": env_or("DEFAULT_LANG", "en"),
        "agencies": registry.agencies(),
        "source_coverage": source_coverage_json(registry),
    })
}

fn data_quality_json(registry: &RecallRegistry) -> Value {
    let records = registry.records();
    let complete_records = records
        .iter()
        .filter(|record| {
            [
                &record.id,
                &record.product_name,
                &record.category,
                &record.agency,
                &record.country_code,
                &record.hazard_substance,
                &record.warning_level,
                &record.recall_date,
                &record.official_source_url,
            ]
            .iter()
            .all(|value| !value.trim().is_empty())
        })
        .count();
    let https_source_records = records
        .iter()
        .filter(|record| record.official_source_url.starts_with("https://"))
        .count();
    let sources = source_coverage_json(registry);
    let source_items = sources.as_array().cloned().unwrap_or_default();
    let source_status_counts =
        source_items
            .iter()
            .fold(serde_json::Map::new(), |mut counts, source| {
                let status = source
                    .get("status")
                    .and_then(Value::as_str)
                    .unwrap_or("unknown");
                let count = counts.get(status).and_then(Value::as_u64).unwrap_or(0) + 1;
                counts.insert(status.to_string(), json!(count));
                counts
            });
    let timestamped_sources = source_items
        .iter()
        .filter(|source| {
            source
                .get("last_success_unix")
                .and_then(Value::as_u64)
                .is_some()
        })
        .count();

    json!({
        "generated_at_unix": now_unix(),
        "dimensions": {
            "freshness": {
                "sources_total": source_items.len(),
                "sources_with_success_timestamp": timestamped_sources,
                "source_status_counts": source_status_counts,
            },
            "completeness": {
                "records_total": records.len(),
                "records_with_required_fields": complete_records,
            },
            "validity": {
                "records_total": records.len(),
                "records_with_https_source_url": https_source_records,
            },
        },
        "note": "Dimensions are separate operational signals; they are not a composite quality score or a safety/completeness guarantee."
    })
}

fn sync_status_json() -> Value {
    match std::fs::read_to_string(SYNC_STATUS_FILE) {
        Ok(raw) => serde_json::from_str(&raw).unwrap_or_else(|error| {
            json!({
                "status": "error",
                "last_run_unix": null,
                "errors": [format!("Could not parse {}: {}", SYNC_STATUS_FILE, error)],
            })
        }),
        Err(_) => json!({
            "status": "not_configured",
            "last_run_unix": null,
            "errors": [],
            "note": "No scraper run recorded yet. Add data/sync_status.json when the ingestion job runs.",
        }),
    }
}

/// Union two append-mostly store snapshots by id: the caller's entries win
/// for ids both sides contain; entries only on disk (written by another
/// replica since the caller loaded) are preserved. Callers hold the file
/// lock so the re-read and the write are atomic across processes.
fn merge_by_id<T: Clone>(incoming: &[T], disk: Vec<T>, id_of: impl Fn(&T) -> &str) -> Vec<T> {
    let mut merged = incoming.to_vec();
    let known: HashSet<String> = merged.iter().map(|item| id_of(item).to_string()).collect();
    for item in disk {
        if !known.contains(id_of(&item)) {
            merged.push(item);
        }
    }
    merged
}

fn load_record_reports() -> Vec<RecordReport> {
    std::fs::read_to_string(REPORTS_FILE)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn save_record_reports(reports: &[RecordReport]) -> Result<(), String> {
    let _guard = crate::file_lock::acquire(REPORTS_FILE)?;
    let merged = merge_by_id(reports, load_record_reports(), |report| &report.id);
    let raw = serde_json::to_string_pretty(&merged).map_err(|error| error.to_string())?;
    atomic_write_unlocked(REPORTS_FILE, &raw)
        .map_err(|error| format!("Failed to save record reports: {}", error))
}

fn load_outcome_reports() -> Vec<OutcomeReport> {
    std::fs::read_to_string(OUTCOME_REPORTS_FILE)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn save_outcome_reports(reports: &[OutcomeReport]) -> Result<(), String> {
    let _guard = crate::file_lock::acquire(OUTCOME_REPORTS_FILE)?;
    let merged = merge_by_id(reports, load_outcome_reports(), |report| &report.id);
    let raw = serde_json::to_string_pretty(&merged).map_err(|error| error.to_string())?;
    atomic_write_unlocked(OUTCOME_REPORTS_FILE, &raw)
        .map_err(|error| format!("Failed to save outcome reports: {}", error))
}

const COMMUNITY_FLAG_TYPES: [&str; 4] = [
    "suspected_counterfeit",
    "packaging_mismatch",
    "batch_not_listed",
    "seller_claim",
];
const COMMUNITY_VOTES: [&str; 3] = ["counterfeit", "genuine", "saw_same"];

fn load_community_store() -> CommunityStore {
    std::fs::read_to_string(COMMUNITY_FILE)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn save_community_store(store: &CommunityStore) -> Result<(), String> {
    let _guard = crate::file_lock::acquire(COMMUNITY_FILE)?;
    let disk = load_community_store();
    let merged = CommunityStore {
        flags: merge_by_id(&store.flags, disk.flags, |flag| &flag.id),
        votes: merge_by_id(&store.votes, disk.votes, |vote| &vote.id),
    };
    let raw = serde_json::to_string_pretty(&merged).map_err(|error| error.to_string())?;
    atomic_write_unlocked(COMMUNITY_FILE, &raw)
        .map_err(|error| format!("Failed to save community flags: {}", error))
}

fn community_dedupe_key(product_name: &str, registration_no: &str, batch_no: &str) -> String {
    format!(
        "{}|{}|{}",
        product_name.trim().to_lowercase(),
        registration_no.trim().to_lowercase(),
        batch_no.trim().to_lowercase()
    )
}

/// Validate and normalise a community flag submission. The product identity
/// comes from the submitter's own scan/typing; nothing here asserts that the
/// product is counterfeit or recalled.
fn validate_community_flag(req: &CommunityFlagRequest) -> Result<CommunityFlag, String> {
    let product_name = req.product_name.as_deref().unwrap_or("").trim().to_string();
    let registration_no = req
        .registration_no
        .as_deref()
        .unwrap_or("")
        .trim()
        .to_string();
    let batch_no = req.batch_no.as_deref().unwrap_or("").trim().to_string();
    if product_name.chars().count() > 160 {
        return Err("Product name is too long (160 characters maximum).".to_string());
    }
    if registration_no.chars().count() > 80 || batch_no.chars().count() > 80 {
        return Err("Registration and batch numbers are too long.".to_string());
    }
    if product_name.is_empty() && registration_no.is_empty() {
        return Err("Add the product name or registration number.".to_string());
    }
    let flag_type = req.flag_type.trim().to_lowercase();
    if !COMMUNITY_FLAG_TYPES.contains(&flag_type.as_str()) {
        return Err("Choose a valid reason for this flag.".to_string());
    }
    let language = optional_outcome_code(req.language.clone(), 16).unwrap_or_default();
    Ok(CommunityFlag {
        id: String::new(),
        dedupe_key: community_dedupe_key(&product_name, &registration_no, &batch_no),
        product_name,
        registration_no,
        batch_no,
        flag_type,
        language,
        created_at_unix: now_unix(),
        status: "active".to_string(),
    })
}

/// Deterministic official-list lookup for display only: registration number
/// first, then exact product name. A miss never proves a product is safe or
/// counterfeit; it only means the synced official registry has no such record.
fn official_record_for<'a>(
    records: &'a [RecallRecord],
    flag: &CommunityFlag,
) -> Option<&'a RecallRecord> {
    let registration = flag.registration_no.trim();
    if !registration.is_empty() {
        if let Some(record) = records
            .iter()
            .find(|record| record.registration_no.eq_ignore_ascii_case(registration))
        {
            return Some(record);
        }
    }
    let name = flag.product_name.trim().to_lowercase();
    if !name.is_empty() {
        return records
            .iter()
            .find(|record| record.product_name.trim().to_lowercase() == name);
    }
    None
}

fn community_flag_json(
    flag: &CommunityFlag,
    votes: &[CommunityVote],
    official: Option<&RecallRecord>,
) -> Value {
    let mut counterfeit = 0u64;
    let mut genuine = 0u64;
    let mut saw_same = 0u64;
    for vote in votes.iter().filter(|vote| vote.flag_id == flag.id) {
        match vote.vote.as_str() {
            "counterfeit" => counterfeit += 1,
            "genuine" => genuine += 1,
            "saw_same" => saw_same += 1,
            _ => {}
        }
    }
    let official_json = match official {
        Some(record) => json!({
            "on_official_list": true,
            "record_id": record.id,
            "product_name": record.product_name,
            "agency": record.agency,
            "official_source_url": record.official_source_url,
        }),
        None => json!({ "on_official_list": false }),
    };
    json!({
        "id": flag.id,
        "product_name": flag.product_name,
        "registration_no": flag.registration_no,
        "batch_no": flag.batch_no,
        "flag_type": flag.flag_type,
        "language": flag.language,
        "created_at_unix": flag.created_at_unix,
        "status": flag.status,
        "votes": {
            "counterfeit": counterfeit,
            "genuine": genuine,
            "saw_same": saw_same,
            "total": counterfeit + genuine + saw_same,
        },
        "official": official_json,
    })
}

fn community_flags_json(
    store: &CommunityStore,
    records: &[RecallRecord],
    include_hidden: bool,
) -> Vec<Value> {
    let mut rows: Vec<Value> = store
        .flags
        .iter()
        .filter(|flag| include_hidden || flag.status != "hidden")
        .map(|flag| community_flag_json(flag, &store.votes, official_record_for(records, flag)))
        .collect();
    rows.sort_by(|a, b| {
        let total = |row: &Value| {
            row.pointer("/votes/total")
                .and_then(Value::as_u64)
                .unwrap_or(0)
        };
        total(b).cmp(&total(a)).then_with(|| {
            let created = |row: &Value| {
                row.pointer("/created_at_unix")
                    .and_then(Value::as_u64)
                    .unwrap_or(0)
            };
            created(b).cmp(&created(a))
        })
    });
    rows
}

fn load_regulator_signoffs() -> Result<Vec<RegulatorSignoff>, String> {
    match std::fs::read_to_string(SIGNOFFS_FILE) {
        Ok(raw) => serde_json::from_str(&raw)
            .map_err(|error| format!("Could not parse {}: {}", SIGNOFFS_FILE, error)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(error) => Err(format!("Could not read {}: {}", SIGNOFFS_FILE, error)),
    }
}

fn save_regulator_signoffs(signoffs: &[RegulatorSignoff]) -> Result<(), String> {
    let _guard = crate::file_lock::acquire(SIGNOFFS_FILE)?;
    let disk = load_regulator_signoffs().unwrap_or_default();
    let merged = merge_by_id(signoffs, disk, |signoff| &signoff.id);
    let raw = serde_json::to_string_pretty(&merged).map_err(|error| error.to_string())?;
    atomic_write_unlocked(SIGNOFFS_FILE, &raw)
        .map_err(|error| format!("Failed to save regulator sign-offs: {}", error))
}

fn load_passports() -> Result<BTreeMap<String, EvidencePassport>, String> {
    match std::fs::read_to_string(PASSPORTS_FILE) {
        Ok(raw) => serde_json::from_str(&raw)
            .map_err(|error| format!("Could not parse {}: {}", PASSPORTS_FILE, error)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(BTreeMap::new()),
        Err(error) => Err(format!("Could not read {}: {}", PASSPORTS_FILE, error)),
    }
}

fn save_passports(passports: &BTreeMap<String, EvidencePassport>) -> Result<(), String> {
    let _guard = crate::file_lock::acquire(PASSPORTS_FILE)?;
    let mut merged = load_passports().unwrap_or_default();
    merged.extend(
        passports
            .iter()
            .map(|(code, passport)| (code.clone(), passport.clone())),
    );
    let raw = serde_json::to_string_pretty(&merged).map_err(|error| error.to_string())?;
    atomic_write_unlocked(PASSPORTS_FILE, &raw)
        .map_err(|error| format!("Failed to save evidence passports: {}", error))
}

fn load_corrections() -> Result<Vec<CorrectionProposal>, String> {
    match std::fs::read_to_string(CORRECTIONS_FILE) {
        Ok(raw) => serde_json::from_str(&raw)
            .map_err(|error| format!("Could not parse {}: {}", CORRECTIONS_FILE, error)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(error) => Err(format!("Could not read {}: {}", CORRECTIONS_FILE, error)),
    }
}

fn save_corrections(proposals: &[CorrectionProposal]) -> Result<(), String> {
    let _guard = crate::file_lock::acquire(CORRECTIONS_FILE)?;
    let disk = load_corrections().unwrap_or_default();
    let merged = merge_by_id(proposals, disk, |proposal| &proposal.id);
    let raw = serde_json::to_string_pretty(&merged).map_err(|error| error.to_string())?;
    atomic_write_unlocked(CORRECTIONS_FILE, &raw)
        .map_err(|error| format!("Failed to save correction proposals: {}", error))
}

fn load_source_registry() -> Result<Value, String> {
    let raw = std::fs::read_to_string(SOURCE_REGISTRY_FILE)
        .map_err(|error| format!("Could not read {}: {}", SOURCE_REGISTRY_FILE, error))?;
    serde_json::from_str(&raw)
        .map_err(|error| format!("Could not parse {}: {}", SOURCE_REGISTRY_FILE, error))
}

fn signoff_status_for(record_id: Option<&str>, manifest_id: Option<&str>) -> String {
    let Some(record_id) = record_id else {
        return "not_applicable".to_string();
    };
    let signoffs = match load_regulator_signoffs() {
        Ok(signoffs) => signoffs,
        Err(_) => return "unavailable".to_string(),
    };
    let latest = signoffs.iter().rev().find(|signoff| {
        signoff.record_id == record_id && signoff.manifest_id.as_deref() == manifest_id
    });
    match latest.map(|signoff| signoff.decision.as_str()) {
        Some("approved" | "verified") => "verified".to_string(),
        Some("needs_changes" | "needs_correction") => "needs_changes".to_string(),
        Some("rejected") => "rejected".to_string(),
        Some(_) => "reviewed".to_string(),
        None => "not_reviewed".to_string(),
    }
}

async fn match_with_manifest(
    state: &AppState,
    input: &ScanInput,
) -> (MatchResponse, Option<String>, String) {
    let registry = state.registry.read().await;
    let manifest_id = registry.manifest_id();
    let manifest_status = registry.manifest_status().to_string();
    let mut response = match_against_registry(input, registry.records());
    response.manifest_id = manifest_id.clone();
    response.evidence_record_ids = response
        .matched_record
        .as_ref()
        .map(|record| vec![record.id.clone()])
        .unwrap_or_default();
    (response, manifest_id, manifest_status)
}

async fn audit_match_event(
    state: &AppState,
    event_type: &str,
    input: &ScanInput,
    response: &mut MatchResponse,
    manifest_id: Option<String>,
) {
    let output_hash = hash_json(response).unwrap_or_default();
    let input_hash = hash_json(input).unwrap_or_default();
    let event = AuditEvent {
        event_id: new_event_id(),
        event_type: event_type.to_string(),
        actor_type: "citizen".to_string(),
        input_hash,
        output_hash,
        dataset_manifest: manifest_id,
        record_ids: response.evidence_record_ids.clone(),
        rule_version: "match-rules@1.0.0".to_string(),
        model_version: None,
        human_review: "not_required".to_string(),
        created_at_unix: now_unix(),
        verdict: serde_json::to_value(&response.verdict)
            .ok()
            .and_then(|value| value.as_str().map(str::to_string)),
        passport_code: None,
    };
    let _guard = state.audit_lock.lock().await;
    if let Err(error) = append_event(AUDIT_EVENTS_FILE, &event) {
        warn!("Could not append audit event: {}", error);
    }
}

async fn append_best_effort_audit(state: &AppState, event: AuditEvent) {
    let _guard = state.audit_lock.lock().await;
    if let Err(error) = append_event(AUDIT_EVENTS_FILE, &event) {
        warn!("Could not append audit event: {}", error);
    }
}

fn audit_event_exists(event_id: &str) -> bool {
    let Ok(raw) = std::fs::read_to_string(AUDIT_EVENTS_FILE) else {
        return false;
    };
    raw.lines().any(|line| {
        serde_json::from_str::<Value>(line)
            .ok()
            .and_then(|value| {
                value
                    .get("event_id")
                    .and_then(Value::as_str)
                    .map(str::to_string)
            })
            .is_some_and(|existing| existing == event_id)
    })
}

fn ensure_audit_event(event: &AuditEvent) -> Result<(), String> {
    if audit_event_exists(&event.event_id) {
        return Ok(());
    }
    append_event(AUDIT_EVENTS_FILE, event)
}

/// Reconcile uncommitted journal transactions after a crash or partial write.
/// Sign-off and passport intents are completed idempotently; a correction
/// publication intent without a commit is rolled back to the old manifest
/// and the old proposal state.
fn recover_pending_transactions() -> Result<usize, String> {
    let entries = journal::read_verified_entries(AUDIT_JOURNAL_FILE)?;
    let finished: HashSet<String> = entries
        .iter()
        .filter(|entry| entry.phase == "commit" || entry.phase == "recovery")
        .map(|entry| entry.tx_id.clone())
        .collect();
    let mut recovered = 0usize;
    let mut seen: HashSet<String> = HashSet::new();
    for entry in &entries {
        if entry.phase != "intent"
            || finished.contains(&entry.tx_id)
            || !seen.insert(entry.tx_id.clone())
        {
            continue;
        }
        let payload = &entry.payload;
        match entry.kind.as_str() {
            "regulator_signoff" => {
                let signoff: RegulatorSignoff =
                    serde_json::from_value(payload.get("signoff").cloned().unwrap_or(Value::Null))
                        .map_err(|error| format!("journal signoff payload invalid: {}", error))?;
                let audit: AuditEvent = serde_json::from_value(
                    payload.get("audit_event").cloned().unwrap_or(Value::Null),
                )
                .map_err(|error| format!("journal signoff audit payload invalid: {}", error))?;
                let mut signoffs = load_regulator_signoffs()?;
                if !signoffs.iter().any(|existing| existing.id == signoff.id) {
                    signoffs.push(signoff);
                    save_regulator_signoffs(&signoffs)?;
                }
                ensure_audit_event(&audit)?;
            }
            "passport_created" => {
                let passport: EvidencePassport =
                    serde_json::from_value(payload.get("passport").cloned().unwrap_or(Value::Null))
                        .map_err(|error| format!("journal passport payload invalid: {}", error))?;
                let audit: AuditEvent = serde_json::from_value(
                    payload.get("audit_event").cloned().unwrap_or(Value::Null),
                )
                .map_err(|error| format!("journal passport audit payload invalid: {}", error))?;
                let mut passports = load_passports()?;
                if !passports.contains_key(&passport.code) {
                    passports.insert(passport.code.clone(), passport);
                    save_passports(&passports)?;
                }
                ensure_audit_event(&audit)?;
            }
            "publish_correction" => {
                let old_active_b64 = payload
                    .get("old_active_b64")
                    .and_then(Value::as_str)
                    .ok_or_else(|| {
                        "journal publish intent is missing old_active_b64".to_string()
                    })?;
                let old_active = STANDARD
                    .decode(old_active_b64)
                    .map_err(|error| format!("journal old manifest base64 invalid: {}", error))?;
                restore_active_manifest(Path::new("data/live/active_manifest.json"), &old_active)?;
                if let (Some(proposal_id), Some(old_proposal_value)) = (
                    payload.get("proposal_id").and_then(Value::as_str),
                    payload.get("old_proposal"),
                ) {
                    if let Ok(old_proposal) =
                        serde_json::from_value::<CorrectionProposal>(old_proposal_value.clone())
                    {
                        if let Ok(mut proposals) = load_corrections() {
                            if let Some(index) = proposals.iter().position(|p| p.id == proposal_id)
                            {
                                proposals[index] = old_proposal;
                                let _ = save_corrections(&proposals);
                            }
                        }
                    }
                }
                let record_id = payload
                    .get("record_id")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_string();
                let rollback_event = admin_audit_event(
                    "correction_publication_rolled_back",
                    &json!({
                        "tx_id": entry.tx_id,
                        "proposal_id": payload.get("proposal_id"),
                        "new_manifest_id": payload.get("new_manifest_id"),
                    }),
                    if record_id.is_empty() {
                        vec![]
                    } else {
                        vec![record_id]
                    },
                    None,
                );
                ensure_audit_event(&rollback_event)?;
            }
            _ => {}
        }
        journal::append_entry(
            AUDIT_JOURNAL_FILE,
            &entry.kind,
            "recovery",
            &entry.tx_id,
            json!({"action": "recovered"}),
        )?;
        recovered += 1;
    }
    Ok(recovered)
}

fn admin_audit_event(
    event_type: &str,
    input: &Value,
    record_ids: Vec<String>,
    manifest_id: Option<String>,
) -> AuditEvent {
    AuditEvent {
        event_id: new_event_id(),
        event_type: event_type.to_string(),
        actor_type: "operator".to_string(),
        input_hash: hash_json(input).unwrap_or_default(),
        output_hash: hash_json(&record_ids).unwrap_or_default(),
        dataset_manifest: manifest_id,
        record_ids,
        rule_version: "admin-state@1.0.0".to_string(),
        model_version: None,
        human_review: "completed".to_string(),
        created_at_unix: now_unix(),
        verdict: None,
        passport_code: None,
    }
}

async fn audit_exchange_event(
    state: &AppState,
    event_type: &str,
    input: &Value,
    output: &Value,
    manifest_id: Option<String>,
    record_ids: Vec<String>,
    rule_version: &str,
    model_version: Option<String>,
    verdict: Option<String>,
    human_review: &str,
) {
    let event = AuditEvent {
        event_id: new_event_id(),
        event_type: event_type.to_string(),
        actor_type: "citizen".to_string(),
        input_hash: hash_json(input).unwrap_or_default(),
        output_hash: hash_json(output).unwrap_or_default(),
        dataset_manifest: manifest_id,
        record_ids,
        rule_version: rule_version.to_string(),
        model_version,
        human_review: human_review.to_string(),
        created_at_unix: now_unix(),
        verdict,
        passport_code: None,
    };
    append_best_effort_audit(state, event).await;
}

fn collect_record_ids(value: &Value, found: &mut Vec<String>) {
    match value {
        Value::Object(map) => {
            if let Some(id) = map.get("record_id").and_then(Value::as_str) {
                if !found.iter().any(|existing| existing == id) {
                    found.push(id.to_string());
                }
            }
            if let Some(ids) = map.get("record_ids").and_then(Value::as_array) {
                for id in ids.iter().filter_map(Value::as_str) {
                    if !found.iter().any(|existing| existing == id) {
                        found.push(id.to_string());
                    }
                }
            }
            for child in map.values() {
                collect_record_ids(child, found);
            }
        }
        Value::Array(items) => {
            for item in items {
                collect_record_ids(item, found);
            }
        }
        _ => {}
    }
}

async fn health(State(state): State<AppState>) -> Json<Value> {
    maybe_reload_registry(&state).await;
    let registry = state.registry.read().await;
    Json(json!({
        "status": "ok",
        "service": "recallradar-asean",
        "records_loaded": registry.len(),
        "last_synced_unix": registry.last_synced_unix(),
        "data_mode": data_mode(),
    }))
}

struct ReadinessFacts<'a> {
    mode: &'a str,
    registry_file_present: bool,
    manifest_id: Option<&'a str>,
    manifest_status: &'a str,
    record_count: usize,
    sync_status_present: bool,
    sync_status_healthy: bool,
    admin_token_configured: bool,
}

fn evaluate_readiness(facts: ReadinessFacts<'_>) -> (StatusCode, Json<Value>) {
    let live_mode = facts.mode == "live";
    let manifest_verified = facts.manifest_id.is_some() && facts.manifest_status == "ok";
    let snapshot_present = facts.registry_file_present || manifest_verified;
    // A verified active manifest is itself a reviewed source snapshot. When no
    // scraper sync_status.json exists (manifest-only deployments), it satisfies
    // the source-state preflight. A present-but-unhealthy sync file still blocks.
    let source_state_ok =
        facts.sync_status_healthy || (!facts.sync_status_present && manifest_verified);
    let registry_non_empty = facts.record_count > 0;
    let live_checks_pass = live_mode
        && snapshot_present
        && source_state_ok
        && registry_non_empty
        && facts.admin_token_configured;
    let status = if !live_mode {
        "bounded_demo"
    } else if live_checks_pass {
        "ready_for_preflight"
    } else {
        "blocked"
    };
    let http_status = if live_mode && !live_checks_pass {
        StatusCode::SERVICE_UNAVAILABLE
    } else {
        StatusCode::OK
    };
    let payload = json!({
        "status": status,
        "scope": "deployment_preflight_only",
        "preflight_checks_pass": live_checks_pass,
        "manifest_id": facts.manifest_id,
        "manifest_status": facts.manifest_status,
        "checks": {
            "live_mode": live_mode,
            "registry_snapshot_present": snapshot_present,
            "snapshot_file_present": facts.registry_file_present,
            "verified_manifest": manifest_verified,
            "registry_non_empty": registry_non_empty,
            "sync_status_present": facts.sync_status_present,
            "sync_status_healthy": facts.sync_status_healthy,
            "source_state_ok": source_state_ok,
            "admin_token_configured": facts.admin_token_configured,
        },
        "note": "Passing these checks does not establish source completeness, safety, clinical efficacy, emergency response capability, or national/global readiness."
    });
    (http_status, Json(payload))
}

async fn readiness(State(state): State<AppState>) -> impl IntoResponse {
    maybe_reload_registry(&state).await;
    let mode = data_mode();
    let registry = state.registry.read().await;
    let registry_file_present = Path::new(registry_path()).is_file();
    let sync_status_present = Path::new(SYNC_STATUS_FILE).is_file();
    let sync_status_healthy = sync_status_is_healthy(&sync_status_json());
    let admin_token_configured =
        admin_token_is_usable(&std::env::var("ADMIN_TOKEN").unwrap_or_default(), &mode);
    let manifest_id = registry.manifest_id();
    let manifest_status = registry.manifest_status().to_string();
    evaluate_readiness(ReadinessFacts {
        mode: &mode,
        registry_file_present,
        manifest_id: manifest_id.as_deref(),
        manifest_status: &manifest_status,
        record_count: registry.len(),
        sync_status_present,
        sync_status_healthy,
        admin_token_configured,
    })
}

async fn meta(State(state): State<AppState>) -> Json<Value> {
    maybe_reload_registry(&state).await;
    {
        let cache = state.meta_cache.read().await;
        if let Some((at, value)) = cache.as_ref() {
            if at.elapsed() < Duration::from_secs(5) {
                return Json(value.clone());
            }
        }
    }
    let value = {
        let registry = state.registry.read().await;
        data_meta_json(&registry)
    };
    *state.meta_cache.write().await = Some((Instant::now(), value.clone()));
    Json(value)
}

/// Slice a filtered registry page. With neither `limit` nor `offset`
/// present the full filtered list is returned (back-compatible for
/// existing clients); otherwise limit defaults to 50 and is clamped
/// to 1..=200 so browsers never download the whole registry at once.
#[cfg_attr(not(test), allow(dead_code))]
fn paginate_records(
    records: Vec<RecallRecord>,
    limit: Option<usize>,
    offset: Option<usize>,
) -> Vec<RecallRecord> {
    // Always bound the response; an unfiltered /api/recalls must not stream a
    // 20k+ record registry to a browser or script by default.
    let limit = limit.unwrap_or(50).clamp(1, 200);
    let offset = offset.unwrap_or(0);
    records.into_iter().skip(offset).take(limit).collect()
}

async fn list_recalls(
    State(state): State<AppState>,
    Query(params): Query<RecallFilterQuery>,
) -> Json<Vec<RecallRecord>> {
    maybe_reload_registry(&state).await;
    let registry = state.registry.read().await;
    let limit = params.limit.unwrap_or(50).clamp(1, 200);
    let offset = params.offset.unwrap_or(0);
    Json(registry.filter_page(
        params.agency.as_deref(),
        params.category.as_deref(),
        params.q.as_deref(),
        offset,
        limit,
    ))
}

async fn run_match(
    State(state): State<AppState>,
    Json(input): Json<ScanInput>,
) -> Result<Json<MatchResponse>, (StatusCode, String)> {
    let has_identifier = [
        input.product_name.as_deref(),
        input.registration_no.as_deref(),
        input.batch_no.as_deref(),
    ]
    .into_iter()
    .flatten()
    .any(|value| !value.trim().is_empty());
    if !has_identifier {
        return Err((
            StatusCode::BAD_REQUEST,
            "Provide a product name, registration number or batch number.".to_string(),
        ));
    }
    let (mut response, manifest_id, _) = match_with_manifest(&state, &input).await;
    audit_match_event(
        &state,
        "recall_match_completed",
        &input,
        &mut response,
        manifest_id,
    )
    .await;
    Ok(Json(response))
}

async fn create_passport(
    State(state): State<AppState>,
    Json(input): Json<ScanInput>,
) -> Result<Json<EvidencePassport>, (StatusCode, Json<Value>)> {
    let (mut response, manifest_id, manifest_status) = match_with_manifest(&state, &input).await;
    let input_hash = hash_json(&input).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    audit_match_event(
        &state,
        "passport_match_completed",
        &input,
        &mut response,
        manifest_id,
    )
    .await;
    let signoff_status = signoff_status_for(
        response
            .matched_record
            .as_ref()
            .map(|record| record.id.as_str()),
        response.manifest_id.as_deref(),
    );
    let passport = passport::build_passport(
        input_hash,
        &response,
        Some(manifest_status),
        signoff_status,
        now_unix(),
    )
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;

    let event = AuditEvent {
        event_id: new_event_id(),
        event_type: "evidence_passport_created".to_string(),
        actor_type: "citizen".to_string(),
        input_hash: passport.input_hash.clone(),
        output_hash: hash_json(&passport).unwrap_or_default(),
        dataset_manifest: passport.manifest_id.clone(),
        record_ids: passport.evidence_record_ids.clone(),
        rule_version: passport.rule_version.clone(),
        model_version: passport.model_version.clone(),
        human_review: "not_required".to_string(),
        created_at_unix: now_unix(),
        verdict: Some(passport.verdict.clone()),
        passport_code: Some(passport.code.clone()),
    };
    let _guard = state.passport_lock.lock().await;
    let mut passports = load_passports().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    if let Some(existing) = passports.get(&passport.code) {
        return Ok(Json(existing.clone()));
    }
    let tx_id = new_unique_id("tx");
    journal::append_entry(
        AUDIT_JOURNAL_FILE,
        "passport_created",
        "intent",
        &tx_id,
        json!({"passport": passport, "audit_event": event}),
    )
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    passports.insert(passport.code.clone(), passport.clone());
    save_passports(&passports).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let _audit_guard = state.audit_lock.lock().await;
    if let Err(error) = ensure_audit_event(&event) {
        warn!(
            "Could not append passport audit event (journal will recover it): {}",
            error
        );
    }
    let _ = journal::append_entry(
        AUDIT_JOURNAL_FILE,
        "passport_created",
        "commit",
        &tx_id,
        json!({"passport_code": passport.code, "audit_event_id": event.event_id}),
    );
    Ok(Json(passport))
}

async fn get_passport(
    AxumPath(code): AxumPath<String>,
) -> Result<Json<EvidencePassport>, (StatusCode, Json<Value>)> {
    let passports = load_passports().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    passports.get(&code).cloned().map(Json).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Evidence passport not found." })),
        )
    })
}

async fn passport_page() -> Result<Html<String>, (StatusCode, Json<Value>)> {
    tokio::fs::read_to_string(PASSPORT_PAGE)
        .await
        .map(Html)
        .map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": format!("Could not load passport page: {}", error) })),
            )
        })
}

async fn source_health(
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let source_registry = load_source_registry().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let registry = state.registry.read().await;
    let sync = sync_status_json();
    let demo = data_mode() == "demo" && registry.manifest_id().is_none();
    let health = sources::build_source_health(&registry, &source_registry, &sync, now_unix(), demo);
    Ok(Json(json!({
        "generated_at_unix": now_unix(),
        "manifest_id": registry.manifest_id(),
        "manifest_status": registry.manifest_status(),
        "data_mode": data_mode(),
        "mode": if demo { "demo" } else { "manifest_or_live" },
        "sources": health,
    })))
}

fn apk_attachment_response(bytes: Vec<u8>) -> Response {
    (
        StatusCode::OK,
        [
            (
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/vnd.android.package-archive"),
            ),
            (
                header::CONTENT_DISPOSITION,
                HeaderValue::from_static("attachment; filename=\"recallradar-latest.apk\""),
            ),
            (
                header::CACHE_CONTROL,
                HeaderValue::from_static("public, max-age=300"),
            ),
        ],
        bytes,
    )
        .into_response()
}

fn apk_redirect_response(url: &str) -> Response {
    match HeaderValue::from_str(url) {
        Ok(location) => (
            StatusCode::FOUND,
            [
                (header::LOCATION, location),
                (
                    header::CACHE_CONTROL,
                    HeaderValue::from_static("no-store"),
                ),
            ],
        )
            .into_response(),
        Err(_) => (
            StatusCode::SERVICE_UNAVAILABLE,
            "The Android download is unavailable right now.",
        )
            .into_response(),
    }
}

struct AndroidDownloadStats {
    downloads: u64,
    size_bytes: u64,
    apk_sha256: Option<String>,
    sha256_version_code: u64,
    loaded: bool,
}

struct AndroidApkRecord {
    size_bytes: u64,
    sha256: String,
}

static ANDROID_DOWNLOAD_STATS: OnceLock<tokio::sync::Mutex<AndroidDownloadStats>> = OnceLock::new();

fn sha256_hex_bytes(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{:02x}", byte))
        .collect()
}

async fn android_download_stats(
    record: Option<AndroidApkRecord>,
    increment: bool,
) -> (u64, u64, Option<String>) {
    let cell = ANDROID_DOWNLOAD_STATS.get_or_init(|| {
        tokio::sync::Mutex::new(AndroidDownloadStats {
            downloads: 0,
            size_bytes: ANDROID_APK_FALLBACK_BYTES,
            apk_sha256: None,
            sha256_version_code: 0,
            loaded: false,
        })
    });
    let mut stats = cell.lock().await;
    if !stats.loaded {
        if let Ok(text) = tokio::fs::read_to_string(ANDROID_STATS_FILE).await {
            if let Ok(value) = serde_json::from_str::<Value>(&text) {
                if let Some(downloads) = value.get("downloads").and_then(|v| v.as_u64()) {
                    stats.downloads = downloads;
                }
                if let Some(size) = value.get("size_bytes").and_then(|v| v.as_u64()) {
                    if size > 0 {
                        stats.size_bytes = size;
                    }
                }
                if let Some(sha) = value.get("apk_sha256").and_then(|v| v.as_str()) {
                    if !sha.is_empty() {
                        stats.apk_sha256 = Some(sha.to_string());
                    }
                }
                if let Some(code) = value.get("apk_sha256_version_code").and_then(|v| v.as_u64())
                {
                    stats.sha256_version_code = code;
                }
            }
        }
        stats.loaded = true;
    }
    let recorded = record.is_some();
    if let Some(record) = record {
        if record.size_bytes > 0 {
            stats.size_bytes = record.size_bytes;
        }
        if !record.sha256.is_empty() {
            stats.apk_sha256 = Some(record.sha256);
            stats.sha256_version_code = ANDROID_APP_VERSION_CODE;
        }
    }
    if increment {
        stats.downloads = stats.downloads.saturating_add(1);
    }
    if increment || recorded {
        if let Some(parent) = Path::new(ANDROID_STATS_FILE).parent() {
            let _ = tokio::fs::create_dir_all(parent).await;
        }
        let body = json!({
            "downloads": stats.downloads,
            "size_bytes": stats.size_bytes,
            "apk_sha256": stats.apk_sha256,
            "apk_sha256_version_code": stats.sha256_version_code,
        })
        .to_string();
        if let Err(error) = tokio::fs::write(ANDROID_STATS_FILE, body).await {
            warn!("Could not persist Android download stats: {}", error);
        }
    }
    let sha256 = if stats.sha256_version_code == ANDROID_APP_VERSION_CODE {
        stats.apk_sha256.clone()
    } else {
        None
    };
    (stats.downloads, stats.size_bytes, sha256)
}

async fn android_page() -> Result<Html<String>, (StatusCode, Json<Value>)> {
    tokio::fs::read_to_string(ANDROID_PAGE)
        .await
        .map(Html)
        .map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": format!("Could not load Android page: {}", error) })),
            )
        })
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct AndroidRatingStore {
    #[serde(default)]
    counts: BTreeMap<String, u64>,
}

impl AndroidRatingStore {
    fn count(&self, stars: u8) -> u64 {
        self.counts
            .get(&stars.to_string())
            .copied()
            .unwrap_or(0)
    }

    fn total_count(&self) -> u64 {
        (1..=5).map(|stars| self.count(stars)).sum()
    }

    fn total_score(&self) -> u64 {
        (1u64..=5).map(|stars| stars * self.count(stars as u8)).sum()
    }

    fn record(&mut self, stars: u8) {
        *self.counts.entry(stars.to_string()).or_insert(0) += 1;
    }
}

fn load_android_ratings() -> AndroidRatingStore {
    std::fs::read_to_string(ANDROID_RATINGS_FILE)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn record_android_rating_file(stars: u8) -> Result<AndroidRatingStore, String> {
    let _guard = crate::file_lock::acquire(ANDROID_RATINGS_FILE)?;
    let mut store = load_android_ratings();
    store.record(stars);
    let raw = serde_json::to_string_pretty(&store).map_err(|error| error.to_string())?;
    atomic_write_unlocked(ANDROID_RATINGS_FILE, &raw)
        .map_err(|error| format!("Failed to save Android ratings: {}", error))?;
    Ok(store)
}

fn android_rating_average(count: u64, total_score: u64) -> Option<f64> {
    if count == 0 {
        None
    } else {
        Some((total_score as f64 / count as f64 * 100.0).round() / 100.0)
    }
}

async fn android_ratings_summary(state: &AppState) -> Result<(u64, Option<f64>), String> {
    if let Some(database) = &state.report_db {
        let (count, total_score) = database
            .android_ratings_summary()
            .await
            .map_err(|error| format!("Could not load ratings: {error}"))?;
        Ok((count, android_rating_average(count, total_score)))
    } else {
        let store = load_android_ratings();
        let count = store.total_count();
        Ok((count, android_rating_average(count, store.total_score())))
    }
}

async fn android_stats(State(state): State<AppState>) -> Json<Value> {
    let (downloads, size_bytes, _) = android_download_stats(None, false).await;
    let (rating_count, rating_average) = match android_ratings_summary(&state).await {
        Ok(summary) => summary,
        Err(error) => {
            warn!("Could not load Android ratings: {}", error);
            (0, None)
        }
    };
    Json(json!({
        "status": "ok",
        "downloads": downloads,
        "size_bytes": size_bytes,
        "version": ANDROID_APP_VERSION,
        "version_code": ANDROID_APP_VERSION_CODE,
        "min_android": "8.0 (API 26)",
        "rating_count": rating_count,
        "rating_average": rating_average,
    }))
}

async fn submit_android_rating(
    State(state): State<AppState>,
    Json(req): Json<AndroidRatingRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let stars = match req.stars {
        Some(value) if (1..=5).contains(&value) => value,
        _ => {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "Choose a star rating from 1 to 5." })),
            ));
        }
    };
    let (rating_count, rating_average) = if let Some(database) = &state.report_db {
        database
            .add_android_rating(stars, now_unix() as i64)
            .await
            .map_err(|error| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "error": format!("Could not save rating: {error}") })),
                )
            })?;
        let (count, total_score) = database.android_ratings_summary().await.map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": format!("Could not load ratings: {error}") })),
            )
        })?;
        (count, android_rating_average(count, total_score))
    } else {
        let store = record_android_rating_file(stars as u8).map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": error })),
            )
        })?;
        let count = store.total_count();
        (count, android_rating_average(count, store.total_score()))
    };
    Ok(Json(json!({
        "ok": true,
        "stars": stars,
        "rating_count": rating_count,
        "rating_average": rating_average,
    })))
}

/// Latest Android build metadata that the installed app polls to offer in-app updates.
/// `apk_sha256` is only present after this server has served the current version's
/// APK at least once; the app still verifies the APK's signing certificate and
/// versionCode before handing it to the system installer.
async fn android_update() -> Json<Value> {
    let (_, size_bytes, _) = android_download_stats(None, false).await;
    Json(json!({
        "status": "ok",
        "version": ANDROID_APP_VERSION,
        "version_code": ANDROID_APP_VERSION_CODE,
        "apk_url": ANDROID_UPDATE_APK_PATH,
        "min_android": "8.0 (API 26)",
        "size_bytes": size_bytes,
    }))
}

/// Stable Android APK download URL hosted under recallradar.site.
///
/// Serves a self-hosted file when `frontend/downloads/recallradar-latest.apk`
/// exists; otherwise proxies the latest signed GitHub release asset so the
/// download stays on our domain, falling back to a redirect if GitHub is
/// unreachable.
async fn download_android_apk() -> Response {
    if let Ok(bytes) = tokio::fs::read(ANDROID_APK_LOCAL_PATH).await {
        if !bytes.is_empty() {
            let record = AndroidApkRecord {
                size_bytes: bytes.len() as u64,
                sha256: sha256_hex_bytes(&bytes),
            };
            android_download_stats(Some(record), true).await;
            return apk_attachment_response(bytes);
        }
    }
    let upstream = env_or("ANDROID_APK_URL", ANDROID_APK_LATEST_URL);
    if let Ok(client) = reqwest::Client::builder()
        .timeout(Duration::from_secs(45))
        .build()
    {
        if let Ok(resp) = client.get(&upstream).send().await {
            if resp.status().is_success() {
                if let Ok(bytes) = resp.bytes().await {
                    if !bytes.is_empty() {
                        let record = AndroidApkRecord {
                            size_bytes: bytes.len() as u64,
                            sha256: sha256_hex_bytes(&bytes),
                        };
                        android_download_stats(Some(record), true).await;
                        return apk_attachment_response(bytes.to_vec());
                    }
                }
            }
        }
    }
    apk_redirect_response(&upstream)
}

async fn source_health_page() -> Result<Html<String>, (StatusCode, Json<Value>)> {
    tokio::fs::read_to_string(SOURCE_HEALTH_PAGE)
        .await
        .map(Html)
        .map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": format!("Could not load source health page: {}", error) })),
            )
        })
}


async fn parse_label_text(
    State(state): State<AppState>,
    Json(req): Json<ParseTextRequest>,
) -> Json<MatchResponse> {
    let extracted =
        groq::extract_fields_from_text(&state.http_client, &req.raw_text, req.lang).await;
    let (mut response, manifest_id, _) = match_with_manifest(&state, &extracted).await;
    audit_match_event(
        &state,
        "label_text_match_completed",
        &extracted,
        &mut response,
        manifest_id,
    )
    .await;
    Json(response)
}

async fn extract_label_fields(
    state: &AppState,
    req: ScanJsonRequest,
) -> Result<ScanInput, Response> {
    let (bytes, mime) = decode_image_input(&req.image_base64, req.mime_type.as_deref())
        .map_err(ImageInputError::into_api_error)?;

    groq::extract_label_from_image(&state.http_client, &bytes, mime, req.lang)
        .await
        .map_err(|failure| ocr_failure_response(&failure, false))
}

async fn scan_label_fields(
    State(state): State<AppState>,
    Json(req): Json<ScanJsonRequest>,
) -> Result<Json<ScanInput>, Response> {
    extract_label_fields(&state, req).await.map(Json)
}

async fn scan_label_json(
    State(state): State<AppState>,
    Json(req): Json<ScanJsonRequest>,
) -> Result<Json<MatchResponse>, Response> {
    let extracted = extract_label_fields(&state, req).await?;
    let (mut response, manifest_id, _) = match_with_manifest(&state, &extracted).await;
    audit_match_event(
        &state,
        "label_scan_match_completed",
        &extracted,
        &mut response,
        manifest_id,
    )
    .await;
    Ok(Json(response))
}

async fn scan_label_image(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> Result<Json<MatchResponse>, Response> {
    let mut image_bytes: Option<Vec<u8>> = None;
    let mut declared_mime: Option<String> = None;
    let mut lang: Option<String> = None;

    while let Ok(Some(field)) = multipart.next_field().await {
        let name = field.name().unwrap_or_default().to_string();
        if name == "lang" {
            if let Ok(text) = field.text().await {
                lang = Some(text);
            }
        } else if name == "image" {
            if let Some(ct) = field.content_type() {
                declared_mime = Some(ct.to_string());
            }
            match field.bytes().await {
                Ok(bytes) => image_bytes = Some(bytes.to_vec()),
                Err(_) => {
                    return Err((
                        StatusCode::BAD_REQUEST,
                        Json(json!({
                            "error": "Could not read the uploaded photo. Choose the photo again.",
                            "code": "invalid_image"
                        })),
                    )
                        .into_response());
                }
            }
        }
    }

    let bytes = image_bytes.ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({
                "error": "Missing 'image' file field in multipart upload.",
                "code": "missing_image"
            })),
        )
            .into_response()
    })?;
    let mime = validate_image_bytes(&bytes, declared_mime.as_deref())
        .map_err(ImageInputError::into_api_error)?;

    let extracted = groq::extract_label_from_image(&state.http_client, &bytes, mime, lang)
        .await
        .map_err(|failure| ocr_failure_response(&failure, false))?;

    let (mut response, manifest_id, _) = match_with_manifest(&state, &extracted).await;
    audit_match_event(
        &state,
        "multipart_scan_match_completed",
        &extracted,
        &mut response,
        manifest_id,
    )
    .await;
    Ok(Json(response))
}

async fn explain(
    State(state): State<AppState>,
    Json(req): Json<ExplainRequest>,
) -> Json<ExplainResponse> {
    let (manifest_id, record_ids) = {
        let registry = state.registry.read().await;
        let record_ids = req
            .matched_record
            .as_ref()
            .filter(|record| registry.has_record(&record.id))
            .map(|record| vec![record.id.clone()])
            .unwrap_or_default();
        (registry.manifest_id(), record_ids)
    };
    let request_input = json!({
        "verdict": serde_json::to_value(&req.verdict).ok(),
        "lang": req.lang.clone(),
        "matched_record_id": req.matched_record.as_ref().map(|record| record.id.clone()),
        "extracted_input": req.extracted_input.clone(),
    });
    let response = groq::explain_verdict(&state.http_client, &req).await;
    let output = serde_json::to_value(&response).unwrap_or(Value::Null);
    let model_version = response.source.strip_prefix("groq:").map(str::to_string);
    let verdict = serde_json::to_value(&req.verdict)
        .ok()
        .and_then(|value| value.as_str().map(str::to_string));
    audit_exchange_event(
        &state,
        "verdict_explained",
        &request_input,
        &output,
        manifest_id,
        record_ids,
        "explanation@1.0.0",
        model_version,
        verdict,
        "not_required",
    )
    .await;
    Json(response)
}

async fn a2ui_chat(
    State(state): State<AppState>,
    Json(req): Json<A2uiChatRequest>,
) -> Json<A2uiChatResponse> {
    let registry = state.registry.read().await.clone();
    let manifest_id = registry.manifest_id();
    let response = a2ui::handle_chat(&req, &registry, &state.http_client).await;
    let output = serde_json::to_value(&response).unwrap_or(Value::Null);
    let input = serde_json::to_value(&req).unwrap_or(Value::Null);
    let mut record_ids = Vec::new();
    collect_record_ids(&output, &mut record_ids);
    record_ids.retain(|id| registry.has_record(id));
    audit_exchange_event(
        &state,
        "a2ui_chat_completed",
        &input,
        &output,
        manifest_id,
        record_ids,
        "a2ui-chat@1.0.0",
        None,
        None,
        "not_required",
    )
    .await;
    Json(response)
}

#[derive(Debug, Clone, Default, PartialEq)]
struct ClaimCandidates {
    registration_numbers: Vec<String>,
    batch_numbers: Vec<String>,
    product_snippets: Vec<String>,
}

struct ClaimExtractors {
    registration_token: Regex,
    registration_label: Regex,
    batch_label: Regex,
    quoted: Regex,
    product_label: Regex,
    called_name: Regex,
    capitalized: Regex,
    url: Regex,
}

fn claim_extractors() -> &'static ClaimExtractors {
    static EXTRACTORS: OnceLock<ClaimExtractors> = OnceLock::new();
    EXTRACTORS.get_or_init(|| ClaimExtractors {
        registration_token: Regex::new(
            r"(?i)\b(?:NOT|NOTIF(?:ICATION)?|SIN|DRP|HRP|FR|MAL|TMR|KKM)[\s:.#-]*[A-Z0-9][A-Z0-9/-]{2,28}\b",
        )
        .expect("valid registration token regex"),
        registration_label: Regex::new(
            r"(?i)(?:registration|reg(?:istration)?|notif(?:ication)?|approval)\s*(?:no\.?|number|id|#)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]{3,28})",
        )
        .expect("valid registration label regex"),
        batch_label: Regex::new(
            r"(?i)\b(?:batch|lot)\s*(?:no\.?|number|code|#)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]{2,24})",
        )
        .expect("valid batch regex"),
        quoted: Regex::new(r#"(?s)["“”'‘’]([^"“”'‘’\n]{3,140})["“”'‘’]"#)
            .expect("valid quoted regex"),
        product_label: Regex::new(
            r"(?i)(?:product|brand|item)(?:\s+(?:called|named))?\s*[:\-]?\s*([^\n.!?;]{3,140})",
        )
        .expect("valid product label regex"),
        called_name: Regex::new(
            r#"(?i)(?:called|named|known as)\s+["“”']?([A-Za-z0-9][^\n.!?;"“”']{2,120})"#,
        )
        .expect("valid called-name regex"),
        capitalized: Regex::new(
            r"\b[A-Z][A-Za-z0-9&'’+.-]*(?:\s+[A-Z][A-Za-z0-9&'’+.-]*){1,7}\b",
        )
        .expect("valid capitalized regex"),
        url: Regex::new(r"(?i)\b(?:https?://|www\.)\S+").expect("valid url regex"),
    })
}

fn normalize_claim_space(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn trim_claim_text(value: &str) -> String {
    value
        .trim_matches(|ch: char| ch.is_whitespace() || "\"'“”‘’.,;:!?()[]{}<>-–—•|/\\".contains(ch))
        .to_string()
}

fn strip_alert_prefix(value: &str) -> String {
    let mut current = value.trim().to_string();
    loop {
        let lower = current.to_lowercase();
        let mut changed = false;
        for prefix in [
            "urgent",
            "warning",
            "breaking",
            "important",
            "alert",
            "attention",
            "please note",
            "please share",
            "please forward",
            "share this",
            "forward this",
        ] {
            if lower.starts_with(prefix) {
                let rest = &current[prefix.len()..];
                current = rest
                    .trim_start_matches(|ch: char| ch.is_whitespace() || ":!-—•|".contains(ch))
                    .to_string();
                changed = true;
                break;
            }
        }
        if !changed {
            break;
        }
    }
    current
}

fn trim_product_predicate(value: &str) -> String {
    let lower = value.to_lowercase();
    for marker in [
        " contains ",
        " has ",
        " is ",
        " was ",
        " were ",
        " recalled",
        " due to ",
        " because ",
        " linked to ",
        " linked ",
        " may ",
        " can ",
        " caused ",
        " found ",
    ] {
        if let Some(position) = lower.find(marker) {
            let prefix = value[..position].trim();
            if prefix.split_whitespace().count() >= 2 {
                return prefix.to_string();
            }
        }
    }
    value.to_string()
}

fn has_product_keyword(value: &str) -> bool {
    let lower = value.to_lowercase();
    [
        "cream",
        "lotion",
        "serum",
        "toner",
        "capsule",
        "tablet",
        "syrup",
        "injection",
        "drops",
        "milk",
        "formula",
        "coffee",
        "supplement",
        "soap",
        "shampoo",
        "cosmetic",
        "medicine",
        "food",
        "product",
        "brand",
        "sachet",
        "powder",
        "ခရင်မ်",
        "ဆေး",
        "အလှကုန်",
        "နို့",
        "အစားအသောက်",
        "ထုတ်ကုန်",
        "ครีม",
        "ยา",
        "เครื่องสำอาง",
        "นม",
        "อาหาร",
        "ผลิตภัณฑ์",
        "krim",
        "ubat",
        "kosmetik",
        "susu",
        "makanan",
        "produk",
    ]
    .iter()
    .any(|keyword| lower.contains(keyword))
}

fn is_generic_claim_phrase(value: &str) -> bool {
    let lower = value.to_lowercase();
    matches!(
        lower.as_str(),
        "urgent"
            | "warning"
            | "breaking news"
            | "important"
            | "alert"
            | "please share"
            | "share this"
            | "forward this"
            | "read more"
            | "click here"
            | "official recall"
            | "public health warning"
            | "stop using the product"
            | "forwarded message"
            | "important notice"
    )
}

fn candidate_has_digit_and_letter(value: &str) -> bool {
    value.chars().any(|ch| ch.is_ascii_digit()) && value.chars().any(|ch| ch.is_ascii_alphabetic())
}

fn push_unique(values: &mut Vec<String>, value: &str) {
    let cleaned = trim_claim_text(&normalize_claim_space(value));
    if cleaned.chars().count() < 3 || cleaned.chars().count() > 140 {
        return;
    }
    let lower = cleaned.to_lowercase();
    if is_generic_claim_phrase(&lower) {
        return;
    }
    if values
        .iter()
        .any(|existing| existing.to_lowercase() == lower)
    {
        return;
    }
    values.push(cleaned);
}

fn add_product_candidate(values: &mut Vec<String>, raw: &str) {
    let without_urls = claim_extractors().url.replace_all(raw, " ");
    let mut candidate = strip_alert_prefix(without_urls.trim());
    candidate = trim_product_predicate(&candidate);
    candidate = normalize_claim_space(&candidate);
    candidate = trim_claim_text(&candidate);
    if candidate.chars().count() < 3 {
        return;
    }
    let words = candidate.split_whitespace().count();
    if words > 18 {
        return;
    }
    if candidate.to_lowercase().contains("http") || candidate.contains('@') {
        return;
    }
    if is_generic_claim_phrase(&candidate) {
        return;
    }
    push_unique(values, &candidate);
}

fn extract_claim_candidates(text: &str) -> ClaimCandidates {
    let extractors = claim_extractors();
    let mut registration_numbers = Vec::new();
    let mut batch_numbers = Vec::new();
    let mut product_snippets = Vec::new();

    for capture in extractors.registration_token.captures_iter(text) {
        let value = capture.get(0).map(|matched| matched.as_str()).unwrap_or("");
        let cleaned = normalize_claim_space(value);
        let cleaned = trim_claim_text(&cleaned);
        if candidate_has_digit_and_letter(&cleaned) {
            push_unique(&mut registration_numbers, &cleaned);
        }
    }
    for capture in extractors.registration_label.captures_iter(text) {
        let value = capture.get(1).map(|matched| matched.as_str()).unwrap_or("");
        let cleaned = trim_claim_text(value);
        if candidate_has_digit_and_letter(&cleaned) {
            push_unique(&mut registration_numbers, &cleaned);
        }
    }
    for capture in extractors.batch_label.captures_iter(text) {
        let value = capture.get(1).map(|matched| matched.as_str()).unwrap_or("");
        let cleaned = trim_claim_text(value);
        // Batch/lot codes can be purely numeric as well as alphanumeric.
        if cleaned.chars().count() >= 3 && cleaned.chars().any(|ch| ch.is_ascii_digit()) {
            push_unique(&mut batch_numbers, &cleaned);
        }
    }

    for capture in extractors.quoted.captures_iter(text) {
        if let Some(value) = capture.get(1) {
            add_product_candidate(&mut product_snippets, value.as_str());
        }
    }
    for capture in extractors.product_label.captures_iter(text) {
        if let Some(value) = capture.get(1) {
            add_product_candidate(&mut product_snippets, value.as_str());
        }
    }
    for capture in extractors.called_name.captures_iter(text) {
        if let Some(value) = capture.get(1) {
            add_product_candidate(&mut product_snippets, value.as_str());
        }
    }

    let without_urls = extractors.url.replace_all(text, " ");
    for sentence in without_urls.split(|ch: char| {
        ch == '\n' || ch == '\r' || ch == '.' || ch == '!' || ch == '?' || ch == '•'
    }) {
        let sentence = strip_alert_prefix(sentence.trim());
        if sentence.chars().count() < 3 {
            continue;
        }
        if has_product_keyword(&sentence) {
            add_product_candidate(&mut product_snippets, &sentence);
        }
    }

    for capture in extractors.capitalized.captures_iter(&without_urls) {
        let value = capture.get(0).map(|matched| matched.as_str()).unwrap_or("");
        if has_product_keyword(value) || value.split_whitespace().count() <= 5 {
            add_product_candidate(&mut product_snippets, value);
        }
    }

    if product_snippets.is_empty() {
        for sentence in without_urls.lines() {
            let sentence = strip_alert_prefix(sentence.trim());
            if sentence.chars().count() >= 3
                && sentence.chars().count() <= 120
                && !is_generic_claim_phrase(&sentence)
            {
                add_product_candidate(&mut product_snippets, &sentence);
                break;
            }
        }
    }

    product_snippets.truncate(14);
    registration_numbers.truncate(8);
    batch_numbers.truncate(8);

    ClaimCandidates {
        registration_numbers,
        batch_numbers,
        product_snippets,
    }
}

fn deterministic_claim_match(
    records: &[RecallRecord],
    text: &str,
    lang: &str,
) -> (MatchResponse, ClaimCandidates) {
    let candidates = extract_claim_candidates(text);
    let registration = candidates.registration_numbers.first().cloned();
    let batch = candidates.batch_numbers.first().cloned();
    let mut attempts: Vec<ScanInput> = Vec::new();

    for snippet in candidates.product_snippets.iter().take(12) {
        attempts.push(ScanInput {
            product_name: Some(snippet.clone()),
            registration_no: registration.clone(),
            batch_no: batch.clone(),
            lang: Some(lang.to_string()),
        });
        attempts.push(ScanInput {
            product_name: Some(snippet.clone()),
            registration_no: None,
            batch_no: None,
            lang: Some(lang.to_string()),
        });
    }
    if let Some(registration) = registration.clone() {
        attempts.push(ScanInput {
            product_name: None,
            registration_no: Some(registration),
            batch_no: batch.clone(),
            lang: Some(lang.to_string()),
        });
    }
    if let Some(batch) = batch.clone() {
        attempts.push(ScanInput {
            product_name: None,
            registration_no: None,
            batch_no: Some(batch),
            lang: Some(lang.to_string()),
        });
    }

    if attempts.is_empty() {
        let short: String = text.chars().take(160).collect();
        attempts.push(ScanInput {
            product_name: Some(short),
            registration_no: None,
            batch_no: None,
            lang: Some(lang.to_string()),
        });
    }

    // A conservative claim fallback must not turn weak fuzzy name similarity
    // into a PARTIAL match with an unrelated official record.
    const CLAIM_MATCH_MIN_SCORE: f64 = 0.75;
    let mut best: Option<MatchResponse> = None;
    for input in attempts {
        let result = match_against_registry(&input, records);
        let valid_match =
            result.matched_record.is_some() && result.final_score >= CLAIM_MATCH_MIN_SCORE;
        if result.matched_record.is_some() && !valid_match {
            continue;
        }
        let better = best
            .as_ref()
            .map(|current| {
                (result.matched_record.is_some(), result.final_score)
                    > (current.matched_record.is_some(), current.final_score)
            })
            .unwrap_or(true);
        if better {
            best = Some(result);
        }
    }

    (
        best.unwrap_or_else(|| {
            match_against_registry(
                &ScanInput {
                    product_name: None,
                    registration_no: None,
                    batch_no: None,
                    lang: Some(lang.to_string()),
                },
                records,
            )
        }),
        candidates,
    )
}

fn claim_error(status: StatusCode, code: &str, message: &str) -> Response {
    (status, Json(json!({"error": message, "code": code}))).into_response()
}

fn normalized_batch_id(value: &str) -> String {
    value
        .chars()
        .filter(|ch| ch.is_alphanumeric())
        .map(|ch| ch.to_ascii_uppercase())
        .collect()
}

fn claim_has_safe_negation(text: &str) -> bool {
    let lower = text.to_lowercase();
    let english_negated = [
        "not safe",
        "unsafe",
        "do not assume",
        "don't assume",
        "never assume",
        "cannot assume",
        "can't assume",
        "not proven",
        "does not prove",
        "doesn't prove",
        "not guarantee",
        "does not guarantee",
        "whether it is safe",
        "if it is safe",
        "if the product is safe",
        "is it safe",
    ]
    .iter()
    .any(|phrase| lower.contains(phrase));
    let english_affirmed = !english_negated
        && [
            " is safe",
            "safe to use",
            "removed from the recall",
            "removed from recall",
            "no longer recalled",
            "not recalled",
            "taken off the recall",
            "cleared from the recall",
            "good news",
        ]
        .iter()
        .any(|phrase| lower.contains(phrase));

    let malay_negated = [
        "tidak selamat",
        "bukan selamat",
        "jangan anggap",
        "tidak dapat menjamin",
        "tidak pasti",
        "tidak membuktikan",
    ]
    .iter()
    .any(|phrase| lower.contains(phrase));
    let malay_affirmed = !malay_negated
        && [
            "selamat digunakan",
            "tidak lagi ditarik balik",
            "dikeluarkan dari senarai",
            "bukan lagi recall",
            "sudah selamat",
        ]
        .iter()
        .any(|phrase| lower.contains(phrase));

    let zh_negated = [
        "不安全",
        "是否安全",
        "不能证明",
        "不保证",
        "无法确定",
        "不确定",
        "不代表安全",
    ]
    .iter()
    .any(|phrase| text.contains(phrase));
    let zh_affirmed = !zh_negated
        && [
            "是安全的",
            "安全使用",
            "可以安全",
            "已移除",
            "不在召回",
            "没有被召回",
            "已撤销召回",
            "已移出",
        ]
        .iter()
        .any(|phrase| text.contains(phrase));

    let fil_negated = [
        "hindi ligtas",
        "huwag ipagpalagay",
        "hindi nagpapatunay",
        "hindi tiyak",
    ]
    .iter()
    .any(|phrase| lower.contains(phrase));
    let fil_affirmed = !fil_negated
        && [
            "ligtas gamitin",
            "ligtas na",
            "hindi na recall",
            "tinanggal sa recall",
            "hindi na kasama sa recall",
        ]
        .iter()
        .any(|phrase| lower.contains(phrase));

    english_affirmed || malay_affirmed || zh_affirmed || fil_affirmed
}

fn unverified_safe_explanation(lang: &str) -> &'static str {
    match lang {
        "ms" => "Tiada rekod sepadan ditemui dalam senarai disegerakkan semasa Malaysia NPRA, Philippines FDA dan Singapore HSA. Ini tidak membuktikan dakwaan itu benar atau palsu, atau produk itu selamat. Semak sumber asal dan FDA negara anda.",
        "zh" => "在当前已同步的马来西亚 NPRA、菲律宾 FDA 和新加坡 HSA 名单中未找到匹配记录。这不能证明该说法真假，也不能证明产品安全。请核对原始来源和您所在国家的 FDA。",
        "fil" => "Walang nakatugmang tala sa kasalukuyang naka-sync na listahan ng Malaysia NPRA, Philippines FDA at Singapore HSA. Hindi nito pinatutunayan kung totoo o mali ang pahayag o kung ligtas ang produkto. Suriin ang orihinal na pinagmulan at ang pambansang FDA.",
        _ => "No matching record was found in the current synced Malaysia NPRA, Philippines FDA and Singapore HSA lists. This does not prove the claim is true or false or that the product is safe. Check the original source and your national FDA.",
    }
}

fn unverified_scope_caution(lang: &str) -> &'static str {
    match lang {
        "ms" => "Skop: hanya senarai recall Malaysia NPRA, Philippines FDA dan Singapore HSA yang disegerakkan telah disemak. Tiada rekod sepadan tidak membuktikan produk selamat atau tiada recall wujud.",
        "zh" => "范围：仅检查了已同步的马来西亚 NPRA、菲律宾 FDA 和新加坡 HSA 召回名单。未找到匹配记录并不证明产品安全，也不代表不存在召回。",
        "fil" => "Saklaw: ang mga naka-sync na listahan ng recall ng Malaysia NPRA, Philippines FDA at Singapore HSA lamang ang sinuri. Ang walang katugmang tala ay hindi nagpapatunay na ligtas ang produkto o na walang recall.",
        _ => "Scope: only the synced Malaysia NPRA, Philippines FDA and Singapore HSA recall lists were checked. No matching record does not prove the product is safe or that no recall exists.",
    }
}

fn unverified_safe_correction(lang: &str) -> &'static str {
    match lang {
        "ms" => "Tiada rekod sepadan ditemui dalam senarai recall Malaysia NPRA, Philippines FDA dan Singapore HSA yang disegerakkan. Ini tidak membuktikan dakwaan itu benar atau palsu, atau produk itu selamat. Semak sumber rasmi FDA sebelum berkongsi.",
        "zh" => "在已同步的马来西亚 NPRA、菲律宾 FDA 和新加坡 HSA 召回名单中未找到匹配记录。这不能证明该说法真假，也不能证明产品安全。分享前请核对官方 FDA 来源。",
        "fil" => "Walang nakatugmang tala sa mga kasalukuyang naka-sync na listahan ng recall ng Malaysia NPRA, Philippines FDA at Singapore HSA. Hindi nito pinatutunayan kung totoo o mali ang pahayag o kung ligtas ang produkto. Suriin ang opisyal na FDA source bago ibahagi.",
        _ => "No matching record was found in the currently synced Malaysia NPRA, Philippines FDA and Singapore HSA recall lists. This does not prove the claim is true or false or that the product is safe. Check the official FDA source before sharing.",
    }
}

fn not_recall_safe_correction(lang: &str) -> &'static str {
    match lang {
        "ms" => "Mesej ini kelihatan bukan dakwaan recall atau keselamatan produk. RecallRadar tidak mengesahkan sebarang recall daripadanya.",
        "zh" => "该消息似乎不是产品召回或安全声明。RecallRadar 未从中核实任何召回信息。",
        "fil" => "Ang mensaheng ito ay mukhang hindi isang claim ng recall o kaligtasan ng produkto. Hindi nagpatunay ang RecallRadar ng anumang recall mula rito.",
        _ => "This message does not appear to be a product recall or safety claim. RecallRadar did not verify any recall from it.",
    }
}

fn explanation_mentions_scope(value: &str, lang: &str) -> bool {
    match lang {
        "ms" => value.contains("disegerakkan") || value.contains("Skop"),
        "zh" => value.contains("已同步") || value.contains("范围"),
        "fil" => {
            value.to_lowercase().contains("naka-sync") || value.to_lowercase().contains("saklaw")
        }
        _ => value.to_lowercase().contains("synced") || value.to_lowercase().contains("scope"),
    }
}

fn explanation_has_negative_overclaim(value: &str) -> bool {
    let lower = value.to_lowercase();
    let eng = lower.contains("there is no ")
        || lower.contains("there are no ")
        || lower.contains("does not exist")
        || (lower.contains("no official") && lower.contains("recall"));
    let ms = (lower.contains("tiada ") || lower.contains("tidak ada ")) && lower.contains("recall");
    let fil =
        (lower.contains("walang ") && lower.contains("recall")) || lower.contains("walang opisyal");
    let zh = value.contains("没有召回")
        || value.contains("不存在召回")
        || value.contains("没有任何召回")
        || value.contains("没有相关召回");
    eng || ms || fil || zh
}

fn matches_batch_caveat_wording(value: &str) -> bool {
    let lower = value.to_lowercase();
    lower.contains("batch") || value.contains("批号")
}

fn localized_caveat_empty_batch(lang: &str, claimed: &str) -> String {
    match lang {
        "ms" => format!(
            "Rekod rasmi tidak menyenaraikan nombor batch, jadi batch {claimed} yang didakwa tidak dapat disahkan daripadanya."
        ),
        "zh" => format!("官方记录未列出批号，因此无法据此核实所声称的批号 {claimed}。"),
        "fil" => format!(
            "Walang nakasaad na batch number sa opisyal na tala, kaya hindi mapapatunayan mula rito ang sinabing batch {claimed}."
        ),
        _ => format!(
            "The official record does not list a batch number, so the claimed batch {claimed} cannot be verified from it."
        ),
    }
}

fn zh_fix_hazard_terms(value: String, context_has_tretinoin: bool) -> String {
    let mut fixed = value
        .replace("视黄醇（Tretinoin）", "维A酸（Tretinoin）")
        .replace("视黄醇(Tretinoin)", "维A酸（Tretinoin）")
        .replace("视黄醇（tretinoin）", "维A酸（Tretinoin）");
    if context_has_tretinoin {
        fixed = fixed.replace("视黄醇", "维A酸");
    }
    fixed
}

async fn verify_claim(
    State(state): State<AppState>,
    Json(req): Json<VerifyClaimRequest>,
) -> Result<Json<ClaimVerificationResponse>, Response> {
    let lang = req.lang.as_deref().unwrap_or("en").to_string();
    let caption = req.text.unwrap_or_default().trim().to_string();
    if caption.chars().count() > MAX_CLAIM_TEXT_CHARS {
        return Err(claim_error(
            StatusCode::BAD_REQUEST,
            "message_too_long",
            "This message is longer than 8,000 characters. Forward only the warning text, or upload a screenshot instead.",
        ));
    }
    let image_raw = req
        .image_base64
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let had_image = image_raw.is_some();
    let mut text = caption;
    let mut ocr_status = "not_provided".to_string();
    let mut ocr_retry_after: Option<u64> = None;

    if let Some(image) = image_raw {
        let (bytes, mime) = decode_image_input(image, req.mime_type.as_deref())
            .map_err(ImageInputError::into_api_error)?;
        match groq::transcribe_message_image(&state.http_client, &bytes, mime).await {
            Ok(transcribed) => {
                ocr_status = "succeeded".to_string();
                if text.is_empty() {
                    text = transcribed;
                } else {
                    text = format!("{}\n\n{}", text, transcribed);
                }
            }
            Err(failure) => {
                if text.is_empty() {
                    return Err(ocr_failure_response(&failure, true));
                }
                ocr_status = match failure.kind {
                    groq::OcrFailureKind::Busy => "busy",
                    groq::OcrFailureKind::Unreadable => "unreadable",
                    groq::OcrFailureKind::Unavailable => "unavailable",
                    groq::OcrFailureKind::Unconfigured => "unconfigured",
                }
                .to_string();
                ocr_retry_after = failure.retry_after;
                tracing::warn!(ocr_status = %ocr_status, "screenshot OCR failed; checking caption only");
            }
        }
    }

    if text.trim().is_empty() {
        return Err(claim_error(
            StatusCode::BAD_REQUEST,
            "missing_input",
            "Paste a message or upload a screenshot first.",
        ));
    }
    if text.chars().count() > MAX_CLAIM_TEXT_CHARS {
        return Err(claim_error(
            StatusCode::BAD_REQUEST,
            "message_too_long",
            "The message and screenshot text together are longer than 8,000 characters. Shorten the message or upload only the screenshot.",
        ));
    }

    let (records, manifest_id) = {
        let registry = state.registry.read().await;
        (registry.all(), registry.manifest_id())
    };
    let claim_input = json!({
        "text": text.clone(),
        "lang": lang,
        "has_image": had_image,
        "ocr_status": ocr_status,
    });

    // Bound model context: send only the most relevant records instead of the
    // entire (thousands-of-record) live registry. The deterministic fallback
    // below still checks the full registry if the provider is unavailable.
    let candidates = ai_retrieval::shortlist_for_text(&records, &text, 8);
    let referenced = candidates.iter().find(|record| {
        ai_retrieval::message_references_name(record, &text)
            || (!record.registration_no.is_empty()
                && ai_retrieval::identifier_in_text(&record.registration_no, &text))
            || (!record.batch_no.is_empty()
                && ai_retrieval::identifier_in_text(&record.batch_no, &text))
    });
    let text_lower = text.to_lowercase();
    let claimed_batch = extract_claim_candidates(&text)
        .batch_numbers
        .first()
        .cloned();
    let claim_is_safe_negation = claim_has_safe_negation(&text);
    let mut guard_rejected = false;
    if let Ok(analysis) = groq::verify_claim(&state.http_client, &candidates, &text, &lang).await {
        let claimed_match_without_record =
            matches!(analysis.verdict.as_str(), "VERIFIED" | "PARTIAL")
                && analysis.matched_record_id.is_none();
        let missed_named_record = analysis.verdict == "UNVERIFIED" && referenced.is_some();
        let unsafe_verified_negation = analysis.verdict == "VERIFIED" && claim_is_safe_negation;
        if !claimed_match_without_record && !missed_named_record && !unsafe_verified_negation {
            let matched_record = if matches!(analysis.verdict.as_str(), "VERIFIED" | "PARTIAL") {
                analysis
                    .matched_record_id
                    .as_ref()
                    .and_then(|id| records.iter().find(|record| &record.id == id).cloned())
            } else {
                None
            };
            let model_name = env_or("GROQ_MODEL", "openai/gpt-oss-120b");
            let source = format!("groq:{}", model_name);
            let mut title = analysis.title;
            let mut explanation = analysis.explanation;
            let mut share_correction = analysis.share_correction;
            if analysis.verdict == "UNVERIFIED" {
                if explanation_has_negative_overclaim(&explanation) {
                    explanation = unverified_safe_explanation(&lang).to_string();
                } else if !explanation_mentions_scope(&explanation, &lang) {
                    explanation =
                        format!("{} {}", explanation.trim(), unverified_scope_caution(&lang));
                }
                share_correction = unverified_safe_correction(&lang).to_string();
            } else if analysis.verdict == "NOT_A_RECALL_CLAIM" {
                share_correction = not_recall_safe_correction(&lang).to_string();
            } else if let Some(ref record) = matched_record {
                if record.batch_no.trim().is_empty() {
                    if let Some(ref claimed) = claimed_batch {
                        if !matches_batch_caveat_wording(&explanation) {
                            explanation = format!(
                                "{} {}",
                                explanation.trim(),
                                localized_caveat_empty_batch(&lang, claimed)
                            );
                        }
                    }
                }
            }
            if lang == "zh" {
                let context_tretinoin = text_lower.contains("tretinoin")
                    || matched_record.as_ref().is_some_and(|record| {
                        record.hazard_substance.to_lowercase().contains("tretinoin")
                    });
                title = zh_fix_hazard_terms(title, context_tretinoin);
                explanation = zh_fix_hazard_terms(explanation, context_tretinoin);
                share_correction = zh_fix_hazard_terms(share_correction, context_tretinoin);
            }
            let evidence_record_ids = matched_record
                .as_ref()
                .map(|record| vec![record.id.clone()])
                .unwrap_or_default();
            let human_review = if matches!(analysis.verdict.as_str(), "VERIFIED" | "PARTIAL") {
                "recommended"
            } else {
                "not_required"
            };
            let response = ClaimVerificationResponse {
                verdict: analysis.verdict,
                title,
                explanation,
                matched_record,
                extracted_text: text,
                share_correction,
                source,
                confidence: analysis.confidence,
                manifest_id: manifest_id.clone(),
                evidence_record_ids: evidence_record_ids.clone(),
                ocr_status: ocr_status.clone(),
                ocr_retry_after,
            };
            let output = serde_json::to_value(&response).unwrap_or(Value::Null);
            audit_exchange_event(
                &state,
                "claim_verification_completed",
                &claim_input,
                &output,
                manifest_id,
                evidence_record_ids,
                "claim-verification@1.0.0",
                Some(model_name),
                None,
                human_review,
            )
            .await;
            return Ok(Json(response));
        }
        guard_rejected = true;
        // Ungrounded model outputs fall through to the deterministic claim
        // matcher rather than surfacing a model verdict without a record.
        tracing::warn!(
            verdict = %analysis.verdict,
            "claim verification model output rejected by deterministic guard"
        );
    }

    let (fallback, candidates) = deterministic_claim_match(&records, &text, &lang);
    let matched_record = fallback.matched_record.clone();
    let claimed_batch = candidates.batch_numbers.first().cloned();
    let fallback_source = if guard_rejected {
        "deterministic-guard"
    } else {
        "deterministic-fallback"
    };
    let (verdict, title, explanation, share_correction) = if let Some(ref record) = matched_record {
        let batch_mismatch = claimed_batch.as_deref().is_some_and(|claimed| {
            !record.batch_no.trim().is_empty()
                && normalized_batch_id(claimed) != normalized_batch_id(&record.batch_no)
        });
        let batch_unlisted = claimed_batch
            .as_deref()
            .is_some_and(|_| record.batch_no.trim().is_empty());
        if claim_is_safe_negation {
            let title = match lang.as_str() {
                "ms" => "Recall rasmi masih menyenaraikan produk ini — dakwaan 'selamat' tidak disokong",
                "zh" => "官方召回仍列出该产品——“安全/已移除”说法不成立",
                "fil" => "Nakasaad pa rin ng opisyal na recall ang produkto — hindi suportado ang claim na 'ligtas'",
                _ => "Official recall still lists this product — 'safe' claim not supported",
            };
            let explanation = match lang.as_str() {
                "ms" => format!(
                    "Mesej ini mendakwa produk ini selamat atau telah dikeluarkan daripada senarai recall, tetapi recall rasmi {} masih menyenaraikan {} kerana {}. Dakwaan itu tidak disokong. Semak notis rasmi sebelum menggunakan atau berkongsi.",
                    record.agency, record.product_name, record.hazard_substance
                ),
                "zh" => format!(
                    "该消息称产品安全或已从召回名单移除，但{}的官方召回仍列出{}（危害：{}）。该说法不成立。使用或分享前请核对官方公告。",
                    record.agency, record.product_name, record.hazard_substance
                ),
                "fil" => format!(
                    "Sinasabi ng mensaheng ito na ligtas ang produkto o tinanggal na sa listahan ng recall, ngunit nakalista pa rin sa opisyal na recall ng {} ang {} dahil sa {}. Hindi sinusuportahan ang claim na iyon. Suriin ang opisyal na abiso bago gamitin o ibahagi.",
                    record.agency, record.product_name, record.hazard_substance
                ),
                _ => format!(
                    "This message claims the product is safe or removed from the recall list, but the official {} recall still lists {} because of {}. That claim is not supported. Check the official notice before using or sharing.",
                    record.agency, record.product_name, record.hazard_substance
                ),
            };
            (
                "PARTIAL".to_string(),
                title.to_string(),
                explanation,
                crate::a2ui::build_family_share_text(record, &lang),
            )
        } else if batch_mismatch {
            let claimed = claimed_batch.as_deref().unwrap_or("");
            let title = match lang.as_str() {
                "ms" => "Batch tidak sepadan dengan recall rasmi",
                "zh" => "批号与官方召回不符",
                "fil" => "Hindi tugma ang batch sa opisyal na recall",
                _ => "Batch does not match the official recall",
            };
            let explanation = match lang.as_str() {
                "ms" => format!(
                    "Mesej mendakwa batch {claimed}, tetapi recall rasmi {} menyenaraikan batch {} untuk {} ({}). Batch yang didakwa tidak sepadan dengan batch yang ditarik balik; semak kod pada bungkusan dan notis rasmi.",
                    record.agency, record.batch_no, record.product_name, record.hazard_substance
                ),
                "zh" => format!(
                    "该消息声称批号为 {claimed}，但{}的官方召回列出{}的批号为 {}（{}）。所报批号与召回批号不符；请核对包装上的批号及官方公告。",
                    record.agency, record.product_name, record.batch_no, record.hazard_substance
                ),
                "fil" => format!(
                    "Sinasabi ng mensahe na batch {claimed}, ngunit nakalista sa opisyal na recall ng {} ang batch {} para sa {} ({}). Hindi tugma ang sinabing batch sa na-recalled na batch; suriin ang code sa pakete at ang opisyal na abiso.",
                    record.agency, record.batch_no, record.product_name, record.hazard_substance
                ),
                _ => format!(
                    "The message claims batch {claimed}, but the official {} recall lists batch {} for {} ({}). The claimed batch does not match the recalled batch; check the code on the package and the official notice.",
                    record.agency, record.batch_no, record.product_name, record.hazard_substance
                ),
            };
            (
                "PARTIAL".to_string(),
                title.to_string(),
                explanation,
                crate::a2ui::build_family_share_text(record, &lang),
            )
        } else {
            let title = match lang.as_str() {
                "ms" => "Recall rasmi ditemui — sahkan butiran dakwaan",
                "zh" => "找到官方召回——请核对说法细节",
                "fil" => "May nakitang opisyal na recall — beripikahin ang mga detalye",
                _ => "Official recall found — verify the claim details",
            };
            let mut explanation = match lang.as_str() {
                "ms" => format!(
                    "Mesej ini menyebut {}, yang tersenarai dalam recall rasmi {} ({}). Rumusan tepat dakwaan yang dimajukan tidak dapat disahkan secara automatik. Semak notis rasmi sebelum berkongsi.",
                    record.product_name, record.agency, record.hazard_substance
                ),
                "zh" => format!(
                    "该消息提到{}，该产品出现在{}的官方召回名单中（{}）。系统无法自动核实转发说法的确切措辞。分享前请核对官方公告。",
                    record.product_name, record.agency, record.hazard_substance
                ),
                "fil" => format!(
                    "Binabanggit ng mensaheng ito ang {}, na nakalista sa opisyal na recall ng {} ({}). Hindi awtomatikong napatunayan ang eksaktong pahayag. Suriin ang opisyal na abiso bago ibahagi.",
                    record.product_name, record.agency, record.hazard_substance
                ),
                _ => format!(
                    "This message mentions {}, which appears on an official {} recall list ({}). The exact wording of the forwarded claim could not be verified automatically. Check the official notice before sharing.",
                    record.product_name, record.agency, record.hazard_substance
                ),
            };
            if batch_unlisted {
                if let Some(ref claimed) = claimed_batch {
                    explanation = format!(
                        "{} {}",
                        explanation.trim(),
                        localized_caveat_empty_batch(&lang, claimed)
                    );
                }
            }
            (
                "PARTIAL".to_string(),
                title.to_string(),
                explanation,
                crate::a2ui::build_family_share_text(record, &lang),
            )
        }
    } else {
        let title = match lang.as_str() {
            "ms" => "Tiada padanan rasmi ditemui",
            "zh" => "未找到官方匹配",
            "fil" => "Walang nahanap na opisyal na tugma",
            _ => "No official match found",
        };
        (
            "UNVERIFIED".to_string(),
            title.to_string(),
            unverified_safe_explanation(&lang).to_string(),
            unverified_safe_correction(&lang).to_string(),
        )
    };
    let (title, explanation, share_correction) = if lang == "zh" {
        let context_tretinoin = text_lower.contains("tretinoin")
            || matched_record
                .as_ref()
                .is_some_and(|record| record.hazard_substance.to_lowercase().contains("tretinoin"));
        (
            zh_fix_hazard_terms(title, context_tretinoin),
            zh_fix_hazard_terms(explanation, context_tretinoin),
            zh_fix_hazard_terms(share_correction, context_tretinoin),
        )
    } else {
        (title, explanation, share_correction)
    };

    let evidence_record_ids = matched_record
        .as_ref()
        .map(|record| vec![record.id.clone()])
        .unwrap_or_default();
    let human_review = if verdict == "PARTIAL" {
        "recommended"
    } else {
        "not_required"
    };
    let response = ClaimVerificationResponse {
        verdict,
        title,
        explanation,
        matched_record,
        extracted_text: text,
        share_correction,
        source: fallback_source.to_string(),
        // Deterministic fallback is a rule-based match, not a calibrated
        // probability; keep model confidence at zero instead of showing 100%.
        confidence: 0.0,
        manifest_id: manifest_id.clone(),
        evidence_record_ids: evidence_record_ids.clone(),
        ocr_status: ocr_status.clone(),
        ocr_retry_after,
    };
    let output = serde_json::to_value(&response).unwrap_or(Value::Null);
    audit_exchange_event(
        &state,
        "claim_verification_completed",
        &claim_input,
        &output,
        manifest_id,
        evidence_record_ids,
        "claim-verification@1.0.0",
        None,
        None,
        human_review,
    )
    .await;
    Ok(Json(response))
}

async fn submit_record_report(
    State(state): State<AppState>,
    Json(req): Json<RecordReportRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let record_id = req.record_id.trim();
    let category = req.category.trim().to_lowercase();
    let message = req.message.trim();
    if record_id.is_empty() || record_id.chars().count() > 120 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "A valid record ID is required." })),
        ));
    }
    if !["broken_source", "wrong_match", "missing_details", "other"].contains(&category.as_str()) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Choose a valid report category." })),
        ));
    }
    if message.chars().count() < 4 || message.chars().count() > 1200 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Add a short description (4 to 1,200 characters)." })),
        ));
    }

    let registry = state.registry.read().await;
    if !registry.has_record(record_id) {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "That recall record is no longer available." })),
        ));
    }
    drop(registry);

    let _guard = state.report_lock.lock().await;
    let mut reports = load_record_reports();
    let report = RecordReport {
        id: format!(
            "r_{:x}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ),
        record_id: record_id.to_string(),
        category,
        message: message.to_string(),
        created_at_unix: now_unix(),
        status: "new".to_string(),
        reviewed_at_unix: None,
    };
    let report_id = report.id.clone();
    if let Some(database) = &state.report_db {
        database.insert_record(&report).await.map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": format!("Could not save report: {error}") })),
            )
        })?;
        return Ok(Json(json!({ "ok": true, "report_id": report_id })));
    }
    reports.push(report);
    save_record_reports(&reports).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    Ok(Json(json!({ "ok": true, "report_id": report_id })))
}

async fn submit_community_flag(
    State(state): State<AppState>,
    Json(req): Json<CommunityFlagRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let mut flag = validate_community_flag(&req)
        .map_err(|error| (StatusCode::BAD_REQUEST, Json(json!({ "error": error }))))?;
    let _guard = state.report_lock.lock().await;
    let mut store = load_community_store();
    if let Some(existing) = store
        .flags
        .iter()
        .filter(|item| item.status != "hidden")
        .find(|item| {
            item.dedupe_key == flag.dedupe_key
                && item.flag_type == flag.flag_type
                && (data_mode() == "demo" || !item.id.starts_with("cf_demo_"))
        })
        .cloned()
    {
        let records = state.registry.read().await.all();
        let body = community_flag_json(
            &existing,
            &store.votes,
            official_record_for(&records, &existing),
        );
        return Ok(Json(json!({
            "ok": true,
            "flag_id": existing.id,
            "deduplicated": true,
            "flag": body,
        })));
    }
    flag.id = format!(
        "cf_{:x}",
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos()
    );
    let flag_id = flag.id.clone();
    store.flags.push(flag.clone());
    save_community_store(&store).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let records = state.registry.read().await.all();
    let body = community_flag_json(&flag, &store.votes, official_record_for(&records, &flag));
    Ok(Json(json!({
        "ok": true,
        "flag_id": flag_id,
        "deduplicated": false,
        "flag": body,
    })))
}

async fn list_community_flags(
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let mut store = load_community_store();
    if data_mode() != "demo" {
        // Demo seeds must never surface as real community signals.
        store.flags.retain(|flag| !flag.id.starts_with("cf_demo_"));
    }
    let records = state.registry.read().await.all();
    let mut rows = community_flags_json(&store, &records, false);
    rows.truncate(50);
    Ok(Json(json!({ "flags": rows, "total": rows.len() })))
}

async fn submit_community_vote(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    Json(req): Json<CommunityVoteRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let vote = req.vote.trim().to_lowercase();
    if !COMMUNITY_VOTES.contains(&vote.as_str()) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Choose a valid vote." })),
        ));
    }
    let _guard = state.report_lock.lock().await;
    let mut store = load_community_store();
    let Some(flag) = store
        .flags
        .iter()
        .find(|flag| flag.id == id && flag.status != "hidden")
        .cloned()
    else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "That community flag is no longer available." })),
        ));
    };
    store.votes.push(CommunityVote {
        id: format!(
            "cv_{:x}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ),
        flag_id: flag.id.clone(),
        vote,
        language: optional_outcome_code(req.language.clone(), 16).unwrap_or_default(),
        created_at_unix: now_unix(),
    });
    save_community_store(&store).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let records = state.registry.read().await.all();
    let body = community_flag_json(&flag, &store.votes, official_record_for(&records, &flag));
    Ok(Json(json!({ "ok": true, "flag": body })))
}

async fn submit_outcome_report(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<OutcomeReportRequest>,
) -> Result<
    (
        StatusCode,
        [(header::HeaderName, &'static str); 1],
        Json<Value>,
    ),
    (StatusCode, Json<Value>),
> {
    let idempotency_key = headers
        .get("idempotency-key")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    if idempotency_key
        .as_deref()
        .is_some_and(|value| !valid_outcome_code(value, 120))
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "The idempotency key is invalid." })),
        ));
    }
    let context = req.context.trim().to_string();
    let outcome = req.outcome.trim().to_string();
    let action = req.action.trim().to_string();
    let usefulness = req.usefulness.map(|value| value.trim().to_string());
    let language = req
        .language
        .unwrap_or_else(|| "en".to_string())
        .trim()
        .to_string();
    let mode = req
        .mode
        .unwrap_or_else(|| "online".to_string())
        .trim()
        .to_string();
    let valid_context = ["RecallCheck", "ClaimCheck", "PriceMonitor", "PilotFeedback"];
    let valid_outcomes = [
        "VerifiedWarning",
        "CorrectedMessage",
        "PlannerFollowUp",
        "ToolFeedback",
    ];
    let valid_actions = [
        "checked_source",
        "stopped_using",
        "shared_warning",
        "contacted_professional",
        "flagged_market",
        "investigated_market",
        "checked_another_source",
        "saved_for_later",
        "could_not_act",
        "only_checked",
        "reported_problem",
    ];
    let valid_usefulness = ["helpful", "somewhat_helpful", "not_helpful", "incorrect"];
    let has_country_code = req.country_code.is_some();
    let has_region_code = req.region_code.is_some();
    let has_source_record_id = req.source_record_id.is_some();
    if !valid_context.contains(&context.as_str())
        || !valid_outcomes.contains(&outcome.as_str())
        || !valid_actions.contains(&action.as_str())
        || usefulness
            .as_deref()
            .is_some_and(|value| !valid_usefulness.contains(&value))
        || !valid_outcome_code(&language, 40)
        || !valid_outcome_code(&mode, 40)
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "The outcome report contains an invalid choice." })),
        ));
    }
    let country_code = optional_outcome_code(req.country_code, 40);
    let region_code = optional_outcome_code(req.region_code, 80);
    let source_record_id = optional_outcome_code(req.source_record_id, 120);
    if has_country_code && country_code.is_none()
        || has_region_code && region_code.is_none()
        || has_source_record_id && source_record_id.is_none()
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "The outcome report contains an invalid identifier." })),
        ));
    }

    let _guard = state.report_lock.lock().await;
    let mut reports = load_outcome_reports();
    if state.report_db.is_none() {
        if let Some(key) = idempotency_key.as_deref() {
            if let Some(existing) = reports
                .iter()
                .find(|report| report.idempotency_key.as_deref() == Some(key))
            {
                return Ok((
                    StatusCode::OK,
                    [(header::CACHE_CONTROL, "no-store")],
                    Json(json!({
                        "ok": true,
                        "report_id": existing.id,
                        "deduplicated": true,
                    })),
                ));
            }
        }
    }
    let report = OutcomeReport {
        id: format!(
            "o_{:x}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ),
        idempotency_key: idempotency_key.clone(),
        context,
        outcome,
        action,
        usefulness,
        language,
        mode,
        country_code,
        region_code,
        source_record_id,
        created_at_unix: req.created_at_client.unwrap_or_else(now_unix),
        received_at_unix: now_unix(),
        status: "new".to_string(),
        reviewed_at_unix: None,
    };
    let report_id = report.id.clone();
    if let Some(database) = &state.report_db {
        let inserted = database.insert_outcome(&report).await.map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": format!("Could not save outcome report: {error}") })),
            )
        })?;
        if !inserted {
            let existing_id = if let Some(key) = idempotency_key.as_deref() {
                database
                    .outcome_by_idempotency(key)
                    .await
                    .ok()
                    .flatten()
                    .map(|existing| existing.id)
                    .unwrap_or_else(|| report_id.clone())
            } else {
                report_id.clone()
            };
            return Ok((
                StatusCode::OK,
                [(header::CACHE_CONTROL, "no-store")],
                Json(json!({ "ok": true, "report_id": existing_id, "deduplicated": true })),
            ));
        }
        return Ok((
            StatusCode::OK,
            [(header::CACHE_CONTROL, "no-store")],
            Json(json!({ "ok": true, "report_id": report_id })),
        ));
    }
    reports.push(report);
    save_outcome_reports(&reports).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    Ok((
        StatusCode::OK,
        [(header::CACHE_CONTROL, "no-store")],
        Json(json!({ "ok": true, "report_id": report_id })),
    ))
}

async fn bots_health() -> Json<Value> {
    Json(json!({
        "status": "ok",
        "service": "recallradar-bots",
    }))
}

async fn bots_preview(
    State(state): State<AppState>,
    Json(req): Json<BotPreviewRequest>,
) -> Json<Value> {
    let fallback = env_or("BOT_DEFAULT_LANG", "en");
    let lang = req
        .lang
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| bots::detect_lang(&req.text, &fallback));
    let registry = state.registry.read().await.clone();
    let reply = bots::bot_reply(&registry, &state.http_client, &req.text, &lang).await;
    Json(json!({ "reply": reply, "lang": lang }))
}

async fn line_webhook(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Bytes,
) -> StatusCode {
    let secret = env_or("LINE_CHANNEL_SECRET", "");
    if !secret.is_empty() {
        let signature = headers
            .get("x-line-signature")
            .and_then(|value| value.to_str().ok())
            .unwrap_or("");
        if !bots::verify_line_signature(&secret, &body, signature) {
            warn!("Rejected LINE webhook with an invalid signature");
            return StatusCode::UNAUTHORIZED;
        }
    }

    let payload: Value = match serde_json::from_slice(&body) {
        Ok(payload) => payload,
        Err(_) => return StatusCode::BAD_REQUEST,
    };
    let access_token = env_or("LINE_CHANNEL_ACCESS_TOKEN", "");
    let registry = state.registry.read().await.clone();
    let fallback_lang = env_or("BOT_DEFAULT_LANG", "en");

    if let Some(events) = payload["events"].as_array() {
        for event in events {
            if event["type"].as_str() != Some("message")
                || event["message"]["type"].as_str() != Some("text")
            {
                continue;
            }
            let text = event["message"]["text"].as_str().unwrap_or("");
            let lang = bots::detect_lang(text, &fallback_lang);
            let reply = bots::bot_reply(&registry, &state.http_client, text, &lang).await;
            if let Some(reply_token) = event["replyToken"].as_str() {
                if !access_token.is_empty() {
                    let reply_payload = json!({
                        "replyToken": reply_token,
                        "messages": [{ "type": "text", "text": reply }]
                    });
                    if let Err(error) = state
                        .http_client
                        .post("https://api.line.me/v2/bot/message/reply")
                        .bearer_auth(&access_token)
                        .json(&reply_payload)
                        .timeout(std::time::Duration::from_secs(15))
                        .send()
                        .await
                    {
                        warn!("LINE reply failed: {}", error);
                    }
                }
            }
        }
    }
    StatusCode::OK
}

async fn viber_webhook(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<Value>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let expected = env_or("VIBER_AUTH_TOKEN", "");
    if !expected.is_empty() {
        let received = headers
            .get("x-viber-auth-token")
            .and_then(|value| value.to_str().ok())
            .unwrap_or("");
        if received != expected {
            return Err((
                StatusCode::UNAUTHORIZED,
                Json(json!({ "status": 1, "status_message": "invalid auth token" })),
            ));
        }
    }

    if payload["event"].as_str() == Some("webhook") {
        return Ok(Json(json!({ "status": 0 })));
    }

    if payload["event"].as_str() == Some("message")
        && payload["message"]["type"].as_str() == Some("text")
    {
        let text = payload["message"]["text"].as_str().unwrap_or("");
        let sender = payload["sender"]["id"].as_str().unwrap_or("");
        let registry = state.registry.read().await.clone();
        let fallback_lang = env_or("BOT_DEFAULT_LANG", "en");
        let lang = bots::detect_lang(text, &fallback_lang);
        let reply = bots::bot_reply(&registry, &state.http_client, text, &lang).await;

        let auth_token = env_or("VIBER_AUTH_TOKEN", "");
        if !auth_token.is_empty() && !sender.is_empty() {
            let reply_payload = json!({
                "receiver": sender,
                "min_api_version": 1,
                "type": "text",
                "text": reply,
            });
            if let Err(error) = state
                .http_client
                .post("https://chatapi.viber.com/pa/send_message")
                .header("X-Viber-Auth-Token", &auth_token)
                .json(&reply_payload)
                .timeout(std::time::Duration::from_secs(15))
                .send()
                .await
            {
                warn!("Viber reply failed: {}", error);
            }
        }
    }

    Ok(Json(json!({ "status": 0 })))
}

/// Demo-mode seed data for the Community tab so reviewers see a populated
/// feed without submitting anything. Written only when the store is empty
/// and only in demo mode; live responses filter `cf_demo_` ids out.
fn seed_demo_community_flags() {
    if data_mode() != "demo" {
        return;
    }
    let mut store = load_community_store();
    if !store.flags.is_empty() {
        return;
    }
    let now = now_unix();
    let day = 86_400;
    store.flags = vec![
        CommunityFlag {
            id: "cf_demo_1".to_string(),
            dedupe_key: community_dedupe_key(
                "La Bliss Skin Brightening Cream",
                "NOT100200697K",
                "",
            ),
            product_name: "La Bliss Skin Brightening Cream".to_string(),
            registration_no: "NOT100200697K".to_string(),
            batch_no: String::new(),
            flag_type: "suspected_counterfeit".to_string(),
            language: "en".to_string(),
            created_at_unix: now.saturating_sub(2 * day),
            status: "active".to_string(),
        },
        CommunityFlag {
            id: "cf_demo_2".to_string(),
            dedupe_key: community_dedupe_key("Bao Fu Ling Snow Lotus Cream 15g", "", ""),
            product_name: "Bao Fu Ling Snow Lotus Cream 15g".to_string(),
            registration_no: String::new(),
            batch_no: String::new(),
            flag_type: "packaging_mismatch".to_string(),
            language: "th".to_string(),
            created_at_unix: now.saturating_sub(5 * day),
            status: "active".to_string(),
        },
        CommunityFlag {
            id: "cf_demo_3".to_string(),
            dedupe_key: community_dedupe_key(
                "GlowPure Whitening Night Cream",
                "NOT230104567K",
                "B2604A",
            ),
            product_name: "GlowPure Whitening Night Cream".to_string(),
            registration_no: "NOT230104567K".to_string(),
            batch_no: "B2604A".to_string(),
            flag_type: "batch_not_listed".to_string(),
            language: "ms".to_string(),
            created_at_unix: now.saturating_sub(9 * day),
            status: "active".to_string(),
        },
    ];
    let vote = |id: &str, flag_id: &str, vote: &str, language: &str, days_ago: u64| CommunityVote {
        id: id.to_string(),
        flag_id: flag_id.to_string(),
        vote: vote.to_string(),
        language: language.to_string(),
        created_at_unix: now.saturating_sub(days_ago * day),
    };
    store.votes = vec![
        vote("cv_demo_1", "cf_demo_1", "counterfeit", "en", 2),
        vote("cv_demo_2", "cf_demo_1", "counterfeit", "ms", 1),
        vote("cv_demo_3", "cf_demo_1", "counterfeit", "fil", 1),
        vote("cv_demo_4", "cf_demo_1", "genuine", "en", 0),
        vote("cv_demo_5", "cf_demo_2", "saw_same", "th", 4),
        vote("cv_demo_6", "cf_demo_2", "saw_same", "en", 3),
        vote("cv_demo_7", "cf_demo_3", "counterfeit", "ms", 8),
        vote("cv_demo_8", "cf_demo_3", "genuine", "fil", 7),
        vote("cv_demo_9", "cf_demo_3", "genuine", "en", 6),
    ];
    if let Err(error) = save_community_store(&store) {
        warn!("failed to seed demo community flags: {}", error);
    }
}

/// Drain in-flight requests on SIGTERM/ctrl-c so a load balancer can
/// roll replicas without dropping citizen requests mid-flight.
async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("failed to install ctrl-c handler");
    };
    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("failed to install SIGTERM handler")
            .recv()
            .await;
    };
    #[cfg(unix)]
    {
        tokio::select! {
            _ = ctrl_c => {}
            _ = terminate => {}
        }
    }
    #[cfg(not(unix))]
    {
        ctrl_c.await;
    }
}

fn load_local_env() -> usize {
    let Ok(raw) = std::fs::read_to_string(".env") else {
        return 0;
    };
    let mut loaded = 0;
    for line in raw.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let line = line.strip_prefix("export ").unwrap_or(line);
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let key = key.trim();
        if key.is_empty()
            || !key
                .chars()
                .all(|ch| ch.is_ascii_alphanumeric() || ch == '_')
        {
            continue;
        }
        if std::env::var_os(key).is_some() {
            continue;
        }
        let value = value.trim();
        let value = value
            .strip_prefix('"')
            .and_then(|inner| inner.strip_suffix('"'))
            .or_else(|| {
                value
                    .strip_prefix('\'')
                    .and_then(|inner| inner.strip_suffix('\''))
            })
            .unwrap_or(value);
        std::env::set_var(key, value);
        loaded += 1;
    }
    loaded
}

#[derive(Debug, Deserialize)]
struct ReplayMatchRequest {
    input: ScanInput,
    records: Vec<RecallRecord>,
    #[serde(default)]
    manifest_id: Option<String>,
}

fn run_replay_match_cli() -> ! {
    use std::io::Read;
    let mut raw = String::new();
    if let Err(error) = std::io::stdin().read_to_string(&mut raw) {
        eprintln!("could not read replay request from stdin: {}", error);
        std::process::exit(1);
    }
    let request: ReplayMatchRequest = match serde_json::from_str(&raw) {
        Ok(request) => request,
        Err(error) => {
            eprintln!("invalid replay request JSON: {}", error);
            std::process::exit(1);
        }
    };
    let mut response = match_against_registry(&request.input, &request.records);
    response.manifest_id = request.manifest_id.clone();
    response.evidence_record_ids = response
        .matched_record
        .as_ref()
        .map(|record| vec![record.id.clone()])
        .unwrap_or_default();
    let output_hash = hash_json(&response).unwrap_or_default();
    let payload = json!({
        "rule_version": "match-rules@1.0.0",
        "output_hash": output_hash,
        "response": response,
    });
    match serde_json::to_string_pretty(&payload) {
        Ok(text) => println!("{}", text),
        Err(error) => {
            eprintln!("could not serialize replay response: {}", error);
            std::process::exit(1);
        }
    }
    std::process::exit(0);
}

#[tokio::main]
async fn main() {
    if std::env::args().nth(1).as_deref() == Some("--replay-match") {
        run_replay_match_cli();
    }
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();
    let loaded = load_local_env();
    tracing::info!(loaded, "environment file parsed");
    let cwd = std::env::current_dir()
        .map(|path| path.display().to_string())
        .unwrap_or_default();
    let assistant_live = std::env::var("OPENROUTER_API_KEY")
        .map(|value| !value.trim().is_empty())
        .unwrap_or(false);
    tracing::info!(cwd = %cwd, assistant_live, "assistant provider configuration");

    if let Err(error) = recover_pending_transactions() {
        warn!("audit journal recovery failed: {}", error);
    }
    let admin_state = load_admin_state();
    let load_admin = admin_state.clone();
    let registry = tokio::task::spawn_blocking(move || load_registry(&load_admin))
        .await
        .expect("Failed to load recall registry for DATA_MODE")
        .expect("Failed to load recall registry for DATA_MODE");
    let report_db = match std::env::var("DATABASE_URL") {
        Ok(url) if !url.trim().is_empty() => Some(
            db::connect_and_migrate(&url)
                .await
                .expect("DATABASE_URL is set but PostgreSQL migrations could not complete"),
        ),
        _ => None,
    };
    if admin_token() == "dev-admin" {
        warn!("ADMIN_TOKEN is using the development default; set a strong token before public deployment.");
    }

    seed_demo_community_flags();
    let registry_watch = RegistryWatch::new(&registry);
    let state = AppState {
        registry: Arc::new(RwLock::new(registry)),
        admin_state: Arc::new(RwLock::new(admin_state)),
        report_lock: Arc::new(tokio::sync::Mutex::new(())),
        report_db,
        audit_lock: Arc::new(tokio::sync::Mutex::new(())),
        passport_lock: Arc::new(tokio::sync::Mutex::new(())),
        correction_lock: Arc::new(tokio::sync::Mutex::new(())),
        publication_lock: Arc::new(tokio::sync::Mutex::new(())),
        http_client: reqwest::Client::new(),
        registry_watch: Arc::new(std::sync::Mutex::new(registry_watch)),
        meta_cache: Arc::new(RwLock::new(None)),
        rate_limiter: Arc::new(RateLimiter::new()),
    };

    let admin_routes = Router::new()
        .route("/state", get(admin_state_handler))
        .route("/outcome-reports", get(admin_outcome_reports))
        .route("/outcome-summary", get(admin_outcome_summary))
        .route(
            "/outcome-reports/:id/status",
            post(admin_update_outcome_status),
        )
        .route("/records/:id/delist", post(admin_delist))
        .route("/records/:id/approve", post(admin_approve))
        .route("/records/:id/signoff", post(admin_signoff))
        .route("/records/:id/corrections", post(admin_create_correction))
        .route(
            "/corrections/ai-draft",
            post(admin_ai_notice_draft).layer(DefaultBodyLimit::max(TEXT_BODY_LIMIT)),
        )
        .route("/corrections", get(admin_list_corrections))
        .route("/corrections/:id/resolve", post(admin_resolve_correction))
        .route("/corrections/:id/publish", post(admin_publish_correction))
        .route("/reload", post(admin_reload))
        .route("/reports/:id/status", post(admin_update_report))
        .route("/community-flags", get(admin_list_community_flags))
        .route("/community-flags/export", get(admin_export_community_flags))
        .route(
            "/community-flags/:id/status",
            post(admin_update_community_flag),
        )
        .layer(axum::middleware::from_fn(admin_no_store));

    {
        let watcher_state = state.clone();
        tokio::spawn(async move {
            loop {
                tokio::time::sleep(Duration::from_secs(5)).await;
                maybe_reload_registry(&watcher_state).await;
            }
        });
    }

    let app = Router::new()
        .route("/api/health", get(health))
        .route(
            "/healthz",
            get(|| async { Json(json!({"status": "ok", "service": "recallradar-asean"})) }),
        )
        .route("/api/readiness", get(readiness))
        .route("/api/meta", get(meta))
        .route("/api/recalls", get(list_recalls))
        .route(
            "/api/community/scan",
            post(community::record_scan).layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/community/alert",
            post(community::record_alert).layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .route("/api/community/trending", get(community::trending))
        .route(
            "/api/match",
            post(run_match)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/parse-text",
            post(parse_label_text)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(TEXT_BODY_LIMIT)),
        )
        .route(
            "/api/scan-json",
            post(scan_label_json)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(IMAGE_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/label-fields",
            post(scan_label_fields)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(IMAGE_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/scan",
            post(scan_label_image)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(IMAGE_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/explain",
            post(explain)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(TEXT_BODY_LIMIT)),
        )
        .route(
            "/api/a2ui/chat",
            post(a2ui_chat)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(TEXT_BODY_LIMIT)),
        )
        .route(
            "/api/assistant",
            post(assistant::answer)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(TEXT_BODY_LIMIT)),
        )
        .route(
            "/api/verify-claim",
            post(verify_claim)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(IMAGE_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/community-flags",
            get(list_community_flags)
                .post(submit_community_flag)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(REPORT_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/community-flags/:id/votes",
            post(submit_community_vote)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(REPORT_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/record-reports",
            post(submit_record_report)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(REPORT_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/outcome-reports",
            post(submit_outcome_report)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(REPORT_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .route("/api/records/:id/history", get(record_history))
        .route(
            "/api/passports",
            post(create_passport)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(REPORT_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .route("/api/passports/:code", get(get_passport))
        .route("/p/:code", get(passport_page))
        .route("/api/sources", get(source_health))
        .route("/sources", get(source_health_page))
        .route("/sources/", get(source_health_page))
        .route("/downloads/recallradar-latest.apk", get(download_android_apk))
        .route("/android", get(android_page))
        .route("/api/android/stats", get(android_stats))
        .route("/api/android/update", get(android_update))
        .route(
            "/api/android/rating",
            post(submit_android_rating)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(REPORT_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .nest("/api/admin", admin_routes)
        .route("/api/bots/health", get(bots_health))
        .route(
            "/api/bots/preview",
            post(bots_preview)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(TEXT_BODY_LIMIT)),
        )
        .route("/api/bots/line", post(line_webhook))
        .route("/api/bots/viber", post(viber_webhook))
        .nest_service("/", ServeDir::new("frontend"))
        .layer(axum::middleware::from_fn(api_no_store))
        .layer(axum::middleware::from_fn(api_request_observability))
        .layer(axum::middleware::from_fn_with_state(
            state.clone(),
            rate_limit,
        ))
        .layer(axum::middleware::from_fn(api_request_timeout))
        .layer(axum::middleware::from_fn(security_headers))
        .layer(axum::middleware::from_fn(browser_error_page))
        .layer(DefaultBodyLimit::max(12 * 1024 * 1024))
        .layer(axum::middleware::from_fn(api_error_envelope))
        .layer(cors_layer())
        .layer(CompressionLayer::new())
        .with_state(state);

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8080);
    let bind_ip = env_or("BIND_IP", "0.0.0.0")
        .parse()
        .expect("BIND_IP must be an IP address");
    let addr = SocketAddr::new(bind_ip, port);

    info!("RecallRadar ASEAN listening on http://localhost:{}", port);
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener");
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await
    .expect("Axum server exited with error");
}

#[cfg(test)]
mod evaluation;
#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::LocalizedSummary;

    fn seed_records() -> Vec<RecallRecord> {
        RecallRegistry::load_filtered("data/asean_recalls.json", &[])
            .expect("seed registry should load")
            .all()
    }

    #[test]
    fn android_update_metadata_matches_gradle_build() {
        let gradle = std::fs::read_to_string("android/app/build.gradle.kts")
            .expect("android build file should load");
        let version_name = gradle
            .lines()
            .find_map(|line| line.trim().strip_prefix("versionName = "))
            .map(|value| value.trim().trim_matches('"'))
            .expect("versionName in build.gradle.kts");
        let version_code = gradle
            .lines()
            .find_map(|line| line.trim().strip_prefix("versionCode = "))
            .and_then(|value| value.trim().parse::<u64>().ok())
            .expect("versionCode in build.gradle.kts");
        assert_eq!(ANDROID_APP_VERSION, version_name);
        assert_eq!(ANDROID_APP_VERSION_CODE, version_code);
    }

    #[test]
    fn android_rating_store_tracks_counts_and_average() {
        let mut store = AndroidRatingStore::default();
        assert_eq!(store.total_count(), 0);
        assert_eq!(android_rating_average(0, 0), None);
        store.record(5);
        store.record(4);
        store.record(5);
        assert_eq!(store.count(5), 2);
        assert_eq!(store.total_count(), 3);
        assert_eq!(store.total_score(), 14);
        assert_eq!(android_rating_average(3, 14), Some(4.67));
        let raw = serde_json::to_string(&store).expect("store serializes");
        let parsed: AndroidRatingStore =
            serde_json::from_str(&raw).expect("store deserializes");
        assert_eq!(parsed.total_count(), 3);
        assert_eq!(parsed.total_score(), 14);
    }

    #[test]
    fn android_rating_store_ignores_unknown_buckets() {
        let store: AndroidRatingStore =
            serde_json::from_str(r#"{"counts":{"5":2,"9":100,"x":5}}"#).expect("valid shape");
        assert_eq!(store.total_count(), 2);
        assert_eq!(store.total_score(), 10);
    }

    #[test]
    fn android_rating_rate_tier_limits_spam() {
        assert_eq!(crate::http::rate_tier("/api/android/rating"), ("rating", 6.0, 0.1));
    }

    #[test]
    fn sha256_hex_matches_known_vector() {
        assert_eq!(
            sha256_hex_bytes(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[tokio::test]
    async fn android_update_advertises_self_hosted_apk() {
        let Json(body) = android_update().await;
        assert_eq!(body["version"], ANDROID_APP_VERSION);
        assert_eq!(body["version_code"], ANDROID_APP_VERSION_CODE);
        assert_eq!(body["apk_url"], ANDROID_UPDATE_APK_PATH);
        assert!(body.get("apk_sha256").is_none());
    }

    #[test]
    fn apk_redirect_points_to_latest_release() {
        let resp = apk_redirect_response(ANDROID_APK_LATEST_URL);
        assert_eq!(resp.status(), StatusCode::FOUND);
        assert_eq!(
            resp.headers().get(header::LOCATION).and_then(|v| v.to_str().ok()),
            Some(ANDROID_APK_LATEST_URL)
        );
        assert_eq!(
            resp.headers().get(header::CACHE_CONTROL).and_then(|v| v.to_str().ok()),
            Some("no-store")
        );
    }

    #[test]
    fn extracts_fields_and_snippets_from_long_forward() {
        let text = "URGENT!!! Please forward this to 10 friends before midnight. \
            A product called GlowPure Whitening Night Cream (Reg No: NOT230104567K, \
            Batch B2604A) contains banned mercury and was recalled. Stop using it now. \
            Share this message with everyone in your family groups and ask them to check \
            their cabinets tonight. This is very important and has been confirmed by a friend.";

        let candidates = extract_claim_candidates(text);

        assert!(candidates
            .registration_numbers
            .iter()
            .any(|value| value.replace(' ', "").eq_ignore_ascii_case("NOT230104567K")));
        assert!(candidates
            .batch_numbers
            .iter()
            .any(|value| value.eq_ignore_ascii_case("B2604A")));
        assert!(candidates
            .product_snippets
            .iter()
            .any(|value| value.to_lowercase().contains("glowpure")));
        assert!(candidates
            .product_snippets
            .iter()
            .all(|value| value.chars().count() < text.chars().count()));
        assert!(candidates
            .product_snippets
            .iter()
            .all(|value| !value.to_lowercase().contains("please forward")));
    }

    #[test]
    fn deterministic_fallback_uses_extracted_fields() {
        let records = seed_records();
        let text = "URGENT WARNING! A friend sent this: GlowPure Whitening Night Cream \
            contains mercury and was recalled. Reg No: NOT230104567K. Batch: B2604A. \
            Please forward to every family group and ask everyone to check their skin creams. \
            Do not use it, and share this warning before it is deleted!";

        let (result, candidates) = deterministic_claim_match(&records, text, "en");

        assert_eq!(
            result
                .matched_record
                .as_ref()
                .map(|record| record.id.as_str()),
            Some("PMAS-2026-MY-001")
        );
        assert!(result.final_score >= 0.85);
        assert!(candidates
            .registration_numbers
            .iter()
            .any(|value| value.replace(' ', "").eq_ignore_ascii_case("NOT230104567K")));
        assert!(candidates
            .batch_numbers
            .iter()
            .any(|value| value.eq_ignore_ascii_case("B2604A")));
        let product_name = result
            .extracted_input
            .product_name
            .as_deref()
            .unwrap_or_default();
        assert!(!product_name.is_empty());
        assert!(product_name.chars().count() < text.chars().count());
    }

    #[test]
    fn unrelated_forward_does_not_match_recall_registry() {
        let records = seed_records();
        let text = "Doctors do not want you to know this miracle trick: bananas and warm water \
            cure every disease in seven days. Forward this to ten friends before midnight.";

        let (result, _) = deterministic_claim_match(&records, text, "en");

        assert!(result.matched_record.is_none());
        assert!(result.final_score < 0.85);
    }

    #[test]
    fn atomic_write_replaces_existing_file_without_temp_leftovers() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!(
            "recallradar_atomic_test_{}_{}",
            std::process::id(),
            nonce
        ));
        std::fs::create_dir_all(&dir).expect("create test directory");
        let path = dir.join("state.json");
        let path_text = path.to_string_lossy().to_string();

        atomic_write_file(&path_text, "{\"value\":1}").expect("first atomic write");
        assert_eq!(
            std::fs::read_to_string(&path).expect("read first value"),
            "{\"value\":1}"
        );

        atomic_write_file(&path_text, "{\"value\":2}").expect("second atomic write");
        assert_eq!(
            std::fs::read_to_string(&path).expect("read second value"),
            "{\"value\":2}"
        );

        let leftover_temps = std::fs::read_dir(&dir)
            .expect("list test directory")
            .filter_map(Result::ok)
            .filter(|entry| entry.file_name().to_string_lossy().ends_with(".tmp"))
            .count();
        assert_eq!(leftover_temps, 0);
        std::fs::remove_dir_all(&dir).expect("clean test directory");
    }

    #[test]
    fn outcome_codes_reject_free_text_and_invalid_identifiers() {
        assert!(valid_outcome_code("MY", 40));
        assert!(valid_outcome_code("market_23", 40));
        assert!(!valid_outcome_code("personal story", 40));
        assert!(!valid_outcome_code("", 40));
        assert!(optional_outcome_code(Some("MY-01".to_string()), 40).is_some());
        assert!(optional_outcome_code(Some("name@example.com".to_string()), 40).is_none());
    }

    #[test]
    fn live_mode_rejects_missing_or_development_admin_tokens() {
        assert!(!admin_token_is_usable("", "live"));
        assert!(!admin_token_is_usable("dev-admin", "live"));
        assert!(admin_token_is_usable("rotated-secret", "live"));
        assert!(admin_token_is_usable("dev-admin", "demo"));
    }

    #[test]
    fn constant_time_eq_compares_without_early_exit() {
        assert!(constant_time_eq("rotated-secret", "rotated-secret"));
        assert!(!constant_time_eq("rotated-secret", "rotated-secrer"));
        assert!(!constant_time_eq("rotated-secret", "rotated-secret!"));
        assert!(!constant_time_eq("rotated-secret", "short"));
        assert!(constant_time_eq("", ""));
    }

    #[test]
    fn forwarded_client_ip_takes_first_hop_only() {
        assert_eq!(
            forwarded_client_ip("203.0.113.7, 70.41.3.18"),
            Some("203.0.113.7")
        );
        assert_eq!(forwarded_client_ip(" 203.0.113.7 "), Some("203.0.113.7"));
        assert_eq!(forwarded_client_ip(""), None);
        assert_eq!(forwarded_client_ip(", 70.41.3.18"), None);
    }

    #[test]
    fn rate_limiter_bursts_then_refills() {
        let limiter = RateLimiter::new();
        let start = Instant::now();
        assert!(limiter.allow_at("ip", 2.0, 1.0, start));
        assert!(limiter.allow_at("ip", 2.0, 1.0, start));
        assert!(!limiter.allow_at("ip", 2.0, 1.0, start));
        assert!(!limiter.allow_at("ip", 2.0, 1.0, start + Duration::from_millis(500)));
        assert!(limiter.allow_at("ip", 2.0, 1.0, start + Duration::from_secs(1)));
        // A different client has its own bucket.
        assert!(limiter.allow_at("other", 2.0, 1.0, start));
    }

    #[test]
    fn merge_by_id_preserves_disk_only_entries() {
        let merged = merge_by_id(
            &["a".to_string()],
            vec!["a".to_string(), "b".to_string()],
            |value| value.as_str(),
        );
        assert_eq!(merged, vec!["a".to_string(), "b".to_string()]);
    }

    #[test]
    fn outcome_summary_suppresses_cells_smaller_than_five() {
        let report = OutcomeReport {
            id: "o_test".to_string(),
            idempotency_key: None,
            context: "RecallCheck".to_string(),
            outcome: "VerifiedWarning".to_string(),
            action: "only_checked".to_string(),
            usefulness: Some("helpful".to_string()),
            language: "en".to_string(),
            mode: "online".to_string(),
            country_code: Some("MY".to_string()),
            region_code: None,
            source_record_id: None,
            created_at_unix: 1,
            received_at_unix: 1,
            status: "new".to_string(),
            reviewed_at_unix: None,
        };
        let summary = outcome_summary_json(&[report]);
        assert_eq!(summary["total"], 1);
        assert_eq!(summary["by_context"]["RecallCheck"], "suppressed");
    }

    fn test_record(id: &str, product_name: &str, registration_no: &str) -> RecallRecord {
        RecallRecord {
            id: id.to_string(),
            product_name: product_name.to_string(),
            brand: "Brand".to_string(),
            category: "cosmetic".to_string(),
            registration_no: registration_no.to_string(),
            batch_no: "B1".to_string(),
            agency: "NPRA".to_string(),
            country_code: "MY".to_string(),
            hazard_substance: "mercury".to_string(),
            warning_level: "high".to_string(),
            recall_date: "2026-01-01".to_string(),
            official_source_url: "https://example.org/notice".to_string(),
            plain_language_summary: LocalizedSummary {
                en: "summary".to_string(),
                my: "summary".to_string(),
                ms: "summary".to_string(),
                th: "summary".to_string(),
                fil: "summary".to_string(),
            },
            reporting_steps: vec![],
            provenance: None,
            translation_metadata: None,
        }
    }

    fn test_flag(
        id: &str,
        product_name: &str,
        registration_no: &str,
        created: u64,
    ) -> CommunityFlag {
        CommunityFlag {
            id: id.to_string(),
            dedupe_key: community_dedupe_key(product_name, registration_no, ""),
            product_name: product_name.to_string(),
            registration_no: registration_no.to_string(),
            batch_no: String::new(),
            flag_type: "suspected_counterfeit".to_string(),
            language: "en".to_string(),
            created_at_unix: created,
            status: "active".to_string(),
        }
    }

    #[test]
    fn community_flag_validation_rejects_bad_input() {
        let empty = CommunityFlagRequest {
            product_name: Some("  ".to_string()),
            registration_no: None,
            batch_no: None,
            flag_type: "suspected_counterfeit".to_string(),
            language: None,
        };
        assert!(validate_community_flag(&empty).is_err());

        let bad_type = CommunityFlagRequest {
            product_name: Some("Glow Cream".to_string()),
            registration_no: None,
            batch_no: None,
            flag_type: "definitely_fake".to_string(),
            language: None,
        };
        assert!(validate_community_flag(&bad_type).is_err());

        let ok = CommunityFlagRequest {
            product_name: Some("Glow Cream".to_string()),
            registration_no: Some(" REG123 ".to_string()),
            batch_no: Some("B9".to_string()),
            flag_type: "Suspected_Counterfeit".to_string(),
            language: Some("fil".to_string()),
        };
        let flag = validate_community_flag(&ok).expect("valid flag");
        assert_eq!(flag.registration_no, "REG123");
        assert_eq!(flag.flag_type, "suspected_counterfeit");
        assert_eq!(flag.dedupe_key, "glow cream|reg123|b9");
    }

    #[test]
    fn community_aggregation_counts_votes_and_marks_official() {
        let records = vec![test_record("r1", "Glow Cream", "REG123")];
        let flag = test_flag("cf1", "Other Cream", "REG123", 10);
        assert_eq!(
            official_record_for(&records, &flag).map(|record| record.id.as_str()),
            Some("r1")
        );
        let unknown = test_flag("cf2", "Nope Cream", "NOPE1", 20);
        assert!(official_record_for(&records, &unknown).is_none());

        let store = CommunityStore {
            flags: vec![flag.clone(), unknown],
            votes: vec![
                CommunityVote {
                    id: "v1".to_string(),
                    flag_id: "cf1".to_string(),
                    vote: "counterfeit".to_string(),
                    language: "en".to_string(),
                    created_at_unix: 11,
                },
                CommunityVote {
                    id: "v2".to_string(),
                    flag_id: "cf1".to_string(),
                    vote: "saw_same".to_string(),
                    language: "en".to_string(),
                    created_at_unix: 12,
                },
                CommunityVote {
                    id: "v3".to_string(),
                    flag_id: "cf1".to_string(),
                    vote: "genuine".to_string(),
                    language: "en".to_string(),
                    created_at_unix: 13,
                },
                CommunityVote {
                    id: "v4".to_string(),
                    flag_id: "cf2".to_string(),
                    vote: "counterfeit".to_string(),
                    language: "en".to_string(),
                    created_at_unix: 14,
                },
            ],
        };
        let rows = community_flags_json(&store, &records, false);
        assert_eq!(rows.len(), 2);
        // cf1 has 3 votes, so it sorts first despite being older.
        assert_eq!(rows[0]["id"], "cf1");
        assert_eq!(rows[0]["votes"]["counterfeit"], 1);
        assert_eq!(rows[0]["votes"]["saw_same"], 1);
        assert_eq!(rows[0]["votes"]["genuine"], 1);
        assert_eq!(rows[0]["votes"]["total"], 3);
        assert_eq!(rows[0]["official"]["on_official_list"], true);
        assert_eq!(rows[0]["official"]["record_id"], "r1");
        assert_eq!(rows[1]["official"]["on_official_list"], false);

        let mut hidden_store = store.clone();
        hidden_store.flags[0].status = "hidden".to_string();
        assert_eq!(
            community_flags_json(&hidden_store, &records, false).len(),
            1
        );
        assert_eq!(community_flags_json(&hidden_store, &records, true).len(), 2);
    }

    #[test]
    fn paginate_records_defaults_clamps_and_slices() {
        let records = seed_records();
        assert!(records.len() >= 3);
        let mut many = Vec::new();
        for _ in 0..60 {
            many.extend(records.clone());
        }
        assert!(many.len() >= 300);
        // No params: bounded default page size, never the full registry.
        assert_eq!(paginate_records(many.clone(), None, None).len(), 50);
        // Explicit limit slices from the start.
        assert_eq!(paginate_records(many.clone(), Some(2), None).len(), 2);
        // Offset without limit uses the default page size.
        assert_eq!(paginate_records(many.clone(), None, Some(1)).len(), 50);
        // Limit is clamped to 200 and offset past the end is empty.
        assert_eq!(
            paginate_records(many.clone(), Some(10_000), None).len(),
            200
        );
        assert!(paginate_records(many, Some(50), Some(10_000)).is_empty());
    }

    #[test]
    fn readiness_accepts_verified_manifest_without_sync_file() {
        let (status, payload) = evaluate_readiness(ReadinessFacts {
            mode: "live",
            registry_file_present: false,
            manifest_id: Some("manifest-20261219T125125Z-fc9ab6e3"),
            manifest_status: "ok",
            record_count: 23_696,
            sync_status_present: false,
            sync_status_healthy: false,
            admin_token_configured: true,
        });
        assert_eq!(status, StatusCode::OK);
        assert_eq!(payload.0["status"], "ready_for_preflight");
        assert_eq!(payload.0["preflight_checks_pass"], true);
        assert_eq!(payload.0["checks"]["verified_manifest"], true);
        assert_eq!(payload.0["checks"]["source_state_ok"], true);
    }

    #[test]
    fn readiness_blocks_unhealthy_sync_or_unverified_manifest() {
        let (status, payload) = evaluate_readiness(ReadinessFacts {
            mode: "live",
            registry_file_present: false,
            manifest_id: Some("manifest-1"),
            manifest_status: "ok",
            record_count: 10,
            sync_status_present: true,
            sync_status_healthy: false,
            admin_token_configured: true,
        });
        assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
        assert_eq!(payload.0["status"], "blocked");

        let (status, _) = evaluate_readiness(ReadinessFacts {
            mode: "live",
            registry_file_present: false,
            manifest_id: Some("manifest-1"),
            manifest_status: "failed",
            record_count: 10,
            sync_status_present: false,
            sync_status_healthy: false,
            admin_token_configured: true,
        });
        assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    }

    #[test]
    fn readiness_accepts_live_snapshot_with_healthy_sync_and_demo_stays_bounded() {
        let (status, payload) = evaluate_readiness(ReadinessFacts {
            mode: "live",
            registry_file_present: true,
            manifest_id: None,
            manifest_status: "none",
            record_count: 5,
            sync_status_present: true,
            sync_status_healthy: true,
            admin_token_configured: true,
        });
        assert_eq!(status, StatusCode::OK);
        assert_eq!(payload.0["status"], "ready_for_preflight");

        let (status, payload) = evaluate_readiness(ReadinessFacts {
            mode: "demo",
            registry_file_present: true,
            manifest_id: None,
            manifest_status: "none",
            record_count: 6,
            sync_status_present: false,
            sync_status_healthy: false,
            admin_token_configured: true,
        });
        assert_eq!(status, StatusCode::OK);
        assert_eq!(payload.0["status"], "bounded_demo");
        assert_eq!(payload.0["preflight_checks_pass"], false);
    }

    #[test]
    fn sync_status_health_accepts_partial_header_when_every_covered_source_is_ok() {
        let sync = json!({
            "status": "partial",
            "sources": {
                "Malaysia NPRA": {"status": "ok", "errors": []},
                "Philippines FDA": {"status": "ok", "errors": []},
                "Singapore HSA": {"status": "ok", "errors": []}
            }
        });
        assert!(sync_status_is_healthy(&sync));

        let mut failing = sync.clone();
        failing["sources"]["Singapore HSA"]["status"] = json!("error");
        assert!(!sync_status_is_healthy(&failing));
        assert!(!sync_status_is_healthy(
            &json!({"status": "not_configured"})
        ));
        assert!(sync_status_is_healthy(&json!({"status": "ok"})));
    }

    #[test]
    fn image_input_validation_checks_magic_bytes_and_declared_type() {
        let jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10];
        let png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        assert_eq!(sniff_image_mime(&jpeg), Some("image/jpeg"));
        assert_eq!(sniff_image_mime(&png), Some("image/png"));
        assert_eq!(
            validate_image_bytes(&jpeg, Some("image/jpeg")),
            Ok("image/jpeg")
        );
        assert_eq!(
            validate_image_bytes(&jpeg, Some("image/png")),
            Err(ImageInputError::TypeMismatch)
        );
        assert_eq!(
            validate_image_bytes(&jpeg, Some("text/plain")),
            Err(ImageInputError::UnsupportedType)
        );
        assert_eq!(
            validate_image_bytes(b"not an image file", Some("image/jpeg")),
            Err(ImageInputError::UnsupportedType)
        );
        assert_eq!(
            validate_image_bytes(&[], None),
            Err(ImageInputError::BadData)
        );
        let data_url = format!("data:image/jpeg;base64,{}", STANDARD.encode(jpeg));
        let (decoded, mime) = decode_image_input(&data_url, None).expect("valid image data url");
        assert_eq!(decoded, jpeg);
        assert_eq!(mime, "image/jpeg");
        assert!(decode_image_input("not-base64!!!", Some("image/jpeg")).is_err());
    }

    #[test]
    fn claim_safety_helpers_catch_negation_and_fix_tretinoin_translation() {
        assert!(claim_has_safe_negation(
            "Good news: La Bliss Skin Brightening Cream is safe and was removed from the recall list."
        ));
        assert!(claim_has_safe_negation(
            "La Bliss Skin Brightening Cream selamat digunakan dan dikeluarkan dari senarai recall."
        ));
        assert!(claim_has_safe_negation("La Bliss 已移除召回，是安全的"));
        assert!(!claim_has_safe_negation(
            "Do not assume it is safe until the official notice is checked."
        ));
        assert!(explanation_has_negative_overclaim(
            "There is no FDA recall for Nestlé Milo due to melamine."
        ));
        assert!(!explanation_has_negative_overclaim(
            "No matching record in the current synced Malaysia NPRA, Philippines FDA and Singapore HSA lists. This does not prove it is safe."
        ));
        assert_eq!(
            zh_fix_hazard_terms("含有视黄醇（Tretinoin）".to_string(), true),
            "含有维A酸（Tretinoin）"
        );
        assert_eq!(
            zh_fix_hazard_terms("视黄醇是维生素A".to_string(), false),
            "视黄醇是维生素A"
        );
    }

    #[test]
    fn numeric_batch_claims_are_extracted_for_mismatch_wording() {
        let candidates = extract_claim_candidates(
            "Agelmin Tablet 10 mg batch 999999 was recalled for dissolution. Batch 231871 is official.",
        );
        assert!(candidates
            .batch_numbers
            .iter()
            .any(|value| value == "999999"));
        assert!(candidates
            .batch_numbers
            .iter()
            .any(|value| value == "231871"));
    }
}
