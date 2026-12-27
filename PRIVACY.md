# RecallRadar Privacy Policy

**Effective date:** 27 December 2026
**Applies to:** the RecallRadar website and progressive web app
(<https://recallradar.site>), the RecallRadar Android app, and the public
RecallRadar API.

RecallRadar is a public-information tool. It has no accounts, no advertising,
no third-party analytics, and no tracking SDKs. This policy explains what
information is processed, where it goes, and the choices you have. A translated
summary is available on the website at <https://recallradar.site/about.html>.

## 1. What stays on your device

- **Web/PWA:** scans, saved checks, alerts, preferences, share history,
  assistant memory, and privacy choices are stored in your browser's
  `localStorage`. You can remove them with **Clear all my data** in the app or
  by clearing site data in your browser.
- **Android app:** saved checks and app preferences are stored in app-private
  storage on your device. The app disables Android backup and device-to-device
  transfer for its data. Removing a saved check, clearing history, clearing the
  app's storage, or uninstalling the app removes that data.
- **No device identifiers:** RecallRadar does not read advertising IDs,
  contacts, location, photos (other than a photo you explicitly pick), or
  installed-app lists.

## 2. What is sent to the RecallRadar server

When you use server-backed features, your request is sent over HTTPS to
RecallRadar:

- **Checks and matches:** the product name, registration number, batch number,
  and language you enter.
- **Label photos:** a photo you choose is downscaled and sent for field
  extraction. On Android, the app reads at most 20 MB, downsizes the image, and
  re-encodes it as a fresh JPEG without EXIF/GPS metadata before upload. Do not
  submit identity documents or sensitive personal information.
- **Assistant questions:** your question, selected language, and — only if you
  turn on the context switch in the Android app — up to 8 recent saved checks.
  The context switch is off by default. Assistant chat is kept in memory only
  on Android and is not saved as a transcript.
- **Optional community counters:** only if you opt in, an anonymous counter
  records the product, category, country, and action. It is not linked to an
  account or device ID.
- **App page rating:** if you tap a star on the Android app download page,
  only the 1–5 star value is sent and stored as aggregate rating counts. No
  account, device ID, or review text is collected. Your last tap is also kept
  in your browser's `localStorage`.
- **Reports, flags, corrections, and evidence passports:** content you
  deliberately submit (for example a record report, correction proposal, or
  evidence passport) is stored on the server. Evidence passports are public
  when someone has their link or code; do not include personal information in
  them.

## 3. AI providers and speech services

- RecallRadar routes some requests to an external AI provider only when the
  operator has configured one. A label photo, pasted label text, forwarded
  message, or assistant question is sent to that provider for that request
  only. AI output is a proposal with guardrails; it is never stored as official
  recall evidence and never overrides the deterministic registry match.
- **Microphone (web):** the microphone opens only when you tap it. Speech
  recognition uses your browser or operating-system speech service and may send
  audio to that vendor. RecallRadar does not receive or store your audio; only
  the text in the input box is sent when you search, check, or ask.
- **Read aloud:** uses your device's speech engine. RecallRadar does not
  receive a separate recording.
- **Android app:** the current version does not include a microphone or
  camera-capture feature; it uses the Android photo picker for label photos.

## 4. Server storage and retention

The server stores:

- the active recall snapshots and immutable manifests, which are public data;
- runtime state needed by features you use: anonymous community counts,
  anonymous app-page rating totals, community flags, record and outcome
  reports, corrections, hash-backed evidence passports, audit events, and the
  append-only hash-chained audit journal;
- standard server logs for security and operations, such as request paths,
  timing, and error information. Raw audio is not stored.

Data is retained while needed to operate the service and meet safety and audit
obligations. Because the service has no accounts, we generally cannot link
server-side records back to you; submissions you send may be kept as part of
the audit history unless removed by the operator. Do not submit identity
documents or other sensitive personal information.

## 5. Sharing

We do not sell personal information and do not share it for advertising.
Information is shared only with:

- **service providers** that host the server and, if configured by the
  operator, process AI requests for that request;
- **regulators or authorities** when required by law or to address a safety or
  security issue;
- **the public**, for data you intend to publish (such as a public evidence
  passport code or aggregate anonymous counts).

## 6. Security

RecallRadar uses HTTPS in production, verifies snapshot hashes and manifests,
and stores scan history on-device without accounts or server-side user
profiles. The Android app blocks cleartext HTTP in release builds, validates
external links, and ships no API keys or server secrets. No method of
transmission or storage is completely secure; use the service with that in
mind.

## 7. Your choices and rights

- Clear local data at any time in the web app settings or in the Android app's
  Saved tab.
- Turn optional anonymous community counts on or off.
- Choose not to submit photos, messages, reports, or assistant questions.
- Depending on where you live, you may have rights to access, correct, or
  delete personal information. Because there are no accounts, we may be unable
  to identify records that belong to you. Contact us using the point below and
  we will help where we can.

## 8. Children

RecallRadar is a general-audience public information tool and is not directed
at children. We do not knowingly collect personal information from children.

## 9. International processing

The service may be hosted on servers and use providers located in countries
other than yours. Where required, the operator uses appropriate safeguards for
such processing.

## 10. Changes

We may update this policy as the service changes. The effective date at the
top shows the latest revision; material changes will be noted in the repository
or on the site.

## 11. Contact

For privacy questions or data requests, open an issue or contact the project
maintainer through <https://github.com/DevHuang1/Recallradar>, or use the
contact point shared with your test invitation.

See also: [Terms of Service](TERMS.md) · [Declaration of Originality](DECLARATION_OF_ORIGINALITY.md) · [About, privacy & terms on the website](frontend/about.html)
