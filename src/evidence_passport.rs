use base64::{engine::general_purpose::STANDARD, Engine as _};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

pub const EVIDENCE_PASSPORT_SCHEMA_VERSION: &str = "evidence-passport.v1";
const HMAC_SHA256_ALGORITHM: &str = "HMAC-SHA256";
const MINIMUM_LOCAL_KEY_BYTES: usize = 32;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PassportPurpose {
    ProductRecallInformationHandoff,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EvidenceClass {
    OfficialSource,
    UserObservation,
    DeterministicMatch,
    HumanReviewedPresentation,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ResultState {
    ConfirmedMatch,
    PossibleMatch,
    NoMatch,
    NotSearched,
    Unsupported,
    Stale,
    Unavailable,
    SourceConflict,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FreshnessState {
    Current,
    Stale,
    Unavailable,
    NotConfigured,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SharingMode {
    LocalOnly,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SourceEvidence {
    pub authority: String,
    pub jurisdiction: String,
    pub source_url: String,
    pub source_category: String,
    pub published_at: Option<String>,
    pub updated_at: Option<String>,
    pub retrieved_at: String,
    pub snapshot_id: String,
    pub freshness: FreshnessState,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ProductField {
    pub name: String,
    pub value: String,
    pub evidence_class: EvidenceClass,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MatchedField {
    pub field: String,
    pub input_value: String,
    pub source_value: String,
    pub evidence_class: EvidenceClass,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TranslationMetadata {
    pub original_language: String,
    pub displayed_language: String,
    pub assisted_by_ai: bool,
}

/// Hash and local integrity signature for the canonical source snapshot metadata.
/// The signing key is deliberately never serialized into the passport.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SnapshotIntegrity {
    pub algorithm: String,
    pub metadata_sha256: String,
    pub signature_base64: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PassportCryptoError {
    Serialization(String),
    InvalidKey,
    InvalidSignatureEncoding,
    MetadataHashMismatch,
    SignatureMismatch,
}

/// A redacted, source-linked handoff artifact. Patient identity and clinical
/// history are deliberately not representable by this contract.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EvidencePassport {
    pub schema_version: String,
    pub passport_id: String,
    pub purpose: PassportPurpose,
    pub source: SourceEvidence,
    pub product_fields: Vec<ProductField>,
    pub matched_fields: Vec<MatchedField>,
    pub result_state: ResultState,
    pub limitations: Vec<String>,
    pub safety_notice: String,
    pub translation: Option<TranslationMetadata>,
    pub sharing_mode: SharingMode,
    pub created_at: String,
    pub human_reviewed: bool,
    pub snapshot_integrity: Option<SnapshotIntegrity>,
}

impl EvidencePassport {
    pub fn validate(&self) -> Result<(), &'static str> {
        if self.schema_version != EVIDENCE_PASSPORT_SCHEMA_VERSION {
            return Err("unsupported schema version");
        }
        if self.passport_id.trim().is_empty() {
            return Err("passport id is required");
        }
        if self.source.authority.trim().is_empty()
            || self.source.jurisdiction.trim().is_empty()
            || self.source.snapshot_id.trim().is_empty()
            || self.source.retrieved_at.trim().is_empty()
            || self.created_at.trim().is_empty()
        {
            return Err("source authority, jurisdiction, snapshot, timestamps are required");
        }
        if !self.source.source_url.starts_with("https://") {
            return Err("source URL must use HTTPS");
        }
        if self.safety_notice.trim().is_empty() {
            return Err("safety notice is required");
        }
        if self.sharing_mode != SharingMode::LocalOnly {
            return Err("only local-only sharing is supported");
        }
        if self
            .product_fields
            .iter()
            .any(|field| field.name.trim().is_empty() || field.value.trim().is_empty())
        {
            return Err("product fields must have names and values");
        }
        Ok(())
    }

    /// Serialize only the source metadata in a stable struct-field order.
    pub fn snapshot_metadata_bytes(&self) -> Result<Vec<u8>, PassportCryptoError> {
        serde_json::to_vec(&self.source)
            .map_err(|error| PassportCryptoError::Serialization(error.to_string()))
    }

    pub fn snapshot_metadata_sha256(&self) -> Result<String, PassportCryptoError> {
        let bytes = self.snapshot_metadata_bytes()?;
        Ok(hex_encode(Sha256::digest(bytes)))
    }

    /// Sign the canonical snapshot metadata with a locally-held 256-bit-or-longer key.
    pub fn sign_snapshot_metadata(
        &self,
        key: &[u8],
    ) -> Result<SnapshotIntegrity, PassportCryptoError> {
        if key.len() < MINIMUM_LOCAL_KEY_BYTES {
            return Err(PassportCryptoError::InvalidKey);
        }
        let metadata = self.snapshot_metadata_bytes()?;
        let metadata_sha256 = self.snapshot_metadata_sha256()?;
        let mut mac =
            HmacSha256::new_from_slice(key).map_err(|_| PassportCryptoError::InvalidKey)?;
        mac.update(&metadata);
        let signature_base64 = STANDARD.encode(mac.finalize().into_bytes());
        Ok(SnapshotIntegrity {
            algorithm: HMAC_SHA256_ALGORITHM.to_string(),
            metadata_sha256,
            signature_base64,
        })
    }

    /// Verify both the metadata digest and the keyed local integrity signature.
    pub fn verify_snapshot_metadata(
        &self,
        integrity: &SnapshotIntegrity,
        key: &[u8],
    ) -> Result<(), PassportCryptoError> {
        if integrity.algorithm != HMAC_SHA256_ALGORITHM || key.len() < MINIMUM_LOCAL_KEY_BYTES {
            return Err(PassportCryptoError::InvalidKey);
        }
        let metadata = self.snapshot_metadata_bytes()?;
        let expected_hash = self.snapshot_metadata_sha256()?;
        if integrity.metadata_sha256 != expected_hash {
            return Err(PassportCryptoError::MetadataHashMismatch);
        }
        let signature = STANDARD
            .decode(&integrity.signature_base64)
            .map_err(|_| PassportCryptoError::InvalidSignatureEncoding)?;
        let mut mac =
            HmacSha256::new_from_slice(key).map_err(|_| PassportCryptoError::InvalidKey)?;
        mac.update(&metadata);
        mac.verify_slice(&signature)
            .map_err(|_| PassportCryptoError::SignatureMismatch)
    }
}

fn hex_encode(bytes: impl AsRef<[u8]>) -> String {
    bytes
        .as_ref()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const LOCAL_TEST_KEY: &[u8] = b"0123456789abcdef0123456789abcdef";

    fn sample() -> EvidencePassport {
        EvidencePassport {
            schema_version: EVIDENCE_PASSPORT_SCHEMA_VERSION.to_string(),
            passport_id: "passport-demo-001".to_string(),
            purpose: PassportPurpose::ProductRecallInformationHandoff,
            source: SourceEvidence {
                authority: "Singapore HSA".to_string(),
                jurisdiction: "SG".to_string(),
                source_url: "https://www.hsa.gov.sg/announcements/product-recalls".to_string(),
                source_category: "medicine".to_string(),
                published_at: Some("2026-12-01T00:00:00Z".to_string()),
                updated_at: None,
                retrieved_at: "2026-12-05T00:00:00Z".to_string(),
                snapshot_id: "hsa-2026-12-01-abc".to_string(),
                freshness: FreshnessState::Current,
            },
            product_fields: vec![ProductField {
                name: "batch_no".to_string(),
                value: "BATCH-42".to_string(),
                evidence_class: EvidenceClass::UserObservation,
            }],
            matched_fields: vec![MatchedField {
                field: "batch_no".to_string(),
                input_value: "BATCH-42".to_string(),
                source_value: "BATCH-42".to_string(),
                evidence_class: EvidenceClass::DeterministicMatch,
            }],
            result_state: ResultState::ConfirmedMatch,
            limitations: vec![
                "This passport is not a diagnosis or treatment instruction.".to_string()
            ],
            safety_notice: "Verify the official source and follow clinic escalation procedures."
                .to_string(),
            translation: None,
            sharing_mode: SharingMode::LocalOnly,
            created_at: "2026-12-05T00:01:00Z".to_string(),
            human_reviewed: true,
            snapshot_integrity: None,
        }
    }

    #[test]
    fn validates_and_round_trips_json() {
        let passport = sample();
        assert_eq!(passport.validate(), Ok(()));
        let encoded = serde_json::to_string(&passport).expect("passport serializes");
        let decoded: EvidencePassport = serde_json::from_str(&encoded).expect("passport parses");
        assert_eq!(decoded, passport);
    }

    #[test]
    fn signs_and_verifies_snapshot_metadata() {
        let passport = sample();
        let integrity = passport
            .sign_snapshot_metadata(LOCAL_TEST_KEY)
            .expect("snapshot signs");
        assert_eq!(integrity.algorithm, HMAC_SHA256_ALGORITHM);
        assert_eq!(integrity.metadata_sha256.len(), 64);
        passport
            .verify_snapshot_metadata(&integrity, LOCAL_TEST_KEY)
            .expect("snapshot verifies");
    }

    #[test]
    fn accepts_exact_minimum_key_length() {
        let passport = sample();
        let key = [7_u8; 32];
        let integrity = passport
            .sign_snapshot_metadata(&key)
            .expect("32-byte key signs");
        passport
            .verify_snapshot_metadata(&integrity, &key)
            .expect("32-byte key verifies");
    }

    #[test]
    fn rejects_empty_and_short_keys() {
        let passport = sample();
        assert_eq!(
            passport.sign_snapshot_metadata(&[]),
            Err(PassportCryptoError::InvalidKey)
        );
        assert_eq!(
            passport.sign_snapshot_metadata(&[0_u8; 31]),
            Err(PassportCryptoError::InvalidKey)
        );

        let integrity = passport
            .sign_snapshot_metadata(LOCAL_TEST_KEY)
            .expect("snapshot signs");
        assert_eq!(
            passport.verify_snapshot_metadata(&integrity, &[0_u8; 31]),
            Err(PassportCryptoError::InvalidKey)
        );
    }

    #[test]
    fn rejects_malformed_signature_and_unsupported_algorithm() {
        let passport = sample();
        let mut integrity = passport
            .sign_snapshot_metadata(LOCAL_TEST_KEY)
            .expect("snapshot signs");
        integrity.signature_base64 = "not valid base64".to_string();
        assert_eq!(
            passport.verify_snapshot_metadata(&integrity, LOCAL_TEST_KEY),
            Err(PassportCryptoError::InvalidSignatureEncoding)
        );

        let mut integrity = passport
            .sign_snapshot_metadata(LOCAL_TEST_KEY)
            .expect("snapshot signs");
        integrity.algorithm = "Ed25519".to_string();
        assert_eq!(
            passport.verify_snapshot_metadata(&integrity, LOCAL_TEST_KEY),
            Err(PassportCryptoError::InvalidKey)
        );
    }

    #[test]
    fn rejects_altered_digest_even_when_signature_is_present() {
        let passport = sample();
        let mut integrity = passport
            .sign_snapshot_metadata(LOCAL_TEST_KEY)
            .expect("snapshot signs");
        integrity.metadata_sha256 = "0".repeat(64);
        assert_eq!(
            passport.verify_snapshot_metadata(&integrity, LOCAL_TEST_KEY),
            Err(PassportCryptoError::MetadataHashMismatch)
        );
    }

    #[test]
    fn detects_metadata_tampering_and_wrong_keys() {
        let passport = sample();
        let integrity = passport
            .sign_snapshot_metadata(LOCAL_TEST_KEY)
            .expect("snapshot signs");

        let mut changed = passport.clone();
        changed.source.snapshot_id = "hsa-tampered".to_string();
        assert_eq!(
            changed.verify_snapshot_metadata(&integrity, LOCAL_TEST_KEY),
            Err(PassportCryptoError::MetadataHashMismatch)
        );
        assert_eq!(
            passport.verify_snapshot_metadata(&integrity, b"fedcba9876543210fedcba9876543210"),
            Err(PassportCryptoError::SignatureMismatch)
        );
    }

    #[test]
    fn serialized_contract_carries_integrity_but_never_the_key() {
        let mut passport = sample();
        passport.snapshot_integrity = Some(
            passport
                .sign_snapshot_metadata(LOCAL_TEST_KEY)
                .expect("snapshot signs"),
        );
        let value = serde_json::to_value(passport).expect("passport serializes");
        let object = value.as_object().expect("passport is an object");
        assert!(object.get("snapshot_integrity").is_some());
        assert!(serde_json::to_string(&value)
            .expect("value serializes")
            .contains("metadata_sha256"));
        assert!(!serde_json::to_string(&value)
            .expect("value serializes")
            .contains("0123456789abcdef0123456789abcdef"));
    }

    #[test]
    fn serialized_contract_has_no_patient_or_clinical_history_fields() {
        let value = serde_json::to_value(sample()).expect("passport serializes");
        let object = value.as_object().expect("passport is an object");
        assert!(!object.contains_key("patient_id"));
        assert!(!object.contains_key("diagnosis"));
        assert!(!object.contains_key("symptoms"));
        assert!(!object.contains_key("medication_history"));
    }

    #[test]
    fn rejects_unknown_patient_field_on_import() {
        let mut value = serde_json::to_value(sample()).expect("passport serializes");
        value["patient_id"] = json!("patient-123");
        assert!(serde_json::from_value::<EvidencePassport>(value).is_err());
    }

    #[test]
    fn rejects_non_https_and_accepts_local_contract() {
        let mut passport = sample();
        passport.source.source_url = "http://example.test/recall".to_string();
        assert_eq!(passport.validate(), Err("source URL must use HTTPS"));

        let passport = sample();
        assert_eq!(passport.validate(), Ok(()));
    }
}
