# RecallRadar ASEAN mobile release checklist

This checklist is for the Expo iOS and Android clients. It distinguishes repository-verifiable release controls from evidence that requires EAS credentials, signed artifacts, representative devices, store consoles, or named reviewers. Passing the static checks below does not establish store approval, clinical safety, national coverage, or global readiness.

## Repository-verifiable gates

Run from the repository root:

```bash
npm install --prefix mobile --ignore-scripts
(cd mobile && npm run typecheck)
(cd mobile && npm run release:config)
(cd mobile && npm run release:validate)
cargo test
python3 -m unittest discover -s scrapers -p 'test_*.py'
```

`release:validate` checks the app version and identifiers, iOS purpose strings, Android camera permission, explicit development/preview/production EAS profiles, store distribution for production, the Expo-compatible React Native patch version, absence of obvious secrets in app/EAS configuration, and the production HTTPS URL guard in `App.tsx`.

The production build must receive `EXPO_PUBLIC_API_BASE_URL` through the approved EAS environment or build invocation. The app intentionally fails closed when production has no configured HTTPS API URL; do not add a localhost fallback to a preview or store profile.

## Required before store submission

- [ ] EAS project ownership, bundle/package identifiers, Apple team, Android application identity, signing credentials, and account access are confirmed by the release owner.
- [ ] Preview and production EAS builds complete from clean installs; their resolved public config and environment values are archived without secrets.
- [ ] iOS and Android smoke tests cover cold start, live lookup, stale/offline cache, failed refresh, manual entry after camera/photo denial, source opening, share sheet behavior, local deletion, large text, and screen-reader navigation.
- [ ] Camera and photo-library prompts are reviewed on representative iOS and Android versions; denial remains a working manual-entry path.
- [ ] iOS privacy-manifest requirements are reviewed against the exact final native dependency graph and generated archive. Do not mark this gate complete from `app.json` alone.
- [ ] Google Play Data Safety and Apple privacy disclosures match actual network, camera/photo, local-storage, speech, and share-sheet flows.
- [ ] Accessibility reviewer records VoiceOver/TalkBack, large-text, contrast, touch-target, reduced-motion, and localization results.
- [ ] Safety, privacy/security, source-operations, localization, and support owners approve the release scope and escalation copy.
- [ ] Rollback plan, version/build-number plan, support contact, incident route, and release artifact retention are documented.
- [ ] Any pilot or public launch has an approved source-coverage statement and does not describe a missing recall match as proof of safety.

## Current blockers

The repository does not contain Apple/Google credentials, signed artifacts, device-run evidence, store-console disclosures, named release/support owners, or a generated iOS privacy-manifest review. These are intentionally not fabricated or bypassed by this checklist. The requested command `npx eas-cli build --platform all --profile preview --non-interactive --no-wait` was attempted on 2026-12-05 but stopped before creating a build because EAS requires an Expo account or `EXPO_TOKEN`. This sandbox also has neither `xcrun` nor `adb`, so it cannot install or exercise a signed artifact on physical iOS or Android hardware. The app is statically release-hardened, but it is **not yet store-ready** until the required external evidence is attached.
