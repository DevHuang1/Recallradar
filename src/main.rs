mod a2ui;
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
mod matcher;
mod models;
mod passport;
mod publish;
mod registry;
mod sources;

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
    extract::{ConnectInfo, DefaultBodyLimit, Multipart, Path as AxumPath, Query, Request, State},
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
use tower_http::{compression::CompressionLayer, cors::CorsLayer, services::ServeDir};
use tracing::{info, warn};

use crate::a2ui::{A2uiChatRequest, A2uiChatResponse};
use crate::audit::{append_event, hash_json, new_event_id, new_unique_id, AuditEvent};
use crate::corrections::{
    can_transition, validate_proposal, validate_resolution, CorrectionHistoryEntry,
    CorrectionProposal, CorrectionProposalRequest, CorrectionResolutionRequest,
};
use crate::matcher::match_against_registry;
use crate::models::{
    AdminState, ClaimVerificationResponse, CommunityFlag, CommunityFlagRequest,
    CommunityFlagStatusRequest, CommunityStore, CommunityVote, CommunityVoteRequest,
    ExplainRequest, ExplainResponse, MatchResponse, OutcomeReport, OutcomeReportRequest,
    OutcomeReportStatusRequest, RecallRecord, RecordReport, RecordReportRequest, RegulatorSignoff,
    RegulatorSignoffRequest, ReportStatusRequest, ScanInput, VerifyClaimRequest,
};
use crate::passport::EvidencePassport;
use crate::publish::{activate_publication, build_publication, restore_active_manifest};
use crate::registry::RecallRegistry;

const DATA_FILE: &str = "data/asean_recalls.json";
const LIVE_DATA_FILE: &str = "data/live_recalls.json";
const ADMIN_STATE_FILE: &str = "data/admin_state.json";
const SYNC_STATUS_FILE: &str = "data/sync_status.json";
const REPORTS_FILE: &str = "data/record_reports.json";
const OUTCOME_REPORTS_FILE: &str = "data/outcome_reports.json";
const SIGNOFFS_FILE: &str = "data/regulator_signoffs.json";
const AUDIT_EVENTS_FILE: &str = "data/audit_events.jsonl";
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

async fn api_error_envelope(request: Request, next: Next) -> Response {
    let path = request.uri().path().to_string();
    let response = next.run(request).await;
    if !path.starts_with("/api/") {
        return response;
    }
    let status = response.status();
    if !status.is_client_error() && !status.is_server_error() {
        return response;
    }
    let is_json = response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value.trim_start().starts_with("application/json"));
    if is_json {
        // Our own OCR/rate-limit errors carry a stable machine code. Other
        // 5xx bodies may contain filesystem/database details; replace them.
        if status.is_server_error() {
            let (mut parts, body) = response.into_parts();
            let bytes = to_bytes(body, 64 * 1024).await.unwrap_or_default();
            let parsed = serde_json::from_slice::<Value>(&bytes).ok();
            let friendly = parsed
                .as_ref()
                .is_some_and(|value| value.get("code").is_some() || value.get("error").is_none());
            if friendly {
                return Response::from_parts(parts, Body::from(bytes));
            }
            parts.headers.remove(header::CONTENT_LENGTH);
            parts.headers.insert(
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/json"),
            );
            let payload = json!({
                "error": "The service could not complete this request. Please try again.",
                "code": "internal_error",
            });
            return Response::from_parts(parts, Body::from(payload.to_string()));
        }
        return response;
    }
    let (mut parts, _body) = response.into_parts();
    let (message, code) = match status {
        StatusCode::BAD_REQUEST => (
            "Invalid request. Check the fields and try again.",
            "bad_request",
        ),
        StatusCode::PAYLOAD_TOO_LARGE => ("The request is too large.", "payload_too_large"),
        StatusCode::UNSUPPORTED_MEDIA_TYPE => (
            "Use Content-Type: application/json.",
            "unsupported_media_type",
        ),
        StatusCode::UNPROCESSABLE_ENTITY => (
            "Some required fields are missing or invalid.",
            "invalid_request",
        ),
        StatusCode::NOT_FOUND => ("Not found.", "not_found"),
        StatusCode::METHOD_NOT_ALLOWED => ("Method not allowed.", "method_not_allowed"),
        StatusCode::TOO_MANY_REQUESTS => (
            "Too many requests. Please wait and try again.",
            "rate_limited",
        ),
        StatusCode::REQUEST_TIMEOUT => ("Request timed out. Please try again.", "timeout"),
        _ if status.is_server_error() => (
            "The service could not complete this request. Please try again.",
            "internal_error",
        ),
        _ => ("Request could not be completed.", "request_failed"),
    };
    parts.headers.remove(header::CONTENT_LENGTH);
    parts.headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json"),
    );
    if !parts.headers.contains_key(header::CACHE_CONTROL) {
        parts
            .headers
            .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    let payload = json!({"error": message, "code": code});
    Response::from_parts(parts, Body::from(payload.to_string()))
}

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

