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

fn is_script_mark(ch: char) -> bool {
    let c = ch as u32;
    (0x0300..=0x036F).contains(&c)
        || (0x0E31..=0x0E3A).contains(&c)
        || (0x0E47..=0x0E4E).contains(&c)
}

fn normalize_text(input: &str) -> String {
    let mut out = String::new();
    let mut needs_space = false;
    for ch in input.chars() {
        if ch.is_alphanumeric() || is_script_mark(ch) {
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

fn is_cjk(ch: char) -> bool {
    matches!(ch as u32, 0x3400..=0x4DBF | 0x4E00..=0x9FFF)
}

fn is_thai(ch: char) -> bool {
    matches!(ch as u32, 0x0E00..=0x0E7F)
}

fn is_cjk_stop_char(ch: char) -> bool {
    matches!(
        ch,
        '的' | '了'
            | '和'
            | '在'
            | '是'
            | '有'
            | '与'
            | '及'
            | '或'
            | '中'
            | '对'
            | '为'
            | '不'
            | '吗'
            | '呢'
            | '我'
            | '你'
            | '他'
            | '她'
            | '它'
            | '们'
            | '这'
            | '那'
            | '哪'
            | '个'
    )
}

fn push_token(seen: &mut HashSet<String>, out: &mut Vec<String>, token: &str) {
    if !token.is_empty() && !is_stopword(token) && seen.insert(token.to_string()) {
        out.push(token.to_string());
    }
}

fn tokens(input: &str) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for word in normalize_text(input).split_whitespace() {
        let chars: Vec<char> = word.chars().collect();
        let mut index = 0usize;
        while index < chars.len() {
            let ch = chars[index];
            if is_cjk(ch) {
                let start = index;
                while index < chars.len() && is_cjk(chars[index]) {
                    index += 1;
                }
                let run = &chars[start..index];
                if run.len() == 1 {
                    if !is_cjk_stop_char(run[0]) {
                        push_token(&mut seen, &mut out, &run[0].to_string());
                    }
                } else {
                    for pair in run.windows(2) {
                        push_token(&mut seen, &mut out, &pair.iter().collect::<String>());
                    }
                    for c in run {
                        if !is_cjk_stop_char(*c) {
                            push_token(&mut seen, &mut out, &c.to_string());
                        }
                    }
                }
            } else if is_thai(ch) || is_script_mark(ch) {
                let start = index;
                while index < chars.len() && (is_thai(chars[index]) || is_script_mark(chars[index]))
                {
                    index += 1;
                }
                let run = &chars[start..index];
                if run.len() <= 2 {
                    push_token(&mut seen, &mut out, &run.iter().collect::<String>());
                } else {
                    for pair in run.windows(2) {
                        push_token(&mut seen, &mut out, &pair.iter().collect::<String>());
                    }
                    if run.len() <= 6 {
                        push_token(&mut seen, &mut out, &run.iter().collect::<String>());
                    }
                }
            } else {
                let start = index;
                while index < chars.len()
                    && !is_cjk(chars[index])
                    && !is_thai(chars[index])
                    && !is_script_mark(chars[index])
                {
                    index += 1;
                }
                let token: String = chars[start..index].iter().collect();
                let meaningful =
                    token.chars().count() >= 3 || token.chars().any(|c| c.is_ascii_digit());
                if meaningful {
                    push_token(&mut seen, &mut out, &token);
                }
            }
        }
    }
    out
}

const CATEGORY_ALIASES: &[(&str, &[&str])] = &[
    (
        "medicine",
        &[
            "medicine",
            "medicines",
            "drug",
            "drugs",
            "ubat",
            "gamot",
            "药",
            "药品",
            "药物",
            "ยา",
        ],
    ),
    (
        "food",
        &[
            "food",
            "foods",
            "makanan",
            "pagkain",
            "食品",
            "食物",
            "อาหาร",
        ],
    ),
    (
        "cosmetic",
        &[
            "cosmetic",
            "cosmetics",
            "kosmetik",
            "kosmetiko",
            "化妆品",
            "美容",
            "เครื่องสำอาง",
        ],
    ),
    (
        "medical device",
        &[
            "medical device",
            "medical devices",
            "device",
            "devices",
            "peranti",
            "医疗器械",
            "อุปกรณ์การแพทย์",
        ],
    ),
];

const HAZARD_ALIASES: &[(&str, &[&str])] = &[
    ("mercury", &["mercury", "merkuri", "水银", "汞", "ปรอท"]),
    ("tretinoin", &["tretinoin", "维a酸", "เตรติโนอิน"]),
    (
        "hydroquinone",
        &["hydroquinone", "hidrokuinon", "对苯二酚", "ไฮโดรควิโนน"],
    ),
    (
        "sibutramine",
        &["sibutramine", "sibutramina", "西布曲明", "ไซบูทรามีน"],
    ),
    (
        "phenylbutazone",
        &["phenylbutazone", "fenilbutazon", "保泰松", "เฟนิลบิวทาโซน"],
    ),
    ("tadalafil", &["tadalafil", "他达拉非", "ทาดาลาฟิล"]),
    (
        "cronobacter",
        &["cronobacter", "克罗诺杆菌", "ครอโนแบคเตอร์"],
    ),
];

fn alias_present(normalized: &str, alias: &str) -> bool {
    let alias_norm = normalize_text(alias);
    if alias_norm.is_empty() {
        return false;
    }
    if alias_norm.chars().any(|c| !c.is_ascii()) {
        return normalized.contains(&alias_norm);
    }
    normalized.split_whitespace().any(|word| word == alias_norm)
}

fn category_hints(normalized: &str) -> HashSet<&'static str> {
    let mut out = HashSet::new();
    for (canonical, aliases) in CATEGORY_ALIASES {
        if aliases.iter().any(|alias| alias_present(normalized, alias)) {
            out.insert(*canonical);
        }
    }
    out
}

fn hazard_hints(normalized: &str) -> HashSet<&'static str> {
    let mut out = HashSet::new();
    for (canonical, aliases) in HAZARD_ALIASES {
        if aliases.iter().any(|alias| alias_present(normalized, alias)) {
            out.insert(*canonical);
        }
    }
    out
}

