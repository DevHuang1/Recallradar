use crate::models::{FieldScoreBreakdown, MatchResponse, RecallRecord, ScanInput, VerdictLevel};

pub const WEIGHT_REG: f64 = 0.45;
pub const WEIGHT_NAME: f64 = 0.35;
pub const WEIGHT_BATCH: f64 = 0.20;

pub const THRESHOLD_RED: f64 = 0.85;
pub const THRESHOLD_AMBER: f64 = 0.60;

fn normalize_name(input: &str) -> String {
    input
        .trim()
        .to_lowercase()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn is_generic_product_token(token: &str) -> bool {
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
    )
}

fn product_tokens(input: &str) -> Vec<String> {
    normalize_name(input)
        .split(|ch: char| !ch.is_alphanumeric())
        .filter(|token| !token.is_empty())
        .map(str::to_string)
        .collect()
}

fn product_token_matches(a: &str, b: &str) -> bool {
    a == b || a.strip_suffix('s').unwrap_or(a) == b.strip_suffix('s').unwrap_or(b)
}

/// Shortened label names ("La Bliss cream", "Panadol") should rank their full
/// official product above shorter unrelated products that happen to have a
/// similar edit distance. Only distinctive tokens count, and every
/// distinctive input token must appear in the official name. The score stays
/// below the RED threshold so a shorthand name remains a possible match.
fn shortened_name_score(input: &str, target: &str) -> f64 {
    let input_tokens: Vec<String> = product_tokens(input)
        .into_iter()
        .filter(|token| {
            token.chars().count() >= 2
                && !token.chars().all(|ch| ch.is_ascii_digit())
                && !is_generic_product_token(token)
        })
        .collect();
    if input_tokens.is_empty() || input_tokens.len() > 8 {
        return 0.0;
    }
    if !input_tokens.iter().any(|token| token.chars().count() >= 4) {
        return 0.0;
    }
    let target_tokens = product_tokens(target);
    let all_match = input_tokens.iter().all(|token| {
        target_tokens
            .iter()
            .any(|candidate| product_token_matches(token, candidate))
    });
    if all_match {
        0.82
    } else {
        0.0
    }
}

fn normalize_id(input: &str) -> String {
    input
        .chars()
        .filter(|c| c.is_alphanumeric())
        .map(|c| c.to_ascii_uppercase())
        .collect()
}

/// Pure-Rust Jaro-Winkler similarity in [0.0, 1.0], Unicode-safe.
pub fn jaro_winkler(a: &str, b: &str) -> f64 {
    let a_chars: Vec<char> = a.chars().collect();
    let b_chars: Vec<char> = b.chars().collect();
    let len_a = a_chars.len();
    let len_b = b_chars.len();

    if len_a == 0 && len_b == 0 {
        return 1.0;
    }
    if len_a == 0 || len_b == 0 {
        return 0.0;
    }

    let match_distance = (len_a.max(len_b) / 2).saturating_sub(1);
    let mut a_matches = vec![false; len_a];
    let mut b_matches = vec![false; len_b];

    let mut matches = 0usize;
    for i in 0..len_a {
        let start = i.saturating_sub(match_distance);
        let end = (i + match_distance + 1).min(len_b);
        for j in start..end {
            if b_matches[j] || a_chars[i] != b_chars[j] {
                continue;
            }
            a_matches[i] = true;
            b_matches[j] = true;
            matches += 1;
            break;
        }
    }

    if matches == 0 {
        return 0.0;
    }

    let mut transpositions = 0usize;
    let mut k = 0usize;
    for i in 0..len_a {
        if !a_matches[i] {
            continue;
        }
        while !b_matches[k] {
            k += 1;
        }
        if a_chars[i] != b_chars[k] {
            transpositions += 1;
        }
        k += 1;
    }

    let m = matches as f64;
    let jaro =
        (m / len_a as f64 + m / len_b as f64 + (m - (transpositions as f64 / 2.0)) / m) / 3.0;

    let prefix_len = a_chars
        .iter()
        .zip(b_chars.iter())
        .take(4)
        .take_while(|(ca, cb)| ca == cb)
        .count();

    if jaro >= 0.7 {
        (jaro + (prefix_len as f64 * 0.1 * (1.0 - jaro))).min(1.0)
    } else {
        jaro
    }
}

