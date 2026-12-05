mod a2ui;
mod bots;
mod db;
mod evidence_passport;
mod groq;
mod matcher;
mod models;
mod registry;

use std::convert::Infallible;
use std::io::Write;
use std::net::SocketAddr;
use std::path::Path;
use std::sync::{Arc, OnceLock};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use regex::Regex;

use axum::{
    body::Bytes,
    extract::{DefaultBodyLimit, Multipart, Path as AxumPath, Query, Request, State},
    http::{header, HeaderMap, HeaderValue, Method, StatusCode},
    middleware::Next,
    response::{Html, IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::Deserialize;
use serde_json::{json, Value};
use tokio::sync::RwLock;
use tower::limit::ConcurrencyLimitLayer;
use tower_http::{cors::CorsLayer, services::ServeDir};
use tracing::{info, warn};

use crate::a2ui::{A2uiChatRequest, A2uiChatResponse};
use crate::matcher::match_against_registry;
use crate::models::{
    AdminState, ClaimVerificationResponse, ExplainRequest, ExplainResponse, MatchResponse,
    OutcomeReport, OutcomeReportRequest, OutcomeReportStatusRequest, RecallRecord, RecordReport,
    RecordReportRequest, ReportStatusRequest, ScanInput, VerifyClaimRequest,
};
use crate::registry::RecallRegistry;

const DATA_FILE: &str = "data/asean_recalls.json";
const LIVE_DATA_FILE: &str = "data/live_recalls.json";
const ADMIN_STATE_FILE: &str = "data/admin_state.json";
const SYNC_STATUS_FILE: &str = "data/sync_status.json";
const REPORTS_FILE: &str = "data/record_reports.json";
const OUTCOME_REPORTS_FILE: &str = "data/outcome_reports.json";
const SMALL_JSON_BODY_LIMIT: usize = 64 * 1024;
const TEXT_BODY_LIMIT: usize = 128 * 1024;
const EXPENSIVE_CONCURRENCY_LIMIT: usize = 4;
const REPORT_CONCURRENCY_LIMIT: usize = 16;

async fn browser_error_page(request: Request, next: Next) -> Response {
    let path = request.uri().path();
    let is_page = matches!(*request.method(), Method::GET | Method::HEAD)
        && path != "/api"
        && !path.starts_with("/api/")
        && (request
            .headers()
            .get("sec-fetch-dest")
            .is_some_and(|dest| dest == "document")
            || request
                .headers()
                .get(header::ACCEPT)
                .and_then(|value| value.to_str().ok())
                .is_some_and(|accept| accept.contains("text/html")));
    let is_head = request.method() == Method::HEAD;
    let response = next.run(request).await;
    if !is_page {
        return response;
    }
    let status = response.status();
    let template = if status == StatusCode::NOT_FOUND {
        "frontend/status/not-found.html"
    } else if status.is_server_error() {
        "frontend/status/server-error.html"
    } else {
        return response;
    };
    match tokio::fs::read_to_string(template).await {
        Ok(html) => (
            status,
            [(header::CACHE_CONTROL, "no-store")],
            Html(if is_head { String::new() } else { html }),
        )
            .into_response(),
        Err(_) => response,
    }
}

async fn security_headers(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    headers.insert(
        header::HeaderName::from_static("permissions-policy"),
        HeaderValue::from_static("camera=(self), microphone=(), geolocation=()"),
    );
    response
}

async fn api_no_store(request: Request, next: Next) -> Response {
    let is_api = request.uri().path().starts_with("/api/");
    let mut response = next.run(request).await;
    if is_api && !response.headers().contains_key(header::CACHE_CONTROL) {
        response
            .headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    response
}

/// Emit a privacy-minimized completion record for API operations.
///
/// The log deliberately excludes query strings, headers, request bodies, and response bodies.
async fn api_request_observability(request: Request, next: Next) -> Response {
    let method = request.method().clone();
    let path = request.uri().path().to_string();
    let started = Instant::now();
    let response = next.run(request).await;
    if path.starts_with("/api/") {
        info!(
            method = %method,
            path = %path,
            status = response.status().as_u16(),
            duration_ms = started.elapsed().as_secs_f64() * 1000.0,
            "api request completed"
        );
    }
    response
}

#[derive(Clone)]
struct AppState {
    registry: Arc<RwLock<RecallRegistry>>,
    admin_state: Arc<RwLock<AdminState>>,
    report_lock: Arc<tokio::sync::Mutex<()>>,
    report_db: Option<db::ReportRepository>,
    http_client: reqwest::Client,
}

#[derive(Debug, Deserialize)]
struct RecallFilterQuery {
    agency: Option<String>,
    category: Option<String>,
    q: Option<String>,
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

const COVERED_AGENCIES: [(&str, &str); 4] = [
    ("Myanmar FDA", "MM"),
    ("Malaysia NPRA", "MY"),
    ("Philippines FDA", "PH"),
    ("Singapore HSA", "SG"),
];

fn source_coverage_json(registry: &RecallRegistry) -> Value {
    let sync = sync_status_json();
    let demo_data = data_mode() == "demo";
    let source_states = sync
        .get("sources")
        .or_else(|| sync.get("agencies"))
        .and_then(Value::as_object);
    let global_status = sync
        .get("status")
        .and_then(Value::as_str)
        .unwrap_or("not_configured");
    let global_last_run = sync.get("last_run_unix").and_then(Value::as_u64);
    let all_records = registry.all();

    Value::Array(
        COVERED_AGENCIES
            .iter()
            .map(|(agency, country_code)| {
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

fn admin_token() -> String {
    env_or("ADMIN_TOKEN", "dev-admin")
}

fn admin_token_is_usable(configured_token: &str, mode: &str) -> bool {
    !configured_token.trim().is_empty()
        && !(mode.eq_ignore_ascii_case("live") && configured_token.trim() == "dev-admin")
}

fn admin_authorized(headers: &HeaderMap) -> bool {
    headers
        .get("x-admin-token")
        .and_then(|value| value.to_str().ok())
        .filter(|_| admin_token_is_usable(&admin_token(), &data_mode()))
        .map(|value| value.trim() == admin_token())
        .unwrap_or(false)
}

fn cors_layer() -> CorsLayer {
    if data_mode() != "live" {
        return CorsLayer::permissive();
    }
    let origin = env_or("CORS_ORIGIN", "");
    if origin.is_empty() {
        CorsLayer::new()
    } else {
        CorsLayer::new().allow_origin(
            origin
                .parse::<HeaderValue>()
                .expect("CORS_ORIGIN must be a valid origin"),
        )
    }
}

fn unauthorized() -> (StatusCode, Json<Value>) {
    (
        StatusCode::UNAUTHORIZED,
        Json(json!({ "error": "Invalid or missing X-Admin-Token header." })),
    )
}

async fn admin_no_store(
    request: axum::http::Request<axum::body::Body>,
    next: axum::middleware::Next,
) -> axum::response::Response {
    let mut response = next.run(request).await;
    response.headers_mut().insert(
        axum::http::header::CACHE_CONTROL,
        axum::http::HeaderValue::from_static("no-store, private"),
    );
    response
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
        ".{}.{}.{}.tmp",
        file_name,
        std::process::id(),
        nonce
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

fn load_registry(admin: &AdminState) -> Result<RecallRegistry, String> {
    RecallRegistry::load_filtered(registry_path(), &admin.delisted_ids)
}

async fn reload_registry(state: &AppState) -> Result<(), String> {
    let admin = state.admin_state.read().await.clone();
    let registry = load_registry(&admin)?;
    *state.registry.write().await = registry;
    Ok(())
}

fn data_meta_json(registry: &RecallRegistry) -> Value {
    json!({
        "record_count": registry.len(),
        "last_synced_unix": registry.last_synced_unix(),
        "data_mode": data_mode(),
        "source_label": data_source_label(),
        "source_path": registry.source_path(),
        "default_lang": env_or("DEFAULT_LANG", "en"),
        "agencies": registry.agencies(),
        "source_coverage": source_coverage_json(registry),
    })
}

fn data_quality_json(registry: &RecallRegistry) -> Value {
    let records = registry.all();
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

fn load_record_reports() -> Vec<RecordReport> {
    std::fs::read_to_string(REPORTS_FILE)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn save_record_reports(reports: &[RecordReport]) -> Result<(), String> {
    let raw = serde_json::to_string_pretty(reports).map_err(|error| error.to_string())?;
    atomic_write_file(REPORTS_FILE, &raw)
        .map_err(|error| format!("Failed to save record reports: {}", error))
}

fn load_outcome_reports() -> Vec<OutcomeReport> {
    std::fs::read_to_string(OUTCOME_REPORTS_FILE)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn save_outcome_reports(reports: &[OutcomeReport]) -> Result<(), String> {
    let raw = serde_json::to_string_pretty(reports).map_err(|error| error.to_string())?;
    atomic_write_file(OUTCOME_REPORTS_FILE, &raw)
        .map_err(|error| format!("Failed to save outcome reports: {}", error))
}

async fn health(State(state): State<AppState>) -> Json<Value> {
    let registry = state.registry.read().await;
    Json(json!({
        "status": "ok",
        "service": "recallradar-asean",
        "records_loaded": registry.len(),
        "last_synced_unix": registry.last_synced_unix(),
        "data_mode": data_mode(),
    }))
}

async fn readiness(State(state): State<AppState>) -> impl IntoResponse {
    let mode = data_mode();
    let registry = state.registry.read().await;
    let snapshot_present = Path::new(registry_path()).is_file();
    let sync_status_present = Path::new(SYNC_STATUS_FILE).is_file();
    let sync_status_healthy =
        sync_status_json().get("status").and_then(Value::as_str) == Some("ok");
    let admin_token_configured =
        admin_token_is_usable(&std::env::var("ADMIN_TOKEN").unwrap_or_default(), &mode);
    let live_checks_pass = mode == "live"
        && snapshot_present
        && sync_status_present
        && sync_status_healthy
        && registry.len() > 0
        && admin_token_configured;
    let payload = json!({
        "status": if mode == "demo" { "bounded_demo" } else if live_checks_pass { "ready_for_preflight" } else { "blocked" },
        "scope": "deployment_preflight_only",
        "preflight_checks_pass": live_checks_pass,
        "checks": {
            "live_mode": mode == "live",
            "registry_snapshot_present": snapshot_present,
            "registry_non_empty": registry.len() > 0,
            "sync_status_present": sync_status_present,
            "sync_status_healthy": sync_status_healthy,
            "admin_token_configured": admin_token_configured,
        },
        "note": "Passing these checks does not establish source completeness, safety, clinical efficacy, emergency response capability, or national/global readiness."
    });
    let http_status = if mode == "live" && !live_checks_pass {
        StatusCode::SERVICE_UNAVAILABLE
    } else {
        StatusCode::OK
    };
    (http_status, Json(payload))
}

async fn meta(State(state): State<AppState>) -> Json<Value> {
    let registry = state.registry.read().await;
    Json(data_meta_json(&registry))
}

async fn list_recalls(
    State(state): State<AppState>,
    Query(params): Query<RecallFilterQuery>,
) -> Json<Vec<RecallRecord>> {
    let registry = state.registry.read().await;
    Json(registry.filter(
        params.agency.as_deref(),
        params.category.as_deref(),
        params.q.as_deref(),
    ))
}

async fn run_match(
    State(state): State<AppState>,
    Json(input): Json<ScanInput>,
) -> Json<MatchResponse> {
    let records = state.registry.read().await.all();
    Json(match_against_registry(&input, &records))
}

#[derive(Deserialize)]
struct MarketQuestion {
    question: String,
    current: Value,
}

async fn market_query(
    State(state): State<AppState>,
    Json(input): Json<MarketQuestion>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let question = input.question.trim();
    if question.is_empty()
        || question.chars().count() > 400
        || !groq::valid_market_filters(&input.current)
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error":"Use a question of 1–400 characters and valid market filters."})),
        ));
    }
    // Only send the four public filter identifiers to the provider.
    let mut current = json!({});
    for key in ["event", "item", "market", "compare"] {
        current[key] = input.current[key].clone();
    }
    groq::plan_market_query(&state.http_client, question, &current)
        .await
        .map(Json)
        .map_err(|message| {
            (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({"error": message})),
            )
        })
}

async fn parse_label_text(
    State(state): State<AppState>,
    Json(req): Json<ParseTextRequest>,
) -> Json<MatchResponse> {
    let extracted =
        groq::extract_fields_from_text(&state.http_client, &req.raw_text, req.lang).await;
    let records = state.registry.read().await.all();
    Json(match_against_registry(&extracted, &records))
}

async fn extract_label_fields(
    state: &AppState,
    req: ScanJsonRequest,
) -> Result<ScanInput, (StatusCode, Json<Value>)> {
    let cleaned = req
        .image_base64
        .split(',')
        .next_back()
        .unwrap_or(&req.image_base64)
        .trim();
    let bytes = STANDARD.decode(cleaned).map_err(|e| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": format!("Invalid base64 image data: {}", e) })),
        )
    })?;
    let mime = req.mime_type.unwrap_or_else(|| "image/jpeg".to_string());

    groq::extract_label_from_image(&state.http_client, &bytes, &mime, req.lang)
        .await
        .map_err(|msg| {
            (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({ "error": msg })),
            )
        })
}

async fn scan_label_fields(
    State(state): State<AppState>,
    Json(req): Json<ScanJsonRequest>,
) -> Result<Json<ScanInput>, (StatusCode, Json<Value>)> {
    extract_label_fields(&state, req).await.map(Json)
}

async fn scan_label_json(
    State(state): State<AppState>,
    Json(req): Json<ScanJsonRequest>,
) -> Result<Json<MatchResponse>, (StatusCode, Json<Value>)> {
    let extracted = extract_label_fields(&state, req).await?;
    let records = state.registry.read().await.all();
    Ok(Json(match_against_registry(&extracted, &records)))
}

async fn scan_label_image(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> Result<Json<MatchResponse>, (StatusCode, Json<Value>)> {
    let mut image_bytes: Option<Vec<u8>> = None;
    let mut mime_type = "image/jpeg".to_string();
    let mut lang: Option<String> = None;

    while let Ok(Some(field)) = multipart.next_field().await {
        let name = field.name().unwrap_or_default().to_string();
        if name == "lang" {
            if let Ok(text) = field.text().await {
                lang = Some(text);
            }
        } else if name == "image" {
            if let Some(ct) = field.content_type() {
                mime_type = ct.to_string();
            }
            match field.bytes().await {
                Ok(bytes) => image_bytes = Some(bytes.to_vec()),
                Err(e) => {
                    return Err((
                        StatusCode::BAD_REQUEST,
                        Json(json!({ "error": format!("Failed to read uploaded image: {}", e) })),
                    ));
                }
            }
        }
    }

    let bytes = image_bytes.ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Missing 'image' file field in multipart upload." })),
        )
    })?;

    let extracted = groq::extract_label_from_image(&state.http_client, &bytes, &mime_type, lang)
        .await
        .map_err(|msg| {
            (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({ "error": msg })),
            )
        })?;

    let records = state.registry.read().await.all();
    Ok(Json(match_against_registry(&extracted, &records)))
}

async fn explain(
    State(state): State<AppState>,
    Json(req): Json<ExplainRequest>,
) -> Json<ExplainResponse> {
    Json(groq::explain_verdict(&state.http_client, &req).await)
}

async fn a2ui_chat(
    State(state): State<AppState>,
    Json(req): Json<A2uiChatRequest>,
) -> Json<A2uiChatResponse> {
    let registry = state.registry.read().await.clone();
    Json(a2ui::handle_chat(&req, &registry, &state.http_client).await)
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
        if candidate_has_digit_and_letter(&cleaned) {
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

    let mut best: Option<MatchResponse> = None;
    for input in attempts {
        let result = match_against_registry(&input, records);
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

async fn verify_claim(
    State(state): State<AppState>,
    Json(req): Json<VerifyClaimRequest>,
) -> Result<Json<ClaimVerificationResponse>, (StatusCode, Json<Value>)> {
    let lang = req.lang.as_deref().unwrap_or("en").to_string();
    let mut text = req.text.unwrap_or_default().trim().to_string();

    if let Some(image) = req
        .image_base64
        .as_deref()
        .filter(|value| !value.trim().is_empty())
    {
        let cleaned = image.split(',').next_back().unwrap_or(image).trim();
        let bytes = STANDARD.decode(cleaned).map_err(|error| {
            (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": format!("Invalid base64 image data: {}", error) })),
            )
        })?;
        let mime = req.mime_type.unwrap_or_else(|| "image/jpeg".to_string());
        match groq::transcribe_message_image(&state.http_client, &bytes, &mime).await {
            Ok(transcribed) => {
                if text.is_empty() {
                    text = transcribed;
                } else {
                    text = format!("{}\n\n{}", text, transcribed);
                }
            }
            Err(error) => {
                if text.is_empty() {
                    return Err((
                        StatusCode::SERVICE_UNAVAILABLE,
                        Json(json!({ "error": error })),
                    ));
                }
            }
        }
    }

    if text.trim().is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Paste a message or upload a screenshot first." })),
        ));
    }
    const MAX_CLAIM_TEXT_CHARS: usize = 8_000;
    if text.chars().count() > MAX_CLAIM_TEXT_CHARS {
        text = text.chars().take(MAX_CLAIM_TEXT_CHARS).collect();
    }

    let records = state.registry.read().await.all();

    if let Ok(mut analysis) = groq::verify_claim(&state.http_client, &records, &text, &lang).await {
        if matches!(analysis.verdict.as_str(), "VERIFIED" | "PARTIAL")
            && analysis.matched_record_id.is_none()
        {
            analysis.verdict = "UNVERIFIED".to_string();
        }
        let matched_record = analysis
            .matched_record_id
            .as_ref()
            .and_then(|id| records.iter().find(|record| &record.id == id).cloned());
        let source = format!("groq:{}", env_or("GROQ_MODEL", "openai/gpt-oss-120b"));
        return Ok(Json(ClaimVerificationResponse {
            verdict: analysis.verdict,
            title: analysis.title,
            explanation: analysis.explanation,
            matched_record,
            extracted_text: text,
            share_correction: analysis.share_correction,
            source,
            confidence: analysis.confidence,
        }));
    }

    let (fallback, candidates) = deterministic_claim_match(&records, &text, &lang);
    let matched_record = fallback.matched_record.clone();
    let detail_hint = if lang != "fil"
        && (!candidates.registration_numbers.is_empty() || !candidates.batch_numbers.is_empty())
    {
        " Registration and batch details from the message were used for matching."
    } else {
        ""
    };
    let (verdict, title, explanation, share_correction) = if let Some(ref record) = matched_record {
        (
            "PARTIAL".to_string(),
            if lang == "fil" {
                "May nakitang opisyal na recall — beripikahin ang detalye".to_string()
            } else {
                "Official recall found — verify the claim details".to_string()
            },
            if lang == "fil" {
                format!(
                    "Binabanggit ng mensaheng ito ang produktong nasa opisyal na tala ng recall ng {} ({}). Hindi awtomatikong napatunayan ang eksaktong pahayag. Tingnan ang opisyal na abiso bago ito ibahagi.",
                    record.agency, record.hazard_substance
                )
            } else {
                format!(
                    "This message mentions a product that appears on an official {} recall list ({}). The exact wording of the forwarded claim could not be verified automatically. Check the official notice before sharing.",
                    record.agency, record.hazard_substance
                )
            },
            crate::a2ui::build_family_share_text(record, &lang),
        )
    } else if lang == "fil" {
        (
            "UNVERIFIED".to_string(),
            "Walang nahanap na opisyal na tugma".to_string(),
            "Walang tala sa naka-sync na listahan ng ASEAN na tumugma sa mensaheng ito. Hindi nito pinatutunayan kung totoo o mali ang mensahe. Tingnan ang orihinal na pinagmulan at ang pambansang FDA.".to_string(),
            "Walang nahanap na opisyal na tugma sa naka-sync na listahan ng recall sa ASEAN. Huwag ibahagi bilang katotohanan ang babalang hindi pa beripikado. Tingnan ang opisyal na pinagmulan ng FDA.".to_string(),
        )
    } else {
        (
            "UNVERIFIED".to_string(),
            "No official match found".to_string(),
            "No record in the synced ASEAN lists matched this message. This does not prove the message is true or false. Check the original source and your national FDA."
                .to_string(),
            "No official match was found in the synced ASEAN recall lists. Do not share unverified warnings as fact. Check the official FDA source."
                .to_string(),
        )
    };

    Ok(Json(ClaimVerificationResponse {
        verdict,
        title,
        explanation: format!("{}{}", explanation, detail_hint),
        matched_record,
        extracted_text: text,
        share_correction,
        source: "deterministic-fallback".to_string(),
        confidence: fallback.final_score,
    }))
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

    let raw_records = std::fs::read_to_string(registry_path()).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": format!("Could not read registry: {}", error) })),
        )
    })?;
    let records: Vec<RecallRecord> = serde_json::from_str(&raw_records).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": format!("Could not parse registry: {}", error) })),
        )
    })?;
    if !records.iter().any(|record| record.id == record_id) {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "That recall record is no longer available." })),
        ));
    }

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

