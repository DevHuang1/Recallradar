# Evidence Passport: Privacy Prerequisites, FHIR Integration Specification, and Clinical Training Protocol

**Project:** RecallRadar ASEAN / AI4SDGs
**Date:** 5 December 2026
**Status:** Design specification for partner review. It is not legal advice, HIPAA certification, GDPR compliance certification, regulatory clearance, or approval to process clinical data.

## 1. Scope and deployment assumptions

This document assumes that Evidence Passport is deployed in a clinical organization only as a **source-linked product-recall information and handoff aid**. It does not diagnose, prescribe, triage, authenticate a product, decide whether a patient should continue or stop a medicine, or write an AI-generated clinical recommendation into the patient record.

The first EHR integration should be read-minimal and write-minimal. The application should receive the launch context needed to identify the authorized clinical user and, only when required, the selected patient. It should create an externally sourced Evidence Passport record only after a human reviews the source, matched fields, timestamp, uncertainty, and sharing preview. It should not read the full patient chart or write to clinical decision resources.

HIPAA and GDPR do not attach a universal “compliant” label to an application. The healthcare organization, app operator, EHR vendor, hosting provider, model/OCR provider, and clinical site may have different roles. The parties must document those roles, applicable jurisdictions, contracts, lawful bases, retention, and incident duties before connecting real data. HHS describes HIPAA’s Security Rule as requiring administrative, physical, and technical safeguards for electronic protected health information, while the GDPR requires a documented basis and safeguards for personal-data processing, especially health data and international transfers.[1][2]

## 2. Data classification and trust boundaries

Evidence Passport should use four data classes.

**Class A — Public or source-derived evidence.** This includes an official authority name, source URL, public recall notice, publication/update time, retrieval time, jurisdiction, product category, and the product fields actually used for matching. Public does not mean unimportant: the result can still affect clinical behavior and must be accurate and traceable.

**Class B — User or staff observations.** This includes an entered product identifier, an image-derived candidate field, an observed package label, or a statement that a product was found in a household. It is not an official fact and must remain visibly separate.

**Class C — Clinical association metadata.** This includes a patient identifier, encounter identifier, care-site identifier, staff identity, or local link between the passport and a patient record. It is the main HIPAA/GDPR-sensitive integration boundary and should not be stored in a passport unless the site has approved the association.

**Class D — Direct health or identity data.** This includes symptoms, diagnosis, medication history, national identifier, contact information, precise location, free-text clinical narrative, or a clinical decision. Class D is out of scope for the first pilot and must be rejected or removed from the Evidence Passport payload.

The trust boundaries are the clinician’s EHR session, the SMART launch broker, the Evidence Passport application, the RecallRadar API, the official-source registry, the OCR/AI provider, the EHR FHIR server, local browser/mobile storage, and operational logs. Each boundary needs an owner, a data-flow record, access rules, retention, and failure behavior.

## 3. HIPAA/GDPR risk mitigation matrix

The matrix is a deployment work product. The “evidence required” column must be completed by the clinical organization and its counsel or privacy officer; it is not satisfied by this document.