/// Pure-Rust normalized Levenshtein similarity in [0.0, 1.0], Unicode-safe.
pub fn normalized_levenshtein(a: &str, b: &str) -> f64 {
    let a_chars: Vec<char> = a.chars().collect();
    let b_chars: Vec<char> = b.chars().collect();
    let len_a = a_chars.len();
    let len_b = b_chars.len();

    if len_a == 0 && len_b == 0 {
        return 1.0;
    }
    if len_a == 0 || len_b == 0 {
        return 0.0;
    }

    let mut prev: Vec<usize> = (0..=len_b).collect();
    let mut curr = vec![0usize; len_b + 1];

    for (i, &ca) in a_chars.iter().enumerate() {
        curr[0] = i + 1;
        for (j, &cb) in b_chars.iter().enumerate() {
            let cost = usize::from(ca != cb);
            curr[j + 1] = (prev[j + 1] + 1).min(curr[j] + 1).min(prev[j] + cost);
        }
        std::mem::swap(&mut prev, &mut curr);
    }

    let dist = prev[len_b] as f64;
    let max_len = len_a.max(len_b) as f64;
    (1.0 - dist / max_len).max(0.0)
}

fn blended_similarity(a: &str, b: &str) -> (f64, f64, f64) {
    let jw = jaro_winkler(a, b);
    let lev = normalized_levenshtein(a, b);
    let blended = 0.5 * jw + 0.5 * lev;
    (jw, lev, blended)
}

fn clean_opt(opt: &Option<String>) -> Option<String> {
    opt.as_ref()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn round4(val: f64) -> f64 {
    (val * 10_000.0).round() / 10_000.0
}

fn unverified_summary(lang: &str) -> &'static str {
    match lang {
        "my" => "လက်ရှိချိတ်ဆက်ထားသော ASEAN FDA စာရင်းများတွင် ဤထုတ်ကုန်အတွက် ပြန်လည်သိမ်းဆည်းမှု မတွေ့ရှိရသေးပါ။ ၎င်းသည် ထုတ်ကုန်စစ်မှန်ကြောင်း သို့မဟုတ် ဘေးကင်းကြောင်း အာမခံချက် မဟုတ်ပါ။",
        "ms" => "Tiada penarikan balik aktif ditemui dalam pendaftaran ASEAN yang disegerakkan. Ketiadaan dalam senarai ini tidak menjamin keselamatan atau ketulenan produk.",
        "th" => "ไม่พบการเรียกคืนที่ยังใช้งานอยู่ในฐานข้อมูลอาเซียนที่เชื่อมต่อ ทั้งนี้การไม่พบในรายการไม่ได้รับประกันว่าสินค้าปลอดภัยหรือเป็นของแท้",
        "fil" => "Walang aktibong recall na nahanap sa mga naka-sync na tala ng ASEAN. Ang kawalan sa listahan ay hindi garantiya na ligtas o tunay ang produkto.",
        "zh" => "在已同步的东盟登记册中未发现有效召回记录。名单中没有记录并不保证产品安全或为正品。",
        _ => "No active recall found in the official recall lists we sync. Absence from these lists does not guarantee product safety or authenticity.",
    }
}

fn unverified_steps(lang: &str) -> Vec<String> {
    if lang == "zh" {
        return vec![
            "请在所在国家的药品监管机构网站上直接核对注册编号。".to_string(),
            "使用前检查包装封口、有效期和批号印刷质量。".to_string(),
            "如果对药品或化妆品有疑问，请咨询注册药剂师或诊所。".to_string(),
        ];
    }
    vec![
        "Verify the registration number directly on your national FDA portal.".to_string(),
        "Inspect packaging seal, expiry date, and batch print quality before use.".to_string(),
        "Consult a licensed pharmacist or clinic if unsure about a medicine or cosmetic."
            .to_string(),
    ]
}

