use axum::{extract::Query, http::StatusCode, Json};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::sync::{Mutex, OnceLock};

const STORE_PATH: &str = "data/community_scans.json";
const COUNTRIES: [&str; 5] = ["SG", "MY", "TH", "ID", "PH"];

fn normalize_category(value: &str) -> Option<&'static str> {
    match value.trim() {
        "" => Some(""),
        "Medicine" => Some("Medicine"),
        "Cosmetic" | "Cosmetics" => Some("Cosmetic"),
        "Food" => Some("Food"),
        "Medical Devices" => Some("Medical Devices"),
        _ => None,
    }
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct CommunityData {
    #[serde(default)]
    pub counts: BTreeMap<String, Entry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Entry {
    pub record_id: String,
    pub product_name: String,
    #[serde(default)]
    pub agency: String,
    #[serde(default)]
    pub category: String,
    pub country: String,
    pub count: u64,
    #[serde(default)]
    pub alerts: u64,
}

static STORE: OnceLock<Mutex<CommunityData>> = OnceLock::new();

fn store() -> &'static Mutex<CommunityData> {
    STORE.get_or_init(|| Mutex::new(load()))
}

fn load() -> CommunityData {
    std::fs::read_to_string(STORE_PATH)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

async fn persist(data: &CommunityData) {
    let Ok(raw) = serde_json::to_string_pretty(data) else {
        return;
    };
    if let Some(parent) = std::path::Path::new(STORE_PATH).parent() {
        let _ = tokio::fs::create_dir_all(parent).await;
    }
    let tmp = format!("{STORE_PATH}.tmp");
    if tokio::fs::write(&tmp, raw).await.is_ok() {
        let _ = tokio::fs::rename(&tmp, STORE_PATH).await;
    }
}

#[derive(Debug, Deserialize)]
pub struct ScanRequest {
    pub record_id: String,
    pub product_name: String,
    #[serde(default)]
    pub agency: Option<String>,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub country: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ScanResponse {
    pub ok: bool,
    pub count: u64,
    pub alerts: u64,
}

fn bad(message: &str) -> (StatusCode, String) {
    (StatusCode::BAD_REQUEST, message.to_string())
}

#[derive(Clone, Copy)]
enum Kind {
    Scan,
    Alert,
}

pub async fn record_scan(
    Json(req): Json<ScanRequest>,
) -> Result<Json<ScanResponse>, (StatusCode, String)> {
    record(req, Kind::Scan).await
}

pub async fn record_alert(
    Json(req): Json<ScanRequest>,
) -> Result<Json<ScanResponse>, (StatusCode, String)> {
    record(req, Kind::Alert).await
}

async fn record(
    req: ScanRequest,
    kind: Kind,
) -> Result<Json<ScanResponse>, (StatusCode, String)> {
    let record_id = req.record_id.trim();
    let name = req.product_name.trim();
    if record_id.is_empty() || record_id.len() > 200 {
        return Err(bad("record_id is required"));
    }
    if name.is_empty() || name.len() > 300 {
        return Err(bad("product_name is required"));
    }
    let country = req.country.as_deref().unwrap_or("SG").trim().to_uppercase();
    if !COUNTRIES.contains(&country.as_str()) {
        return Err(bad("Unsupported country"));
    }
    let category = match normalize_category(req.category.as_deref().unwrap_or("")) {
        Some(value) => value.to_string(),
        None => return Err(bad("Unsupported category")),
    };
    let agency = req
        .agency
        .unwrap_or_default()
        .trim()
        .chars()
        .take(120)
        .collect::<String>();

    let key = format!("{record_id}|{country}");
    let (snapshot, count, alerts) = {
        let mut data = store()
            .lock()
            .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, "store unavailable".to_string()))?;
        let (count, alerts) = {
            let entry = data.counts.entry(key).or_insert_with(|| Entry {
                record_id: record_id.to_string(),
                product_name: name.to_string(),
                agency: agency.clone(),
                category: category.clone(),
                country: country.clone(),
                count: 0,
                alerts: 0,
            });
            match kind {
                Kind::Scan => entry.count += 1,
                Kind::Alert => entry.alerts += 1,
            }
            entry.product_name = name.to_string();
            entry.agency = agency;
            entry.category = category;
            (entry.count, entry.alerts)
        };
        (data.clone(), count, alerts)
    };
    persist(&snapshot).await;

    Ok(Json(ScanResponse {
        ok: true,
        count,
        alerts,
    }))
}

