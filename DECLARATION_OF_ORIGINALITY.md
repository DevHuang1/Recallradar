# Declaration of Originality — Artwork and Visual Assets

**Project:** RecallRadar (ASEAN Public Tools)
**Declaration date:** 26 December 2026
**Scope:** original artwork and visual assets used by the RecallRadar web app
and Android app.

## Declaration

We declare that the interface artwork and visual identity listed below were
created specifically for the RecallRadar project by the project team. No
third-party stock photographs, stock illustrations, icon packs, UI templates,
or web fonts are bundled in the RecallRadar web interface. The interface uses
the platform's system sans-serif typeface so English, Malay, Mandarin, and
Tagalog remain legible without downloading a font.

The web interface was rebuilt from scratch as a clean-room implementation
during the RecallRadar frontend rebuild. The RecallRadar logo is the project's
own brand mark, carried forward from an earlier RecallRadar interface by the
same project team.

## Original artwork inventory

| Asset | Location | Description | Status |
|---|---|---|---|
| RecallRadar logo | `frontend/assets/logo.png` | Project brand mark | Original to RecallRadar |
| Icon sprite | `frontend/assets/icons.svg` | 24 px stroke icon sprite, hand-authored SVG | Original to RecallRadar |
| Page sketches | `frontend/assets/sketches.svg` | Pencil-style page motifs drawn for RecallRadar | Original to RecallRadar |
| Hero illustration | `frontend/assets/hero.svg` | Vector page hero artwork | Original to RecallRadar |
| Category illustrations | `frontend/assets/categories.svg` | Vector category artwork | Original to RecallRadar |
| PWA/browser icons | `frontend/icons/*` | Project icons/favicons derived from the project mark | Original to RecallRadar |
| Android launcher icon | `android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png`, `android/app/src/main/res/mipmap-anydpi-v26/` | Adaptive launcher icon derived from the original RecallRadar mascot logo (`frontend/icons/icon-maskable-512.png`) | Original to RecallRadar |
| Theme and UI implementation | `frontend/css/*`, `frontend/*.html`, `frontend/js/*`, `android/app/src/main/java/**`, `android/app/src/main/res/values*/` | Layout, components, illustrations, and app screens | Original clean-room implementation |
| Screenshot | `docs/screenshots/recallradar-home.png` | Capture of the RecallRadar UI | Project screenshot |

## Third-party material (not claimed as original)

- **Android Material icons and AndroidX/Compose libraries** — used under the
  Apache License 2.0; copyright their respective owners.
- **Evaluation label photographs** — `fixtures/ocr/real/` (29 third-party
  product-label photos) and `fixtures/evaluation/real-labels/` (3 Open Food
  Facts photos) are third-party test fixtures used only for OCR evaluation, not
  shipped as app artwork. Their sources and licences (CC BY-SA 3.0/4.0,
  CC BY 3.0/2.5, public domain, and DailyMed public label images) are listed in
  `fixtures/ocr/real/README.md` and `fixtures/evaluation/real-labels/README.md`.
- **Synthetic OCR fixture** — `fixtures/evaluation/provider-output/synthetic-label.png`
  is a generated test image used for evaluation only.
- **Regulatory notice content, agency names, logos, and trademarks** — belong
  to Malaysia NPRA, Philippines FDA, Singapore HSA, and their respective owners.
  RecallRadar restates official notices with source links and does not claim
  ownership of agency material.
- **Platform fonts** — system sans-serif fonts provided by the user's browser or
  operating system; no font files are distributed with RecallRadar.

## Licence

Original RecallRadar artwork listed in the inventory above is released under
the MIT License together with the project software (see [LICENSE](LICENSE)).
Third-party material remains under its own licence and is excluded from this
declaration.

## Verification

The asset files are present in the repository and can be inspected directly:

- Web interface assets: `frontend/assets/`, `frontend/icons/`
- Android assets: `android/app/src/main/res/`
- Third-party fixture attributions: `fixtures/ocr/real/README.md`,
  `fixtures/evaluation/real-labels/README.md`
- Software licence: [LICENSE](LICENSE)