fn valid_outcome_code(value: &str, max_chars: usize) -> bool {
    !value.is_empty()
        && value.chars().count() <= max_chars
        && value
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '_' | '-'))
}

fn optional_outcome_code(value: Option<String>, max_chars: usize) -> Option<String> {
    value
        .map(|value| value.trim().to_string())
        .filter(|value| valid_outcome_code(value, max_chars))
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

fn outcome_summary_json(reports: &[OutcomeReport]) -> Value {
    fn count_by<F>(reports: &[OutcomeReport], field: F) -> Value
    where
        F: Fn(&OutcomeReport) -> String,
    {
        let mut counts = std::collections::BTreeMap::<String, usize>::new();
        for report in reports {
            *counts.entry(field(report)).or_default() += 1;
        }
        Value::Object(
            counts
                .into_iter()
                .map(|(key, count)| {
                    (
                        key,
                        if count < 5 {
                            json!("suppressed")
                        } else {
                            json!(count)
                        },
                    )
                })
                .collect(),
        )
    }
    json!({
        "total": reports.len(),
        "by_context": count_by(reports, |report| report.context.clone()),
        "by_outcome": count_by(reports, |report| report.outcome.clone()),
        "by_action": count_by(reports, |report| report.action.clone()),
        "by_usefulness": count_by(reports, |report| report.usefulness.clone().unwrap_or_else(|| "not_rated".to_string())),
        "by_language": count_by(reports, |report| report.language.clone()),
        "by_mode": count_by(reports, |report| report.mode.clone()),
        "by_country": count_by(reports, |report| report.country_code.clone().unwrap_or_else(|| "not_provided".to_string())),
        "by_status": count_by(reports, |report| report.status.clone()),
        "small_cell_threshold": 5,
    })
}

async fn admin_outcome_reports(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _guard = state.report_lock.lock().await;
    let reports = if let Some(database) = &state.report_db {
        database.all_outcomes().await.map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"error": error.to_string()})),
            )
        })?
    } else {
        load_outcome_reports()
    };
    Ok(Json(json!({
        "reports": reports,
        "summary": outcome_summary_json(&reports),
    })))
}