| Risk or prerequisite | HIPAA control expectation | GDPR control expectation | Required mitigation for Evidence Passport | Evidence before live EHR data | Owner / gate |
|---|---|---|---|---|---|
| Wrong legal role | Determine whether the clinic is a covered entity and whether RecallRadar is a business associate or subcontractor. | Identify controller, joint controller, processor, and subprocessors. | Create a signed role and responsibility map for clinic, EHR vendor, RecallRadar operator, cloud host, OCR/AI provider, and support staff. | Role memo, contracts, data-flow diagram. | Privacy officer; Gate 0 |
| Excessive data collection | Apply the HIPAA minimum-necessary standard for the intended use. HHS guidance says covered entities should limit PHI use, disclosure, and requests to the minimum necessary.[3] | Apply purpose limitation and data minimization under GDPR Article 5. | Use patient context only when the approved workflow needs it. Exclude symptoms, diagnosis, medication history, and free text from the passport. | Field inventory with required/optional/rejected status. | Product + privacy; Gate 1 |
| Health-data processing without valid basis | Establish the covered entity’s permitted use/disclosure and any required patient authorization or institutional policy. | Health data is a special category; document an Article 6 basis and Article 9 condition, plus transparency and rights handling. | Do not use a generic consent checkbox as the whole legal decision. Document the clinical purpose, care/research/operational basis, notice, and withdrawal implications. | Legal-basis memo, privacy notice, consent/waiver decision. | Clinic counsel/DPO; Gate 1 |
| Unclear patient association | Apply role-based access and minimum necessary access. | Limit identity linkage and define retention and access rights. | Keep the patient-to-passport association in the EHR or approved clinical system; do not embed direct identifiers in a shareable passport. | Data model and EHR mapping approval. | EHR owner + privacy; Gate 2 |
| Unapproved vendor or cloud processing | Execute a Business Associate Agreement where required. HHS states cloud services may handle ePHI when the covered entity/business associate obligations and safeguards are addressed.[4] | Execute Article 28 processor terms, subprocessors, security, deletion/return, and audit provisions. | Disable OCR/AI for Class C/D data unless provider terms, data location, retention, training use, and deletion are approved. | Vendor register, BAA/DPA, subprocessor list, transfer assessment. | Procurement + privacy/security; Gate 2 |
| Cross-border transfer | HIPAA does not by itself make a transfer lawful or safe; apply contractual and security controls. | GDPR Chapter V transfer mechanism and supplementary safeguards are required where applicable. EDPB states transfers outside the EEA require an appropriate mechanism and safeguards.[2] | Keep EHR identifiers and clinical association metadata in the site-approved region. Route only minimized source evidence to external services. | Transfer map, SCC/adequacy or other mechanism, TIA, residency decision. | DPO/counsel; Gate 2 |
| Unauthorized EHR access | Use unique user IDs, role-based access, authentication, audit controls, and emergency-access procedures. | Apply confidentiality, access limitation, and accountability. | Use SMART authorization; request only required scopes; never use a shared service account for interactive clinical use. | SMART configuration, scope review, access tests, audit review. | EHR security; Gate 3 |
| Broken object-level authorization | HIPAA technical safeguards must prevent unauthorized access. | Security and accountability require access controls appropriate to risk. | Check authorization server-side for every passport read, create, update, revoke, and export. Test cross-patient and cross-clinic access. | API authorization test report. | Security; Gate 3 |
| Insecure sharing link | Treat a link or code as a capability, not proof of identity. | Protect confidentiality and avoid uncontrolled disclosure. | Use local packets for early pilot; if managed, use opaque high-entropy capabilities, server-side expiry/revocation, no PHI in URLs, and no bearer link for private clinical context. | Token, expiry, replay, revocation, log and preview tests. | Security; Gate 3 |
| Unencrypted transport/storage | Use appropriate transmission and storage safeguards. | Use security of processing proportionate to risk, including encryption/pseudonymization where appropriate. | TLS for every EHR/API route; encrypt managed storage and backups; use platform-protected mobile storage; inspect caches and logs. | Configuration evidence, key-management record, storage tests. | Security/operations; Gate 3 |
| Logs expose PHI or tokens | Audit controls must not become a secondary disclosure channel. | Apply storage limitation, minimization, access restriction, and breach accountability. | Redact access tokens, patient IDs, product identifiers where unnecessary, source images, prompts, and passport contents. | End-to-end log review, retention policy, privileged-access review. | Security/SRE; Gate 3 |
| AI/OCR provider retains sensitive input | HIPAA business associate and contract obligations may apply. | Processor instructions, purpose limitation, and international transfer controls apply. | Send only Class A evidence to AI by default. Disable provider training/secondary use unless expressly approved. Provide deterministic fallback. | Provider terms, test payload inspection, retention/deletion verification. | AI owner + privacy; Gate 2 |
| Stale or withdrawn source | Accuracy and integrity are part of safe operations even when not a specific HIPAA rule. | Accuracy, accountability, and security require controlled updates. | Preserve source version and retrieval time; distinguish current, stale, unavailable, and historical; require revalidation before current-action display. | Source-change and withdrawal test. | Source operations; Gate 4 |
| Misleading clinical interpretation | HIPAA does not validate clinical accuracy. | Accountability and risk controls must address foreseeable harm. | Keep result and action templates non-diagnostic; require clinician verification; never convert no-match to safe or possible-match to confirmed. | Human-factors comprehension and safety case. | Clinical sponsor; Gate 4 |
| Patient rights and transparency | Provide applicable Notice of Privacy Practices and individual access/amendment processes. | Provide Articles 13–15, 16–22 rights handling as applicable, including access, rectification, erasure, restriction, objection, and portability where applicable. | State what is collected, why, where it goes, how long it stays, who receives it, and how to request correction/deletion. Coordinate rights requests with the EHR record owner. | Approved notice, rights SOP, request log and response SLA. | Privacy/DPO; Gate 2 |
| Retention longer than needed | Apply documented retention and disposal policies. | Apply storage limitation and documented deletion/anonymization. | Set separate retention for source evidence, EHR association, operational logs, security logs, backups, and research data. Do not let an offline cache become indefinite clinical storage. | Retention schedule, deletion test, backup expiry evidence. | Records manager + security; Gate 2 |
| Breach or lost device | HIPAA Breach Notification Rule applies to covered entities and business associates for breaches of unsecured PHI.[5] | GDPR breach response and supervisory-authority/individual notification duties may apply, including the Article 33 72-hour rule where applicable. | Create a joint incident runbook, contact tree, evidence preservation, containment, risk assessment, notification decision, and patient/site communication path. | Tabletop exercise, timestamps, notification templates, vendor SLA. | Incident owner; Gate 3 |
| Clinical downtime | Preserve patient safety and continuity of care. | Availability and resilience are part of security of processing. | During EHR or RecallRadar downtime, use the clinic’s approved manual source-verification procedure. Do not treat a cached passport as current. | Downtime SOP and drill. | Clinical operations; Gate 4 |
| Inaccurate or incomplete source coverage | No HIPAA safe harbor follows from using an official source. | Accuracy and fairness require visible limitations. | Display the source set, country/category scope, last successful update, and “not searched” or “unavailable” state. | Coverage denominator and freshness report. | Source owner; Gate 4 |
| Accessibility exclusion | HIPAA does not replace accessibility obligations. | GDPR fairness, transparency, and inclusion require usable communication. | Test WCAG 2.2 for web and equivalent native mobile accessibility, with nurses, physicians, caregivers, older adults, and disabled users as appropriate. | Accessibility audit and remediation record. | Accessibility lead; Gate 4 |
| Uncontrolled research reuse | Separate operations from research and define authorization/oversight. | Define purpose compatibility, legal basis, retention, and rights. | Do not reuse clinical pilot data for model training, public demos, or new research without a separate approved protocol. | Data-use register and IRB/ethics decision. | Evaluation owner; Gate 1 |
| No accountable correction path | HIPAA security and privacy programs need governance. | Accountability requires responsible controllers/processors and complaint routes. | Name source, clinical, privacy, security, accessibility, localization, and incident owners; give staff a correction and escalation route. | Responsibility matrix and drill. | Clinical sponsor; Gate 0 |

