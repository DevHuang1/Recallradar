# Android Security Review

Scope: native RecallRadar Android app (`android/`, package
`site.recallradar.app`) and its GitHub release workflow. Reviewed 27 December
2026 after the web feature-parity pass; updated for the in-app updater.

## Controls in place

| Area | Control |
|---|---|
| Network | Release builds use `network_security_config.xml` with cleartext HTTP forbidden and `usesCleartextTraffic="false"`. Debug-only resource permits cleartext solely for `10.0.2.2`, `localhost`, `127.0.0.1`. Server URL is HTTPS (`https://recallradar.site/`) by default. |
| Secrets | No API keys, tokens, or provider secrets in the app or repository. AI/OCR calls go through the RecallRadar server. Release keystore is optional and read only from env/Gradle properties, never committed. |
| Permissions | Manifest requests `INTERNET` and `REQUEST_INSTALL_PACKAGES` (plus AndroidX's internal `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`). Install permission is used only when the user taps **Update now**, is gated by Android's per-app "Install unknown apps" setting, and opens settings scoped to this package. No `CAMERA`, `RECORD_AUDIO`, storage, contacts, or location. |
| Components | Only `MainActivity` is exported (launcher). `FileProvider` is `exported="false"` with `grantUriPermissions="true"`; `file_paths.xml` exposes only `cache/captures/` (label photos) and `cache/updates/` (verified update APK). `androidx.startup` provider is not exported. Release APK has no `androidx.compose.ui.tooling.PreviewActivity` and is not debuggable. The AndroidX profile-installer receiver is exported but protected by the signature-level `android.permission.DUMP` permission. |
| In-app updates | Update metadata comes from `GET /api/android/update`. `resolveSameOriginUrl()` requires the APK URL to keep the configured API scheme, host and port (HTTPS in release; HTTP only for local loopback), repeats that check before download and rejects cross-origin redirects. Downloads stream to app-private `cache/updates/` with a 150 MB cap and progress. Before the installer is opened, `AppUpdater.verifyDownloadedApk()` requires: valid matching SHA-256 when advertised (the server only emits it for the current `versionCode` after serving that APK), package name `site.recallradar.app`, archive `versionCode` equal to the advertised value and strictly greater than the installed build (no downgrade), non-debuggable archive when the installed app is non-debuggable, and an identical set of SHA-256 signer digests to the installed app. The URI is shared read-only via `FileProvider` with the resolved system package-installer activity only (explicit package, `FLAG_SYSTEM` check); the installer re-verifies signatures and shows its own confirmation. No update is installed silently. |
| Camera & photos | System camera intent (`ACTION_IMAGE_CAPTURE` via `FileProvider`); captures live in app-private `cache/captures/`, are deleted immediately after reading, and previous captures are cleared before each new shot. Picked photos are read with a 20 MB cap. Before upload, images are downscaled to ≤1600 px and re-encoded as a fresh JPEG (≤1.5 MB, quality fallback) which drops EXIF/GPS metadata. The app never auto-submits OCR fields. |
| Voice input | Launches the system speech-recognition intent only on a mic tap; app does not request `RECORD_AUDIO` or store audio. The native About page discloses that the system speech service may process audio. |
| External links | Every external URL goes through `isSafeHttpUrl()`: Java `URI` parse, `http`/`https` only, non-empty host, rejects userinfo/credentials, whitespace/control characters, invalid ports, and URLs longer than 2048 chars. Applied to official notices, source links, passport source URLs, and About/site links. |
| Untrusted content | All API, assistant, warning-check, community, and recall text is rendered as plain Compose `Text`; no WebView, no HTML injection, no JavaScript execution. Uploaded assistant context and warning text are length-capped and stripped of control characters. |
| Data minimisation | History, settings, and the assistant thread stay on-device (`SharedPreferences` app-private; chat in memory). `allowBackup="false"` plus backup/data-extraction rules exclude SharedPreferences/files/databases. Anonymous community counts and assistant saved-check context are **off by default** and explicit opt-in. Evidence passports are created only when the user taps **Create evidence passport** (not automatically). Warnings/assistant chat reset when their sheets close. |
| Server trust | App relies on server-side rate limits, deterministic matching, assistant scope guardrails, image-input magic-byte validation, and manifest verification. No model output is stored as recall evidence by the client. |
| Release workflow | Keystore secrets are passed only to the signing step via env and decoded to `$RUNNER_TEMP`; not printed. If signing secrets are absent the workflow builds a clearly labeled `debug-test` APK instead of claiming a production release. |

## Verification evidence

- `./gradlew :app:testDebugUnitTest` — 53 JVM tests passing (parsing, request
  serialization, URL validation, input clamping, history codec, verdict mapping,
  freshness, community ranking, share text, update version/URL/SHA-256 rules,
  interface translation lookup and dynamic patterns).
- `./gradlew :app:assembleRelease` — succeeds; unsigned release manifest:
  - permissions: `INTERNET`, `REQUEST_INSTALL_PACKAGES` (+ internal AndroidX
    permission);
  - `debuggable=true` absent;
  - `FileProvider` exported=false, paths limited to `cache/captures/` and
    `cache/updates/`;
  - no tooling `PreviewActivity`.
- `./gradlew :app:assembleDebug` — debug manifest contains tooling
  `PreviewActivity` exported=true (debug only; not in release).
- Manifest dump via `aapt2 dump permissions/xmltree`.

## Remaining risks / action items

1. **Published QR APKs are debug-signed test builds** while release keystore
   secrets are unset. They are debuggable and CI regenerates the debug signing
   key per run, so updates over an older install fail signature verification.
   Generate a release keystore, add `ANDROID_KEYSTORE_BASE64`,
   `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` in
   GitHub Actions secrets, and publish a signed release before real users
   install the app. In-app updates depend on this stable key: the updater
   rejects any APK whose signing certificates differ from the installed app,
   and the system installer enforces the same rule.
2. **No certificate pinning.** Standard Android/OkHttp TLS validation is used;
   pinning would need an operational rotation plan. Update integrity does not
   rest on TLS alone: the updater enforces same-origin URLs, optional SHA-256,
   package name, monotonic versionCode, non-debug builds and signing-certificate
   equality before invoking the system installer, which verifies signatures
   again.
3. **Local data is not encrypted at rest** (SharedPreferences). It is
   app-private, backup-excluded, and contains only product check history and
   preferences. Add Keystore-backed encryption if device-at-rest threats enter
   scope.
4. **System speech recognizer / camera apps** are external Android components;
   their privacy handling is controlled by the user's chosen provider.
5. **In-app updater requires the stable release keystore (item 1).** The
   updater (added in v0.4.0) verifies SHA-256 when advertised, package name,
   monotonic versionCode, non-debug build and signing-certificate equality, and
   only targets the system package installer, but it cannot make a debug-signed
   install update across CI runs. Existing v0.3.3 installs have no updater yet,
   so v0.4.0 is a one-time manual install; later signed releases update in-app.
   Android still shows a system confirmation dialog; silent install would
   require Play Store or device-owner/MDM management.
6. **No Play Store distribution / Play Integrity / anti-tamper.** Suitable for
   direct sideloading and pilot testing; review before public store release.
7. **Server-side hardening** (admin tokens, rate limits, provider keys,
   retrieval limits) remains covered by the backend docs and threat model; the
   Android app holds no privileged credentials.
