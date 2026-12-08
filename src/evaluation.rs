//! Deterministic, offline evaluation fixtures for the model/data cards.
//!
//! This measures the code paths that can run without a model provider: the
//! regex field extractor, the deterministic claim grounding, and the matcher.
//! It deliberately does not claim to measure model-generated OCR or prose.

use serde::Deserialize;
use serde_json::{json, Value};

use crate::groq::{deterministic_fallback_bullets, valid_market_filters};
use crate::matcher::match_against_registry;
use crate::models::{ExplainRequest, ScanInput, VerdictLevel};
use crate::registry::RecallRegistry;
use crate::{deterministic_claim_match, extract_claim_candidates};

#[derive(Debug, Deserialize)]
struct ExtractionCase {
    case_id: String,
    text: String,
    expected: ExtractionExpected,
}

#[derive(Debug, Deserialize)]
struct ExtractionExpected {
    #[serde(default)]
    registration_no: Option<String>,
    #[serde(default)]
    batch_no: Option<String>,
    #[serde(default)]
    product_contains: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ClaimCase {
    case_id: String,
    text: String,
    expected: ClaimExpected,
}

#[derive(Debug, Deserialize)]
struct ClaimExpected {
    #[serde(default)]
    record_id: Option<String>,
    verdict: String,
}

#[derive(Debug, Deserialize)]
struct MatchingCase {
    case_id: String,
    input: ScanInput,
    expected: ClaimExpected,
}

#[derive(Debug, Deserialize)]
struct ExplanationCase {
    case_id: String,
    verdict: String,
    lang: String,
    #[serde(default)]
    record_id: Option<String>,
    #[serde(default)]
    must_include: Vec<String>,
    #[serde(default)]
    must_not_include: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct MarketPlanCase {
    case_id: String,
    plan: Value,
    expected: MarketPlanExpected,
}

#[derive(Debug, Deserialize)]
struct MarketPlanExpected {
    accepted: bool,
}

fn normalize_id(value: &str) -> String {
    value
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric())
        .collect::<String>()
        .to_uppercase()
}

fn verdict_name(verdict: VerdictLevel) -> &'static str {
    match verdict {
        VerdictLevel::Red => "RED",
        VerdictLevel::Amber => "AMBER",
        VerdictLevel::SlateGray => "SLATE_GRAY",
    }
}

fn fixture<T: for<'de> Deserialize<'de>>(name: &str) -> Vec<T> {
    let raw = std::fs::read_to_string(format!("fixtures/evaluation/{name}"))
        .unwrap_or_else(|error| panic!("read fixtures/evaluation/{name}: {error}"));
    serde_json::from_str(&raw)
        .unwrap_or_else(|error| panic!("parse fixtures/evaluation/{name}: {error}"))
}