fn record_category_key(record_category: &str) -> Option<&'static str> {
    let norm = normalize_text(record_category);
    for (canonical, _) in CATEGORY_ALIASES {
        if canonical.split_whitespace().all(|word| {
            norm.split_whitespace()
                .any(|part| part == word || part.starts_with(word))
        }) {
            return Some(*canonical);
        }
    }
    None
}

fn levenshtein(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    if a.is_empty() {
        return b.len();
    }
    if b.is_empty() {
        return a.len();
    }
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.iter().enumerate() {
        let mut cur = vec![i + 1; b.len() + 1];
        for (j, cb) in b.iter().enumerate() {
            let cost = usize::from(ca != cb);
            cur[j + 1] = (prev[j + 1] + 1).min(cur[j] + 1).min(prev[j] + cost);
        }
        prev = cur;
    }
    prev[b.len()]
}

fn is_latin_token(value: &str) -> bool {
    value.chars().all(|ch| ch.is_ascii_alphanumeric())
}

fn token_match(query_token: &str, target: &str) -> f64 {
    if query_token == target {
        return 1.0;
    }
    let qn = query_token.chars().count();
    let tn = target.chars().count();
    if qn < 3 || tn < 3 {
        return 0.0;
    }
    if qn >= 4 && tn >= 4 && (target.contains(query_token) || query_token.contains(target)) {
        return 0.6;
    }
    if qn >= 4
        && tn >= 4
        && is_latin_token(query_token)
        && is_latin_token(target)
        && qn.max(tn) - qn.min(tn) <= 2
    {
        let max = if qn.max(tn) >= 7 { 2 } else { 1 };
        if levenshtein(query_token, target) <= max {
            return 0.75;
        }
    }
    if !is_latin_token(query_token) && target.contains(query_token) {
        return 0.6;
    }
    0.0
}

fn best_token_match(query_tokens: &[String], target_tokens: &HashSet<String>) -> (f64, usize) {
    let mut score = 0.0;
    let mut matched = 0usize;
    for token in query_tokens {
        let mut best = 0.0f64;
        for target in target_tokens {
            let similarity = token_match(token, target);
            if similarity > best {
                best = similarity;
            }
        }
        if best > 0.0 {
            score += best;
            matched += 1;
        }
    }
    (score, matched)
}

struct Query {
    normalized: String,
    alnum_upper: String,
    tokens: Vec<String>,
    category_hints: HashSet<&'static str>,
    hazard_hints: HashSet<&'static str>,
    has_non_ascii: bool,
}

