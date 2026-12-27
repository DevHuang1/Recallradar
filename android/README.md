# RecallRadar Android app

Native Android client for RecallRadar, built with **Kotlin + Jetpack Compose**.
It targets the same public JSON API as the web PWA (default
`https://recallradar.site/`) and ships no server secrets, accounts, or
analytics.

## Current scope (v0.1)

The UI mirrors the web app's clean-room design using the same design tokens
(`frontend/css/tokens.css`), original logo, illustrations, sketches and icon
sprite (converted to `res/drawable-nodpi/web_*.png`), header freshness line,
hero carousel, viewfinder card, web-style verdict card, chips, fields, Profile
screen and assistant bottom sheet.

- **Scan** — search field with voice input bound to product name, hero guidance
  carousel with page sketches, photo viewfinder / label photo picker
  (`POST /api/label-fields` after downscale and EXIF-stripping re-encode; fields
  require review), manual details form (registration, batch, language chips),
  sample check, `POST /api/match`, web-style verdict card, Category tiles and
  Official recalls list (`GET /api/recalls`, filter by category, tap a row to
  check it).
- **Ask** — bottom-sheet assistant opened from the header sparkle button via
  `POST /api/assistant` with the web app's guardrails: recall questions only,
  suggested prompts, text/card blocks, honest source label. Sends the selected
  language, and only if you opt in, up to 8 recent saved checks as context
  (off by default). Chat stays in memory only.
- **Community** — web-style Community tab reading
  `GET /api/community/trending` (For you / All / Most alerted, search,
  category chips, ranked rows, empty state); optional anonymous count sharing
  (off by default) posts matched checks/alerts to `/api/community/scan` and
  `/api/community/alert`.
- **Forwarded warnings, result extras** — camera capture and photo picker with
  quality gate, `POST /api/verify-claim` sheet (text/screenshot), AI
  explanation (`POST /api/explain`), native Evidence Passport dialog
  (`POST /api/passports`), Android share sheet alerts, TextToSpeech Listen,
  per-field voice input, card and recall search sheets.
- **Source health** — native page from Profile: `GET /api/meta` rows showing
  record counts, status, last sync and "Source" links, with manifest line and
  refresh.
- **Profile** — on-device saved checks (`SharedPreferences`, JSON array, max 50
  entries) with verdict marks, delete/clear-all confirmation, native in-app
  About, privacy & terms screen, and Source health link.
- **Header** — Help action sheet via info, assistant sheet via sparkle,
  notifications sheet via bell (with alert dot), Settings sheet via gear
  (country, language, easy read, text size, assistant context, anonymous
  community counts, Check for updates, My scans, About).
- **Languages** — selecting English, Bahasa Melayu, 中文 or Filipino in Settings
  switches the Compose interface text (via the localized `Text` wrapper and
  bundled `assets/app_i18n.json`; English fallback) as well as the server
  response language for check results and assistant answers.
