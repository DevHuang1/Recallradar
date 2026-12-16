//! Bounded deterministic retrieval for grounding AI calls.
//!
//! The model must never receive the entire live recall registry as prompt
//! context. These helpers rank records against a user's message using
//! identifiers, product-name matches and token overlap so callers can pass a
//! small, relevant evidence set to a model. Retrieval only narrows context;
//! the deterministic matcher still decides recall status.

use std::cmp::Ordering;
use std::collections::HashSet;

use crate::models::RecallRecord;

fn normalize_text(input: &str) -> String {
    let mut out = String::new();
    let mut needs_space = false;
    for ch in input.chars() {
        if ch.is_alphanumeric() {
            if needs_space && !out.is_empty() {
                out.push(' ');
            }
            out.extend(ch.to_lowercase());
            needs_space = false;
        } else {
            needs_space = true;
        }
    }
    out
}

fn normalize_id(input: &str) -> String {
    input
        .chars()
        .filter(|ch| ch.is_alphanumeric())
        .map(|ch| ch.to_ascii_uppercase())
        .collect()
}

fn is_stopword(token: &str) -> bool {
    matches!(
        token,
        "the"
            | "and"
            | "for"
            | "with"
            | "this"
            | "that"
            | "from"
            | "are"
            | "was"
            | "were"
            | "has"
            | "have"
            | "not"
            | "you"
            | "your"
            | "what"
            | "does"
            | "mean"
            | "about"
            | "can"
            | "how"
            | "why"
            | "who"
            | "where"
            | "when"
            | "which"
            | "product"
            | "products"
            | "produk"
            | "produkto"
            | "item"
            | "items"
            | "recall"
            | "recalls"
            | "recalled"
            | "batch"
            | "number"
            | "registration"
            | "reg"
            | "code"
            | "list"
            | "official"
            | "notice"
            | "safety"
            | "safe"
            | "check"
            | "label"
            | "scan"
            | "message"
            | "warning"
            | "alert"
            | "alerts"
            | "true"
            | "false"
            | "fake"
            | "news"
            | "forwarded"
            | "please"
            | "help"
            | "there"
            | "their"
            | "they"
            | "them"
            | "been"
            | "being"
            | "will"
            | "would"
            | "should"
            | "could"
            | "into"
            | "than"
            | "then"
            | "also"
            | "just"
            | "only"
            | "very"
            | "more"
            | "most"
            | "some"
            | "any"
            | "its"
            | "is"
            | "in"
            | "of"
            | "to"
            | "a"
            | "an"
            | "on"
            | "at"
            | "by"
            | "or"
            | "as"
            | "be"
            | "do"
            | "if"
            | "my"
            | "me"
            | "i"
            | "we"
            | "our"
            | "us"
            | "he"
            | "she"
            | "his"
            | "her"
            | "these"
            | "those"
            | "yang"
            | "dan"
            | "ini"
            | "itu"
            | "ada"
            | "tidak"
            | "apa"
            | "adalah"
            | "untuk"
            | "dengan"
            | "dari"
            | "dalam"
            | "pada"
            | "akan"
            | "atau"
            | "juga"
            | "boleh"
            | "saya"
            | "anda"
            | "kami"
            | "kita"
            | "mereka"
            | "ang"
            | "ng"
            | "mga"
            | "sa"
            | "ay"
            | "ito"
            | "iyan"
            | "may"
            | "mayroon"
            | "wala"
            | "hindi"
            | "po"
            | "ba"
            | "ko"
            | "mo"
            | "niya"
            | "namin"
            | "natin"
            | "ninyo"
            | "sila"
            | "siya"
            | "ako"
            | "ikaw"
            | "kayo"
            | "isang"
            | "na"
            | "pero"
            | "kung"
            | "dahil"
            | "upang"
            | "para"
            | "mula"
            | "hanggang"
            | "lang"
            | "lamang"
            | "rin"
            | "din"
            | "pag"
            | "mag"
            | "nag"
            | "tungkol"
            | "through"
            | "over"
            | "under"
            | "after"
            | "before"
    )
}

fn tokens(input: &str) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for token in normalize_text(input).split_whitespace() {
        let meaningful = token.chars().count() >= 3 || token.chars().any(|ch| ch.is_ascii_digit());
        if meaningful && !is_stopword(token) && seen.insert(token.to_string()) {
            out.push(token.to_string());
        }
    }
    out
}

struct Query {
    normalized: String,
    alnum_upper: String,
    tokens: Vec<String>,
}

impl Query {
    fn new(text: &str) -> Self {
        Self {
            normalized: normalize_text(text),
            alnum_upper: normalize_id(text),
            tokens: tokens(text),
        }
    }
}

