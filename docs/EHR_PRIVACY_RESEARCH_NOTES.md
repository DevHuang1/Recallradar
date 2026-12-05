# Evidence Passport EHR and Privacy Research Notes

## HIPAA official sources

- HHS HIPAA Security Rule: https://www.hhs.gov/hipaa/for-professionals/security/laws-regulations/index.html
  - Security Rule protects electronic protected health information through administrative, physical, and technical safeguards.
- HHS minimum necessary guidance: https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/minimum-necessary-requirement/index.html
  - Covered entities generally must take reasonable steps to limit use, disclosure, and requests for PHI to the minimum necessary for the intended purpose.
- HHS risk analysis guidance: https://www.hhs.gov/hipaa/for-professionals/security/guidance/guidance-risk-analysis/index.html
  - Security Rule requires covered entities and business associates to evaluate risks and vulnerabilities and implement reasonable and appropriate safeguards.
- HHS cloud guidance: https://www.hhs.gov/hipaa/for-professionals/special-topics/health-information-technology/cloud-computing/index.html
  - Cloud processing/storage of ePHI can be permitted, but the entity must address Security Rule safeguards and business associate obligations.
- HHS breach notification: https://www.hhs.gov/hipaa/for-professionals/breach-notification/index.html
  - Covered entities and business associates have breach notification obligations after a breach of unsecured PHI.

## GDPR official sources

- EUR-Lex GDPR consolidated text: https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng
  - Use for Articles 5, 6, 9, 13–14, 25, 28, 30, 32–35, 44–49 and related obligations.
- EDPB international transfers: https://www.edpb.europa.eu/sme/be-compliant/international-data-transfers_en
  - GDPR restricts transfers of personal data outside the EEA and requires an applicable transfer mechanism and safeguards.
- EDPB endorsed guidelines: https://www.edpb.europa.eu/endorsed-wp29-guidelines_en
  - Includes endorsed guidance related to DPIA, controller/processor roles, and international transfers.

## FHIR and SMART official sources

- FHIR R4 index: https://hl7.org/fhir/R4/
  - R4 resources include DocumentReference, Provenance, Consent, AuditEvent, Communication, Patient, PractitionerRole, Organization and CapabilityStatement.
- FHIR DocumentReference R5 reference, concept also available in R4: https://hl7.org/fhir/documentreference.html
  - DocumentReference indexes a document, clinical note, image, video, audio, or other binary object and carries metadata about the document.
- FHIR R4 Provenance: https://hl7.org/fhir/R4/provenance-definitions.html
  - Used to record who/what/when was involved in creating or changing a resource.
- SMART App Launch v2.2: https://hl7.org/fhir/smart-app-launch/app-launch.html
  - Connects third-party apps to EHR data using OAuth2/OpenID Connect patterns and launch context.
- SMART scopes and launch context: https://hl7.org/fhir/smart-app-launch/STU2/scopes-and-launch-context.html
  - Scopes communicate delegated access rights and are limited by underlying system policies.
- FHIR Security and Privacy module: https://hl7.org/fhir/R5/secpriv-module.html
  - Covers access control, audit logging, privacy consent, provenance and security labels.

## Clinical AI and software safety sources

- WHO AI health ethics: https://www.who.int/publications/i/item/9789240029200
  - Ethics and human rights must be central to design, deployment and use; accountability includes healthcare workers and affected communities.
- FDA clinical decision support guidance: https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software
  - Distinguishes certain non-device CDS functions from device software under U.S. policy; not ASEAN law.
- IMDRF SaMD clinical evaluation: https://www.imdrf.org/sites/default/files/docs/imdrf/final/technical/imdrf-tech-170921-samd-n41-clinical-evaluation_1.pdf
  - Clinical evaluation separates valid clinical association, analytical/technical validation, and clinical validation for software with a medical purpose.
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
  - Accessibility uses perceivable, operable, understandable and robust principles, testable success criteria, and A/AA/AAA levels.
- NIST SSDF: https://csrc.nist.gov/pubs/sp/800/218/final
  - Recommends integrating secure development practices into the lifecycle to reduce vulnerabilities and impacts.