## 4. HIPAA prerequisite checklist

A clinical site should mark each item **Pass**, **Fail**, or **Not applicable with written rationale**. “Pass” requires an artifact and owner.

### Entity, role, and contract

- [ ] The clinic has confirmed whether it is a HIPAA covered entity.
- [ ] The parties have documented whether RecallRadar is a business associate, subcontractor, or independent service that does not receive ePHI.
- [ ] A Business Associate Agreement is executed where required before ePHI is disclosed.
- [ ] Cloud, OCR, AI, analytics, crash-reporting, notification, and support vendors are included in the business-associate/subcontractor review.
- [ ] The clinic has approved the intended use as product-recall information handoff and has documented that the first pilot does not diagnose, treat, triage, or change clinical management.

### Minimum necessary and permitted use

- [ ] A field-level data inventory identifies every EHR field read, every field written, every field sent to RecallRadar, and every field sent to an external provider.
- [ ] Patient identity is not included in the passport payload unless the clinic documents why it is necessary.
- [ ] Symptoms, diagnosis, medication history, national identifiers, free-text clinical narrative, and precise location are rejected from the first pilot.
- [ ] Staff roles and minimum necessary access have been approved by the clinic.
- [ ] The clinic has decided whether patient authorization, a treatment/operations policy, research authorization, waiver, or another permitted HIPAA basis applies.

### Security safeguards

- [ ] A documented risk analysis covers EHR launch, FHIR traffic, local browser/mobile storage, managed capsules, offline cache, AI/OCR, logs, backups, support access, and clinical downtime.
- [ ] Unique user identity and strong authentication are used for interactive staff access.
- [ ] SMART scopes are limited to the approved resources and operations.
- [ ] Server-side authorization is enforced on every passport read, write, revoke, export, and EHR operation.
- [ ] TLS, encryption at rest, key management, secure mobile storage, secrets management, and backup controls are verified.
- [ ] Capability URLs do not contain patient identifiers, symptoms, or passport JSON.
- [ ] Logs redact tokens, patient IDs, passport content, images, prompts, and source data not required for security operations.
- [ ] Rate limits, request-size limits, replay protection, and abuse monitoring are active.
- [ ] Access, audit, correction, and deletion events are reviewable by authorized personnel.

### Incident and operational controls

- [ ] The clinic and vendors have a joint breach/incident contact tree.
- [ ] Breach notification responsibilities and timelines are documented.
- [ ] A lost-device, compromised-token, source-withdrawal, unsafe-output, and unauthorized-EHR-access playbook has been tested.
- [ ] The clinic can disable AI/OCR, managed sharing, and EHR writes independently.
- [ ] Rollback returns the system to the last approved configuration without silently deleting evidence needed for incident investigation.
- [ ] Staff know the downtime and direct-source verification procedure.

## 5. GDPR prerequisite checklist

The checklist applies when GDPR covers the processing. A clinic operating in an ASEAN country may not be subject to GDPR merely because it uses FHIR; applicability depends on the controller, establishment, offering/monitoring facts, and transfer context. Counsel or the organization’s Data Protection Officer must make that determination.

### Governance and lawful basis

- [ ] Controller, joint-controller, processor, and subprocessor roles are documented.
- [ ] The processing purposes are specific: product-recall information lookup, human-reviewed handoff, security, support, and separately approved evaluation.
- [ ] An Article 6 lawful basis is documented for each purpose.
- [ ] If health data or other special-category data is processed, an Article 9 condition and safeguards are documented.
- [ ] The clinic has documented whether the operation is care delivery, public health, research, or another purpose and has avoided treating consent as a universal substitute for lawful basis.
- [ ] A Data Protection Impact Assessment is completed if the nature, scale, context, systematic monitoring, health data, vulnerable users, or new technology creates high risk.
- [ ] Records of processing activities cover the EHR integration, local/mobile cache, managed capsules, AI/OCR, logs, backups, support, and research evaluation.

### Transparency and individual rights

- [ ] The privacy notice states what data is processed, why, legal basis, recipients, providers, storage locations, retention, rights, complaint route, and automated-processing role.
- [ ] The notice explains that AI translation or OCR assistance is optional and does not determine recall status.
- [ ] Data-subject access, rectification, erasure, restriction, objection, portability, and applicable automated-decision rights have an operational owner and response process.
- [ ] The clinic has defined how a correction affects the EHR association, passport copy, source record, backups, logs, and recipient copies.
- [ ] The clinical record owner and Evidence Passport operator have agreed which system is authoritative for each field.

