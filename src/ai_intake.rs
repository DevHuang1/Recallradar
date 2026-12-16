//! AI-assisted official-notice intake draft.
//!
//! This endpoint deliberately returns a **validated proposal only**. It never
//! writes a recall record, correction proposal, or snapshot. A human reviewer
//! must compare the draft with the official notice and submit any changes
//! through the existing correction workflow.

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const GROQ_CHAT_URL: &str = "https://api.groq.com/openai/v1/chat/completions";
const MAX_NOTICE_CHARS: usize = 20_000;
const MODEL_INPUT_CHARS: usize = 12_000;
const AGENCIES: [(&str, &str); 3] = [
    ("Malaysia NPRA", "MY"),
    ("Philippines FDA", "PH"),
    ("Singapore HSA", "SG"),
];

#[derive(Debug, Clone, Deserialize)]
pub struct IntakeRequest {
    pub notice_text: String,
    pub source_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IntakeDraft {
    pub product_name: String,
    pub brand: String,
    pub category: String,
    pub registration_no: String,
    pub batch_no: String,
    pub agency: String,
    pub country_code: String,
    pub hazard_substance: String,
    pub warning_level: String,
    pub recall_date: String,
    pub summary_en: String,
    pub official_source_url: String,
}

#[derive(Debug)]
pub enum IntakeError {
    BadRequest(String),
    Provider(String),
}

fn single_line(value: &Value, max_chars: usize) -> String {
    let raw = value.as_str().unwrap_or("").trim();
    let collapsed = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    collapsed.chars().take(max_chars).collect()
}

fn valid_https_url(url: &str) -> bool {
    let url = url.trim();
    url.starts_with("https://")
        && url.len() > "https://".len()
        && url.chars().count() <= 500
        && !url.chars().any(char::is_whitespace)
}

fn normalize_category(raw: &str) -> String {
    let lower = raw.to_lowercase();
    if lower.contains("cosmetic") {
        "Cosmetic".to_string()
    } else if lower.contains("medical device") || lower == "device" || lower == "devices" {
        "Medical Devices".to_string()
    } else if lower.contains("food") || lower.contains("beverage") {
        "Food".to_string()
    } else if lower.contains("medicine") || lower.contains("drug") || lower.contains("pharma") {
        "Medicine".to_string()
    } else {
        String::new()
    }
}

fn normalize_agency(raw: &str) -> Option<(&'static str, &'static str)> {
    let lower = raw.to_lowercase();
    if lower.contains("npra") || lower.contains("malaysia") {
        Some(AGENCIES[0])
    } else if lower.contains("philippine") || lower.contains("fda.gov.ph") {
        Some(AGENCIES[1])
    } else if lower.contains("hsa") || lower.contains("singapore") {
        Some(AGENCIES[2])
    } else {
        None
    }
}

fn valid_date(raw: &str) -> bool {
    let bytes = raw.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return false;
    }
    let digits = |slice: &str| slice.chars().all(|ch| ch.is_ascii_digit());
    if !digits(&raw[0..4]) || !digits(&raw[5..7]) || !digits(&raw[8..10]) {
        return false;
    }
    let year: u32 = raw[0..4].parse().unwrap_or(0);
    let month: u32 = raw[5..7].parse().unwrap_or(0);
    let day: u32 = raw[8..10].parse().unwrap_or(0);
    (1990..=2100).contains(&year) && (1..=12).contains(&month) && (1..=31).contains(&day)
}

pub fn validate_request(req: &IntakeRequest) -> Result<(String, String), String> {
    let text = req.notice_text.trim();
    if text.chars().count() < 20 {
        return Err("notice_text must be at least 20 characters.".to_string());
    }
    if text.chars().count() > MAX_NOTICE_CHARS {
        return Err(format!(
            "notice_text must be at most {} characters.",
            MAX_NOTICE_CHARS
        ));
    }
    let url = req.source_url.trim();
    if !valid_https_url(url) {
        return Err("source_url must be an https:// URL under 500 characters.".to_string());
    }
    Ok((text.to_string(), url.to_string()))
}

