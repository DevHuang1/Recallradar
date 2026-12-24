use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime};

use tokio::sync::RwLock;
use tracing::warn;

use crate::*;

#[derive(Clone)]
pub(crate) struct AppState {
    pub(crate) registry: Arc<RwLock<RecallRegistry>>,
    pub(crate) admin_state: Arc<RwLock<AdminState>>,
    pub(crate) report_lock: Arc<tokio::sync::Mutex<()>>,
    pub(crate) report_db: Option<db::ReportRepository>,
    pub(crate) audit_lock: Arc<tokio::sync::Mutex<()>>,
    pub(crate) passport_lock: Arc<tokio::sync::Mutex<()>>,
    pub(crate) correction_lock: Arc<tokio::sync::Mutex<()>>,
    pub(crate) publication_lock: Arc<tokio::sync::Mutex<()>>,
    pub(crate) http_client: reqwest::Client,
    pub(crate) registry_watch: Arc<std::sync::Mutex<RegistryWatch>>,
    pub(crate) meta_cache: Arc<RwLock<Option<(Instant, Value)>>>,
    pub(crate) rate_limiter: Arc<RateLimiter>,
}

pub(crate) fn load_registry(admin: &AdminState) -> Result<RecallRegistry, String> {
    RecallRegistry::load_active_or_fallback("data", registry_path(), &admin.delisted_ids)
}

/// Tracks the mtimes of the active manifest and registry source file so
/// read handlers can notice when another replica (or the publisher)
/// activated a new snapshot and reload without an explicit admin call.
pub(crate) struct RegistryWatch {
    last_check: Instant,
    manifest_mtime: Option<SystemTime>,
    source_mtime: Option<SystemTime>,
}

impl RegistryWatch {
    pub(crate) fn new(registry: &RecallRegistry) -> Self {
        Self {
            last_check: Instant::now(),
            manifest_mtime: file_mtime("data/live/active_manifest.json"),
            source_mtime: file_mtime(&registry.source_path()),
        }
    }
}

pub(crate) fn file_mtime(path: &str) -> Option<SystemTime> {
    std::fs::metadata(path)
        .and_then(|metadata| metadata.modified())
        .ok()
}

pub(crate) async fn reload_registry(state: &AppState) -> Result<(), String> {
    // Always reload admin state from disk so replicas converge on the
    // shared file instead of trusting only this process's memory.
    let admin = load_admin_state();
    *state.admin_state.write().await = admin.clone();
    let load_admin = admin.clone();
    let registry = tokio::task::spawn_blocking(move || load_registry(&load_admin))
        .await
        .map_err(|error| format!("Registry reload task failed: {}", error))??;
    *state.registry.write().await = registry;
    *state.meta_cache.write().await = None;
    Ok(())
}

pub(crate) async fn maybe_reload_registry(state: &AppState) {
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