async fn browser_error_page(request: Request, next: Next) -> Response {
    let path = request.uri().path();
    let is_page = matches!(*request.method(), Method::GET | Method::HEAD)
        && path != "/api"
        && !path.starts_with("/api/");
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
            [
                (header::CACHE_CONTROL, "no-store"),
                (header::CONTENT_TYPE, "text/html; charset=utf-8"),
            ],
            Html(if is_head { String::new() } else { html }),
        )
            .into_response(),
        Err(_) => response,
    }
}

async fn security_headers(request: Request, next: Next) -> Response {
    // HSTS is only meaningful over HTTPS; behind a TLS-terminating load
    // balancer the original scheme arrives as X-Forwarded-Proto.
    let https = request
        .headers()
        .get("x-forwarded-proto")
        .and_then(|value| value.to_str().ok())
        .is_some_and(|proto| proto.eq_ignore_ascii_case("https"))
        || std::env::var("FORCE_HTTPS").is_ok_and(|value| value == "1");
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
        HeaderValue::from_static("camera=(self), microphone=(self), geolocation=()"),
    );
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    // Inline scripts were removed; style-src keeps 'unsafe-inline' for the
    // few static style attributes in the shell, status and lab pages.
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(
            "default-src 'self'; base-uri 'self'; form-action 'self'; \
             frame-ancestors 'none'; object-src 'none'; \
             script-src 'self'; style-src 'self' 'unsafe-inline'; \
             img-src 'self' data: blob:; font-src 'self' data:; \
             connect-src 'self'; media-src 'self' blob:; \
             worker-src 'self' blob:; manifest-src 'self'",
        ),
    );
    if https {
        headers.insert(
            header::STRICT_TRANSPORT_SECURITY,
            HeaderValue::from_static("max-age=31536000; includeSubDomains"),
        );
    }
    response
}