pub fn draft_from_model_json(
    raw: &str,
    source_url: &str,
) -> Result<(IntakeDraft, Vec<String>, Vec<String>), String> {
    let trimmed = raw
        .trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();
    let parsed: Value = serde_json::from_str(trimmed)
        .map_err(|_| "The model returned a draft that was not valid JSON.".to_string())?;

    let mut errors: Vec<String> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();

    let product_name = single_line(&parsed["product_name"], 240);
    let brand = single_line(&parsed["brand"], 120);
    let category = normalize_category(&single_line(&parsed["category"], 80));
    let registration_no = single_line(&parsed["registration_no"], 80);
    let batch_no = single_line(&parsed["batch_no"], 80);
    let raw_agency = single_line(&parsed["agency"], 120);
    let agency = normalize_agency(&raw_agency);
    let hazard_substance = single_line(&parsed["hazard_substance"], 240);
    let warning_level = single_line(&parsed["warning_level"], 120);
    let raw_date = single_line(&parsed["recall_date"], 20);
    let summary_en = single_line(&parsed["summary_en"], 1200);

    if product_name.is_empty() {
        errors.push("product_name is required.".to_string());
    }
    if category.is_empty() {
        errors.push(
            "category must be one of Cosmetic, Food, Medicine, or Medical Devices.".to_string(),
        );
    }
    if agency.is_none() {
        errors.push(
            "agency must be Malaysia NPRA, Philippines FDA, or Singapore HSA.".to_string(),
        );
    }
    let recall_date = if raw_date.is_empty() {
        warnings.push("recall_date was not extracted; confirm it from the notice.".to_string());
        String::new()
    } else if valid_date(&raw_date) {
        raw_date
    } else {
        errors.push("recall_date must be YYYY-MM-DD.".to_string());
        String::new()
    };
    if registration_no.is_empty() && batch_no.is_empty() {
        warnings.push("No registration number or batch code extracted.".to_string());
    }
    if hazard_substance.is_empty() {
        warnings.push("hazard_substance was not extracted.".to_string());
    }

    let (agency_name, country_code) = agency.unwrap_or(("", ""));
    Ok((
        IntakeDraft {
            product_name,
            brand,
            category,
            registration_no,
            batch_no,
            agency: agency_name.to_string(),
            country_code: country_code.to_string(),
            hazard_substance,
            warning_level,
            recall_date,
            summary_en,
            official_source_url: source_url.to_string(),
        },
        errors,
        warnings,
    ))
}

fn model_name() -> String {
    std::env::var("GROQ_MODEL")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "openai/gpt-oss-120b".to_string())
}

