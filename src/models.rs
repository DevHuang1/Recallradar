use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalizedSummary {
    pub en: String,
    pub my: String,
    pub ms: String,
    pub th: String,
    #[serde(default)]
    pub fil: String,
}

impl LocalizedSummary {
    pub fn for_lang(&self, lang: &str) -> &str {
        match lang {
            "my" => &self.my,
            "ms" => &self.ms,
            "th" => &self.th,
            "fil" if !self.fil.is_empty() => &self.fil,
            _ => &self.en,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TranslationStatus {
    Official,
    HumanReviewed,
    MachineTranslated,
    Fallback,
    NotAvailable,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TranslationMetadata {
    pub status: TranslationStatus,
    #[serde(default)]
    pub source_language: Option<String>,
    #[serde(default)]
    pub reviewed_by: Option<String>,
    #[serde(default)]
    pub reviewed_at: Option<String>,
    #[serde(default)]
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecallRecord {
    pub id: String,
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
    pub official_source_url: String,
    pub plain_language_summary: LocalizedSummary,
    pub reporting_steps: Vec<String>,
    #[serde(default)]
    pub provenance: Option<RecordProvenance>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub translation_metadata: Option<BTreeMap<String, TranslationMetadata>>,
}

#[cfg_attr(not(test), allow(dead_code))]
impl RecallRecord {
    pub fn translation_metadata_for(&self, lang: &str) -> Option<&TranslationMetadata> {
        self.translation_metadata.as_ref()?.get(lang)
    }

    pub fn translation_status(&self, lang: &str) -> TranslationStatus {
        if let Some(metadata) = self.translation_metadata_for(lang) {
            return metadata.status;
        }
        if lang == "en" {
            TranslationStatus::Official
        } else {
            TranslationStatus::NotAvailable
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordProvenance {
    pub source_id: String,
    pub snapshot_id: String,
    pub record_sha256: String,
    pub source_published_at: Option<String>,
    pub retrieved_at: String,
    pub parser_version: String,
    pub normalization_version: String,
    #[serde(default)]
    pub raw_retained: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum VerdictLevel {
    Red,
    Amber,
    SlateGray,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ScanInput {
    pub product_name: Option<String>,
    pub registration_no: Option<String>,
    pub batch_no: Option<String>,
    pub lang: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatTurn {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssistantAnswer {
    pub title: String,
    pub answer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerifyClaimRequest {
    pub text: Option<String>,
    pub image_base64: Option<String>,
    pub mime_type: Option<String>,
    pub lang: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimAnalysis {
    pub verdict: String,
    pub title: String,
    pub explanation: String,
    pub matched_record_id: Option<String>,
    pub share_correction: String,
    #[serde(default)]
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ClaimVerificationResponse {
    pub verdict: String,
    pub title: String,
    pub explanation: String,
    pub matched_record: Option<RecallRecord>,
    /// Untrusted plain text extracted from the message/screenshot. Clients must
    /// render it with textContent (never as HTML).
    pub extracted_text: String,
    pub share_correction: String,
    pub source: String,
    pub confidence: f64,
    #[serde(default)]
    pub manifest_id: Option<String>,
    #[serde(default)]
    pub evidence_record_ids: Vec<String>,
    /// Per-modality screenshot OCR outcome: not_provided, succeeded, busy,
    /// unreadable, unavailable or unconfigured.
    #[serde(default)]
    pub ocr_status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ocr_retry_after: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AdminState {
    #[serde(default)]
    pub delisted_ids: Vec<String>,
    #[serde(default)]
    pub last_updated_unix: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordReport {
    pub id: String,
    pub record_id: String,
    pub category: String,
    pub message: String,
    pub created_at_unix: u64,
    pub status: String,
    pub reviewed_at_unix: Option<u64>,
}

#[derive(Debug, Deserialize)]
pub struct RecordReportRequest {
    pub record_id: String,
    pub category: String,
    pub message: String,
}

#[derive(Debug, Deserialize)]
pub struct ReportStatusRequest {
    pub status: String,
}

/// A community-submitted suspected-counterfeit flag for one product, usually
/// derived from someone's own label scan. This is an unverified community
/// signal only: it is never an official recall finding.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommunityFlag {
    pub id: String,
    /// Lower-cased product + registration + batch identity used for de-duping.
    pub dedupe_key: String,
    pub product_name: String,
    #[serde(default)]
    pub registration_no: String,
    #[serde(default)]
    pub batch_no: String,
    /// suspected_counterfeit | packaging_mismatch | batch_not_listed | seller_claim
    pub flag_type: String,
    #[serde(default)]
    pub language: String,
    pub created_at_unix: u64,
    /// active | reviewed | hidden
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommunityVote {
    pub id: String,
    pub flag_id: String,
    /// counterfeit | genuine | saw_same
    pub vote: String,
    #[serde(default)]
    pub language: String,
    pub created_at_unix: u64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CommunityStore {
    #[serde(default)]
    pub flags: Vec<CommunityFlag>,
    #[serde(default)]
    pub votes: Vec<CommunityVote>,
}

#[derive(Debug, Deserialize)]
pub struct CommunityFlagRequest {
    pub product_name: Option<String>,
    pub registration_no: Option<String>,
    pub batch_no: Option<String>,
    pub flag_type: String,
    pub language: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CommunityVoteRequest {
    pub vote: String,
    pub language: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CommunityFlagStatusRequest {
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutcomeReport {
    pub id: String,
    #[serde(default)]
    pub idempotency_key: Option<String>,
    pub context: String,
    pub outcome: String,
    pub action: String,
    pub usefulness: Option<String>,
    pub language: String,
    pub mode: String,
    pub country_code: Option<String>,
    pub region_code: Option<String>,
    pub source_record_id: Option<String>,
    pub created_at_unix: u64,
    pub received_at_unix: u64,
    pub status: String,
    pub reviewed_at_unix: Option<u64>,
}

#[derive(Debug, Deserialize)]
pub struct OutcomeReportRequest {
    pub context: String,
    pub outcome: String,
    pub action: String,
    pub usefulness: Option<String>,
    pub language: Option<String>,
    pub mode: Option<String>,
    pub country_code: Option<String>,
    pub region_code: Option<String>,
    pub source_record_id: Option<String>,
    pub created_at_client: Option<u64>,
}

#[derive(Debug, Deserialize)]
pub struct OutcomeReportStatusRequest {
    pub status: String,
}

#[derive(Debug, Deserialize)]
pub struct AndroidRatingRequest {
    pub stars: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegulatorSignoff {
    pub id: String,
    pub record_id: String,
    pub agency: String,
    pub reviewer: String,
    pub decision: String,
    pub note: String,
    pub manifest_id: Option<String>,
    pub created_at_unix: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RegulatorSignoffRequest {
    pub reviewer: String,
    pub decision: String,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FieldScoreBreakdown {
    pub field: String,
    pub input_value: String,
    pub matched_value: String,
    pub jaro_winkler: f64,
    pub levenshtein: f64,
    pub blended_score: f64,
    pub base_weight: f64,
    pub effective_weight: f64,
    pub weighted_contribution: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MatchResponse {
    pub verdict: VerdictLevel,
    pub verdict_label: String,
    pub guardrail_notice: String,
    pub final_score: f64,
    pub active_weight_sum: f64,
    pub field_breakdown: Vec<FieldScoreBreakdown>,
    pub matched_record: Option<RecallRecord>,
    pub extracted_input: ScanInput,
    pub plain_language_summary: String,
    pub reporting_steps: Vec<String>,
    #[serde(default)]
    pub manifest_id: Option<String>,
    #[serde(default)]
    pub evidence_record_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExplainRequest {
    pub verdict: VerdictLevel,
    pub lang: String,
    pub matched_record: Option<RecallRecord>,
    pub extracted_input: ScanInput,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExplainResponse {
    pub bullets: Vec<String>,
    pub source: String,
    pub guardrail_enforced: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_translation_metadata_defaults_safely() {
        let records =
            crate::registry::RecallRegistry::load_filtered("data/asean_recalls.json", &[])
                .expect("seed registry")
                .all();
        let record = records.first().expect("seed record");
        assert_eq!(record.translation_status("en"), TranslationStatus::Official);
        assert_eq!(
            record.translation_status("my"),
            TranslationStatus::NotAvailable
        );
    }

    #[test]
    fn parses_all_translation_statuses_from_fixture() {
        let raw = std::fs::read_to_string("fixtures/translations/record-with-statuses.json")
            .expect("translation fixture");
        let record: RecallRecord = serde_json::from_str(&raw).expect("record parses");
        assert_eq!(record.translation_status("en"), TranslationStatus::Official);
        assert_eq!(
            record.translation_status("fil"),
            TranslationStatus::HumanReviewed
        );
        assert_eq!(
            record.translation_status("my"),
            TranslationStatus::MachineTranslated
        );
        assert_eq!(record.translation_status("ms"), TranslationStatus::Fallback);
        assert_eq!(
            record.translation_status("th"),
            TranslationStatus::NotAvailable
        );
    }
}