async fn api_no_store(request: Request, next: Next) -> Response {
    let path = request.uri().path().to_string();
    let is_get = matches!(*request.method(), Method::GET | Method::HEAD);
    let is_api = path.starts_with("/api/");
    let mut response = next.run(request).await;
    if (is_api || path == "/healthz") && !response.headers().contains_key(header::CACHE_CONTROL) {
        response
            .headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    } else if is_get
        && response.status().is_success()
        && !is_api
        && !response.headers().contains_key(header::CACHE_CONTROL)
    {
        let content_type = response
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .unwrap_or("")
            .to_ascii_lowercase();
        let cache_value = if path == "/sw.js"
            || content_type.starts_with("text/html")
            || content_type.contains("javascript")
            || content_type.starts_with("text/css")
            || content_type.contains("json")
        {
            "no-cache"
        } else {
            "public, max-age=86400"
        };
        response
            .headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static(cache_value));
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

struct RateBucket {
    tokens: f64,
    last: Instant,
}

/// Per-client token buckets for POST /api/* abuse control. In-memory by
/// design: limits are per replica, which is sufficient behind a load
/// balancer (aggregate limit scales with replica count); persisted state
/// is never keyed by this limiter.
struct RateLimiter {
    buckets: std::sync::Mutex<HashMap<String, RateBucket>>,
}

impl RateLimiter {
    fn new() -> Self {
        Self {
            buckets: std::sync::Mutex::new(HashMap::new()),
        }
    }

    fn allow(&self, key: &str, capacity: f64, refill_per_sec: f64) -> bool {
        self.allow_at(key, capacity, refill_per_sec, Instant::now())
    }

    fn allow_at(&self, key: &str, capacity: f64, refill_per_sec: f64, now: Instant) -> bool {
        let mut buckets = self.buckets.lock().unwrap_or_else(|p| p.into_inner());
        if buckets.len() > 8192 {
            buckets.retain(|_, bucket| now.duration_since(bucket.last) < Duration::from_secs(600));
        }
        let bucket = buckets.entry(key.to_string()).or_insert(RateBucket {
            tokens: capacity,
            last: now,
        });
        let elapsed = now.duration_since(bucket.last).as_secs_f64();
        bucket.tokens = (bucket.tokens + elapsed * refill_per_sec).min(capacity);
        bucket.last = now;
        if bucket.tokens >= 1.0 {
            bucket.tokens -= 1.0;
            true
        } else {
            false
        }
    }
}

fn forwarded_client_ip(x_forwarded_for: &str) -> Option<&str> {
    x_forwarded_for
        .split(',')
        .next()
        .map(str::trim)
        .filter(|value| !value.is_empty())
}

fn client_ip_key(request: &Request) -> String {
    // X-Forwarded-For is spoofable; only trust it when the deployment
    // explicitly sits behind a proxy that sets it (TRUST_PROXY=1).
    let trust_proxy = std::env::var("TRUST_PROXY")
        .is_ok_and(|value| value == "1" || value.eq_ignore_ascii_case("true"));
    if trust_proxy {
        if let Some(xff) = request
            .headers()
            .get("x-forwarded-for")
            .and_then(|value| value.to_str().ok())
        {
            if let Some(first) = forwarded_client_ip(xff) {
                return first.to_string();
            }
        }
    }
    request
        .extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map(|info| info.0.ip().to_string())
        .unwrap_or_else(|| "unknown".to_string())
}

fn rate_tier(path: &str) -> (&'static str, f64, f64) {
    const EXPENSIVE: [&str; 9] = [
        "/api/scan",
        "/api/scan-json",
        "/api/label-fields",
        "/api/parse-text",
        "/api/a2ui/chat",
        "/api/assistant",
        "/api/match",
        "/api/explain",
        "/api/verify-claim",
    ];
    if EXPENSIVE.contains(&path)
        || path.starts_with("/api/monitor/")
        || path.starts_with("/api/bots/")
    {
        ("expensive", 10.0, 0.5)
    } else if path.starts_with("/api/record-reports")
        || path.starts_with("/api/outcome-reports")
        || path.starts_with("/api/community-flags")
        || path == "/api/passports"
    {
        ("write", 4.0, 0.2)
    } else {
        ("api", 30.0, 1.0)
    }
}

async fn rate_limit(State(state): State<AppState>, request: Request, next: Next) -> Response {
    if request.method() != Method::POST || !request.uri().path().starts_with("/api/") {
        return next.run(request).await;
    }
    let (tier, capacity, refill) = rate_tier(request.uri().path());
    let key = format!("{}|{}", tier, client_ip_key(&request));
    if state.rate_limiter.allow(&key, capacity, refill) {
        next.run(request).await
    } else {
        (
            StatusCode::TOO_MANY_REQUESTS,
            [(header::RETRY_AFTER, "5")],
            Json(json!({"error": "Too many requests. Please wait and try again."})),
        )
            .into_response()
    }
}

/// Bound every API request so a hung upstream or slow client cannot hold
/// a handler (and its concurrency permit / file locks) forever.
async fn api_request_timeout(request: Request, next: Next) -> Response {
    if !request.uri().path().starts_with("/api/") {
        return next.run(request).await;
    }
    match tokio::time::timeout(Duration::from_secs(60), next.run(request)).await {
        Ok(response) => response,
        Err(_) => (
            StatusCode::REQUEST_TIMEOUT,
            Json(json!({"error": "Request timed out. Please try again."})),
        )
            .into_response(),
    }
}

#[derive(Clone)]
struct AppState {
    registry: Arc<RwLock<RecallRegistry>>,
    admin_state: Arc<RwLock<AdminState>>,
    report_lock: Arc<tokio::sync::Mutex<()>>,
    report_db: Option<db::ReportRepository>,
    audit_lock: Arc<tokio::sync::Mutex<()>>,
    passport_lock: Arc<tokio::sync::Mutex<()>>,
    correction_lock: Arc<tokio::sync::Mutex<()>>,
    publication_lock: Arc<tokio::sync::Mutex<()>>,
    http_client: reqwest::Client,
    registry_watch: Arc<std::sync::Mutex<RegistryWatch>>,
    rate_limiter: Arc<RateLimiter>,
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
    let all_records = registry.all();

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

fn admin_token() -> String {
    env_or("ADMIN_TOKEN", "dev-admin")
}

fn admin_token_is_usable(configured_token: &str, mode: &str) -> bool {
    !configured_token.trim().is_empty()
        && !(mode.eq_ignore_ascii_case("live") && configured_token.trim() == "dev-admin")
}

/// Constant-time string equality for secret comparison: running time does
/// not depend on where (or whether) the inputs differ.
fn constant_time_eq(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    let mut diff = (a.len() ^ b.len()) as u32;
    for index in 0..a.len().max(b.len()) {
        let x = a.get(index).copied().unwrap_or(0);
        let y = b.get(index).copied().unwrap_or(0);
        diff |= (x ^ y) as u32;
    }
    diff == 0
}

fn admin_authorized(headers: &HeaderMap) -> bool {
    headers
        .get("x-admin-token")
        .and_then(|value| value.to_str().ok())
        .filter(|_| admin_token_is_usable(&admin_token(), &data_mode()))
        .map(|value| constant_time_eq(value.trim(), &admin_token()))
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

fn load_registry(admin: &AdminState) -> Result<RecallRegistry, String> {
    RecallRegistry::load_active_or_fallback("data", registry_path(), &admin.delisted_ids)
}

/// Tracks the mtimes of the active manifest and registry source file so
/// read handlers can notice when another replica (or the publisher)
/// activated a new snapshot and reload without an explicit admin call.
struct RegistryWatch {
    last_check: Instant,
    manifest_mtime: Option<SystemTime>,
    source_mtime: Option<SystemTime>,
}

impl RegistryWatch {
    fn new(registry: &RecallRegistry) -> Self {
        Self {
            last_check: Instant::now(),
            manifest_mtime: file_mtime("data/live/active_manifest.json"),
            source_mtime: file_mtime(&registry.source_path()),
        }
    }
}

fn file_mtime(path: &str) -> Option<SystemTime> {
    std::fs::metadata(path)
        .and_then(|metadata| metadata.modified())
        .ok()
}

async fn reload_registry(state: &AppState) -> Result<(), String> {
    // Always reload admin state from disk so replicas converge on the
    // shared file instead of trusting only this process's memory.
    let admin = load_admin_state();
    *state.admin_state.write().await = admin.clone();
    let registry = load_registry(&admin)?;
    *state.registry.write().await = registry;
    Ok(())
}

async fn maybe_reload_registry(state: &AppState) {
    let (stored_manifest, stored_source) = {
        let mut watch = state
            .registry_watch
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if watch.last_check.elapsed() < Duration::from_secs(5) {
            return;
        }
        watch.last_check = Instant::now();
        (watch.manifest_mtime, watch.source_mtime)
    };
    let source_path = state.registry.read().await.source_path();
    let manifest_mtime = file_mtime("data/live/active_manifest.json");
    let source_mtime = file_mtime(&source_path);
    if manifest_mtime == stored_manifest && source_mtime == stored_source {
        return;
    }
    match reload_registry(state).await {
        Ok(()) => {
            let mut watch = state
                .registry_watch
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            watch.manifest_mtime = manifest_mtime;
            watch.source_mtime = source_mtime;
        }
        Err(error) => warn!("registry auto-reload failed: {}", error),
    }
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
    let records = registry.all();
    let manifest_id = registry.manifest_id();
    let manifest_status = registry.manifest_status().to_string();
    let mut response = match_against_registry(input, &records);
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
    let registry = state.registry.read().await;
    Json(data_meta_json(&registry))
}

/// Slice a filtered registry page. With neither `limit` nor `offset`
/// present the full filtered list is returned (back-compatible for
/// existing clients); otherwise limit defaults to 50 and is clamped
/// to 1..=200 so browsers never download the whole registry at once.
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
    Json(paginate_records(
        registry.filter(
            params.agency.as_deref(),
            params.category.as_deref(),
            params.q.as_deref(),
        ),
        params.limit,
        params.offset,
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
    passports.insert(passport.code.clone(), passport.clone());
    save_passports(&passports).map_err(|error| {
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
    let _audit_guard = state.audit_lock.lock().await;
    if let Err(error) = append_event(AUDIT_EVENTS_FILE, &event) {
        warn!("Could not append passport audit event: {}", error);
    }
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

async fn admin_list_community_flags(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _guard = state.report_lock.lock().await;
    let store = load_community_store();
    let records = state.registry.read().await.all();
    let rows = community_flags_json(&store, &records, true);
    Ok(Json(json!({ "flags": rows, "total": rows.len() })))
}

/// Authority-ready export of citizen community flags. The ops team can
/// forward this CSV to the relevant regulator through official channels;
/// nothing is sent anywhere automatically.
async fn admin_export_community_flags(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Response, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _guard = state.report_lock.lock().await;
    let store = load_community_store();
    let records = state.registry.read().await.all();
    fn csv_escape(value: &str) -> String {
        if value.contains(',') || value.contains('"') || value.contains('\n') {
            format!("\"{}\"", value.replace('"', "\"\""))
        } else {
            value.to_string()
        }
    }
    let mut out = String::from(
        "flag_id,product_name,registration_no,batch_no,flag_type,status,\
         votes_counterfeit,votes_genuine,votes_saw_same,first_seen_unix,\
         last_vote_unix,official_match\n",
    );
    for flag in store
        .flags
        .iter()
        .filter(|flag| flag.status != "hidden")
        .filter(|flag| data_mode() == "demo" || !flag.id.starts_with("cf_demo_"))
    {
        let count = |kind: &str| {
            store
                .votes
                .iter()
                .filter(|vote| vote.flag_id == flag.id && vote.vote == kind)
                .count()
        };
        let (counterfeit, genuine, saw_same) = (
            count("counterfeit").to_string(),
            count("genuine").to_string(),
            count("saw_same").to_string(),
        );
        let last_vote = store
            .votes
            .iter()
            .filter(|vote| vote.flag_id == flag.id)
            .map(|vote| vote.created_at_unix)
            .max()
            .unwrap_or(0)
            .to_string();
        let official = official_record_for(&records, flag)
            .map(|record| format!("{} ({})", record.agency, record.country_code))
            .unwrap_or_default();
        let row = [
            flag.id.as_str(),
            flag.product_name.as_str(),
            flag.registration_no.as_str(),
            flag.batch_no.as_str(),
            flag.flag_type.as_str(),
            flag.status.as_str(),
            counterfeit.as_str(),
            genuine.as_str(),
            saw_same.as_str(),
            &flag.created_at_unix.to_string(),
            last_vote.as_str(),
            official.as_str(),
        ];
        out.push_str(
            &row.iter()
                .map(|value| csv_escape(value))
                .collect::<Vec<_>>()
                .join(","),
        );
        out.push('\n');
    }
    Ok((
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8"),
            (
                header::CONTENT_DISPOSITION,
                "attachment; filename=\"community-flags-export.csv\"",
            ),
        ],
        out,
    )
        .into_response())
}

async fn admin_update_community_flag(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<CommunityFlagStatusRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let status = req.status.trim().to_lowercase();
    if !["active", "reviewed", "hidden"].contains(&status.as_str()) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Choose a valid flag status." })),
        ));
    }
    let _guard = state.report_lock.lock().await;
    let mut store = load_community_store();
    let Some(flag) = store.flags.iter_mut().find(|flag| flag.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "That community flag was not found." })),
        ));
    };
    flag.status = status.clone();
    save_community_store(&store).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    append_best_effort_audit(
        &state,
        admin_audit_event(
            "community_flag_status",
            &json!({ "flag_id": id, "status": status }),
            vec![id.clone()],
            None,
        ),
    )
    .await;
    Ok(Json(json!({ "ok": true, "flag_id": id, "status": status })))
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
    let raw_records: Vec<RecallRecord> = registry.all();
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
    let signoffs = load_regulator_signoffs().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let corrections = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;

    Ok(Json(json!({
        "meta": meta,
        "quality": quality,
        "records": records,
        "reports": reports,
        "delisted_ids": admin.delisted_ids,
        "state_updated_unix": admin.last_updated_unix,
        "sync": sync_status_json(),
        "signoffs": signoffs,
        "corrections": corrections,
    })))
}

