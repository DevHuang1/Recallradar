# AI4SDG Threat Model

**Status:** engineering draft for the bounded RecallRadar ASEAN pilot

This document records the current security and safety threat model for the repository. It is an engineering baseline, not a penetration-test report, privacy impact assessment, legal approval, clinical review, or national/global readiness claim.

## Scope and assumptions

The scope is the static web PWA, the Rust/Axum API, the local JSON-backed registry and report stores, the configured source-sync process, and the optional bot/webhook integrations. The native Android client (`android/`) is a thin HTTP client: scan history lives only in app-private SharedPreferences, and the only outbound data are user-entered label fields or a downscaled label photo sent to the configured HTTPS API. It ships no keys, accounts, analytics, or background monitoring; iOS is not built. The current pilot is limited to recall lookup, source inspection, label review, local household data, and optional issue/outcome reports.

The system must not be treated as an emergency dispatch service, official regulatory certification, diagnosis or treatment system, or proof that a product is safe when no match is found. Live source completeness, partner agreements, deployment isolation, backups, and monitoring remain release gates rather than assumptions in this model.

## Assets and security properties

| Asset | Required property | Current exposure or owner |
|---|---|---|
| Official recall records and source metadata | Integrity, provenance, freshness | API registry and source-sync operator |
| Last-known-good registry snapshot | Integrity and recoverability | Server filesystem and deployment operator |
| Admin actions and review state | Authorization, auditability, non-repudiation | Admin API and security/release owner |
| Community record/outcome reports | Minimization, integrity, bounded retention | API JSON stores and privacy owner |
| Integration credentials and admin token | Confidentiality and rotation | Server environment/secrets owner |
| Web cached data | User control, bounded retention, no false freshness | Browser storage and device owner |
| Safety boundary and uncertainty wording | Integrity and availability | Reviewed web content |
| API availability and source freshness | Availability and truthful status | Operations/data owner |

## Trust boundaries and flows

1. **Public client to API.** Web clients send label, match, chat, scan, and report requests. Inputs are untrusted, can be replayed, and may contain sensitive household or product context.
2. **API to local persistence.** The server reads the registry and writes report/admin JSON files. File writes must be atomic; malformed or partial state must not be published as a valid snapshot.
3. **Source-sync process to registry.** External agency content crosses into the server through source-specific parsing. Parser failure, schema drift, empty output, or unexpected source changes must fail closed and retain the last known-good state.
4. **Admin client to protected API.** Administrative reads and writes cross an authorization boundary. The current shared admin token is a bounded pilot control, not a substitute for RBAC, identity, rotation, or audit evidence.
5. **Server to optional AI and bot integrations.** Text or extracted fields may leave the server for configured integrations. Credentials remain server-side; integration availability or model output must not override official source evidence or safety boundaries.
6. **Client to device storage.** Cached registry data, preferences, household records, and queued reports may persist in browser storage on the user's device. The user must be able to understand and remove local data; no closed-app delivery promise is made.

## Threat scenarios and mitigations

| Threat | Consequence | Current bounded controls | Remaining evidence or gap |
|---|---|---|---|
| Stale, incomplete, or manipulated source data | False reassurance or missed recall | Provenance/freshness states, conservative matching, live readiness checks, last-known-good intent | Source owner agreements, parser monitoring, integrity verification, and field evidence |
| Prompt injection or untrusted text in AI requests | Unsafe or misleading generated guidance | Server-side boundary wording and source-linked result semantics; AI is not the source of recall truth | Adversarial prompt suite, model/provider review, output filtering and human review |
| Oversized or concurrent public requests | Resource exhaustion or degraded availability | Endpoint body-size limits and bounded concurrency on expensive routes; no claim of complete rate limiting | Distributed rate limits, quotas, authentication-sensitive controls, load tests, alerting |
| Admin-token theft or reuse | Unauthorized review, deletion, or configuration changes | Live mode rejects the development token; protected admin routes; server-only token | RBAC, identity provider, rotation runbook, audit log, secret scanning, incident response |
| Malicious or duplicate community reports | Storage abuse, moderation burden, polluted signals | Structured fields, bounded bodies, atomic writes, report concurrency limits | Idempotency, retention/deletion policy, moderation ownership, abuse monitoring |
| Sensitive data in logs, integrations, or reports | Privacy or safety harm | Minimized public health/bot responses, no privileged client secrets, explicit pilot scope | Data inventory, redaction tests, provider contracts, retention and deletion evidence |
| Client cache or queue replay | Duplicate submission or stale interpretation | Offline uncertainty wording and client queue behavior | Full cold-start/reconnect/quota/migration tests and server-side deduplication evidence |
| Browser compromise | Local data exposure or unsafe API calls | HTTPS production requirement, security headers, permission-denial fallback | Threat-led browser review, dependency review |
| Webhook spoofing or replay | False partner events or operational disruption | Integrations remain optional and server-configured | Signature verification, replay protection, endpoint-specific authentication and tests |
| Cross-tenant or cross-country data leakage during expansion | Incorrect source or policy shown to users | Current deployment is a bounded single pilot scope | Tenant isolation, residency controls, authorization matrix, partner/legal review |

## Security invariants for implementation

- A missing match never becomes a statement that a product is safe.
- External text, model output, webhook payloads, and client claims are untrusted input.
- Official source evidence and freshness metadata remain distinguishable from generated explanation.
- Live readiness is a deployment preflight signal only; it is not a safety, completeness, or impact gate.
- Secrets, privileged configuration, and provider capability details remain server-side.
- User-submitted data is minimized, bounded, reviewable, and retained only under an approved policy.
- Failed parsing, unhealthy synchronization, invalid authorization, and malformed state fail closed.
- Any new country, partner, language, role, or sensitive workflow requires a new threat-model review and measurable evidence.

## Minimum evidence before pilot expansion

1. A named security/privacy owner reviews this model against the deployed topology and data inventory.
2. Tests cover authorization failures, request-size and concurrency behavior, report replay/deduplication, redaction, malformed source input, and secret absence from web bundles.
3. A dependency review and documented admin-token rotation procedure are complete.
4. AI and webhook integrations have provider-specific data-flow, authentication, replay, and failure-mode tests before being enabled.
5. Findings have an owner, severity, mitigation, and due date; unresolved high-severity findings block expansion.

Until those gates are evidenced, this document supports engineering prioritization only and does not authorize production expansion.