- **In-app updates** — checks `GET /api/android/update` on launch (and from
  Settings → Check for updates), downloads a newer APK from the same API
  origin and opens Android's system installer after verification (see
  [In-app updates](#in-app-updates)).

Not included yet: offline matching/cache, background alerts, community
reports/trending, Evidence Passport export, client-side chat transcript
persistence, Room database, and iOS.

## Requirements

- JDK 17+ (CI uses Temurin 21; Gradle toolchain targets Java 17 bytecode)
- Android SDK with platform `android-36` and build-tools `36.0.0`
- Android Studio (optional) — open the `android/` directory as a project

Set `ANDROID_HOME` (or `ANDROID_SDK_ROOT`) or create a local
`android/local.properties` with `sdk.dir=/path/to/Android/sdk` (not committed).

## Build and test

```bash
cd android

# JVM unit tests (JSON parsing, request encoding, local history, verdict mapping, validation)
./gradlew :app:testDebugUnitTest

# Debug APK
./gradlew :app:assembleDebug
# -> app/build/outputs/apk/debug/app-debug.apk

# Release APK (signed when signing config is provided, otherwise unsigned)
./gradlew :app:assembleRelease
# -> app/build/outputs/apk/release/app-release.apk (or app-release-unsigned.apk)
```

Install on a connected device/emulator:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

### API base URL

The base URL is injected at build time into `BuildConfig.API_BASE_URL` from the
Gradle property `recallradar.apiBaseUrl`:

```bash
# Point at a local server from the Android emulator
./gradlew :app:assembleDebug -Precallradar.apiBaseUrl=http://10.0.2.2:8080/
```

Cleartext HTTP is permitted only for `10.0.2.2`, `localhost`, and `127.0.0.1`
(see `app/src/main/res/xml/network_security_config.xml`). Everything else must
use HTTPS. For a physical device against a local server, use `adb reverse
tcp:8080 tcp:8080` and `http://localhost:8080/`.

## In-app updates

The app polls `GET /api/android/update` for:

```json
{
  "version": "0.4.1",
  "version_code": 10,
  "apk_url": "/downloads/recallradar-latest.apk",
  "size_bytes": 12669719,
  "apk_sha256": "…optional, present after the server served this version…"
}
```

When `version_code` is greater than the installed build's `BuildConfig.VERSION_CODE`,
the Update dialog offers **Update now**:

1. **Permission** — if the user has not allowed installs from RecallRadar,
   the app opens the Android "Install unknown apps" settings page for this
   package only; returning to the app resumes automatically.
2. **Download** — streams the APK over the configured API origin (HTTPS in
   release builds; loopback HTTP only for local development), rejects
   redirects that leave that origin, and writes to app-private
   `cache/updates/`, capped at 150 MB, with progress.
3. **Verify** — before the installer is opened, `AppUpdater` checks:
   - `apk_url` resolves to the same scheme/host/port as the API base and is
     HTTPS outside local loopback;
   - if the server advertised `apk_sha256`, it is a valid 64-hex SHA-256 and
     matches the downloaded bytes;
   - archive package name equals `site.recallradar.app`;
   - archive `versionCode` equals the advertised value and is strictly greater
     than the installed build (no downgrade);
   - archive is not debuggable when the installed build is not debuggable;
   - archive signing certificate set equals the installed app's certificate
     set (SHA-256 of each signer).
4. **Install** — the verified APK is shared read-only through the app's
   non-exported `FileProvider` (`cache/updates/`) with the system package
   installer activity only (explicit package, system-app check), and Android
   shows its own confirmation dialog. Sideloaded apps cannot install silently.

Updates only succeed when the new build is signed with the **same release
keystore** as the installed build. Debug-signed test builds use a fresh CI key
each run, so they cannot update each other; configure the release signing
secrets before relying on in-app updates.

Release checklist:

1. Bump `versionCode` and `versionName` in `app/build.gradle.kts`.
2. Update `ANDROID_APP_VERSION` and `ANDROID_APP_VERSION_CODE` in
   `src/main.rs` to match (`cargo test` asserts they match the Gradle file).
3. Commit, tag `v<versionName>`, and push the tag; CI builds the signed APK and
   publishes `recallradar-latest.apk` to the GitHub Release that
   `/downloads/recallradar-latest.apk` proxies.

## Privacy

- No accounts, no ads, no analytics SDKs, no third-party trackers.
- `android:allowBackup="false"`; permissions requested are `INTERNET` and
  `REQUEST_INSTALL_PACKAGES` (used only to hand a verified update to Android's
  system installer after the user opts in).
- History stays in app-private `SharedPreferences` (`recallradar_history`,
  key `saved_checks_v1`) and is removed on clear-all or uninstall.
- The only outbound data are the fields the user enters, a downscaled label
  photo the user explicitly submits for field extraction, or an assistant
  question plus its language (and recent saved checks only when the opt-in
  context switch is on). Assistant chat is not persisted on the device. The
  server's privacy behavior is documented in the root `README.md`.

## Release APK and GitHub Releases

`.github/workflows/release-android.yml` runs on every pushed `v*` tag (and on
manual dispatch):

1. runs the JVM unit tests;
2. builds a **signed release APK** when all four repository secrets are set;
3. otherwise builds a clearly named **debug-test APK**
   (`recallradar-<tag>-debug-test.apk`);
4. uploads the APK as a workflow artifact;
5. for `v*` tags, creates a GitHub Release with the APK attached.

### Optional release signing

Generate a release keystore once with `keytool` and keep it private — never
commit it. The `android/keystore/` folder and Android keystore files are
git-ignored.

Add these GitHub repository secrets (Settings → Secrets and variables →
Actions):

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Base64 of the release keystore file |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Your key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

For a local signed release build, pass the same values through environment
variables (`RELEASE_STORE_FILE`, `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`,
`RELEASE_KEY_PASSWORD`) or Gradle properties
(`-Precallradar.release.storeFile=...`, `storePassword`, `keyAlias`,
`keyPassword`).

Publish a release:

```bash
git tag v0.1.0
git push origin v0.1.0
```

The release workflow creates the GitHub Release and attaches the APK. Without
signing secrets, the release is labeled as a debug-signed test build.

## Security hardening

- **No secrets in the app.** Provider keys live only on the server; the APK
  calls `https://recallradar.site/api/*`.
- **HTTPS-only release networking.** `src/main/res/xml/network_security_config.xml`
  forbids cleartext. Only the debug source set
  (`src/debug/res/xml/network_security_config.xml`) permits cleartext for
  `10.0.2.2`, `localhost`, and `127.0.0.1` for local development.
- **External links validated.** `isSafeHttpUrl` parses with `java.net.URI`,
  requires an `http`/`https` scheme and host, and rejects userinfo
  (`user@host`), whitespace/control characters, invalid ports, and URLs over
  2048 characters before opening the browser.
- **Input limits.** Form fields are clamped and stripped of control characters
  (200/100/100 chars); assistant messages are capped at 1000 chars and stripped
  of control characters.
- **Photo handling.** Picked photos are read with a 20 MB cap, downscaled to
  ≤1600 px, and re-encoded as a fresh JPEG (q82, ≤1.5 MB with a smaller
  fallback) — re-encoding drops EXIF/GPS metadata before upload. Camera
  captures go through a FileProvider restricted to the app-private
  `cache/captures/` folder, are deleted immediately after processing, and the
  app requests neither `CAMERA` nor `RECORD_AUDIO` permission (it launches the
  system camera/speech-recognition intents).
- **Data minimisation.** Evidence passports are created only when the user
  taps **Create evidence passport**. Anonymous community counts and assistant
  saved-check context are both off by default and explicitly opt-in.
- **Release caveat.** When release keystore secrets are not configured, the
  release workflow publishes a clearly labeled debug-signed test APK that is
  debuggable and not for production distribution. Add the release keystore
  secrets before real users install the app. Published builds use HTTPS-only
  networking; debug builds allow cleartext only for local loopback hosts.
- **Assistant guardrails.** Scope and safety refusals are enforced by the
  server; responses render as plain Compose text only (no HTML/WebView, no
  action execution). Sharing saved checks as context is opt-in and off by
  default; chat is never persisted.
- **No backups.** `allowBackup="false"` plus backup/data-extraction exclusion
  rules for SharedPreferences, files, and databases.
- **Signed, verified updates.** Updates are fetched only from the API origin,
  optionally hash-checked, verified against the installed app's package name,
  versionCode and signing certificate, never downgraded, and handed only to a
  system package installer activity. `REQUEST_INSTALL_PACKAGES` is gated by
  Android's per-app "install unknown apps" setting.
- **Minimal surface.** Only `INTERNET` and `REQUEST_INSTALL_PACKAGES`; no deep
  links, no WebView, no exported components other than the launcher activity,
  and no analytics or query logging. History is app-private SharedPreferences
  and is not encrypted at rest; it relies on the Android app sandbox and
  disabled backups.

## Layout

| Path | Purpose |
|---|---|
| `app/src/main/java/site/recallradar/app/MainActivity.kt` | Entry activity, edge-to-edge Compose host |
| `.../RecallRadarApp.kt` | Web-style header (logo, freshness, actions), Scan / Sources / Profile bottom nav, assistant sheet overlay |
| `.../data/ApiModels.kt` | `@Serializable` API contracts mirroring `src/models.rs` |
| `.../data/RecallRadarApi.kt` | OkHttp client for `/api/match`, `/api/label-fields`, `/api/assistant`, `/api/meta`, `/api/community/*`, `/api/android/update` |
| `.../data/UpdateRules.kt` | Pure update rules: version comparison, same-origin HTTPS URL resolution, SHA-256 helpers |
| `.../data/AppUpdater.kt` | APK cache, SHA-256/signature/version verification, install-permission and system installer intents |
| `.../data/HistoryStore.kt` | SharedPreferences history + pure `HistoryCodec` helpers |
| `.../data/ImagePrep.kt` | Photo downscale (≤1600 px, JPEG q82, ≤1.5 MB), EXIF-stripping re-encode, base64 |
| `.../data/PhotoReader.kt` | Bounded photo read (20 MB cap) from the photo picker URI |
| `.../ui/CheckViewModel.kt` | Form, photo extraction, match, meta, assistant, and history state |
| `.../ui/Validation.kt` | Input length caps and control-character stripping |
| `.../ui/CheckScreen.kt` | Web-style Scan screen: search, hero carousel, viewfinder, manual form, verdict card |
| `.../ui/AssistantScreen.kt` | Assistant bottom sheet: prompts, context switch, chat bubbles, input |
| `.../ui/SourcesScreen.kt` | Registry snapshot and per-source coverage |
| `.../ui/SavedScreen.kt` | Profile screen: saved checks, About/privacy link, Source health link |
| `.../ui/UpdateSheet.kt` | In-app update dialog and update UI states |
| `.../ui/AppStrings.kt`, `.../ui/LocalizedText.kt` | Interface translation lookup, dynamic patterns, and localized `Text` wrapper |
| `assets/app_i18n.json` | Bundled ms/zh/fil interface translations (English source fallback) |
| `res/drawable-nodpi/web_*.png`, `res/mipmap-xxxhdpi/ic_launcher_foreground.png` | Logo, launcher icon, icons, sketches, hero and category art derived from the project's original web assets |
| `.../ui/theme/Theme.kt` | Material 3 theme using the web design tokens + dark mode |
| `app/src/test/...` | JUnit tests for models, serialization, codec, and helpers |
| `app/src/main/res/` | Adaptive launcher icon, themes, network security config |

## Stack

- Kotlin `2.1.21`, Android Gradle Plugin `8.10.1`, Gradle `8.11.1`
- Compose BOM `2025.05.01`, Material 3, Material Icons Extended
- OkHttp `4.12.0`, kotlinx.serialization `1.8.1`, coroutines `1.10.2`
- `minSdk 26`, `compileSdk` / `targetSdk 36`

See [`../docs/ANDROID_SECURITY.md`](../docs/ANDROID_SECURITY.md) for the
security review, manifest/permission checks, and remaining release-signing
actions.

## Verification

- Unit tests: `./gradlew :app:testDebugUnitTest` (44 JVM tests passing; `:app:assembleDebug` builds the debug APK)
- CI: `android` job in `.github/workflows/auditability.yml`
- Keep `ApiModels.kt` in sync with `src/models.rs`, `frontend/js/app-api.mjs`,
  and the fixtures in `scripts/check-api-contract.mjs` when the API changes.