async fn admin_signoff(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<RegulatorSignoffRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let reviewer = req.reviewer.trim();
    let decision = req.decision.trim().to_lowercase();
    let note = req.note.trim();
    if reviewer.is_empty() || reviewer.chars().count() > 160 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error": "Reviewer name is required."})),
        ));
    }
    if ![
        "approved",
        "verified",
        "needs_changes",
        "needs_correction",
        "rejected",
    ]
    .contains(&decision.as_str())
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(
                json!({"error": "Decision must be approved, rejected, needs_changes, verified, or needs_correction."}),
            ),
        ));
    }
    if note.chars().count() < 4 || note.chars().count() > 1200 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error": "Add a note between 4 and 1,200 characters."})),
        ));
    }
    let registry = state.registry.read().await;
    let Some(record) = registry.all().into_iter().find(|record| record.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({"error": "Recall record not found."})),
        ));
    };
    let signoff = RegulatorSignoff {
        id: new_unique_id("signoff"),
        record_id: record.id,
        agency: record.agency,
        reviewer: reviewer.to_string(),
        decision: decision.clone(),
        note: note.to_string(),
        manifest_id: registry.manifest_id(),
        created_at_unix: now_unix(),
    };
    drop(registry);
    let _guard = state.audit_lock.lock().await;
    let mut signoffs = load_regulator_signoffs().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;
    signoffs.push(signoff.clone());
    save_regulator_signoffs(&signoffs).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;
    let audit = AuditEvent {
        event_id: new_event_id(),
        event_type: "regulator_signoff_recorded".to_string(),
        actor_type: "regulator".to_string(),
        input_hash: hash_json(&req).unwrap_or_default(),
        output_hash: hash_json(&signoff).unwrap_or_default(),
        dataset_manifest: signoff.manifest_id.clone(),
        record_ids: vec![signoff.record_id.clone()],
        rule_version: "review-policy@1.0.0".to_string(),
        model_version: None,
        human_review: "completed".to_string(),
        created_at_unix: now_unix(),
        verdict: None,
        passport_code: None,
    };
    append_event(AUDIT_EVENTS_FILE, &audit).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;
    Ok(Json(json!({"ok": true, "signoff": signoff})))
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
    let report_record_id = report.record_id.clone();
    save_record_reports(&reports).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    drop(_guard);
    let manifest_id = state.registry.read().await.manifest_id();
    let event = admin_audit_event(
        "citizen_report_status_changed",
        &json!({"report_id": id, "status": status}),
        vec![report_record_id],
        manifest_id,
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true })))
}

