# App Store and Google Play privacy disclosure checklist

**Status:** Draft disclosure inventory for review by the privacy/release owner. This is not legal advice, store approval, or a substitute for reviewing the final signed native archives and backend retention policy.

## Product and intended data flow

RecallRadar ASEAN is a recall-lookup client. It can download official recall metadata, cache the recall list locally, send entered product fields to the configured API for matching, optionally send label or forwarded-message images to server endpoints for extraction/verification, send optional issue reports to the review endpoint, use device text-to-speech locally, and open the native share sheet for user-initiated sharing. It has no login flow, advertising SDK, analytics SDK, contact import, location access, health-record integration, or background monitoring promise in the current repository.

The configured server and its retention/deletion controls remain part of the disclosure decision. A store submission must not describe server-side data as “device only.”

## Data inventory to reconcile with the final backend

| Data or capability | Device behavior | Sent off device? | Purpose | Current disclosure direction | Retention/choice owner |
|---|---|---:|---|---|---|
| Product name, registration number, batch/lot number | User enters or OCR suggests fields | Yes for online match; no for offline-only match | Recall matching | Disclose as user-provided product/search content or app functionality data, not identity data | Backend owner must confirm request/log retention |
| Label or forwarded-message image | User grants camera/photo access and selects a photo | Yes to `/api/label-fields` or `/api/verify-claim` when the user submits it | OCR/claim verification | Disclose as photos/videos or user content collected for app functionality; do not claim device-only processing | Backend owner must confirm image retention/deletion |
| Forwarded message text | User pastes text | Yes to claim verification | Claim verification | Disclose as user content collected for app functionality | Backend owner must confirm prompt/log retention |
| Optional issue report text and selected record/category | User submits an issue report | Yes to `/api/record-reports` | Source/record review | Disclose as user content or app activity submitted for app functionality | Review-console owner must confirm retention and deletion route |
| Recall records and source metadata | Downloaded and cached in AsyncStorage | Yes when synced; stored locally | Offline lookup and source display | Disclose as app functionality data stored on device; it is not user identity data | Device deletion is available through the app; OS backups are not controlled |
| Cabinet products, alerts, settings, language, profile, counters | Stored in AsyncStorage | No direct upload except product details used by an explicit online check/automatic check | Local Cabinet, preferences, and alerts | Disclose local storage and the user-controlled deletion action | User can delete scoped local data; backup behavior remains platform-controlled |
| Speech output | Text is passed to `expo-speech` | No app-server upload by this code path | Read aloud | Usually no collected data; verify OS speech-service behavior for the target OS and disclosure wording | Platform behavior |
| Native share-sheet content | User initiates sharing recall text or unsigned local Evidence Passport JSON | Potentially sent to the app the user chooses | User-directed sharing | Disclose that user-initiated sharing transfers content to the selected app; no automatic sharing | User-selected recipient app |
| Device identifiers, contacts, precise location, health records | Not requested or accessed by current code | No | Not used | Declare not collected only after final dependency/archive review | Release owner |

## Apple App Store privacy nutrition-label review

Before submission, the release owner must answer in App Store Connect using the final archive and backend behavior:

- **Data Used to Track You:** expected **No** for the current code because there is no advertising, analytics, tracking SDK, or cross-app tracking flow. Recheck transitive SDKs and any server-side identifiers before selecting No.
- **Data Linked to You:** expected **No direct account-linked identity** because there is no account/login flow. Product fields, images, reports, and app activity may still be submitted to the configured server and must be classified according to Apple’s exact category definitions and whether the backend can link them to a person or device.
- **Data Not Linked to You:** likely candidates are user-provided product/search content, photos/videos, and issue-report content used for app functionality if backend handling is not linked to identity. This must be confirmed from server logs, retention, and identifiers.
- **Purposes:** app functionality, not advertising or analytics, for the current implementation.
- **Health or sensitive data:** do not select Health & Fitness or medical-record collection based on the app’s recall/safety topic. Do not make a health-data claim unless the final backend actually processes such data; the UI explicitly instructs users not to submit personal health information.
- **Privacy policy URL:** provide a public, versioned policy describing server processing, image/text retention, report handling, local storage, deletion limits, support contact, subprocessors, international transfers, and children’s/privacy handling as applicable.
- **Permission strings:** review the camera and photo-library strings in `mobile/app.json` and the generated Info.plist; explain that access is optional and manual entry remains available.
- **iOS privacy manifest:** inspect the generated archive and dependency API-reason list. `app.json` purpose strings alone do not complete this gate.

## Google Play Data Safety review

Complete the Play Console form from the final release artifact and backend inventory:

- **Data collected:** likely candidates are app activity/user-provided product or report content and photos/videos submitted for matching, OCR, or claim verification. Determine whether Play’s “App activity,” “Photos and videos,” and “Other user-generated content” categories apply to each endpoint.
- **Data shared:** document every backend processor, OCR/AI provider, review console, hosting provider, and any recipient reached through user-initiated Android sharing. Do not call a server processor “not shared” without confirming the Play definition and contracts.
- **Collection optional/required:** camera/photo uploads, reports, helper messages, and automatic Cabinet checks are optional features; core manual lookup should remain usable without camera/photo access. Product fields are required for matching requests the user initiates.
- **Purpose:** app functionality only for current code; no advertising, marketing, or analytics purpose is present in the repository.
- **Encryption in transit:** production/preview builds must use an HTTPS configured API URL. Preserve evidence from the resolved EAS environment and a network inspection; do not mark this based only on source code.
- **Deletion:** document the in-app local-data deletion scope and separately document the server request/report/image deletion process. Local deletion does not erase submitted reports, backend logs, OS backups, or content already shared to another app.
- **Account deletion:** there is no account creation flow in the current app. Reassess if login or managed EHR integration is added.
- **Children:** choose the target-audience setting only after policy review; the presence of a “child” household profile does not by itself make the app a children’s-directed app.

## Evidence package required before submission

- [ ] Final dependency list and Expo public config archived.
- [ ] Generated iOS Info.plist, privacy manifest, and Android merged manifest reviewed.
- [ ] Backend data-flow, retention, deletion, processor, and log-redaction inventory signed by the privacy/security owner.
- [ ] EAS preview and production environment values verified without publishing secrets.
- [ ] App Store Connect privacy answers and public privacy policy reviewed.
- [ ] Google Play Data Safety answers and public privacy policy reviewed.
- [ ] Camera/photo denial, local deletion, share-sheet, offline, and report-submission behaviors tested on representative devices.
- [ ] Any change to analytics, login, EHR/FHIR, ads, background tasks, or AI providers triggers a fresh disclosure review.

**Current status:** this document is a disclosure-ready inventory and checklist. It does not claim that the App Store or Google Play forms are complete because backend retention, final native archives, signed builds, store-console access, and device evidence are not present in this repository environment.
