# Frontend — clean-room build

This UI was rebuilt from scratch. No page, style or component from the
previous interface is reused; the only carried asset is the logo.

## Structure

| Path | Role |
|---|---|
| `recall.html` + `js/app.js` | **App shell** — Scan (camera-first), Community, Profile. Tabs route by hash; scans save on-device. |
| `css/app.css` | Shell layout (mobile tab bar / desktop rail), viewfinder, result and profile styles. |
| `lab.html` | **Design system reference** — colour, type, space, icons, components, states, motion. Nothing here is a screen. |
| `css/tokens.css` | The single source of truth: type scale, 4px space scale, radius roles, green ramp, semantic colours, motion, layout. |
| `css/base.css` | Reset, typography defaults, focus, reduced motion. |
| `css/components.css` | Buttons, fields, search, chips, verdict seal, lists, tabs/rail, sheet, feedback, page sketches, scroll motion. All interactive states defined. |
| `js/motion.js` | Scroll motion: `[data-parallax]` drifts sketches, `[data-reveal]` enters/leaves cards. Skipped under reduced motion. |
| `assets/icons.svg` | One original 24px icon sprite (1.75 stroke). |
| `assets/sketches.svg` | Pencil-style page motifs (camera, label, people, shelf, document, lab, magnifier). Use with `.page-art` at 13%. |
| `assets/logo.png` | Brand mark (the only asset carried over). |
| `status/*.html` | Offline, not-found, server-error pages (server-referenced paths). |
| `index.html` | Redirect to `/recall.html`. |
| `tests/`, `heat/`, `*.mjs` | Non-UI logic modules kept only so `./benchmarks/run.sh` stays green. |

## Rules

- Every value in a component comes from `tokens.css`.
- One font family: the platform sans. No webfont downloads.
- Green is identity; red and amber exist only for recall states.
- Green is **never** used for “safe”. The neutral tick means “not on the
  synced lists we hold”.
- Cards are separated by hairlines and canvas tints, not shadows.
  Shadows belong to sheets and popovers only.
- All interactive elements define rest, hover, active, focus-visible,
  disabled. Reduced motion is honoured globally.

## Next

The shell is live. Next: real Community data (anonymous scan counts),
Profile language/country controls, voice search, and the adaptive
assistant sheet.