async fn admin_ai_notice_draft(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<ai_intake::IntakeRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    match ai_intake::draft_from_notice(&state.http_client, &req).await {
        Ok(response) => {
            let manifest_id = state.registry.read().await.manifest_id();
            let event = admin_audit_event(
                "ai_notice_draft_generated",
                &json!({
                    "source_url": req.source_url.trim(),
                    "notice_chars": req.notice_text.chars().count(),
                    "model": response["model"],
                    "is_complete": response["is_complete"],
                }),
                Vec::new(),
                manifest_id,
            );
            append_best_effort_audit(&state, event).await;
            Ok(Json(response))
        }
        Err(ai_intake::IntakeError::BadRequest(message)) => {
            Err((StatusCode::BAD_REQUEST, Json(json!({ "error": message }))))
        }
        Err(ai_intake::IntakeError::Provider(message)) => Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "error": message })),
        )),
    }
}

async fn admin_create_correction(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<CorrectionProposalRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    validate_proposal(&req)
        .map_err(|error| (StatusCode::BAD_REQUEST, Json(json!({ "error": error }))))?;
    let (manifest_id, record_exists) = {
        let registry = state.registry.read().await;
        (registry.manifest_id(), registry.has_record(&id))
    };
    if !record_exists {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Recall record not found." })),
        ));
    }
    let submitted_by = req.submitted_by.trim().to_string();
    let reason = req.reason.trim().to_string();
    let now = now_unix();
    let proposal = CorrectionProposal {
        id: new_unique_id("corr"),
        record_id: id.clone(),
        proposed_changes: req
            .proposed_changes
            .iter()
            .map(|change| corrections::ProposedFieldChange {
                field: change.field.trim().to_string(),
                proposed_value: change.proposed_value.trim().to_string(),
            })
            .collect(),
        reason: reason.clone(),
        supporting_url: req.supporting_url.trim().to_string(),
        submitted_by: submitted_by.clone(),
        status: "proposed".to_string(),
        manifest_id: manifest_id.clone(),
        created_at_unix: now,
        resolved_at_unix: None,
        resolution_note: None,
        resulting_manifest_id: None,
        publication_state: "not_published".to_string(),
        history: vec![CorrectionHistoryEntry {
            status: "proposed".to_string(),
            note: reason,
            reviewer: submitted_by,
            created_at_unix: now,
            publication_state: "not_published".to_string(),
            resulting_manifest_id: None,
        }],
    };
    let _guard = state.correction_lock.lock().await;
    let mut proposals = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    proposals.push(proposal.clone());
    save_corrections(&proposals).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    drop(_guard);
    let event = admin_audit_event(
        "correction_proposed",
        &json!({"record_id": id, "correction_id": proposal.id}),
        vec![id],
        proposal.manifest_id.clone(),
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true, "correction": proposal })))
}

