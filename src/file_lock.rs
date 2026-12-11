//! Cross-process advisory file locks for the JSON stores under `data/`.
//!
//! The in-process tokio mutexes in `AppState` serialize tasks within one
//! replica, but load-balanced replicas sharing a filesystem also need
//! mutual exclusion across processes. A lock is a sibling `<target>.lock`
//! file created with `create_new`; contenders spin briefly, and locks
//! older than 30s are stolen (critical sections here are short, sync
//! load/save operations, so a live lock never approaches that age).
//!
//! Acquisition is reentrant within a process: nested acquires return a
//! no-op guard instead of deadlocking against ourselves, because the
//! in-process tokio locks already serialize tasks in this process.

use std::collections::HashSet;
use std::fs::OpenOptions;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

static HELD: OnceLock<Mutex<HashSet<PathBuf>>> = OnceLock::new();

fn held() -> &'static Mutex<HashSet<PathBuf>> {
    HELD.get_or_init(|| Mutex::new(HashSet::new()))
}
const ACQUIRE_TIMEOUT: Duration = Duration::from_secs(10);
const STALE_AFTER: Duration = Duration::from_secs(30);
const RETRY_DELAY: Duration = Duration::from_millis(5);

pub struct FileLockGuard {
    lock_path: PathBuf,
    owned: bool,
}

pub fn lock_path_for(target: &Path) -> PathBuf {
    let mut os = target.as_os_str().to_owned();
    os.push(".lock");
    PathBuf::from(os)
}

pub fn acquire(target: &str) -> Result<FileLockGuard, String> {
    acquire_path(Path::new(target))
}

pub fn acquire_path(target: &Path) -> Result<FileLockGuard, String> {
    let lock_path = lock_path_for(target);
    if held()
        .lock()
        .map(|set| set.contains(&lock_path))
        .unwrap_or(false)
    {
        return Ok(FileLockGuard {
            lock_path,
            owned: false,
        });
    }
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|error| format!("Failed to create lock directory: {}", error))?;
        }
    }
    let deadline = Instant::now() + ACQUIRE_TIMEOUT;
    loop {
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&lock_path)
        {
            Ok(mut file) => {
                let stamp = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|duration| duration.as_secs())
                    .unwrap_or(0);
                let _ = writeln!(file, "{} {}", std::process::id(), stamp);
                let _ = file.sync_all();
                if let Ok(mut set) = held().lock() {
                    set.insert(lock_path.clone());
                }
                return Ok(FileLockGuard {
                    lock_path,
                    owned: true,
                });
            }
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                if lock_is_stale(&lock_path) {
                    let _ = std::fs::remove_file(&lock_path);
                    continue;
                }
                if Instant::now() >= deadline {
                    return Err(format!(
                        "Timed out acquiring file lock {} after {}s",
                        lock_path.display(),
                        ACQUIRE_TIMEOUT.as_secs()
                    ));
                }
                std::thread::sleep(RETRY_DELAY);
            }
            Err(error) => {
                return Err(format!(
                    "Failed to acquire file lock {}: {}",
                    lock_path.display(),
                    error
                ));
            }
        }
    }
}

fn lock_is_stale(lock_path: &Path) -> bool {
    std::fs::metadata(lock_path)
        .and_then(|metadata| metadata.modified())
        .map(|modified| {
            modified
                .elapsed()
                .map(|age| age > STALE_AFTER)
                .unwrap_or(false)
        })
        .unwrap_or(false)
}

impl Drop for FileLockGuard {
    fn drop(&mut self) {
        if !self.owned {
            return;
        }
        if let Ok(mut set) = held().lock() {
            set.remove(&self.lock_path);
        }
        let own_pid = std::process::id().to_string();
        if let Ok(contents) = std::fs::read_to_string(&self.lock_path) {
            if contents.split_whitespace().next() == Some(own_pid.as_str()) {
                let _ = std::fs::remove_file(&self.lock_path);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_target(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0);
        std::env::temp_dir().join(format!(
            "recallradar-file-lock-{}-{}-{}.json",
            label,
            std::process::id(),
            nanos
        ))
    }

    #[test]
    fn acquire_creates_lock_and_drop_removes_it() {
        let target = temp_target("basic");
        let lock_path = lock_path_for(&target);
        let _ = std::fs::remove_file(&lock_path);
        {
            let _guard = acquire_path(&target).expect("acquire should succeed");
            assert!(lock_path.exists());
            // Nested acquire in the same process is a no-op guard, not a deadlock.
            let nested = acquire_path(&target).expect("nested acquire should succeed");
            drop(nested);
            assert!(lock_path.exists(), "nested drop must not release the lock");
        }
        assert!(
            !lock_path.exists(),
            "outer drop should remove the lock file"
        );
    }
}
