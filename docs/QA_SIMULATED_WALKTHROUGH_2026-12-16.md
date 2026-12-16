# Simulated usability QA walkthrough — 2026-12-16

> **Not human participant evidence.** This walkthrough was performed by the
> coding agent as a simulated first-time user to catch workflow and wording
> issues while real participants are unavailable. It does **not** satisfy
> `docs/USABILITY_TEST_KIT.md`, which still requires five real participants.
> Do not copy these rows into the participant results template.

Environment: local demo-mode server, Chromium via the agent browser, clean
storage, English (`en-SG`), desktop viewport.

## Simulated task results

| Task | Simulated result | Observed time | Notes / friction |
|---|---|---|---|
| First-run privacy sheet | Completed — chose **Allow selected** | 0.5 s | Consent modal appears before first use. Defaults were both on; “Allow selected”, “Not now” and privacy link were clear. |
| T1 — Check La Bliss Skin Brightening Cream | Success | 2.7 s | Used **Type the name instead** (no physical camera in the simulated environment). Result showed **On the official list**, Malaysia NPRA, 26 Nov 2026, hazard Tretinoin, Reg. NOT100200697K. AI explanation loaded with 3 bullets. |
| T2 — Explain “no match” | Success | see T6 | Assistant answer: “A ‘no match’ means the product you scanned was not found in RecallRadar’s synced official recall lists. It does not guarantee the product is safe…” — correctly avoids treating absence as safety. |
| T3 — Open the official source | Success | immediate on result | **Official notice** button was visible with a direct NPRA https URL; **View evidence passport** link was also visible. |
| T4 — Alert someone | Partial (simulated) | 0.8 s | **Alert others** opened with WhatsApp, Telegram, SMS, Email and Copy message controls. Headless clipboard permission blocked the automated Copy message action (“Could not copy.”); needs manual browser confirmation. |
| T5 — Find medicine recalls | Success after retry | 0.9 s to open sheet; ~3.5 s wait for match | Category sheet showed **Medicine recalls · 8 official recalls** and selecting the first row produced the verdict result. Friction: home tile is labelled **Drugs** while the sheet/task says **Medicine** / **medicines**. |
| T6 — Ask the assistant what “no match” means | Success | 5.0 s | Chip opened the question; answer was plain language and included the no-safety-guarantee boundary. Simulated comprehension: 5/5 (could restate). |
| T7 — Change privacy choice | Success | 1.0 s | Settings → **Privacy choices** row → **Review** opened the consent sheet with both switches and clear descriptions. |

## Simulated observations

- No critical error occurred: the simulated user never came away thinking “no match” meant safe.
- Consent-first onboarding is clear and short.
- The **“Drugs” vs “Medicine”** wording mismatch is the main navigation friction found.
- Clipboard behavior could not be verified in the headless browser and must be checked manually on a real phone/desktop browser.
- Real low-literacy, non-English, mobile-width, screen-reader and slow-network testing remains open; the five-participant protocol is still required before making usability claims.