#[derive(Debug, Deserialize)]
pub struct TrendingQuery {
    #[serde(default)]
    pub country: Option<String>,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub limit: Option<usize>,
    #[serde(default)]
    pub sort: Option<String>,
}

pub async fn trending(Query(query): Query<TrendingQuery>) -> Json<Vec<Entry>> {
    let data = store().lock().map(|guard| guard.clone()).unwrap_or_default();
    Json(trending_from(
        &data,
        query.country.as_deref(),
        query.category.as_deref(),
        query.limit,
        query.sort.as_deref(),
    ))
}

fn trending_from(
    data: &CommunityData,
    country: Option<&str>,
    category: Option<&str>,
    limit: Option<usize>,
    sort: Option<&str>,
) -> Vec<Entry> {
    let country = country.map(|value| value.trim().to_uppercase());
    let category = category
        .and_then(normalize_category)
        .filter(|value| !value.is_empty());
    let by_alerts = sort.is_some_and(|value| value.eq_ignore_ascii_case("alerts"));
    let mut rows: Vec<Entry> = data
        .counts
        .values()
        .filter(|entry| {
            country
                .as_deref()
                .is_none_or(|value| entry.country == value)
        })
        .filter(|entry| category.is_none_or(|value| entry.category == value))
        .cloned()
        .collect();
    rows.sort_by(|a, b| {
        if by_alerts {
            b.alerts
                .cmp(&a.alerts)
                .then_with(|| b.count.cmp(&a.count))
                .then_with(|| a.product_name.cmp(&b.product_name))
        } else {
            b.count
                .cmp(&a.count)
                .then_with(|| a.product_name.cmp(&b.product_name))
        }
    });
    rows.truncate(limit.unwrap_or(20).min(50));
    rows
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(id: &str, name: &str, country: &str, category: &str, count: u64) -> (String, Entry) {
        (
            format!("{id}|{country}"),
            Entry {
                record_id: id.to_string(),
                product_name: name.to_string(),
                agency: "Agency".to_string(),
                category: category.to_string(),
                country: country.to_string(),
                count,
                alerts: 0,
            },
        )
    }

    fn entry_with_alerts(
        id: &str,
        name: &str,
        country: &str,
        category: &str,
        count: u64,
        alerts: u64,
    ) -> (String, Entry) {
        let (key, mut value) = entry(id, name, country, category, count);
        value.alerts = alerts;
        (key, value)
    }

    fn sample() -> CommunityData {
        let mut data = CommunityData::default();
        for (key, value) in [
            entry("a", "Alpha", "SG", "Cosmetic", 3),
            entry("b", "Beta", "SG", "Medicine", 9),
            entry("c", "Gamma", "MY", "Cosmetic", 5),
            entry("d", "Delta", "SG", "Cosmetic", 9),
        ] {
            data.counts.insert(key, value);
        }
        data
    }

    #[test]
    fn filters_by_country_and_category_then_sorts() {
        let rows = trending_from(&sample(), Some("SG"), Some("Cosmetic"), Some(10), None);
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].record_id, "d");
        assert_eq!(rows[1].record_id, "a");
    }

    #[test]
    fn caps_the_limit() {
        let rows = trending_from(&sample(), None, None, Some(2), None);
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].count, 9);
    }

    #[test]
    fn sorts_by_shared_alerts_when_requested() {
        let mut data = CommunityData::default();
        for (key, value) in [
            entry_with_alerts("a", "Alpha", "SG", "Cosmetic", 3, 40),
            entry_with_alerts("b", "Beta", "SG", "Medicine", 9, 2),
            entry_with_alerts("c", "Gamma", "SG", "Cosmetic", 5, 12),
        ] {
            data.counts.insert(key, value);
        }
        let rows = trending_from(&data, Some("SG"), None, Some(10), Some("alerts"));
        assert_eq!(rows[0].record_id, "a");
        assert_eq!(rows[1].record_id, "c");
        assert_eq!(rows[2].record_id, "b");
        let scans = trending_from(&data, Some("SG"), None, Some(10), None);
        assert_eq!(scans[0].record_id, "b");
    }
}