async fn admin_outcome_summary(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _guard = state.report_lock.lock().await;
    let reports = if let Some(database) = &state.report_db {
        database.all_outcomes().await.map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"error": error.to_string()})),
            )
        })?
    } else {
        load_outcome_reports()
    };
    Ok(Json(outcome_summary_json(&reports)))
}

async fn admin_update_outcome_status(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<OutcomeReportStatusRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let status = req.status.trim().to_lowercase();
    if ![
        "new",
        "reviewed",
        "accepted",
        "duplicate",
        "needs_followup",
        "rejected",
    ]
    .contains(&status.as_str())
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Invalid outcome report status." })),
        ));
    }
    let _guard = state.report_lock.lock().await;
    if let Some(database) = &state.report_db {
        let updated = database
            .update_outcome_status(&id, &status, (status != "new").then_some(now_unix() as i64))
            .await
            .map_err(|error| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({"error": error.to_string()})),
                )
            })?;
        if !updated {
            return Err((
                StatusCode::NOT_FOUND,
                Json(json!({ "error": "Outcome report not found." })),
            ));
        }
        return Ok(Json(json!({ "ok": true })));
    }
    let mut reports = load_outcome_reports();
    let Some(report) = reports.iter_mut().find(|report| report.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Outcome report not found." })),
        ));
    };
    report.status = status.clone();
    report.reviewed_at_unix = if status == "new" {
        None
    } else {
        Some(now_unix())
    };
    save_outcome_reports(&reports).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    Ok(Json(json!({ "ok": true })))
}