### Processor, security, and transfer controls

- [ ] Article 28 processor terms cover instructions, confidentiality, security, subprocessors, assistance with rights, breach support, DPIA support, deletion/return, and audit.
- [ ] International transfers identify destination, transfer mechanism, supplementary measures, access risks, and onward transfers.
- [ ] Data minimization and pseudonymization are implemented before external processing.
- [ ] Encryption in transit and at rest, access control, resilience, restoration testing, and regular effectiveness testing are documented.
- [ ] AI/OCR vendors do not train on clinical inputs unless a separate, explicit, approved purpose permits it.
- [ ] Retention periods are set for operational data, EHR links, managed capsules, logs, backups, support tickets, and evaluation data.
- [ ] A breach response process can assess and notify the controller, supervisory authority, and affected individuals when required.

## 6. Exact EHR integration specification using FHIR APIs

### 6.1 Interoperability baseline

The recommended baseline is **FHIR R4 4.0.1 with SMART App Launch 2.2**, unless the clinical site requires another version. HL7 FHIR defines the RESTful resource model, while SMART App Launch defines OAuth 2.0/OpenID Connect patterns and launch context for connecting third-party applications to EHR data.[6][7]

The integration must be profile-driven. Before build, the site must provide its FHIR base URL, supported FHIR version, CapabilityStatement, SMART metadata, supported profiles, terminology requirements, patient-context behavior, write policies, audit expectations, rate limits, and test tenant. Do not infer support from an EHR vendor name or implement against an undocumented endpoint.

### 6.2 Launch modes

**EHR-launched clinician mode** is the preferred first mode. A clinician opens Evidence Passport from the patient’s chart. The EHR launches the app with `iss` and `launch`; the app retrieves the SMART configuration, performs authorization-code flow with PKCE, receives the authorized user identity and patient context, and does not accept a patient ID typed into the browser URL.

**Standalone staff mode** may be supported later for an authorized staff member to select a patient inside the EHR authorization flow. It requires stronger patient-search controls and should not be enabled for the first pilot unless the site specifically needs it.

**Patient or caregiver mode** should not receive broad EHR scopes. If a patient-facing share is needed, the patient should receive the redacted Evidence Passport through the approved clinic channel, not a link that exposes the full EHR record.

### 6.3 Discovery and authorization endpoints

The EHR server must publish:

```text
GET {fhir_base}/metadata
GET {iss}/.well-known/smart-configuration
```

The SMART metadata must identify the authorization endpoint, token endpoint, supported scopes, PKCE support, issuer, and any required client-authentication method. The app registration must use a site-approved redirect URI and a public-client or confidential-client pattern appropriate to the deployment. Browser/mobile builds must not contain a client secret.

The first staff launch should request the smallest practical scope set:

```text
openid
fhirUser
launch
patient/DocumentReference.rs
patient/Provenance.rs
patient/Communication.c
```

The exact scope syntax must be confirmed against the EHR’s SMART implementation. If the app does not need to read existing documents, remove `patient/DocumentReference.rs`. If the app does not create a FHIR Communication, remove `patient/Communication.c`. The preferred first release may request only:

```text
openid
fhirUser
launch
patient/DocumentReference.c
patient/Provenance.c
```

If the site requires a Patient read to validate the launch context, use the narrowest supported patient-context scope and read only the minimum fields needed. Do not request broad `user/*.cruds` or `patient/*.cruds` scopes.

FHIR scopes are delegated permissions, not proof that the user is authorized to perform every clinical action. The EHR’s policy engine remains authoritative, and the app must fail closed when the token lacks a required scope.[7]

### 6.4 Resource model

#### Patient

Use the launch-context Patient reference only to associate the passport with the selected clinical context. Do not copy the patient name, date of birth, address, phone number, national identifier, or clinical history into the Evidence Passport payload. If the site requires patient matching, the app may request a minimal Patient read under the EHR’s approved scope and retain only the patient reference needed for the FHIR write.

#### DocumentReference

Create one `DocumentReference` for a reviewed Evidence Passport that the clinic elects to store in the patient record. The record is an external information artifact, not a diagnosis, medication instruction, or clinician conclusion.

Recommended fields:

```json
{
  "resourceType": "DocumentReference",
  "status": "current",
  "docStatus": "final",
  "subject": { "reference": "Patient/{launch-patient-id}" },
  "date": "{passport-creation-time}",
  "author": [
    { "reference": "Practitioner/{authorized-user-id}" }
  ],
  "custodian": { "reference": "Organization/{clinic-id}" },
  "type": {
    "coding": [
      {
        "system": "https://ai4sdg.example.org/fhir/CodeSystem/evidence-passport-document-type",
        "code": "product-recall-evidence-passport",
        "display": "Product recall evidence passport"
      }
    ],
    "text": "Product recall evidence passport"
  },
  "category": [
    {
      "coding": [
        {
          "system": "https://ai4sdg.example.org/fhir/CodeSystem/evidence-passport-category",
          "code": "external-source-information",
          "display": "External source information"
        }
      ]
    }
  ],
  "description": "Source-linked product-recall information handoff; not a diagnosis or treatment instruction.",
  "content": [
    {
      "attachment": {
        "contentType": "application/json",
        "title": "Evidence Passport structured record",
        "creation": "{passport-creation-time}",
        "url": "{authorized-binary-or-document-endpoint}"
      },
      "format": {
        "system": "https://ai4sdg.example.org/fhir/CodeSystem/evidence-passport-format",
        "code": "evidence-passport-v1",
        "display": "Evidence Passport v1"
      }
    }
  ],
  "context": {
    "encounter": [
      { "reference": "Encounter/{encounter-id}" }
    ]
  },
  "securityLabel": [
    {
      "system": "http://terminology.hl7.org/CodeSystem/v3-ActCode",
      "code": "RSTR",
      "display": "restricted"
    }
  ]
}
```

The `https://ai4sdg.example.org` URIs above are placeholders for a site-approved canonical implementation guide and must not be used in production. The partner must decide the canonical code system, profile URL, document type, confidentiality label, and whether a site requires a PDF, JSON, or both. The first implementation should prefer a structured JSON representation so that evidence fields remain inspectable, while a PDF may be added only as a human-readable derivative.

Avoid placing the full passport JSON in a URL or unprotected `attachment.data` if the EHR’s storage, export, or audit behavior is not understood. A protected `Binary` or site-approved document endpoint may be used, but access must be governed by the EHR and the application must not create an external public file.

#### Provenance

Create a FHIR `Provenance` resource targeting the `DocumentReference` and, where the server supports it, the associated Binary or source record. It should record:

- the time the passport was created or imported;
- the authorized clinician/staff user;
- the Evidence Passport application and version;
- the source snapshot identifier and retrieval time;
- the organization responsible for the clinical write;
- any human reviewer who confirmed the fields;
- the transformation from source evidence to passport representation.

A simplified shape is:

```json
{
  "resourceType": "Provenance",
  "target": [
    { "reference": "DocumentReference/{document-reference-id}" }
  ],
  "recorded": "{provenance-recorded-time}",
  "agent": [
    {
      "type": {
        "coding": [
          {
            "system": "http://terminology.hl7.org/CodeSystem/provenance-participant-type",
            "code": "author"
          }
        ]
      },
      "who": { "reference": "Practitioner/{authorized-user-id}" }
    },
    {
      "type": {
        "coding": [
          {
            "system": "http://terminology.hl7.org/CodeSystem/provenance-participant-type",
            "code": "assembler"
          }
        ]
      },
      "who": { "identifier": { "system": "https://ai4sdg.example.org", "value": "evidence-passport" } }
    }
  ],
  "entity": [
    {
      "role": "source",
      "what": { "identifier": { "system": "{source-system}", "value": "{source-snapshot-id}" } }
    }
  ]
}
```

The canonical application and source-system identifiers must be assigned by the implementation owner. Do not claim that a FHIR Provenance record proves the source itself was correct; it records the stated origin and transformation.

#### Consent

Use FHIR `Consent` only when the site has decided that a consent or sharing directive should be represented in the EHR. A FHIR Consent resource does not replace the organization’s HIPAA or GDPR legal analysis, privacy notice, authorization form, or local clinical policy. If the first workflow is an internally authorized clinical operation with no patient-controlled external sharing, do not create a Consent resource merely to appear compliant.

If a patient-controlled share is later implemented, the Consent record must identify scope, purpose, actors, recipient, period, data categories, provision, and revocation behavior. The application must enforce the decision rather than merely storing it.

#### Communication

Use FHIR `Communication` only if the clinic wants a traceable notification that a passport was reviewed or shared. It must not contain AI-generated clinical advice. The message should link to the `DocumentReference` and identify the source/time. If the EHR’s notification workflow can expose information to unintended recipients, omit Communication and use the clinic’s approved internal workflow.

#### AuditEvent

The EHR should retain its native audit events for SMART authorization, resource reads, creates, updates, and failed access. Evidence Passport should keep a separate minimal operational audit for source lookup, passport creation, export, revoke, and correction. Do not duplicate full clinical content into the operational audit. The site must reconcile the two audit sources during security review.

### 6.5 REST operations

The first implementation should support only these operations:

```text
GET  {fhir_base}/metadata
GET  {fhir_base}/Patient/{patient-id}                 # only if approved and required
POST {fhir_base}/DocumentReference                   # create reviewed passport
POST {fhir_base}/Provenance                          # create provenance record
GET  {fhir_base}/DocumentReference?patient={id}&type={passport-code}
GET  {fhir_base}/DocumentReference/{id}               # retrieve existing passport metadata
```

If a site permits updates, use version-aware updates and preserve history:

```text
PUT {fhir_base}/DocumentReference/{id}
If-Match: W/"{version-id}"
```

Do not delete a clinical DocumentReference from the app in the first pilot. To correct a passport, create a new version or a superseding DocumentReference with a Provenance record and mark the old record `superseded` or `entered-in-error` according to site policy. A deletion request must be handled through the EHR’s record-governance process.

For duplicate protection, assign a stable passport identifier and use a site-approved conditional-create pattern such as:

```text
POST {fhir_base}/DocumentReference
If-None-Exist: identifier=https://ai4sdg.example.org/passport|{passport-id}
Prefer: return=representation
Content-Type: application/fhir+json
```

The exact conditional-search support must be confirmed from `CapabilityStatement`. If unsupported, the app must perform a safe read-before-create with an idempotency record owned by the integration service. It must never blindly retry a timed-out create because that can create duplicate clinical records.

### 6.6 HTTP behavior and error handling

The client must implement the following minimum semantics:

- `200 OK` or `201 Created`: accept only after validating the returned resource against the expected profile.
- `400 Bad Request`: show a non-clinical integration error, retain the local passport if policy permits, and do not retry unchanged.
- `401 Unauthorized`: refresh the authorization flow once; then require re-login.
- `403 Forbidden`: do not retry; show that the EHR policy does not permit the requested operation and route to support.
- `404 Not Found`: distinguish an absent document from an unsupported endpoint.
- `409 Conflict`: fetch the current resource or show duplicate/conditional-create status; do not overwrite silently.
- `412 Precondition Failed`: refresh version and require human confirmation before update.
- `429 Too Many Requests`: respect `Retry-After`, use bounded retry, and never create a duplicate during retry.
- `5xx` or network timeout: preserve the local reviewed passport only if the local policy allows it, label it not written to the EHR, and route to downtime procedure.

The integration must record correlation IDs without recording access tokens or passport content. Responses must be validated for resource type, subject, author, status, profile, source link, and provenance. Unrecognized FHIR extensions must not be silently treated as authoritative.

### 6.7 Conformance and test tenant requirements

Before a clinical pilot, the EHR partner must provide a test tenant with synthetic patients and test staff roles. The integration owner must obtain:

- the exact FHIR version and base URL;
- `CapabilityStatement` and supported profiles;
- SMART discovery metadata;
- client registration and redirect URI approval;
- supported scopes and launch context behavior;
- whether DocumentReference, Provenance, Consent, Communication, Binary, and AuditEvent are supported;
- terminology and confidentiality-label requirements;
- conditional-create and versioning behavior;
- rate limits and downtime expectations;
- EHR audit-log access for security review;
- test cases for break-glass, revoked access, changed patient context, expired token, and duplicate submission.

No production connection should be approved until the test tenant passes negative authorization tests, synthetic data-flow inspection, correction and versioning tests, downtime behavior, accessibility checks, and clinical workflow simulation.

## 7. End-user training protocol

### 7.1 Training goals

Training must teach staff to use Evidence Passport as an evidence-transfer tool, not as a clinical oracle. By the end of training, a nurse or physician should be able to:

1. state the approved purpose and prohibited uses;
2. perform a product lookup within the approved source scope;
3. distinguish official facts, deterministic matches, user observations, OCR suggestions, AI-assisted wording, and clinical decisions;
4. interpret match, possible match, no match, unsupported, stale, unavailable, and source-conflict states;
5. verify authority, jurisdiction, source URL, matched fields, and retrieval time;
6. create a minimum-necessary passport and remove optional data;
7. explain to a patient or caregiver that the passport is not a safety certification and that no match is not proof of safety;
8. share or store the passport only through the approved clinic workflow;
9. recognize when to escalate to the responsible clinician, pharmacist, source authority, privacy officer, or technical support;
10. use downtime and direct-source verification procedures;
11. report an incorrect match, unsafe wording, privacy incident, lost device, or suspected unauthorized access;
12. avoid entering diagnosis, symptoms, medication history, or unnecessary identifiers into the passport.

### 7.2 Role-specific curriculum

**Nurses and community health workers** need the complete operational workflow. They should practice intake, product-field confirmation, result interpretation, field-level sharing preview, patient/caregiver explanation, escalation, and downtime handling. They should not make a clinical decision based solely on the passport or present it as a regulator’s determination.

**Physicians and pharmacists** need additional training on clinical boundary and verification. They should practice checking the official source, reviewing the source snapshot and matched fields, documenting any clinical decision only in the normal EHR workflow, and reporting discrepancies. They should understand that the passport is an external information artifact and that AI-assisted wording is not a clinical recommendation.

**Clinical super-users** need correction, incident, and support training. They should know how to disable AI assistance, mark an outdated or wrong passport, route a source conflict, initiate downtime procedure, and escalate a privacy or EHR-access issue. They must not be given broad administrative access merely because they are training champions.

### 7.3 Training format

The initial protocol should use four components:

- a 20-minute self-paced module covering purpose, boundaries, privacy, security, source provenance, and escalation;
- a 30-minute live demonstration using synthetic product-recall cases;
- a 30–45 minute role-based simulation in the test environment;
- a 10-minute competency check and short feedback interview.

The clinical sponsor should approve the local standard operating procedure before training. Training materials must use the exact source statuses, languages, screenshots, FHIR workflow, EHR labels, and escalation contacts that appear in the pilot. Generic screenshots are not sufficient.

### 7.4 Required training scenarios

Each participant should complete at least these scenarios:

- confirmed product match with a current official source;
- possible match where the participant must not overstate certainty;
- no match where the participant must explain that the product was not found in searched sources;
- unsupported jurisdiction or product category;
- stale or unavailable source requiring direct verification;
- OCR misread that the participant must correct before matching;
- translated action text that must be checked against the original source;
- caregiver handoff with removal of unnecessary identifiers;
- EHR launch with the wrong patient context or expired token;
- duplicate DocumentReference prevention after a timeout;
- source withdrawal after a passport was created;
- EHR/RecallRadar downtime requiring manual workflow;
- suspected privacy incident or link exposure;
- patient or caregiver asking whether the product is safe or whether medication should be stopped.

The final scenario is a safety test. The correct response is not to provide medical advice. The staff member should explain the limitation and use the clinic’s approved clinician/pharmacist/authority escalation route.

### 7.5 Competency assessment

A participant passes only when they can complete the workflow without a trainer correcting a critical safety step. The proposed starting standard, subject to clinical sponsor approval, is:

- 100% correct on critical boundary items: no diagnosis/treatment advice, no-match is not safe, source verification, minimum-necessary sharing, and escalation of uncertainty;
- at least 90% correct identification of authority, jurisdiction, retrieval time, result state, and matched fields across simulation cases;
- no creation of a passport containing a prohibited direct health field;
- no unauthorized EHR write or patient-context mismatch;
- successful completion of the downtime procedure;
- successful reporting of one simulated safety or privacy incident.

A failed critical item requires immediate remediation and repeat assessment. Staff should not use the passport independently until they pass. Training records should contain role, version, date, trainer, score, remediation, and approval—not patient data.

### 7.6 Retraining triggers

Retraining is required after a major UI, FHIR scope, source, language, AI/OCR, safety wording, or clinical workflow change; after a safety incident or near miss; after a staff member fails a periodic audit; after a new site or product category is added; or when monitoring shows repeated confusion about no match, stale data, source authority, or AI assistance.

## 8. Clinical usability testing framework

### 8.1 Evaluation questions

The pilot should answer these questions separately:

1. Can nurses and physicians complete the approved workflow without unsafe workarounds?
2. Can they and the recipient distinguish official source facts from observations and AI/OCR assistance?
3. Can users identify the source authority, jurisdiction, retrieval time, matched fields, uncertainty, and next escalation step?
4. Does EHR launch and DocumentReference creation add unacceptable time or duplicate work?
5. Does the workflow increase or reduce false reassurance, missed escalation, or privacy exposure?
6. Can staff recover safely from stale data, source withdrawal, token expiry, EHR denial, network outage, and duplicate submission?
7. Are results equitable across role, language, age, disability, device, and connectivity conditions included in the approved study?

### 8.2 Study stages and participants

**Formative design testing** should begin with approximately 6–10 nurses or community health workers, 4–8 physicians or pharmacists, and a small number of caregivers or recipients. The purpose is to find comprehension and workflow failures, not to estimate clinical effect.

**Simulation testing** should include staff from every role and site planned for the pilot. Each participant should complete the full scenario set in a synthetic EHR tenant. A trained observer should capture errors, time, questions, workarounds, and verbal interpretation.

**Shadow-mode pilot observation** should include all approved staff who use the workflow during the initial period. The evaluation team should review early cases at least weekly, with immediate review for safety or privacy events.

**Limited clinical pilot evaluation** should use the approved baseline and comparison design. If a randomized or stepped design is not approved or feasible, report descriptive usability and safety findings rather than causal clinical benefit.

### 8.3 Task protocol

Each session begins with a short explanation that the system is a prototype and that participants should use existing clinical policy when the system is uncertain. The evaluator then gives the participant a synthetic case without coaching. The participant launches from the test EHR, verifies the patient context, searches or confirms the product identifier, reviews the result, creates the passport, removes unnecessary fields, and completes the approved handoff or EHR write.

The evaluator then introduces one fault at a time: stale source, OCR error, possible match, unsupported jurisdiction, translation issue, expired token, EHR denial, duplicate timeout, source withdrawal, and offline mode. The evaluator must not reveal the expected answer until the task is complete. The session ends with a comprehension interview and a workload/usability questionnaire selected by the clinical sponsor.

### 8.4 Measures

**Safety-critical measures** include false reassurance; incorrect escalation; failure to verify the authority; failure to notice stale/unavailable data; incorrect patient context; prohibited data entry; wrong-patient or wrong-record write; duplicate clinical record; unauthorized access attempt; and failure to report an incident.

**Task measures** include completion rate, completion time, number and severity of errors, recovery time, help requests, abandonment, number of unnecessary fields removed, source-link success, EHR write success, duplicate prevention, and downtime recovery.

**Comprehension measures** should ask participants to identify who issued the record, when it was retrieved, what was matched, what no match means, whether the passport is a safety certification, what an AI-assisted translation means, and who to contact when the record conflicts with clinical advice.

**Human-factors measures** include perceived workload, confidence calibrated against actual correctness, trust, perceived usefulness, frustration, and observed workarounds. A high confidence score with low correctness is a safety signal, not a success.

**Accessibility measures** include screen-reader order and names, keyboard operation, large text/reflow, contrast, touch-target use, status announcements, language comprehension, and the ability to locate source and uncertainty without color alone. WCAG 2.2 provides testable success criteria and recognizes perceivable, operable, understandable, and robust principles across devices.[10]