fn score_record(record: &RecallRecord, query: &Query) -> f64 {
    let mut score = 0.0;

    let reg = normalize_id(&record.registration_no);
    if reg.len() >= 4 && query.alnum_upper.contains(&reg) {
        score += 100.0;
    }

    let batch = normalize_id(&record.batch_no);
    if batch.len() >= 3 && query.alnum_upper.contains(&batch) {
        score += 80.0;
    }

    let name = normalize_text(&record.product_name);
    if name.chars().count() >= 4 && query.normalized.contains(&name) {
        score += 60.0;
    }

    let brand = normalize_text(&record.brand);
    if brand.chars().count() >= 4 && query.normalized.contains(&brand) {
        score += 8.0;
    }

    let name_tokens: HashSet<String> = tokens(&record.product_name).into_iter().collect();
    let brand_tokens: HashSet<String> = tokens(&record.brand).into_iter().collect();
    let mut matched_name_tokens = 0usize;
    for token in &query.tokens {
        if name_tokens.contains(token) {
            score += 5.0;
            matched_name_tokens += 1;
        } else if brand_tokens.contains(token) {
            score += 2.0;
        }
    }
    if matched_name_tokens >= 2 {
        score += matched_name_tokens as f64 * 1.5;
    }

    score
}

fn sorted_by_recency<'a>(records: &'a [RecallRecord]) -> Vec<&'a RecallRecord> {
    let mut sorted: Vec<&RecallRecord> = records.iter().collect();
    sorted.sort_by(|a, b| {
        b.recall_date
            .cmp(&a.recall_date)
            .then_with(|| a.id.cmp(&b.id))
    });
    sorted
}

/// Returns only records with positive lexical relevance to `text`, highest
/// score first. Ties prefer the more recent recall date.
pub fn relevant_records_for_text(
    records: &[RecallRecord],
    text: &str,
    limit: usize,
) -> Vec<RecallRecord> {
    if records.is_empty() || limit == 0 {
        return Vec::new();
    }
    let query = Query::new(text);
    let mut scored: Vec<(f64, &RecallRecord)> = records
        .iter()
        .filter_map(|record| {
            let score = score_record(record, &query);
            (score > 0.0).then_some((score, record))
        })
        .collect();
    scored.sort_by(|a, b| {
        b.0.partial_cmp(&a.0)
            .unwrap_or(Ordering::Equal)
            .then_with(|| b.1.recall_date.cmp(&a.1.recall_date))
            .then_with(|| a.1.id.cmp(&b.1.id))
    });
    scored
        .into_iter()
        .take(limit)
        .map(|(_, record)| record.clone())
        .collect()
}

/// Returns the best lexical matches, or a small set of the most recent
/// records when nothing matches so callers still have bounded context.
pub fn shortlist_for_text(records: &[RecallRecord], text: &str, limit: usize) -> Vec<RecallRecord> {
    let matched = relevant_records_for_text(records, text, limit);
    if !matched.is_empty() {
        return matched;
    }
    sorted_by_recency(records)
        .into_iter()
        .take(limit.min(6))
        .cloned()
        .collect()
}

/// True when the record's full normalized product name appears in the text.
pub fn message_references_name(record: &RecallRecord, text: &str) -> bool {
    let name = normalize_text(&record.product_name);
    name.chars().count() >= 4 && normalize_text(text).contains(&name)
}