async fn admin_state_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let admin = state.admin_state.read().await.clone();
    let registry = state.registry.read().await;
    let raw_records: Vec<RecallRecord> = std::fs::read_to_string(registry_path())
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    let records: Vec<Value> = raw_records
        .iter()
        .map(|record| {
            json!({
                "record": record,
                "delisted": admin.delisted_ids.iter().any(|id| id == &record.id),
            })
        })
        .collect();
    let meta = data_meta_json(&registry);
    let quality = data_quality_json(&registry);
    drop(registry);
    let reports = {
        let _guard = state.report_lock.lock().await;
        if let Some(database) = &state.report_db {
            database.all_records().await.map_err(|error| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "error": error.to_string() })),
                )
            })?
        } else {
            load_record_reports()
        }
    };

    Ok(Json(json!({
        "meta": meta,
        "quality": quality,
        "records": records,
        "reports": reports,
        "delisted_ids": admin.delisted_ids,
        "state_updated_unix": admin.last_updated_unix,
        "sync": sync_status_json(),
    })))
}

async fn admin_update_report(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<ReportStatusRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let status = req.status.trim().to_lowercase();
    if !["new", "reviewing", "resolved", "dismissed"].contains(&status.as_str()) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Status must be new, reviewing, resolved, or dismissed." })),
        ));
    }
    let _guard = state.report_lock.lock().await;
    if let Some(database) = &state.report_db {
        let updated = database
            .update_record_status(&id, &status, (status != "new").then_some(now_unix() as i64))
            .await
            .map_err(|error| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({"error": error.to_string()})),
                )
            })?;
        if !updated {
            return Err((
                StatusCode::NOT_FOUND,
                Json(json!({ "error": "Record report not found." })),
            ));
        }
        return Ok(Json(json!({ "ok": true })));
    }
    let mut reports = load_record_reports();
    let Some(report) = reports.iter_mut().find(|report| report.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Record report not found." })),
        ));
    };
    report.status = status.clone();
    report.reviewed_at_unix = if status == "new" {
        None
    } else {
        Some(now_unix())
    };
    save_record_reports(&reports).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    Ok(Json(json!({ "ok": true })))
}

