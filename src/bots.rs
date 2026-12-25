use base64::{engine::general_purpose::STANDARD, Engine as _};
use hmac::{Hmac, Mac};
use sha2::Sha256;

use crate::groq;
use crate::matcher::match_against_registry;
use crate::models::{ScanInput, VerdictLevel};
use crate::registry::RecallRegistry;

type HmacSha256 = Hmac<Sha256>;

pub fn verify_line_signature(secret: &str, body: &[u8], signature: &str) -> bool {
    let mut mac = match HmacSha256::new_from_slice(secret.as_bytes()) {
        Ok(mac) => mac,
        Err(_) => return false,
    };
    mac.update(body);
    let expected = STANDARD.encode(mac.finalize().into_bytes());
    expected == signature
}

fn public_link() -> String {
    std::env::var("PUBLIC_BASE_URL")
        .ok()
        .map(|url| url.trim().trim_end_matches('/').to_string())
        .filter(|url| !url.is_empty())
        .unwrap_or_else(|| "https://recallradar.site".to_string())
}

fn truncate(text: &str, limit: usize) -> String {
    let mut out: String = text.chars().take(limit).collect();
    if text.chars().count() > limit {
        out.push('…');
    }
    out
}

pub fn detect_lang(text: &str, fallback: &str) -> String {
    let lower = text.to_lowercase();
    if text
        .chars()
        .any(|ch| ('\u{0E00}'..='\u{0E7F}').contains(&ch))
    {
        "th".to_string()
    } else if text
        .chars()
        .any(|ch| ('\u{4E00}'..='\u{9FFF}').contains(&ch))
    {
        "zh".to_string()
    } else if [
        "ano", "paano", "bakit", "produkto", "gamot", "babala", "paalala",
    ]
    .iter()
    .any(|word| {
        lower
            .split(|c: char| !c.is_alphanumeric())
            .any(|part| part == *word)
    }) {
        "fil".to_string()
    } else {
        fallback.to_string()
    }
}

fn is_greeting(text: &str) -> bool {
    let lower = text.trim().to_lowercase();
    matches!(
        lower.as_str(),
        "hi" | "hello" | "hey" | "help" | "start" | "menu" | "help me" | "hai" | "helo"
    ) || lower.contains("မင်္ဂလာပါ")
        || lower.contains("ဟယ်လို")
        || lower.contains("สวัสดี")
        || lower.contains("你好")
        || lower.contains("您好")
        || lower.contains("selamat datang")
}

fn looks_like_question(text: &str) -> bool {
    let lower = text.trim().to_lowercase();
    if lower.ends_with('?') {
        return true;
    }
    let first = lower
        .split(|c: char| !c.is_alphanumeric())
        .next()
        .unwrap_or("");
    matches!(
        first,
        "what"
            | "why"
            | "how"
            | "when"
            | "where"
            | "who"
            | "can"
            | "could"
            | "should"
            | "is"
            | "are"
            | "do"
            | "does"
            | "tell"
            | "explain"
            | "help"
    ) || ["ဘာ", "ဘယ်", "လား", "อะไร", "ทำไม", "ไหม"]
        .iter()
        .any(|marker| lower.contains(marker))
}

/// Shared text reply used by the LINE and Viber adapters.
pub async fn bot_reply(
    registry: &RecallRegistry,
    client: &reqwest::Client,
    text: &str,
    lang: &str,
) -> String {
    let cleaned = text.trim();
    let link = public_link();
    if cleaned.is_empty() || is_greeting(cleaned) {
        return truncate(
            &format!(
                "RecallRadar ASEAN\n\nSend a product name, registration ID, or batch number and I will check the synced official recall lists.\n\nYou can also ask how to report a bad product.\n\nOpen the app: {}",
                link
            ),
            3000,
        );
    }

    let records = registry.all();
    let input = ScanInput {
        product_name: Some(cleaned.to_string()),
        registration_no: None,
        batch_no: None,
        lang: Some(lang.to_string()),
    };
    let result = match_against_registry(&input, &records);

    match result.verdict {
        VerdictLevel::Red => {
            if let Some(record) = result.matched_record {
                truncate(
                    &format!(
                        "⚠️ OFFICIAL RECALL MATCH\n\n{}\nAgency: {}\nHazard: {}\nReg: {} · Batch: {}\n\n{}\n\nOfficial notice: {}\n\nShared by RecallRadar ASEAN: {}",
                        record.product_name,
                        record.agency,
                        record.hazard_substance,
                        record.registration_no,
                        record.batch_no,
                        result.plain_language_summary,
                        record.official_source_url,
                        link
                    ),
                    3000,
                )
            } else {
                result.plain_language_summary
            }
        }
        VerdictLevel::Amber => {
            if let Some(record) = result.matched_record {
                truncate(
                    &format!(
                        "⚠️ POSSIBLE MATCH — CHECK THE LABEL\n\n{}\nAgency: {}\nHazard: {}\nReg: {} · Batch: {}\n\n{}\n\nCompare the batch and registration number before using it.\nOfficial notice: {}\n\nRecallRadar ASEAN: {}",
                        record.product_name,
                        record.agency,
                        record.hazard_substance,
                        record.registration_no,
                        record.batch_no,
                        result.plain_language_summary,
                        record.official_source_url,
                        link
                    ),
                    3000,
                )
            } else {
                result.plain_language_summary
            }
        }
        VerdictLevel::SlateGray => {
            if looks_like_question(cleaned) || cleaned.split_whitespace().count() > 6 {
                if let Ok(answer) =
                    groq::answer_question(client, &records, cleaned, &[], lang).await
                {
                    return truncate(
                        &format!(
                            "{}\n\n{}\n\nOfficial-synced helper. More: {}",
                            answer.title, answer.answer, link
                        ),
                        3000,
                    );
                }
            }
            truncate(
                &format!(
                    "ℹ️ No active recall found in the synced ASEAN lists for \"{}\".\n\nThis does NOT prove the product is safe or authentic. Check the label, batch number, and your national FDA before use.\n\nRecallRadar ASEAN: {}",
                    cleaned, link
                ),
                3000,
            )
        }
    }
}