async fn admin_list_corrections(
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let corrections = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    Ok(Json(json!({ "corrections": corrections })))
}

async fn admin_resolve_correction(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<CorrectionResolutionRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    validate_resolution(&req)
        .map_err(|error| (StatusCode::BAD_REQUEST, Json(json!({ "error": error }))))?;
    let status = req.status.trim().to_string();
    let note = req.note.trim().to_string();
    let reviewer = req.reviewer.trim().to_string();
    let _guard = state.correction_lock.lock().await;
    let mut proposals = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let Some(proposal) = proposals.iter_mut().find(|proposal| proposal.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Correction proposal not found." })),
        ));
    };
    if !can_transition(&proposal.status, &status) {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({"error": format!(
                "Cannot move correction from '{}' to '{}'. Publication is not implemented.",
                proposal.status, status
            )})),
        ));
    }
    let now = now_unix();
    proposal.status = status.clone();
    proposal.resolved_at_unix = Some(now);
    proposal.resolution_note = Some(note.clone());
    proposal.resulting_manifest_id = None;
    proposal.publication_state = "not_published".to_string();
    proposal.history.push(CorrectionHistoryEntry {
        status: status.clone(),
        note,
        reviewer,
        created_at_unix: now,
        publication_state: "not_published".to_string(),
        resulting_manifest_id: None,
    });
    let updated = proposal.clone();
    save_corrections(&proposals).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    drop(_guard);
    let event = admin_audit_event(
        "correction_resolved",
        &json!({"record_id": updated.record_id, "correction_id": updated.id, "status": status}),
        vec![updated.record_id.clone()],
        updated.manifest_id.clone(),
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true, "correction": updated })))
}