async fn admin_delist(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let mut admin = state.admin_state.read().await.clone();
    if !admin.delisted_ids.contains(&id) {
        admin.delisted_ids.push(id);
    }
    admin.last_updated_unix = now_unix();
    save_admin_state(&admin).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    *state.admin_state.write().await = admin;
    reload_registry(&state).await.map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    Ok(Json(json!({ "ok": true })))
}

async fn admin_approve(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let mut admin = state.admin_state.read().await.clone();
    admin.delisted_ids.retain(|delisted| delisted != &id);
    admin.last_updated_unix = now_unix();
    save_admin_state(&admin).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    *state.admin_state.write().await = admin;
    reload_registry(&state).await.map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    Ok(Json(json!({ "ok": true })))
}

async fn admin_reload(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let admin = state.admin_state.read().await.clone();
    let registry = load_registry(&admin).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let meta = data_meta_json(&registry);
    *state.registry.write().await = registry;
    Ok(Json(json!({ "ok": true, "meta": meta })))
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

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();

    let admin_state = load_admin_state();
    let registry =
        load_registry(&admin_state).expect("Failed to load recall registry for DATA_MODE");
    let report_db = match std::env::var("DATABASE_URL") {
        Ok(url) if !url.trim().is_empty() => Some(
            db::connect_and_migrate(&url)
                .await
                .expect("DATABASE_URL is set but PostgreSQL migrations could not complete"),
        ),
        _ => None,
    };

    let state = AppState {
        registry: Arc::new(RwLock::new(registry)),
        admin_state: Arc::new(RwLock::new(admin_state)),
        report_lock: Arc::new(tokio::sync::Mutex::new(())),
        report_db,
        http_client: reqwest::Client::new(),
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
        .route("/reload", post(admin_reload))
        .route("/reports/:id/status", post(admin_update_report))
        .layer(axum::middleware::from_fn(admin_no_store));

    let app = Router::new()
        .route("/api/health", get(health))
        .route("/api/readiness", get(readiness))
        .route("/api/meta", get(meta))
        .route("/api/monitor/query", post(market_query))
        .route("/api/recalls", get(list_recalls))
        .route(
            "/api/match",
            post(run_match).layer(DefaultBodyLimit::max(SMALL_JSON_BODY_LIMIT)),
        )
        .route(
            "/api/parse-text",
            post(parse_label_text).layer(DefaultBodyLimit::max(TEXT_BODY_LIMIT)),
        )
        .route(
            "/api/scan-json",
            post(scan_label_json).layer(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT)),
        )
        .route("/api/label-fields", post(scan_label_fields))
        .route(
            "/api/scan",
            post(scan_label_image).layer(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT)),
        )
        .route("/api/explain", post(explain))
        .route(
            "/api/a2ui/chat",
            post(a2ui_chat)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(TEXT_BODY_LIMIT)),
        )
        .route("/api/verify-claim", post(verify_claim))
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
        .layer(axum::middleware::from_fn(security_headers))
        .layer(axum::middleware::from_fn(browser_error_page))
        .layer(DefaultBodyLimit::max(12 * 1024 * 1024))
        .layer(cors_layer())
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
    axum::serve(listener, app)
        .await
        .expect("Axum server exited with error");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn seed_records() -> Vec<RecallRecord> {
        RecallRegistry::load_filtered("data/asean_recalls.json", &[])
            .expect("seed registry should load")
            .all()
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
}
