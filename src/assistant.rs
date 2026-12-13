use axum::{extract::State, http::StatusCode, Json};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::AppState;

const MAX_MESSAGE: usize = 1000;
const MAX_BLOCKS: usize = 5;

#[derive(Debug, Deserialize)]
pub struct Turn {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Deserialize)]
pub struct AssistantRequest {
    pub message: String,
    #[serde(default)]
    pub context: Value,
    #[serde(default)]
    pub history: Vec<Turn>,
}

#[derive(Debug, Serialize)]
pub struct AssistantResponse {
    pub blocks: Vec<Value>,
    pub source: String,
}

fn bad(message: &str) -> (StatusCode, String) {
    (StatusCode::BAD_REQUEST, message.to_string())
}

fn trim_chars(value: &str, limit: usize) -> String {
    value.chars().take(limit).collect()
}

pub async fn answer(
    State(state): State<AppState>,
    Json(req): Json<AssistantRequest>,
) -> Result<Json<AssistantResponse>, (StatusCode, String)> {
    let message = req.message.trim();
    if message.is_empty() {
        return Err(bad("message is required"));
    }
    if message.chars().count() > MAX_MESSAGE {
        return Err(bad("message is too long"));
    }

    if let Ok(key) = std::env::var("OPENROUTER_API_KEY") {
        if !key.trim().is_empty() {
            if let Ok(blocks) = ask_openrouter(&state.http_client, &key, message, &req).await {
                if !blocks.is_empty() {
                    return Ok(Json(AssistantResponse {
                        blocks,
                        source: "openrouter".to_string(),
                    }));
                }
            }
        }
    }

    Ok(Json(AssistantResponse {
        blocks: fallback(message, &req.context),
        source: "fallback".to_string(),
    }))
}

async fn ask_openrouter(
    client: &reqwest::Client,
    key: &str,
    message: &str,
    req: &AssistantRequest,
) -> Result<Vec<Value>, ()> {
    let model = std::env::var("OPENROUTER_MODEL")
        .unwrap_or_else(|_| "openai/gpt-4o-mini".to_string());
    let context = trim_chars(&req.context.to_string(), 4000);
    let system = format!(
        "You are RecallRadar's in-app guide for ASEAN product recalls. \
Rules: use only CONTEXT; never invent products, recalls, agencies or dates; \
never say a product is safe; 'not on synced lists' is not a guarantee; \
answer in the language given by context.lang (en-SG, ms or th); \
reply ONLY as JSON: {{\"blocks\":[...]}}. Allowed blocks: \
{{\"type\":\"text\",\"text\":\"...\"}} (max 240 chars), \
{{\"type\":\"card\",\"title\":\"...\",\"body\":\"...\",\"tone\":\"neutral|warn|danger\"}}, \
{{\"type\":\"actions\",\"actions\":[{{\"label\":\"...\",\"kind\":\"set_category\",\"value\":\"Medicine|Cosmetic|Food|Medical Devices\"}}]}}. \
No HTML. Maximum 4 blocks. Be short and concrete. CONTEXT: {context}"
    );

    let mut messages = vec![json!({"role": "system", "content": system})];
    for turn in req.history.iter().rev().take(6).rev() {
        let role = if turn.role == "assistant" { "assistant" } else { "user" };
        let content = trim_chars(&turn.content, 600);
        if !content.trim().is_empty() {
            messages.push(json!({"role": role, "content": content}));
        }
    }
    messages.push(json!({"role": "user", "content": message}));

    let body = json!({
        "model": model,
        "messages": messages,
        "response_format": {"type": "json_object"},
        "temperature": 0.2,
        "max_tokens": 450,
    });

    let res = client
        .post("https://openrouter.ai/api/v1/chat/completions")
        .header("Authorization", format!("Bearer {key}"))
        .header("HTTP-Referer", "https://ai4sdg.huangbuilds.tech")
        .header("X-Title", "RecallRadar")
        .json(&body)
        .send()
        .await
        .map_err(|_| ())?;
    if !res.status().is_success() {
        return Err(());
    }
    let payload: Value = res.json().await.map_err(|_| ())?;
    let content = payload
        .get("choices")
        .and_then(|choices| choices.get(0))
        .and_then(|choice| choice.get("message"))
        .and_then(|message| message.get("content"))
        .and_then(|content| content.as_str())
        .ok_or(())?;
    let cleaned = content
        .trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();
    let parsed: Value = serde_json::from_str(cleaned).map_err(|_| ())?;
    Ok(sanitize(&parsed))
}

