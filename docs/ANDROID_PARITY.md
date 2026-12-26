# Android ↔ Web Feature Parity Check

Audit of the shipped RecallRadar web PWA (`frontend/recall.html`,
`js/app-*.js`, `about.html`, `sources/index.html`) against the native Android
app (`android/`, Kotlin + Jetpack Compose). Updated 27 December 2026.

## Implemented on Android

### Shell and header
- Web-style header with original mascot logo, `RecallRadar` brand and live
  freshness line (`Official data · N records · Nd ago`, freshness colouring
  from `last_synced_unix`).
- Header actions: info → native About; sparkle → assistant bottom sheet; bell
  → notifications sheet with alert dot; gear → settings sheet.
- Bottom navigation matching the web structure: **Scan / Community / Profile**
  with the original icon sprite.
- Light theme locked to the web tokens (`frontend/css/tokens.css`); original
  page sketches, hero illustrations, category art and launcher icon.
- Source health page reachable from Profile (native page with Back).

### Scan
- Top search field with clear button and voice input (system speech
  recognizer); green filter button toggles the manual fields.
- 3-slide hero carousel with dots, Pause/Play, and original hero artwork.
- “Need help? Follow three steps” guide card (`Step-by-step help`).
- Viewfinder + **Start camera** (`ACTION_IMAGE_CAPTURE` via FileProvider),
  **Choose a photo** (Android photo picker), and **Check a forwarded warning**
  bottom sheet (pasted text and/or screenshot via `POST /api/verify-claim`,
  verdict card, matched record, extracted text, correction copy/share,
  provenance).
- Photo quality gate before OCR: small, dark, glare and blur checks with
  Retake / Use anyway / Type details instead.
- Label photo downscale (≤1600 px, ≤1.5 MB), EXIF/GPS-stripping re-encode and
  `POST /api/label-fields`; extracted fields require user review; manual entry
  always works.
- Manual form with per-field voice input, response language chips
  (English/Melayu/中文/Tagalog), sample check, and `POST /api/match`.
- Web-style verdict card: seal, label/title, summary, matched record details,
  field breakdown, similarity score + manifest, official notice link,
  **Share alert + evidence**, **Alert others** (Android share sheet),
  **Listen / Stop** (Android TextToSpeech), **Check another**.
- AI explanation bullets from `POST /api/explain` with honest AI/fallback
  provenance, and a native Evidence Passport dialog from `POST /api/passports`;
  passports are created only when the user taps **Create evidence passport**
  (privacy-minimising difference from the web auto-create).
- Category tiles (Drugs, Food, Cosmetics, Medical Devices) with original
  artwork; tapping opens the web-style “{Category} recalls” popup (up to 8
  recalls, tap to check, See all recalls, Show all categories).
- Official recalls list from `GET /api/recalls?limit=4` filtered by category,
  with category tag and See all → full recall search sheet (query, category
  chips, up to 20 results, tap to check).
- Shared saved result for tapping a recall row, with auto-scroll to result.

### Community
- Web-style Community tab: lede, live summary line by country/sort, segmented
  sort (For you / All / Most alerted), hint line, local search, category chips,
  ranked rows with count/alerts, empty state with sketch and Scan a product.
- Local “For you” ranking from on-device saved checks (categories, agencies,
  own checks) with reason labels; no data sent.
- Optional “Share anonymous community counts” setting (off by default):
  matched checks and shared alerts post to `/api/community/scan` /
  `/api/community/alert` with no account or device ID.

### Profile
- Saved scans from `SharedPreferences` with verdict marks, agency/category/date
  meta, delete, clear-all confirmation; empty state.
- App card: native About, privacy & terms; native Source health page; local
  storage note and app version.

### Settings sheet
- Country (Singapore / Malaysia / Philippines), Language, Easy read (larger
  text), Text size (Normal / Large / Extra large), Assistant saved-check
  context switch (off by default), Share anonymous community counts (off by
  default), My scans, About, privacy & terms. Settings persist in app-private
  `SharedPreferences`.

### Onboarding, tutorials and help
- First-run **Your privacy choices** sheet (personalisation & anonymous counts,
  assistant saved-check context, privacy link, Save choices / Not now); the
  same sheet reopens from Settings → Privacy choices → Review (with Cancel).
- First-run and replayable **step-by-step tour** card overlay for Scan (4
  steps), Community (3 steps) and Profile (3 steps) with Step n of total,
  dots, Skip and Next/Done; seen state persists.
- **Help** header action opens the web-style “Need help?” action sheet (Take or
  choose a photo, Type the product name, Try a sample check, Show the 3-step
  guide, Replay the tour, Choose language, Make text bigger, Open all
  settings) wired to real actions.
- Automatic one-time **area help** popups and Help buttons for Community,
  Profile, Settings and Assistant, with “Show step-by-step tour” for
  Community/Profile, Back to Settings/assistant, and Got it.

### Assistant, notifications, about
- Assistant bottom sheet matching the web: suggestions, scope note, context
  switch, user/bot bubbles, text/card blocks, guardrail source label and
  `POST /api/assistant`; chat stays in memory only.
- Notifications sheet with saved checks and empty-state copy matching the web.
- Native About screen with the same positive rich text as `frontend/about.html`:
  about, how it works, what you can do, privacy, terms, artwork/originality and
  contact.

## Intentional differences / not ported yet
- **Offline service-worker cache**: the web PWA caches the shell and reads
  offline; the Android app currently requires a connection for server calls
  (saved checks remain on-device).
- **Integer-only web settings**: browser alert permission toggle, auto-read
  toggle, reading speed and high-contrast switch are not exposed on Android
  (system text scaling and dark-mode lock follow the web light design).
- **Demo profile** and **browser-side cabinet / outcome reports / community
  flags / Evidence Passport shared page**: web-only pages/flows are not
  duplicated; Android shows the native passport dialog instead of `/p/:code`
  and creates the passport only on explicit tap.
- **Community product name**: tapping opens the check for that product instead
  of opening the public Evidence Passport page.
- **Share targets**: Android uses the system share sheet instead of explicit
  Email/Telegram/WhatsApp buttons; clipboard copy is used in the warning
  checker.
- **True background notifications / Play Store updates**: not implemented;
  GitHub Releases + stable latest APK link are used for now.