async fn admin_publish_correction(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<PublishCorrectionRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let reviewer = req.reviewer.trim();
    let note = req.note.trim();
    if reviewer.chars().count() < 2 || reviewer.chars().count() > 160 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error": "Reviewer must be between 2 and 160 characters."})),
        ));
    }
    if note.chars().count() < 4 || note.chars().count() > 1200 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error": "Publication note must be between 4 and 1,200 characters."})),
        ));
    }
    if !req.official_source_checked {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(
                json!({"error": "Confirm that the official source was checked before publishing."}),
            ),
        ));
    }

    let _correction_guard = state.correction_lock.lock().await;
    let _publication_guard = state.publication_lock.lock().await;
    let mut proposals = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let Some(index) = proposals.iter().position(|proposal| proposal.id == id) else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({"error": "Correction proposal not found."})),
        ));
    };
    let proposal = proposals[index].clone();
    if proposal.status != "approved" {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({"error": "Only an approved correction can be published."})),
        ));
    }
    if proposal.publication_state != "not_published" {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({"error": "Correction has already been published."})),
        ));
    }
    let (records, active_manifest_id) = {
        let registry = state.registry.read().await;
        (registry.all(), registry.manifest_id())
    };
    let Some(active_manifest_id) = active_manifest_id else {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({"error": "Correction publication requires an active manifest."})),
        ));
    };
    if proposal.manifest_id.as_deref() != Some(active_manifest_id.as_str()) {
        return Err((
            StatusCode::CONFLICT,
            Json(
                json!({"error": "The active manifest changed since this proposal was reviewed; re-review before publishing."}),
            ),
        ));
    }

    let now = now_unix();
    let publication = build_publication(
        Path::new("data"),
        &active_manifest_id,
        &records,
        &proposal,
        reviewer,
        now,
    )
    .map_err(|error| (StatusCode::CONFLICT, Json(json!({ "error": error }))))?;
    let old_active = std::fs::read(&publication.active_path).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(
                json!({"error": format!("Could not read the current active manifest: {}", error)}),
            ),
        )
    })?;
    activate_publication(&publication).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": error})),
        )
    })?;

    let updated_proposal = {
        let proposal = &mut proposals[index];
        proposal.status = "published".to_string();
        proposal.publication_state = "published".to_string();
        proposal.resulting_manifest_id = Some(publication.manifest_id.clone());
        proposal.resolved_at_unix = Some(now);
        proposal.resolution_note = Some(note.to_string());
        proposal.history.push(CorrectionHistoryEntry {
            status: "published".to_string(),
            note: note.to_string(),
            reviewer: reviewer.to_string(),
            created_at_unix: now,
            publication_state: "published".to_string(),
            resulting_manifest_id: Some(publication.manifest_id.clone()),
        });
        proposal.clone()
    };
    if let Err(error) = save_corrections(&proposals) {
        let _ = restore_active_manifest(&publication.active_path, &old_active);
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(
                json!({"error": format!("Publication was rolled back because the proposal could not be saved: {}", error)}),
            ),
        ));
    }
    drop(_publication_guard);
    drop(_correction_guard);

    reload_registry(&state).await.map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error": format!("Published manifest could not be reloaded: {}", error)})),
        )
    })?;
    let event = admin_audit_event(
        "correction_published",
        &json!({
            "record_id": updated_proposal.record_id,
            "correction_id": updated_proposal.id,
            "previous_manifest_id": active_manifest_id,
            "new_manifest_id": publication.manifest_id,
        }),
        vec![updated_proposal.record_id.clone()],
        Some(publication.manifest_id.clone()),
    );
    append_best_effort_audit(&state, event).await;

    Ok(Json(json!({
        "ok": true,
        "correction": updated_proposal,
        "publication": {
            "manifest_id": publication.manifest_id,
            "snapshot_id": publication.snapshot_id,
            "record_id": publication.record.id,
        }
    })))
}