impl Query {
    fn new(text: &str) -> Self {
        let normalized = normalize_text(text);
        Self {
            category_hints: category_hints(&normalized),
            hazard_hints: hazard_hints(&normalized),
            has_non_ascii: normalized.chars().any(|ch| !ch.is_ascii()),
            alnum_upper: normalize_id(text),
            tokens: tokens(text),
            normalized,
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
    let (name_score, matched_name) = best_token_match(&query.tokens, &name_tokens);
    score += name_score * 6.0;
    if matched_name >= 2 {
        score += matched_name as f64 * 1.5;
    }
    let (brand_score, _) = best_token_match(&query.tokens, &brand_tokens);
    score += brand_score * 2.5;

    let agency_tokens: HashSet<String> = tokens(&record.agency).into_iter().collect();
    let (agency_score, _) = best_token_match(&query.tokens, &agency_tokens);
    score += agency_score * 2.0;

    let hazard_keys = hazard_hints(&normalize_text(&record.hazard_substance));
    let hazard_alias_matches = query
        .hazard_hints
        .iter()
        .filter(|key| hazard_keys.contains(*key))
        .count();
    if hazard_alias_matches > 0 {
        score += 12.0 + (hazard_alias_matches.saturating_sub(1) as f64) * 4.0;
    }
    let hazard_tokens: HashSet<String> = tokens(&record.hazard_substance).into_iter().collect();
    let (hazard_score, _) = best_token_match(&query.tokens, &hazard_tokens);
    score += hazard_score * 5.0;

    if let Some(category) = record_category_key(&record.category) {
        if query.category_hints.contains(category) {
            score += 6.0;
        }
    }
    let category_tokens: HashSet<String> = tokens(&record.category).into_iter().collect();
    let (category_score, _) = best_token_match(&query.tokens, &category_tokens);
    score += category_score * 2.5;

    // Summary fields help multilingual queries and non-name questions, while
    // staying out of the hot path for direct product-name matches.
    if score == 0.0 || matched_name == 0 || query.has_non_ascii {
        let summary = &record.plain_language_summary;
        let mut summary_tokens: HashSet<String> = HashSet::new();
        for text in [&summary.en, &summary.ms, &summary.th, &summary.fil] {
            if !text.is_empty() {
                summary_tokens.extend(tokens(text));
            }
        }
        let (summary_score, _) = best_token_match(&query.tokens, &summary_tokens);
        score += summary_score.min(6.0) * 1.5;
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

fn is_generic_name_token(token: &str) -> bool {
    matches!(
        token,
        "skin"
            | "cream"
            | "creams"
            | "lotion"
            | "serum"
            | "toner"
            | "gel"
            | "soap"
            | "shampoo"
            | "conditioner"
            | "capsule"
            | "capsules"
            | "tablet"
            | "tablets"
            | "pill"
            | "pills"
            | "syrup"
            | "drop"
            | "drops"
            | "injection"
            | "injector"
            | "spray"
            | "powder"
            | "sachet"
            | "milk"
            | "formula"
            | "coffee"
            | "drink"
            | "food"
            | "supplement"
            | "supplements"
            | "cosmetic"
            | "cosmetics"
            | "medicine"
            | "medicines"
            | "medical"
            | "device"
            | "devices"
            | "original"
            | "plus"
            | "extra"
            | "ultra"
            | "super"
            | "advanced"
            | "brightening"
            | "whitening"
            | "fairness"
            | "beauty"
            | "face"
            | "facial"
            | "body"
            | "hand"
            | "foot"
            | "night"
            | "day"
            | "daily"
            | "care"
            | "treatment"
            | "solution"
            | "liquid"
            | "oil"
            | "balm"
            | "wax"
            | "scrub"
            | "mask"
            | "cleansing"
            | "foam"
            | "moisturiser"
            | "moisturizer"
            | "sunscreen"
            | "sunblock"
            | "lip"
            | "eye"
            | "eyes"
            | "hair"
            | "herbal"
            | "natural"
            | "organic"
            | "vitamin"
            | "with"
            | "and"
            | "for"
            | "the"
            | "of"
            | "mg"
            | "ml"
            | "g"
            | "a"
            | "e"
            | "ip"
            | "bp"
            | "usp"
    )
}

fn name_token_matches(name_token: &str, text_token: &str) -> bool {
    if name_token == text_token {
        return true;
    }
    name_token.strip_suffix('s').unwrap_or(name_token)
        == text_token.strip_suffix('s').unwrap_or(text_token)
}

/// True when the forwarded text references the record's product by full name,
/// or by a natural shorthand retaining the distinctive brand tokens (for
/// example "La Bliss cream" for "La Bliss Skin Brightening Cream").
pub fn message_references_name(record: &RecallRecord, text: &str) -> bool {
    let name = normalize_text(&record.product_name);
    if name.chars().count() < 4 {
        return false;
    }
    let text_norm = normalize_text(text);
    if text_norm.contains(&name) {
        return true;
    }
    let name_tokens: Vec<String> = name
        .split_whitespace()
        .filter(|token| token.chars().count() >= 2 || token.chars().any(|ch| ch.is_ascii_digit()))
        .map(str::to_string)
        .collect();
    if name_tokens.len() < 2 {
        return false;
    }
    let text_tokens: HashSet<String> = text_norm.split_whitespace().map(str::to_string).collect();
    let matched: Vec<&String> = name_tokens
        .iter()
        .filter(|token| {
            text_tokens
                .iter()
                .any(|text_token| name_token_matches(token, text_token))
        })
        .collect();
    let distinctive: Vec<&String> = name_tokens
        .iter()
        .filter(|token| {
            token.chars().count() >= 3
                && !is_generic_name_token(token.as_str())
                && !token.chars().all(|ch| ch.is_ascii_digit())
        })
        .collect();
    if distinctive.is_empty() {
        return matched.len() >= 2;
    }
    let matched_distinctive = distinctive
        .iter()
        .filter(|token| matched.iter().any(|hit| hit.as_str() == token.as_str()))
        .count();
    if distinctive.len() == 1 {
        let only = distinctive[0];
        return matched_distinctive == 1 && (matched.len() >= 2 || only.chars().count() >= 6);
    }
    matched_distinctive == distinctive.len() && matched.len() >= 2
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
    fn shorthand_brand_plus_product_form_references_record() {
        let rows = sample();
        assert!(message_references_name(
            &rows[0],
            "Health alert: La Bliss cream contains mercury, stop using it."
        ));
        assert!(message_references_name(
            &rows[0],
            "La Bliss Skin Brightening"
        ));
        assert!(!message_references_name(&rows[0], "Try this new cream"));
        assert!(!message_references_name(&rows[0], "This cleanser is great"));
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
    fn retrieval_evaluation_fixture() {
        let raw_records =
            std::fs::read_to_string("data/asean_recalls.json").expect("data/asean_recalls.json");
        let records: Vec<RecallRecord> = serde_json::from_str(&raw_records).expect("parse records");
        let raw_cases = std::fs::read_to_string("fixtures/evaluation/retrieval-cases.json")
            .expect("retrieval-cases.json");
        let fixture: serde_json::Value = serde_json::from_str(&raw_cases).expect("parse fixture");
        let cases = fixture["cases"].as_array().expect("cases array");
        let mut top1 = 0usize;
        let mut hit5 = 0usize;
        let mut misses = Vec::new();
        for case in cases {
            let query = case["query"].as_str().unwrap_or("");
            let expected: Vec<&str> = case["expected_any"]
                .as_array()
                .map(|items| items.iter().filter_map(|v| v.as_str()).collect())
                .unwrap_or_default();
            let hits = relevant_records_for_text(&records, query, 5);
            if hits
                .first()
                .is_some_and(|record| expected.contains(&record.id.as_str()))
            {
                top1 += 1;
            }
            if hits
                .iter()
                .any(|record| expected.contains(&record.id.as_str()))
            {
                hit5 += 1;
            } else {
                misses.push(case["case_id"].as_str().unwrap_or(query).to_string());
            }
        }
        println!(
            "{}",
            serde_json::json!({
                "suite": "retrieval-evaluation",
                "cases": cases.len(),
                "top1": format!("{top1}/{}", cases.len()),
                "hit_at_5": format!("{hit5}/{}", cases.len()),
                "misses": misses,
            })
        );
        assert!(!cases.is_empty(), "retrieval fixture must have cases");
        assert!(
            top1 * 100 >= cases.len() * 92,
            "retrieval top-1 regressed: {top1}/{}",
            cases.len()
        );
        assert_eq!(hit5, cases.len(), "retrieval hit@5 must cover every case");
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
