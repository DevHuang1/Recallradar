use std::net::SocketAddr;
use std::time::{Duration, Instant};

use axum::{
    extract::{ConnectInfo, Request, State},
    http::{header, HeaderValue, Method, StatusCode},
    middleware::Next,
    response::{Html, IntoResponse, Response},
    Json,
};
use serde_json::{json, Value};
use tower_http::cors::CorsLayer;
use tracing::info;

use crate::*;

pub(crate) async fn api_error_envelope(request: Request, next: Next) -> Response {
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

pub(crate) async fn browser_error_page(request: Request, next: Next) -> Response {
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

pub(crate) async fn security_headers(request: Request, next: Next) -> Response {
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

pub(crate) async fn api_no_store(request: Request, next: Next) -> Response {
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
pub(crate) async fn api_request_observability(request: Request, next: Next) -> Response {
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

pub(crate) struct RateBucket {
    tokens: f64,
    last: Instant,
}

/// Per-client token buckets for POST /api/* abuse control. In-memory by
/// design: limits are per replica, which is sufficient behind a load
/// balancer (aggregate limit scales with replica count); persisted state
/// is never keyed by this limiter.
pub(crate) struct RateLimiter {
    buckets: std::sync::Mutex<HashMap<String, RateBucket>>,
}

impl RateLimiter {
    pub(crate) fn new() -> Self {
        Self {
            buckets: std::sync::Mutex::new(HashMap::new()),
        }
    }

    fn allow(&self, key: &str, capacity: f64, refill_per_sec: f64) -> bool {
        self.allow_at(key, capacity, refill_per_sec, Instant::now())
    }

    pub(crate) fn allow_at(
        &self,
        key: &str,
        capacity: f64,
        refill_per_sec: f64,
        now: Instant,
    ) -> bool {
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

pub(crate) fn forwarded_client_ip(x_forwarded_for: &str) -> Option<&str> {
    x_forwarded_for
        .split(',')
        .next()
        .map(str::trim)
        .filter(|value| !value.is_empty())
}

pub(crate) fn client_ip_key(request: &Request) -> String {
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

pub(crate) fn rate_tier(path: &str) -> (&'static str, f64, f64) {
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
        || path.starts_with("/api/bots/")
    {
        ("expensive", 10.0, 0.5)
    } else if path == "/api/android/rating" {
        ("rating", 6.0, 0.1)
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

pub(crate) async fn rate_limit(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Response {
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
pub(crate) async fn api_request_timeout(request: Request, next: Next) -> Response {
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

pub(crate) fn cors_layer() -> CorsLayer {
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

pub(crate) async fn admin_no_store(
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