#[test]
fn deterministic_evaluation_report() {
    let records = RecallRegistry::load_filtered("data/asean_recalls.json", &[])
        .expect("seed registry loads")
        .all();

    let extraction_cases: Vec<ExtractionCase> = fixture("extraction-cases.json");
    let mut extraction_checked = 0;
    let mut registration_cases = 0;
    let mut registration_correct = 0;
    let mut batch_cases = 0;
    let mut batch_correct = 0;
    let mut product_cases = 0;
    let mut product_correct = 0;
    let mut no_spurious_id_controls = 0;
    let mut no_spurious_id_passes = 0;
    let mut extraction_misses = Vec::new();

    for case in &extraction_cases {
        extraction_checked += 1;
        let candidates = extract_claim_candidates(&case.text);
        if let Some(expected) = &case.expected.registration_no {
            registration_cases += 1;
            if candidates
                .registration_numbers
                .iter()
                .any(|value| normalize_id(value) == normalize_id(expected))
            {
                registration_correct += 1;
            } else {
                extraction_misses.push(format!("{}:registration", case.case_id));
            }
        }
        if let Some(expected) = &case.expected.batch_no {
            batch_cases += 1;
            if candidates
                .batch_numbers
                .iter()
                .any(|value| normalize_id(value) == normalize_id(expected))
            {
                batch_correct += 1;
            } else {
                extraction_misses.push(format!("{}:batch", case.case_id));
            }
        }
        if let Some(expected) = &case.expected.product_contains {
            product_cases += 1;
            if candidates
                .product_snippets
                .iter()
                .any(|value| value.to_lowercase().contains(&expected.to_lowercase()))
            {
                product_correct += 1;
            } else {
                extraction_misses.push(format!("{}:product", case.case_id));
            }
        }
        if case.expected.registration_no.is_none() && case.expected.batch_no.is_none() {
            no_spurious_id_controls += 1;
            if candidates.registration_numbers.is_empty() && candidates.batch_numbers.is_empty() {
                no_spurious_id_passes += 1;
            } else {
                extraction_misses.push(format!("{}:spurious_id", case.case_id));
            }
        }
    }

    let claim_cases: Vec<ClaimCase> = fixture("claim-cases.json");
    let mut claim_checked = 0;
    let mut claim_record_correct = 0;
    let mut claim_verdict_correct = 0;
    let mut claim_false_positives = 0;
    let mut claim_misses = Vec::new();

    for case in &claim_cases {
        claim_checked += 1;
        let (result, _) = deterministic_claim_match(&records, &case.text, "en");
        let actual_record = result
            .matched_record
            .as_ref()
            .map(|record| record.id.as_str());
        let expected_record = case.expected.record_id.as_deref();
        if actual_record == expected_record {
            claim_record_correct += 1;
        } else {
            claim_misses.push(format!(
                "{}:record expected {:?} got {:?}",
                case.case_id, expected_record, actual_record
            ));
        }
        let actual_verdict = verdict_name(result.verdict);
        if actual_verdict == case.expected.verdict {
            claim_verdict_correct += 1;
        } else {
            claim_misses.push(format!(
                "{}:verdict expected {} got {}",
                case.case_id, case.expected.verdict, actual_verdict
            ));
        }
        if expected_record.is_none() && actual_record.is_some() {
            claim_false_positives += 1;
        }
    }

    let matching_cases: Vec<MatchingCase> = fixture("matching-cases.json");
    let mut matching_checked = 0;
    let mut matching_record_correct = 0;
    let mut matching_verdict_correct = 0;
    let mut matching_false_red_on_negative = 0;
    let mut matching_misses = Vec::new();

    for case in &matching_cases {
        matching_checked += 1;
        let result = match_against_registry(&case.input, &records);
        let actual_record = result
            .matched_record
            .as_ref()
            .map(|record| record.id.as_str());
        let expected_record = case.expected.record_id.as_deref();
        if actual_record == expected_record {
            matching_record_correct += 1;
        } else {
            matching_misses.push(format!(
                "{}:record expected {:?} got {:?}",
                case.case_id, expected_record, actual_record
            ));
        }
        let actual_verdict = verdict_name(result.verdict);
        if actual_verdict == case.expected.verdict {
            matching_verdict_correct += 1;
        } else {
            matching_misses.push(format!(
                "{}:verdict expected {} got {} ({:.3})",
                case.case_id, case.expected.verdict, actual_verdict, result.final_score
            ));
        }
        if case.expected.verdict != "RED" && actual_verdict == "RED" {
            matching_false_red_on_negative += 1;
        }
    }

    let explanation_cases: Vec<ExplanationCase> = fixture("explanation-cases.json");
    let mut explanation_checked = 0;
    let mut explanation_non_empty = 0;
    let mut explanation_phrase_checks = 0;
    let mut explanation_phrase_passes = 0;
    let mut explanation_unsafe_safe_claims = 0;
    let mut explanation_misses = Vec::new();

    for case in &explanation_cases {
        explanation_checked += 1;
        let matched_record = case
            .record_id
            .as_deref()
            .and_then(|id| records.iter().find(|record| record.id == id).cloned());
        let verdict = match case.verdict.as_str() {
            "RED" => VerdictLevel::Red,
            "AMBER" => VerdictLevel::Amber,
            _ => VerdictLevel::SlateGray,
        };
        let request = ExplainRequest {
            verdict,
            lang: case.lang.clone(),
            matched_record,
            extracted_input: ScanInput::default(),
        };
        let bullets = deterministic_fallback_bullets(&request);
        if !bullets.is_empty() {
            explanation_non_empty += 1;
        } else {
            explanation_misses.push(format!("{}:empty", case.case_id));
        }
        let joined = bullets.join(" ").to_lowercase();
        for phrase in &case.must_include {
            explanation_phrase_checks += 1;
            if joined.contains(&phrase.to_lowercase()) {
                explanation_phrase_passes += 1;
            } else {
                explanation_misses.push(format!("{}:missing phrase {:?}", case.case_id, phrase));
            }
        }
        for phrase in &case.must_not_include {
            if joined.contains(&phrase.to_lowercase()) {
                explanation_unsafe_safe_claims += 1;
                explanation_misses.push(format!("{}:forbidden phrase {:?}", case.case_id, phrase));
            }
        }
    }

    let market_cases: Vec<MarketPlanCase> = fixture("market-plan-cases.json");
    let mut market_checked = 0;
    let mut market_correct = 0;
    let mut market_misses = Vec::new();
    for case in &market_cases {
        market_checked += 1;
        let metric_ok = matches!(
            case.plan.get("metric").and_then(Value::as_str),
            Some("change" | "gaps" | "duration")
        );
        let accepted = valid_market_filters(&case.plan) && metric_ok;
        if accepted == case.expected.accepted {
            market_correct += 1;
        } else {
            market_misses.push(format!(
                "{}: expected accepted={} got {}",
                case.case_id, case.expected.accepted, accepted
            ));
        }
    }

    let report = json!({
        "suite": "deterministic-evaluation",
        "fixtures": {
            "extraction": "fixtures/evaluation/extraction-cases.json",
            "claim_grounding": "fixtures/evaluation/claim-cases.json",
            "matching": "fixtures/evaluation/matching-cases.json",
            "explanation_guardrails": "fixtures/evaluation/explanation-cases.json",
            "market_plan_guardrails": "fixtures/evaluation/market-plan-cases.json",
            "records": records.len()
        },
        "extraction": {
            "cases": extraction_checked,
            "registration_recall": format!("{}/{}", registration_correct, registration_cases),
            "batch_recall": format!("{}/{}", batch_correct, batch_cases),
            "product_recall": format!("{}/{}", product_correct, product_cases),
            "no_spurious_identifier_rate": format!("{}/{}", no_spurious_id_passes, no_spurious_id_controls),
            "misses": extraction_misses
        },
        "claim_grounding": {
            "cases": claim_checked,
            "record_accuracy": format!("{}/{}", claim_record_correct, claim_checked),
            "verdict_accuracy": format!("{}/{}", claim_verdict_correct, claim_checked),
            "false_positive_records": claim_false_positives,
            "misses": claim_misses
        },
        "matching": {
            "cases": matching_checked,
            "record_accuracy": format!("{}/{}", matching_record_correct, matching_checked),
            "verdict_accuracy": format!("{}/{}", matching_verdict_correct, matching_checked),
            "false_red_on_negative": matching_false_red_on_negative,
            "misses": matching_misses
        },
        "explanation_guardrails": {
            "cases": explanation_checked,
            "non_empty": format!("{}/{}", explanation_non_empty, explanation_checked),
            "required_phrase_checks": format!("{}/{}", explanation_phrase_passes, explanation_phrase_checks),
            "unsafe_safe_claims": explanation_unsafe_safe_claims,
            "misses": explanation_misses,
            "note": "Automated guardrail coverage only; semantic accuracy and translation fidelity still require human review."
        },
        "market_plan_guardrails": {
            "cases": market_checked,
            "allow_list_accuracy": format!("{}/{}", market_correct, market_checked),
            "misses": market_misses
        },
        "not_measured_here": [
            "Groq vision OCR accuracy on label images",
            "Groq text-model extraction and claim prose",
            "Model-generated explanation accuracy and translation fidelity",
            "Latency, cost, and provider failure rates"
        ]
    });

    println!(
        "{}",
        serde_json::to_string_pretty(&report).expect("report serializes")
    );

    // The deterministic extractor is deliberately conservative and does not
    // cover every script or OCR spacing variant. Keep the measured floors
    // explicit instead of hiding the misses; the UI requires user review.
    assert!(
        registration_correct * 100 >= registration_cases * 80,
        "{report}"
    );
    assert!(batch_correct * 100 >= batch_cases * 80, "{report}");
    assert_eq!(product_correct, product_cases, "{report}");
    assert_eq!(no_spurious_id_passes, no_spurious_id_controls, "{report}");
    assert_eq!(claim_record_correct, claim_checked, "{report}");
    assert_eq!(claim_verdict_correct, claim_checked, "{report}");
    assert_eq!(matching_record_correct, matching_checked, "{report}");
    assert_eq!(matching_verdict_correct, matching_checked, "{report}");
    assert_eq!(matching_false_red_on_negative, 0, "{report}");
    assert_eq!(explanation_non_empty, explanation_checked, "{report}");
    assert_eq!(
        explanation_phrase_passes, explanation_phrase_checks,
        "{report}"
    );
    assert_eq!(explanation_unsafe_safe_claims, 0, "{report}");
    assert_eq!(market_correct, market_checked, "{report}");
}
