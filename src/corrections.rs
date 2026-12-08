use serde::{Deserialize, Serialize};

pub const ALLOWED_FIELDS: [&str; 11] = [
    "product_name",
    "brand",
    "category",
    "registration_no",
    "batch_no",
    "agency",
    "country_code",
    "hazard_substance",
    "warning_level",
    "recall_date",
    "official_source_url",
];

pub const RESOLUTION_STATUSES: [&str; 4] =
    ["under_review", "needs_changes", "approved", "rejected"];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProposedFieldChange {
    pub field: String,
    pub proposed_value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CorrectionHistoryEntry {
    pub status: String,
    pub note: String,
    pub reviewer: String,
    pub created_at_unix: u64,
    pub publication_state: String,
    pub resulting_manifest_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CorrectionProposal {
    pub id: String,
    pub record_id: String,
    pub proposed_changes: Vec<ProposedFieldChange>,
    pub reason: String,
    pub supporting_url: String,
    pub submitted_by: String,
    pub status: String,
    pub manifest_id: Option<String>,
    pub created_at_unix: u64,
    pub resolved_at_unix: Option<u64>,
    pub resolution_note: Option<String>,
    pub resulting_manifest_id: Option<String>,
    pub publication_state: String,
    pub history: Vec<CorrectionHistoryEntry>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CorrectionProposalRequest {
    pub proposed_changes: Vec<ProposedFieldChange>,
    pub reason: String,
    pub supporting_url: String,
    pub submitted_by: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CorrectionResolutionRequest {
    pub status: String,
    pub note: String,
    pub reviewer: String,
}

pub fn validate_proposal(request: &CorrectionProposalRequest) -> Result<(), String> {
    if request.proposed_changes.is_empty() || request.proposed_changes.len() > 8 {
        return Err("Provide between 1 and 8 proposed field changes.".to_string());
    }
    for change in &request.proposed_changes {
        let field = change.field.trim();
        let value = change.proposed_value.trim();
        if !ALLOWED_FIELDS.contains(&field) {
            return Err(format!("Field '{}' cannot be corrected here.", field));
        }
        if value.is_empty() || value.chars().count() > 500 {
            return Err(format!(
                "Proposed value for '{}' must be between 1 and 500 characters.",
                field
            ));
        }
    }
    let reason = request.reason.trim();
    if reason.chars().count() < 10 || reason.chars().count() > 2000 {
        return Err("Reason must be between 10 and 2,000 characters.".to_string());
    }
    let url = request.supporting_url.trim();
    if !(url.starts_with("https://") || url.starts_with("http://")) || url.chars().count() > 500 {
        return Err("Supporting URL must be an http(s) URL under 500 characters.".to_string());
    }
    let submitted_by = request.submitted_by.trim();
    if submitted_by.chars().count() < 2 || submitted_by.chars().count() > 160 {
        return Err(
            "Submitting agency or reviewer must be between 2 and 160 characters.".to_string(),
        );
    }
    Ok(())
}

pub fn validate_resolution(request: &CorrectionResolutionRequest) -> Result<(), String> {
    let status = request.status.trim();
    if !RESOLUTION_STATUSES.contains(&status) {
        return Err(
            "Resolution must be under_review, needs_changes, approved, or rejected. Publication is not implemented."
                .to_string(),
        );
    }
    let note = request.note.trim();
    if note.chars().count() < 4 || note.chars().count() > 1200 {
        return Err("Resolution note must be between 4 and 1,200 characters.".to_string());
    }
    let reviewer = request.reviewer.trim();
    if reviewer.chars().count() < 2 || reviewer.chars().count() > 160 {
        return Err("Reviewer must be between 2 and 160 characters.".to_string());
    }
    Ok(())
}

pub fn can_transition(current: &str, next: &str) -> bool {
    match current {
        "proposed" => matches!(
            next,
            "under_review" | "needs_changes" | "approved" | "rejected"
        ),
        "under_review" => matches!(next, "needs_changes" | "approved" | "rejected"),
        "needs_changes" => matches!(next, "under_review" | "approved" | "rejected"),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn proposal_request() -> CorrectionProposalRequest {
        CorrectionProposalRequest {
            proposed_changes: vec![ProposedFieldChange {
                field: "batch_no".to_string(),
                proposed_value: "B2604B".to_string(),
            }],
            reason: "The official notice lists a different batch code.".to_string(),
            supporting_url: "https://example.gov.my/notice".to_string(),
            submitted_by: "Test reviewer".to_string(),
        }
    }

    #[test]
    fn validates_safe_proposals() {
        assert!(validate_proposal(&proposal_request()).is_ok());
        let mut bad = proposal_request();
        bad.proposed_changes[0].field = "plain_language_summary".to_string();
        assert!(validate_proposal(&bad).is_err());
        let mut bad_url = proposal_request();
        bad_url.supporting_url = "javascript:alert(1)".to_string();
        assert!(validate_proposal(&bad_url).is_err());
    }

    #[test]
    fn blocks_publication_and_terminal_rewrites() {
        let resolution = CorrectionResolutionRequest {
            status: "published".to_string(),
            note: "Publish it".to_string(),
            reviewer: "Regulator".to_string(),
        };
        assert!(validate_resolution(&resolution).is_err());
        assert!(can_transition("proposed", "approved"));
        assert!(can_transition("needs_changes", "under_review"));
        assert!(!can_transition("approved", "rejected"));
        assert!(!can_transition("rejected", "approved"));
    }
}