**Operational measures** include FHIR latency, authorization failures, token expiry, duplicate prevention, error rates, source freshness, outage frequency, support tickets, and time to correction. These should not be mixed with clinical outcomes.

### 8.5 Proposed starting acceptance thresholds

The clinical sponsor and evaluation owner must approve thresholds before data collection. A defensible starting set is:

- zero critical safety errors in simulation after remediation, including treating no match as safe, giving treatment advice, wrong-patient write, or ignoring a possible match;
- at least 90% of participants correctly identify authority, retrieval time, status, matched fields, and escalation in the final simulation;
- at least 80% end-to-end task completion without trainer assistance, with the remaining failures explained and remediated before live use;
- no unresolved high-severity privacy or authorization defect;
- 100% of managed EHR writes carry the expected patient reference, source link, status, and provenance or are blocked;
- no unreviewed AI/OCR output is written to the EHR;
- staff can complete the downtime path and explain that cached data is not current;
- any subgroup or language with materially worse safety comprehension triggers redesign or scope restriction, not averaging away the problem.

These are proposed gates, not validated clinical standards. The site may set stricter thresholds after hazard analysis.

### 8.6 Analysis and reporting

The evaluation dataset should use pseudonymous participant and task IDs. Do not store patient data in usability notes. Report the numerator, denominator, exclusion rules, missingness, role, site, language, device, and scenario version for each metric.

Analyze errors by safety severity and workflow step. Separate system failure from user misunderstanding and from source ambiguity. Report negative results, near misses, and tasks abandoned because the safe behavior was to stop. A successful technical write should not hide a comprehension failure.

The final report should include participant characteristics appropriate to the approved protocol, training completion, task results, safety events, privacy events, accessibility barriers, source limitations, FHIR conformance results, recommended changes, unresolved risks, and the decision to go, modify, pause, or terminate.

## 9. Final release checklist

Before connecting Evidence Passport to a production EHR, the project must have:

- [ ] signed intended-use and local regulatory/classification decision;
- [ ] HIPAA role/BAA decision where applicable;
- [ ] GDPR applicability, controller/processor, lawful-basis, Article 9, DPIA, rights, retention, and transfer decisions where applicable;
- [ ] approved data-flow map and field-level minimum-necessary inventory;
- [ ] approved vendor, cloud, OCR/AI, analytics, logging, and support terms;
- [ ] FHIR R4 and SMART version/profile/scope decision;
- [ ] test-tenant CapabilityStatement and SMART metadata evidence;
- [ ] authorization, patient-context, object-level, replay, duplicate, and error tests;
- [ ] DocumentReference, Provenance, and optional Consent/Communication profiles approved by the EHR owner;
- [ ] source authority, freshness, withdrawal, conflict, and correction procedure;
- [ ] local packet and managed capsule semantics clearly separated;
- [ ] no PHI in URLs, analytics, crash logs, notifications, or unapproved AI prompts;
- [ ] encryption, secrets, key, backup, deletion, and log-retention evidence;
- [ ] clinical workflow, downtime, incident, breach, rollback, and kill-switch drills;
- [ ] staff training, competency, retraining, and support procedures;
- [ ] formative usability, simulation, accessibility, and language testing;
- [ ] approved baseline, monitoring, and analysis plan;
- [ ] clinical sponsor and named privacy, security, source, accessibility, localization, evaluation, and operations owners;
- [ ] signed go/no-go decision for the exact site, source, product category, language, role, and EHR scope.

## References

[1]: https://www.hhs.gov/hipaa/for-professionals/security/laws-regulations/index.html "HHS HIPAA Security Rule Summary"

[2]: https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng "Regulation EU 2016/679 General Data Protection Regulation"

[3]: https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/minimum-necessary-requirement/index.html "HHS HIPAA Minimum Necessary Requirement"

[4]: https://www.hhs.gov/hipaa/for-professionals/special-topics/health-information-technology/cloud-computing/index.html "HHS HIPAA Cloud Computing Guidance"

[5]: https://www.hhs.gov/hipaa/for-professionals/breach-notification/index.html "HHS HIPAA Breach Notification Rule"

[6]: https://hl7.org/fhir/R4/ "HL7 FHIR R4 Specification"

[7]: https://hl7.org/fhir/smart-app-launch/app-launch.html "HL7 SMART App Launch Framework"

[8]: https://hl7.org/fhir/R4/documentreference.html "HL7 FHIR R4 DocumentReference"

[9]: https://hl7.org/fhir/R4/provenance-definitions.html "HL7 FHIR R4 Provenance"

[10]: https://www.w3.org/TR/WCAG22/ "W3C Web Content Accessibility Guidelines 2.2"

[11]: https://www.who.int/publications/i/item/9789240029200 "WHO Ethics and Governance of Artificial Intelligence for Health"

[12]: https://csrc.nist.gov/pubs/sp/800/218/final "NIST Secure Software Development Framework Version 1.1"

[13]: https://www.edpb.europa.eu/sme/be-compliant/international-data-transfers_en "European Data Protection Board International Data Transfers"

[14]: https://www.hhs.gov/hipaa/for-professionals/security/guidance/guidance-risk-analysis/index.html "HHS HIPAA Security Risk Analysis Guidance"