/// True when a non-trivial identifier (registration or batch) appears in the
/// text after stripping punctuation and case.
pub fn identifier_in_text(value: &str, text: &str) -> bool {
    let id = normalize_id(value);
    id.len() >= 3 && normalize_id(text).contains(&id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::LocalizedSummary;

    fn record(
        id: &str,
        name: &str,
        agency: &str,
        category: &str,
        registration: &str,
        batch: &str,
        date: &str,
    ) -> RecallRecord {
        RecallRecord {
            id: id.to_string(),
            product_name: name.to_string(),
            brand: name.split_whitespace().next().unwrap_or("").to_string(),
            category: category.to_string(),
            registration_no: registration.to_string(),
            batch_no: batch.to_string(),
            agency: agency.to_string(),
            country_code: "MY".to_string(),
            hazard_substance: "Test hazard".to_string(),
            warning_level: "Official public alert".to_string(),
            recall_date: date.to_string(),
            official_source_url: "https://example.test/notice".to_string(),
            plain_language_summary: LocalizedSummary {
                en: "Summary".to_string(),
                my: String::new(),
                ms: String::new(),
                th: String::new(),
                fil: String::new(),
            },
            reporting_steps: vec!["Contact the agency.".to_string()],
            provenance: None,
            translation_metadata: None,
        }
    }

    fn sample() -> Vec<RecallRecord> {
        vec![
            record(
                "A",
                "La Bliss Skin Brightening Cream",
                "Malaysia NPRA",
                "Cosmetic",
                "NOT100200697K",
                "",
                "2026-11-26",
            ),
            record(
                "B",
                "Sahaana Fairness Cream",
                "Malaysia NPRA",
                "Cosmetic",
                "",
                "",
                "2023-10-24",
            ),
            record(
                "C",
                "Agelmin Tablet 10 mg (cetirizine)",
                "Singapore HSA",
                "Medicine",
                "SIN12396P",
                "231871",
                "2026-11-03",
            ),
            record(
                "D",
                "Rissa Skin Moisturiser",
                "Malaysia NPRA",
                "Cosmetic",
                "",
                "",
                "2023-01-04",
            ),
        ]
    }

    #[test]
    fn exact_product_name_ranks_first() {
        let rows = sample();
        let hits = relevant_records_for_text(
            &rows,
            "Is La Bliss Skin Brightening Cream recalled in Malaysia?",
            5,
        );
        assert_eq!(hits.first().map(|r| r.id.as_str()), Some("A"));
        assert!(hits.iter().any(|r| r.id == "A"));
    }

    #[test]
    fn typo_and_token_overlap_still_retrieve_product() {
        let rows = sample();
        let hits = relevant_records_for_text(&rows, "La Blis Skin Brightening Cream", 5);
        assert_eq!(hits.first().map(|r| r.id.as_str()), Some("A"));
    }

    #[test]
    fn registration_and_batch_identifiers_retrieve_record() {
        let rows = sample();
        let reg_hits = relevant_records_for_text(&rows, "Registration NOT100200697K", 5);
        assert_eq!(reg_hits.first().map(|r| r.id.as_str()), Some("A"));
        let batch_hits = relevant_records_for_text(&rows, "I bought batch 231871", 5);
        assert_eq!(batch_hits.first().map(|r| r.id.as_str()), Some("C"));
    }

    #[test]
    fn shortlist_falls_back_to_recent_records() {
        let rows = sample();
        assert!(relevant_records_for_text(&rows, "How do I scan a label?", 5).is_empty());
        let shortlist = shortlist_for_text(&rows, "How do I scan a label?", 5);
        assert_eq!(shortlist.len(), 4);
        assert_eq!(shortlist[0].id, "A"); // 2026-11-26 is the most recent
    }

    #[test]
    fn references_name_and_identifiers() {
        let rows = sample();
        assert!(message_references_name(
            &rows[0],
            "Please check La Bliss Skin Brightening Cream"
        ));
        assert!(!message_references_name(&rows[0], "Please check Sahaana"));
        assert!(identifier_in_text("SIN12396P", "reg: sin-12396p"));
        assert!(identifier_in_text("231871", "Batch 231871"));
        assert!(!identifier_in_text("231871", "Batch 999999"));
    }

    #[test]
    fn duplicate_product_names_disambiguated_by_batch() {
        let rows: Vec<RecallRecord> = (0..12)
            .map(|index| {
                record(
                    &format!("DUP-{index}"),
                    "Dup Cream",
                    "Malaysia NPRA",
                    "Cosmetic",
                    &format!("REG{index:04}"),
                    &format!("B{index:04}"),
                    if index == 7 {
                        "2026-12-01"
                    } else {
                        "2024-01-01"
                    },
                )
            })
            .collect();
        let hits = relevant_records_for_text(&rows, "Dup Cream batch B0007", 5);
        assert_eq!(hits.first().map(|r| r.id.as_str()), Some("DUP-7"));
    }

    #[test]
    fn long_noisy_claim_still_retrieves_target() {
        let rows = sample();
        let filler = "Please forward this message to all family groups. ".repeat(80);
        let claim =
            format!("{filler} Warning: La Bliss Skin Brightening Cream contains Tretinoin.");
        let hits = relevant_records_for_text(&rows, &claim, 5);
        assert_eq!(hits.first().map(|r| r.id.as_str()), Some("A"));
    }

    #[test]
    fn top_k_limit_is_respected_for_common_terms() {
        let rows: Vec<RecallRecord> = (0..25)
            .map(|index| {
                record(
                    &format!("CREAM-{index}"),
                    &format!("Generic Skin Cream {index}"),
                    "Malaysia NPRA",
                    "Cosmetic",
                    "",
                    "",
                    "2024-01-01",
                )
            })
            .collect();
        let hits = relevant_records_for_text(&rows, "skin cream", 10);
        assert_eq!(hits.len(), 10);
        let shortlist = shortlist_for_text(&rows, "skin cream", 10);
        assert_eq!(shortlist.len(), 10);
    }
}