pub async fn draft_from_notice(client: &Client, req: &IntakeRequest) -> Result<Value, IntakeError> {
    let (notice_text, source_url) = validate_request(req).map_err(IntakeError::BadRequest)?;
    let api_key = std::env::var("GROQ_API_KEY")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            IntakeError::Provider("AI intake provider is not configured.".to_string())
        })?;
    let model = model_name();
    let instruction = "Extract a draft recall record from this official regulator notice. \
Return ONLY a valid JSON object with keys: product_name, brand, category, registration_no, batch_no, agency, country_code, hazard_substance, warning_level, recall_date, summary_en. \
Rules: use only facts present in the notice; use empty string for missing values; never invent registration numbers, batch numbers, dates, hazards, agencies, or URLs. \
category must be one of Cosmetic, Food, Medicine, Medical Devices. \
agency must be one of Malaysia NPRA, Philippines FDA, Singapore HSA; country_code must be MY, PH, or SG matching that agency. \
recall_date must be YYYY-MM-DD or empty. summary_en must be factual, under 40 words, with no medical advice. \
The source URL is supplied separately by the reviewer; do not return a URL field.";
    let excerpt: String = notice_text.chars().take(MODEL_INPUT_CHARS).collect();
    let payload = json!({
        "model": model,
        "temperature": 0.0,
        "max_tokens": 900,
        "reasoning_effort": "low",
        "response_format": { "type": "json_object" },
        "messages": [
            { "role": "system", "content": instruction },
            { "role": "user", "content": format!("OFFICIAL NOTICE TEXT:\n{}", excerpt) }
        ]
    });
    let response = client
        .post(GROQ_CHAT_URL)
        .bearer_auth(&api_key)
        .json(&payload)
        .timeout(std::time::Duration::from_secs(25))
        .send()
        .await
        .map_err(|_| IntakeError::Provider("AI intake provider request failed.".to_string()))?;
    if !response.status().is_success() {
        return Err(IntakeError::Provider(format!(
            "AI intake provider returned HTTP {}.",
            response.status()
        )));
    }
    let body: Value = response
        .json()
        .await
        .map_err(|_| IntakeError::Provider("AI intake provider returned invalid JSON.".to_string()))?;
    let content = body["choices"][0]["message"]["content"]
        .as_str()
        .ok_or_else(|| IntakeError::Provider("AI intake provider returned no content.".to_string()))?;
    let (draft, errors, warnings) =
        draft_from_model_json(content, &source_url).map_err(IntakeError::Provider)?;
    let is_complete = errors.is_empty();
    Ok(json!({
        "ok": true,
        "draft": draft,
        "model": model,
        "source": format!("groq:{}", model),
        "requires_human_review": true,
        "is_complete": is_complete,
        "validation": { "errors": errors, "warnings": warnings },
        "note": "Proposal only. Nothing was saved or published. Compare every field with the official notice and submit changes through the correction workflow."
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_agency_category_and_uses_reviewer_source_url() {
        let raw = r#"{
            "product_name": "  La Bliss Skin Brightening Cream ",
            "brand": "La Bliss",
            "category": "cosmetics",
            "registration_no": "NOT100200697K",
            "batch_no": "",
            "agency": "NPRA Malaysia",
            "country_code": "XX",
            "hazard_substance": "Tretinoin",
            "warning_level": "Official public alert",
            "recall_date": "2026-11-26",
            "summary_en": "Malaysia NPRA recalled the cream because it contains Tretinoin."
        }"#;
        let (draft, errors, warnings) =
            draft_from_model_json(raw, "https://www.npra.gov.my/notice").expect("draft");
        assert_eq!(draft.product_name, "La Bliss Skin Brightening Cream");
        assert_eq!(draft.category, "Cosmetic");
        assert_eq!(draft.agency, "Malaysia NPRA");
        assert_eq!(draft.country_code, "MY");
        assert_eq!(draft.official_source_url, "https://www.npra.gov.my/notice");
        assert!(errors.is_empty());
        assert!(warnings.is_empty());
    }

    #[test]
    fn flags_unknown_agency_bad_date_and_missing_product() {
        let raw = r#"{
            "product_name": "",
            "category": "food",
            "agency": "Unknown Agency",
            "recall_date": "26/11/2026",
            "batch_no": "B1"
        }"#;
        let (draft, errors, warnings) =
            draft_from_model_json(raw, "https://example.gov/notice").expect("draft");
        assert_eq!(draft.category, "Food");
        assert!(draft.agency.is_empty());
        assert!(draft.recall_date.is_empty());
        assert_eq!(errors.len(), 3);
        assert!(warnings.iter().any(|warning| warning.contains("hazard_substance")));
    }

    #[test]
    fn rejects_bad_request_inputs() {
        let short = IntakeRequest {
            notice_text: "short".to_string(),
            source_url: "https://www.fda.gov.ph/notice".to_string(),
        };
        assert!(validate_request(&short).is_err());
        let bad_url = IntakeRequest {
            notice_text: "This is a sufficiently long official notice body for extraction.".to_string(),
            source_url: "http://www.fda.gov.ph/notice".to_string(),
        };
        assert!(validate_request(&bad_url).is_err());
        let good = IntakeRequest {
            notice_text: "This is a sufficiently long official notice body for extraction.".to_string(),
            source_url: "https://www.fda.gov.ph/notice".to_string(),
        };
        assert!(validate_request(&good).is_ok());
    }

    #[test]
    fn accepts_fenced_json() {
        let raw = "```json\n{\"product_name\":\"X\",\"category\":\"Medicine\",\"agency\":\"Singapore HSA\",\"recall_date\":\"2026-11-03\"}\n```";
        let (draft, errors, _warnings) =
            draft_from_model_json(raw, "https://www.hsa.gov.sg/notice").expect("draft");
        assert_eq!(draft.agency, "Singapore HSA");
        assert_eq!(draft.country_code, "SG");
        assert!(errors.is_empty());
    }
}