fn sanitize(parsed: &Value) -> Vec<Value> {
    let Some(blocks) = parsed.get("blocks").and_then(|value| value.as_array()) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for block in blocks.iter().take(MAX_BLOCKS) {
        let kind = block.get("type").and_then(|value| value.as_str()).unwrap_or("");
        match kind {
            "text" => {
                let text = block.get("text").and_then(|value| value.as_str()).unwrap_or("");
                let text = trim_chars(text.trim(), 300);
                if !text.is_empty() {
                    out.push(json!({"type": "text", "text": text}));
                }
            }
            "card" => {
                let title = trim_chars(
                    block.get("title").and_then(|value| value.as_str()).unwrap_or(""),
                    90,
                );
                let body = trim_chars(
                    block.get("body").and_then(|value| value.as_str()).unwrap_or(""),
                    300,
                );
                let tone = match block.get("tone").and_then(|value| value.as_str()) {
                    Some("warn") => "warn",
                    Some("danger") => "danger",
                    _ => "neutral",
                };
                if !title.is_empty() || !body.is_empty() {
                    out.push(json!({"type": "card", "title": title, "body": body, "tone": tone}));
                }
            }
            "actions" => {
                let Some(actions) = block.get("actions").and_then(|value| value.as_array()) else {
                    continue;
                };
                let mut clean = Vec::new();
                for action in actions.iter().take(3) {
                    let label = trim_chars(
                        action.get("label").and_then(|value| value.as_str()).unwrap_or(""),
                        60,
                    );
                    let action_kind = action.get("kind").and_then(|value| value.as_str()).unwrap_or("");
                    let value = action.get("value").and_then(|value| value.as_str()).unwrap_or("");
                    let allowed = match action_kind {
                        "set_category" => matches!(
                            value,
                            "Medicine" | "Cosmetic" | "Food" | "Medical Devices"
                        ),
                        "set_country" => matches!(value, "SG" | "MY" | "TH" | "ID" | "PH"),
                        _ => false,
                    };
                    if !label.is_empty() && allowed {
                        clean.push(json!({"label": label, "kind": action_kind, "value": value}));
                    }
                }
                if !clean.is_empty() {
                    out.push(json!({"type": "actions", "actions": clean}));
                }
            }
            _ => {}
        }
    }
    out
}

fn fallback(message: &str, context: &Value) -> Vec<Value> {
    let lang = context
        .get("lang")
        .and_then(|value| value.as_str())
        .unwrap_or("en-SG");
    let scans = context
        .get("scans")
        .and_then(|value| value.as_array())
        .cloned()
        .unwrap_or_default();
    let red = scans
        .iter()
        .filter(|scan| scan.get("verdict").and_then(|value| value.as_str()) == Some("RED"))
        .count();
    let lower = message.to_lowercase();

    let wants_alert = lower.contains("alert")
        || lower.contains("maklum")
        || lower.contains("แจ้ง")
        || lower.contains("notify");
    if wants_alert {
        let text = match lang {
            "ms" => "Saya boleh memantau satu kategori. Pilih satu di bawah.",
            "th" => "ฉันติดตามหมวดหมู่หนึ่งให้ได้ เลือกด้านล่าง",
            _ => "I can watch a category for you. Choose one below.",
        };
        return vec![
            json!({"type": "text", "text": text}),
            json!({"type": "actions", "actions": [
                {"label": "Medicine", "kind": "set_category", "value": "Medicine"},
                {"label": "Cosmetics", "kind": "set_category", "value": "Cosmetic"},
                {"label": "Food", "kind": "set_category", "value": "Food"}
            ]}),
        ];
    }

    let mut asks_safe = lower.contains("safe")
        || lower.contains("selamat")
        || lower.contains("ปลอดภัย")
        || lower.contains("guarantee")
        || lower.contains("no match")
        || lower.contains("not on");
    asks_safe = asks_safe || lower.contains("padanan") || lower.contains("ไม่พบ");
    if asks_safe {
        let (title, body) = match lang {
            "ms" => (
                "Tiada jaminan keselamatan",
                "Ketiadaan dalam senarai yang disegerakkan bukan bukti produk selamat. Aplikasi hanya menyatakan notis rasmi.",
            ),
            "th" => (
                "ไม่มีการรับประกันความปลอดภัย",
                "การไม่อยู่ในรายการที่ซิงค์ไม่ใช่หลักฐานว่าปลอดภัย แอปเพียงแสดงประกาศทางการ",
            ),
            _ => (
                "No guarantee of safety",
                "A missing match is not proof a product is safe. The app only restates official notices.",
            ),
        };
        return vec![json!({"type": "card", "title": title, "body": body, "tone": "warn"})];
    }

    if !scans.is_empty() {
        let text = match lang {
            "ms" => format!(
                "Anda telah menyemak {} produk. {} berada dalam senarai tarik balik rasmi.",
                scans.len(),
                red
            ),
            "th" => format!(
                "คุณตรวจสอบแล้ว {} ผลิตภัณฑ์ โดย {} อยู่ในรายการเรียกคืนทางการ",
                scans.len(),
                red
            ),
            _ => format!(
                "You have checked {} products. {} are on official recall lists.",
                scans.len(),
                red
            ),
        };
        let tone = if red > 0 { "danger" } else { "neutral" };
        return vec![
            json!({"type": "text", "text": text}),
            json!({"type": "card", "title": "Your last check", "body": scans[0].get("name").and_then(|value| value.as_str()).unwrap_or(""), "tone": tone}),
            json!({"type": "actions", "actions": [
                {"label": "Medicine", "kind": "set_category", "value": "Medicine"},
                {"label": "Cosmetics", "kind": "set_category", "value": "Cosmetic"}
            ]}),
        ];
    }

    let text = match lang {
        "ms" => "Tanya saya tentang imbasan anda, satu kategori, atau maksud sesuatu hasil.",
        "th" => "ถามฉันเกี่ยวกับการสแกน หมวดหมู่ หรือความหมายของผลลัพธ์",
        _ => "Ask me about your scans, a category, or what a result means.",
    };
    vec![json!({"type": "text", "text": text})]
}