async fn record_history(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let (manifest_id, record_exists) = {
        let registry = state.registry.read().await;
        (registry.manifest_id(), registry.has_record(&id))
    };
    if !record_exists {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Recall record not found." })),
        ));
    }
    let proposals = load_corrections().map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let corrections: Vec<Value> = proposals
        .iter()
        .filter(|proposal| proposal.record_id == id)
        .map(|proposal| {
            json!({
                "id": proposal.id,
                "status": proposal.status,
                "proposed_changes": proposal.proposed_changes,
                "reason": proposal.reason,
                "supporting_url": proposal.supporting_url,
                "manifest_id": proposal.manifest_id,
                "created_at_unix": proposal.created_at_unix,
                "resolved_at_unix": proposal.resolved_at_unix,
                "publication_state": proposal.publication_state,
                "resulting_manifest_id": proposal.resulting_manifest_id,
                "history": proposal.history.iter().map(|entry| json!({
                    "status": entry.status,
                    "created_at_unix": entry.created_at_unix,
                    "publication_state": entry.publication_state,
                    "resulting_manifest_id": entry.resulting_manifest_id,
                })).collect::<Vec<_>>(),
            })
        })
        .collect();
    Ok(Json(json!({
        "record_id": id,
        "manifest_id": manifest_id,
        "corrections": corrections,
    })))
}

async fn admin_delist(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _publication_guard = state.publication_lock.lock().await;
    let mut admin = load_admin_state();
    if !admin.delisted_ids.contains(&id) {
        admin.delisted_ids.push(id.clone());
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
    let manifest_id = state.registry.read().await.manifest_id();
    let event = admin_audit_event(
        "record_delisted",
        &json!({"record_id": id, "action": "delist"}),
        vec![id],
        manifest_id,
    );
    append_best_effort_audit(&state, event).await;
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
    let _publication_guard = state.publication_lock.lock().await;
    let mut admin = load_admin_state();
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
    let manifest_id = state.registry.read().await.manifest_id();
    let event = admin_audit_event(
        "record_approved",
        &json!({"record_id": id, "action": "approve"}),
        vec![id],
        manifest_id,
    );
    append_best_effort_audit(&state, event).await;
    Ok(Json(json!({ "ok": true })))
}

async fn admin_reload(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !admin_authorized(&headers) {
        return Err(unauthorized());
    }
    let _publication_guard = state.publication_lock.lock().await;
    let admin = load_admin_state();
    *state.admin_state.write().await = admin.clone();
    let registry = load_registry(&admin).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": error })),
        )
    })?;
    let meta = data_meta_json(&registry);
    let manifest_id = registry.manifest_id();
    *state.registry.write().await = registry;
    let event = admin_audit_event(
        "registry_reloaded",
        &json!({"action": "reload"}),
        vec![],
        manifest_id,
    );
    append_best_effort_audit(&state, event).await;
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

#[tokio::main]
async fn main() {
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

    let app = Router::new()
        .route("/api/health", get(health))
        .route(
            "/healthz",
            get(|| async { Json(json!({"status": "ok", "service": "recallradar-asean"})) }),
        )
        .route("/api/readiness", get(readiness))
        .route("/api/meta", get(meta))
        .route(
            "/api/monitor/query",
            post(market_query)
                .layer::<_, Infallible>(ConcurrencyLimitLayer::new(EXPENSIVE_CONCURRENCY_LIMIT))
                .layer(DefaultBodyLimit::max(TEXT_BODY_LIMIT)),
        )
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
