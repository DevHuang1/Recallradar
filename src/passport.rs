use serde::{Deserialize, Serialize};

use crate::models::MatchResponse;

pub const RULE_VERSION: &str = "match-rules@1.0.0";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvidencePassport {
    pub code: String,
    pub created_at_unix: u64,
    pub manifest_id: Option<String>,
    pub manifest_status: Option<String>,
    pub input_hash: String,
    pub output_hash: String,
    pub verdict: String,
    pub verdict_label: String,
    pub evidence_record_ids: Vec<String>,
    pub agencies: Vec<String>,
    pub source_urls: Vec<String>,
    pub rule_version: String,
    pub model_version: Option<String>,
    pub uncertainty: String,
    pub signoff_status: String,
    pub matched_record: Option<crate::models::RecallRecord>,
}

pub fn uncertainty_for(verdict: &str) -> String {
    match verdict {
        "RED" => "This answer is tied to the active manifest and the fields supplied at check time. A different batch, label, or registry snapshot can change the result.".to_string(),
        "AMBER" => "This is a possible match, not a confirmed recall. The supplied fields do not fully match the official record; confirm the batch and open the official notice before acting.".to_string(),
        _ => "No verified match was found in the active registry. This does not prove the product is safe. The active registry may be incomplete, stale, or outdated.".to_string(),
    }
}

pub fn passport_code(manifest_id: Option<&str>, input_hash: &str, output_hash: &str) -> String {
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(manifest_id.unwrap_or("legacy-registry").as_bytes());
    hasher.update([0]);
    hasher.update(input_hash.as_bytes());
    hasher.update([0]);
    hasher.update(output_hash.as_bytes());
    hasher.update([0]);
    hasher.update(RULE_VERSION.as_bytes());
    let digest = format!("{:x}", hasher.finalize());
    format!("pp_{}", &digest[..24])
}

pub fn build_passport(
    input_hash: String,
    response: &MatchResponse,
    manifest_status: Option<String>,
    signoff_status: String,
    now_unix: u64,
) -> Result<EvidencePassport, String> {
    let output_hash = crate::audit::hash_json(response)?;
    let verdict = match response.verdict {
        crate::models::VerdictLevel::Red => "RED",
        crate::models::VerdictLevel::Amber => "AMBER",
        crate::models::VerdictLevel::SlateGray => "SLATE_GRAY",
    }
    .to_string();
    let code = passport_code(response.manifest_id.as_deref(), &input_hash, &output_hash);
    let matched_record = response.matched_record.clone();
    let agencies = matched_record
        .iter()
        .map(|record| record.agency.clone())
        .collect();
    let source_urls = matched_record
        .iter()
        .map(|record| record.official_source_url.clone())
        .filter(|url| !url.trim().is_empty())
        .collect();
    Ok(EvidencePassport {
        code,
        created_at_unix: now_unix,
        manifest_id: response.manifest_id.clone(),
        manifest_status,
        input_hash,
        output_hash,
        verdict: verdict.clone(),
        verdict_label: response.verdict_label.clone(),
        evidence_record_ids: response.evidence_record_ids.clone(),
        agencies,
        source_urls,
        rule_version: RULE_VERSION.to_string(),
        model_version: None,
        uncertainty: uncertainty_for(&verdict),
        signoff_status,
        matched_record,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{ScanInput, VerdictLevel};

    fn response(manifest_id: Option<&str>, verdict: VerdictLevel) -> MatchResponse {
        MatchResponse {
            verdict,
            verdict_label: "label".to_string(),
            guardrail_notice: "notice".to_string(),
            final_score: 0.9,
            active_weight_sum: 1.0,
            field_breakdown: vec![],
            matched_record: None,
            extracted_input: ScanInput::default(),
            plain_language_summary: "summary".to_string(),
            reporting_steps: vec![],
            manifest_id: manifest_id.map(str::to_string),
            evidence_record_ids: vec![],
        }
    }

    #[test]
    fn passport_code_is_stable_and_manifest_bound() {
        let response = response(Some("manifest-a"), VerdictLevel::Red);
        let output_hash = crate::audit::hash_json(&response).unwrap();
        let first = passport_code(Some("manifest-a"), "input", &output_hash);
        let second = passport_code(Some("manifest-a"), "input", &output_hash);
        let other_manifest = passport_code(Some("manifest-b"), "input", &output_hash);
        assert_eq!(first, second);
        assert_ne!(first, other_manifest);
        assert!(first.starts_with("pp_"));
    }

    #[test]
    fn no_match_passport_never_claims_safety() {
        let response = response(None, VerdictLevel::SlateGray);
        let passport = build_passport(
            "input".to_string(),
            &response,
            Some("legacy".to_string()),
            "not_applicable".to_string(),
            1,
        )
        .expect("passport");
        assert_eq!(passport.verdict, "SLATE_GRAY");
        assert!(passport.uncertainty.contains("does not prove"));
    }
}
