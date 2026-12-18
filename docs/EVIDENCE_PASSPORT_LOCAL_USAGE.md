# Local-only Evidence Passport: Import, Export, and Snapshot Verification

This guide documents the current Rust-only Evidence Passport contract. It is a local integrity feature, not an EHR connector and not a remote trust service.

## What is protected

The passport contains a redacted product-recall handoff. Its `source` object is the canonical snapshot metadata:

- authority and jurisdiction;
- official source URL and category;
- publication and update timestamps;
- retrieval timestamp;
- source snapshot identifier; and
- freshness state.

The implementation serializes that `source` object as JSON in its declared struct-field order. It computes a SHA-256 digest over those bytes and can create an HMAC-SHA-256 integrity signature over the same bytes. The passport carries the digest and signature in `snapshot_integrity` when the exporter chooses to seal it.

The hash and HMAC do **not** prove that the source is authentic, current, safe, or clinically correct. They show whether the signed snapshot metadata has changed since it was exported, provided the verifier has the correct local key. They do not cover a remote URL, the live source page, or the truth of the source content.

The signing key is never serialized into the passport. The current implementation uses HMAC, so verification requires the same local secret key that was used for signing. This is different from a public-key signature: it is appropriate for a controlled local workflow where the key is provisioned out of band, but it is not suitable for anonymous public verification or uncontrolled sharing.

## Export example

The following example creates a local-only passport, signs its source snapshot metadata, and exports JSON. The real key must come from a platform-protected local secret or an approved key-management process; do not hard-code the example key in a production build.

```rust
use crate::evidence_passport::EvidencePassport;

fn export_local(passport: &mut EvidencePassport, local_key: &[u8]) -> Result<String, String> {
    passport.validate().map_err(str::to_owned)?;

    let integrity = passport
        .sign_snapshot_metadata(local_key)
        .map_err(|error| format!("could not sign snapshot: {error:?}"))?;
    passport.snapshot_integrity = Some(integrity);

    serde_json::to_string_pretty(passport)
        .map_err(|error| format!("could not serialize passport: {error}"))
}
```

Use a key with at least 32 bytes. A development-only example key can be created as:

```rust
let development_key = b"0123456789abcdef0123456789abcdef";
```

This example key is public and must not be reused in a pilot. A key should be generated randomly, stored outside the JSON, and rotated through a documented local key-management procedure.

A sealed export has this shape, abbreviated here for readability:

```json
{
  "schema_version": "evidence-passport.v1",
  "passport_id": "passport-demo-001",
  "purpose": "product_recall_information_handoff",
  "source": {
    "authority": "Singapore HSA",
    "jurisdiction": "SG",
    "source_url": "https://www.hsa.gov.sg/announcements/product-recalls",
    "source_category": "medicine",
    "published_at": "2026-12-01T00:00:00Z",
    "updated_at": null,
    "retrieved_at": "2026-12-05T00:00:00Z",
    "snapshot_id": "hsa-2026-12-01-abc",
    "freshness": "current"
  },
  "result_state": "confirmed_match",
  "sharing_mode": "local_only",
  "snapshot_integrity": {
    "algorithm": "HMAC-SHA256",
    "metadata_sha256": "<64 lowercase hexadecimal characters>",
    "signature_base64": "<base64 HMAC over canonical source metadata>"
  }
}
```

The complete export also contains product fields, matched fields, limitations, safety notice, translation metadata when present, creation time, and human-review status. It does not contain a patient ID, diagnosis, symptoms, medication history, or the HMAC key.

## Web preview and export

The RecallRadar web result view now exposes an Evidence Passport panel when an official matched record is available. It shows the authority, jurisdiction, source snapshot identifier, matched-field count, a browser-calculated SHA-256 preview, and the signature state. The panel's **Export local-only passport** action downloads JSON in the browser and does not call an EHR or upload the packet.

Browser export is intentionally unsigned because no local HMAC key is provisioned to the web client. The exported contract carries `snapshot_integrity: null`; the UI says **Not attached — no browser key configured** rather than implying that the packet is authenticated. If source freshness or the server's successful-sync timestamp is unavailable, the export shows that limitation instead of inventing a retrieval time. A future signed-browser workflow requires a separately reviewed key-provisioning design.

## Expo mobile preview (historical)

> Mobile apps (iPhone/Android/iOS) are out of scope for now. The Expo preview note below is retained as historical implementation documentation only.

The Expo result screen provides the same bounded local-only preview for a matched official record. It can share a JSON preview through the device share sheet only when the record has an HTTPS official source. The preview includes authority, jurisdiction, snapshot ID, compared-field count, verdict, and score, while setting `snapshot_integrity` to `null` and `signature_status` to `not_attached`.

The mobile action is an unsigned convenience export, not a verified passport. It does not provision or expose an HMAC key, connect to an EHR, add patient identifiers, or provide clinical decision support. The share sheet may hand the JSON to another app; users should treat it as local preview metadata and verify the official notice independently.

The share control exposes a native button role, an explicit “Share unsigned Evidence Passport JSON preview” label, and a hint that the device share sheet will open and the preview is not authenticated. This improves screen-reader context but is not a substitute for VoiceOver/TalkBack testing on representative iOS and Android devices.

## Import and verification example

Import is intentionally strict. All contract structs reject unknown JSON fields, including fields such as `patient_id`, `diagnosis`, `symptoms`, or `medication_history`. After deserialization, validate the contract and verify the integrity object before presenting the source metadata as unchanged.

```rust
use crate::evidence_passport::EvidencePassport;

fn import_local(json: &str, local_key: &[u8]) -> Result<EvidencePassport, String> {
    let passport: EvidencePassport = serde_json::from_str(json)
        .map_err(|error| format!("invalid Evidence Passport JSON: {error}"))?;
    passport.validate().map_err(str::to_owned)?;

    let integrity = passport
        .snapshot_integrity
        .as_ref()
        .ok_or_else(|| "passport is unsigned; show it as unsealed".to_string())?;
    passport
        .verify_snapshot_metadata(integrity, local_key)
        .map_err(|error| format!("snapshot verification failed: {error:?}"))?;

    Ok(passport)
}
```

If the passport has no `snapshot_integrity`, the importer may retain it as an unsealed local artifact, but the UI should label it **unsealed** and should not imply tamper detection. If verification returns a metadata-hash mismatch or signature mismatch, the application must not silently repair or re-sign the imported passport. It should show **unverified or altered**, preserve the original for investigation if local policy permits, and require a fresh lookup from the official source.

## Local-only boundary

This feature does not add any of the following:

- EHR, FHIR, SMART, OAuth, or patient-context access;
- network-based signature verification;
- revocable sharing links or remote deletion;
- patient identity or clinical-history fields;
- a claim that an official source is accurate or current;
- a clinical recommendation, diagnosis, treatment instruction, or triage decision.

A copied local packet remains non-revocable after it leaves the application. The digest and HMAC do not change that property. They only help a verifier detect changes to the signed source metadata when the verifier has the correct local key.

## Operational precautions

Keep the key separate from exported JSON, browser URLs, clipboard content, logs, screenshots, crash reports, and analytics. Do not put the key in a mobile deep link or web bundle. Do not use a single development key across sites. If the key is lost, verification cannot be recovered from the passport alone; obtain a fresh official lookup rather than weakening verification. If the key is exposed, treat all signatures made with it as untrusted and rotate it according to the site’s incident procedure.

The current Rust tests cover JSON round trips, patient-field rejection, HTTPS validation, successful signing and verification, tamper detection, wrong-key rejection, and confirmation that the key is absent from serialized output.