/// Evaluates `ScanInput` against the normalized recall registry using deterministic
/// weighted similarity with dynamic weight re-normalization and a zero-hallucination guardrail.
pub fn match_against_registry(input: &ScanInput, records: &[RecallRecord]) -> MatchResponse {
    let lang = input.lang.as_deref().unwrap_or("en");
    let reg_in = clean_opt(&input.registration_no);
    let name_in = clean_opt(&input.product_name);
    let batch_in = clean_opt(&input.batch_no);

    let mut active_weight_sum = 0.0;
    if reg_in.is_some() {
        active_weight_sum += WEIGHT_REG;
    }
    if name_in.is_some() {
        active_weight_sum += WEIGHT_NAME;
    }
    if batch_in.is_some() {
        active_weight_sum += WEIGHT_BATCH;
    }

    if active_weight_sum == 0.0 || records.is_empty() {
        return MatchResponse {
            verdict: VerdictLevel::SlateGray,
            verdict_label: "No Active Recall Found in Synced Registries (Unverified)".to_string(),
            guardrail_notice: "Zero-Hallucination Guardrail: Enter or scan at least one label field. Absence from synced lists never guarantees safety.".to_string(),
            final_score: 0.0,
            active_weight_sum: 0.0,
            field_breakdown: vec![],
            matched_record: None,
            extracted_input: input.clone(),
            plain_language_summary: unverified_summary(lang).to_string(),
            reporting_steps: unverified_steps(lang),
            manifest_id: None,
            evidence_record_ids: vec![],
        };
    }

    let mut best_score = -1.0_f64;
    let mut best_record: Option<RecallRecord> = None;
    let mut best_breakdown: Vec<FieldScoreBreakdown> = Vec::new();

    for record in records {
        let mut breakdown = Vec::new();
        let mut total = 0.0;

        if let Some(ref reg_val) = reg_in {
            let (jw, lev, blended) = blended_similarity(
                &normalize_id(reg_val),
                &normalize_id(&record.registration_no),
            );
            let eff_w = WEIGHT_REG / active_weight_sum;
            let contrib = eff_w * blended;
            total += contrib;
            breakdown.push(FieldScoreBreakdown {
                field: "registration_no".to_string(),
                input_value: reg_val.clone(),
                matched_value: record.registration_no.clone(),
                jaro_winkler: round4(jw),
                levenshtein: round4(lev),
                blended_score: round4(blended),
                base_weight: WEIGHT_REG,
                effective_weight: round4(eff_w),
                weighted_contribution: round4(contrib),
            });
        }

        if let Some(ref name_val) = name_in {
            let (jw, lev, base_blended) = blended_similarity(
                &normalize_name(name_val),
                &normalize_name(&record.product_name),
            );
            let blended = base_blended.max(shortened_name_score(name_val, &record.product_name));
            let eff_w = WEIGHT_NAME / active_weight_sum;
            let contrib = eff_w * blended;
            total += contrib;
            breakdown.push(FieldScoreBreakdown {
                field: "product_name".to_string(),
                input_value: name_val.clone(),
                matched_value: record.product_name.clone(),
                jaro_winkler: round4(jw),
                levenshtein: round4(lev),
                blended_score: round4(blended),
                base_weight: WEIGHT_NAME,
                effective_weight: round4(eff_w),
                weighted_contribution: round4(contrib),
            });
        }

        if let Some(ref batch_val) = batch_in {
            let (jw, lev, blended) =
                blended_similarity(&normalize_id(batch_val), &normalize_id(&record.batch_no));
            let eff_w = WEIGHT_BATCH / active_weight_sum;
            let contrib = eff_w * blended;
            total += contrib;
            breakdown.push(FieldScoreBreakdown {
                field: "batch_no".to_string(),
                input_value: batch_val.clone(),
                matched_value: record.batch_no.clone(),
                jaro_winkler: round4(jw),
                levenshtein: round4(lev),
                blended_score: round4(blended),
                base_weight: WEIGHT_BATCH,
                effective_weight: round4(eff_w),
                weighted_contribution: round4(contrib),
            });
        }

        if total > best_score {
            best_score = total;
            best_record = Some(record.clone());
            best_breakdown = breakdown;
        }
    }

    let final_score = round4(best_score.max(0.0));

    let batch_confirmed = best_record.as_ref().is_some_and(|record| {
        record.batch_no.is_empty()
            || batch_in
                .as_deref()
                .is_some_and(|batch| normalize_id(batch) == normalize_id(&record.batch_no))
    });

    if final_score >= THRESHOLD_RED && batch_confirmed {
        let rec = best_record.expect("records is non-empty");
        let summary = rec.plain_language_summary.for_lang(lang).to_string();
        let steps = rec.reporting_steps.clone();
        let notice = if rec.batch_no.is_empty() {
            format!("The product matches a {} record. The record has no batch number. Open the notice to check which products are affected.", rec.agency)
        } else {
            format!(
                "The label matches a {} record and the batch code matches exactly.",
                rec.agency
            )
        };
        MatchResponse {
            verdict: VerdictLevel::Red,
            verdict_label: "Official Recall Match".to_string(),
            guardrail_notice: notice,
            final_score,
            active_weight_sum: round4(active_weight_sum),
            field_breakdown: best_breakdown,
            matched_record: Some(rec),
            extracted_input: input.clone(),
            plain_language_summary: summary,
            reporting_steps: steps,
            manifest_id: None,
            evidence_record_ids: vec![],
        }
    } else if final_score >= THRESHOLD_AMBER {
        let rec = best_record.expect("records is non-empty");
        let summary = rec.plain_language_summary.for_lang(lang).to_string();
        let steps = rec.reporting_steps.clone();
        let notice = if !batch_confirmed && batch_in.is_none() {
            "This record lists a batch, but no batch was entered. Check the package and enter its batch code.".to_string()
        } else if !batch_confirmed {
            "The batch you entered differs from the batch in this record. Check the code on the package and open the official notice.".to_string()
        } else {
            "Some label details resemble this record. Compare the product and registration number with the notice before treating it as a match.".to_string()
        };
        MatchResponse {
            verdict: VerdictLevel::Amber,
            verdict_label: "Possible Match — Verify Batch & Label".to_string(),
            guardrail_notice: notice,
            final_score,
            active_weight_sum: round4(active_weight_sum),
            field_breakdown: best_breakdown,
            matched_record: Some(rec),
            extracted_input: input.clone(),
            plain_language_summary: summary,
            reporting_steps: steps,
            manifest_id: None,
            evidence_record_ids: vec![],
        }
    } else {
        MatchResponse {
            verdict: VerdictLevel::SlateGray,
            verdict_label: "No Active Recall Found in Synced Registries (Unverified)".to_string(),
            guardrail_notice: "Zero-Hallucination Guardrail: Absence from synced lists does not guarantee authenticity or safety.".to_string(),
            final_score,
            active_weight_sum: round4(active_weight_sum),
            field_breakdown: best_breakdown,
            matched_record: None,
            extracted_input: input.clone(),
            plain_language_summary: unverified_summary(lang).to_string(),
            reporting_steps: unverified_steps(lang),
            manifest_id: None,
            evidence_record_ids: vec![],
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::registry::RecallRegistry;

    fn load_seed_records() -> Vec<RecallRecord> {
        RecallRegistry::load_filtered("data/asean_recalls.json", &[])
            .expect("seed file should load")
            .all()
    }

    #[test]
    fn exact_match_returns_red() {
        let records = load_seed_records();
        let input = ScanInput {
            product_name: Some("GlowPure Whitening Night Cream".to_string()),
            registration_no: Some("NOT230104567K".to_string()),
            batch_no: Some("B2604A".to_string()),
            lang: Some("en".to_string()),
        };
        let res = match_against_registry(&input, &records);
        assert_eq!(res.verdict, VerdictLevel::Red);
        assert!(res.final_score >= 0.99);
        assert_eq!(res.matched_record.unwrap().id, "PMAS-2026-MY-001");
    }

    #[test]
    fn partial_ocr_typo_returns_amber() {
        let records = load_seed_records();
        let input = ScanInput {
            product_name: Some("Beauty Love Toner".to_string()),
            registration_no: None,
            batch_no: None,
            lang: Some("en".to_string()),
        };
        let res = match_against_registry(&input, &records);
        assert_eq!(res.verdict, VerdictLevel::Amber);
        assert!(res.final_score >= THRESHOLD_AMBER && res.final_score < THRESHOLD_RED);
        assert_eq!(res.field_breakdown.len(), 1);
        assert!((res.field_breakdown[0].effective_weight - 1.0).abs() < 0.001);
    }

    #[test]
    fn unverified_product_returns_slate_gray_and_never_claims_safe() {
        let records = load_seed_records();
        let input = ScanInput {
            product_name: Some("SafeVit Vitamin C 500mg".to_string()),
            registration_no: Some("VIT-998877".to_string()),
            batch_no: Some("ZZ9911".to_string()),
            lang: Some("en".to_string()),
        };
        let res = match_against_registry(&input, &records);
        assert_eq!(res.verdict, VerdictLevel::SlateGray);
        assert!(res.final_score < THRESHOLD_AMBER);
        assert!(res.matched_record.is_none());
        assert!(res.verdict_label.contains("Unverified"));
    }

    #[test]
    fn unverified_summary_and_steps_are_localized_for_mandarin() {
        let records = load_seed_records();
        let input = ScanInput {
            product_name: Some("Mandarin Locale Test Product".to_string()),
            registration_no: Some("ZH-000001".to_string()),
            batch_no: Some("ZH0001".to_string()),
            lang: Some("zh".to_string()),
        };
        let res = match_against_registry(&input, &records);
        assert_eq!(res.verdict, VerdictLevel::SlateGray);
        assert!(res.plain_language_summary.contains("未发现"));
        assert!(res.plain_language_summary.contains("不保证产品安全"));
        assert!(res
            .reporting_steps
            .iter()
            .any(|step| step.contains("注册编号")));
    }

    #[test]
    fn shorthand_name_prefers_full_official_product_over_lookalike() {
        let base = load_seed_records()[0].clone();
        let mut la_bliss = base.clone();
        la_bliss.id = "LA-BLISS".to_string();
        la_bliss.product_name = "La Bliss Skin Brightening Cream".to_string();
        la_bliss.batch_no = String::new();
        let mut lookalike = base;
        lookalike.id = "LA-LUISA".to_string();
        lookalike.product_name = "LA LUISA".to_string();
        lookalike.batch_no = String::new();
        let records = vec![lookalike, la_bliss];
        for query in ["La Bliss", "La Bliss cream"] {
            let input = ScanInput {
                product_name: Some(query.to_string()),
                registration_no: None,
                batch_no: None,
                lang: Some("en".to_string()),
            };
            let res = match_against_registry(&input, &records);
            assert_eq!(
                res.matched_record.as_ref().map(|record| record.id.as_str()),
                Some("LA-BLISS"),
                "query {query} scored {}",
                res.final_score
            );
            assert!(
                res.final_score >= 0.78 && res.final_score < THRESHOLD_RED,
                "shorthand query {query} should be a strong but non-RED match, got {}",
                res.final_score
            );
        }
        let exact = match_against_registry(
            &ScanInput {
                product_name: Some("La Bliss Skin Brightening Cream".to_string()),
                registration_no: None,
                batch_no: None,
                lang: Some("en".to_string()),
            },
            &records,
        );
        assert_eq!(exact.verdict, VerdictLevel::Red);
        assert_eq!(
            exact.matched_record.map(|record| record.id),
            Some("LA-BLISS".to_string())
        );
    }
}
