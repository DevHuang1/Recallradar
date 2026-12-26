## Design Concept
This deck operates as an executive pitch and strategic proposal, seeking institutional buy-in for a civic tech initiative in the ASEAN region. It adopts the visual posture of an elite enterprise technology briefing—authoritative, transparent, and unapologetically rigorous. The design anchors on the precision of Stripe’s technical documentation combined with the gravitas of a McKinsey strategy report, borrowing their high information density and sharp, grid-driven layouts. 

To avoid the cliché of glowing neon nodes and generic "cyber" blue typically associated with AI, the palette is rooted in a striking midnight and brass scheme. The deep, mineral background (#0E1624) projects institutional stability and stage-presence weight, while the crisp off-white text and brass primary accent (#D9AC5E) illuminate key metrics and proofs without feeling garish. This dark-mode execution emphasizes clarity and premium constraint. The type relies on the Engineered serif set; its mechanical precision reinforces the theme of auditable, deterministic systems, pairing a structured serif for commanding headlines with a highly legible sans-serif for dense technical data.

## Visual Language
- **Imagery:** Focus on authentic, grounded civic and field contexts (planners reviewing tablets, local pharmacies, structured server environments). Avoid all abstract "AI brain" networks, glowing data streams, or generic stock handshakes. Images must be realistic, highly structured, and lit with natural or clean studio light. 
- **Containers:** Mixed container approach. Cards and panels use a 0px corner radius with a 1px solid stroke in the divider color, maintaining a rigid, architectural feel. Framed images have no edge treatment. Drop shadows are strictly prohibited.
- **Icons:** Solid, sharp, and geometric; used sparingly to anchor metric cards or pipeline stages, never as standalone decoration.
- **Dataviz:** Tables use crisp 1px brass top/bottom borders with no vertical banding. Charts utilize the brass primary for the focal data series, stepping down into surface and accent tones for secondary data.
- **Motif:** A 3px thick, 32px tall vertical brass rule placed flush left to the page title on every slide, acting as a structural anchor and a subtle nod to a blinking command-line cursor.

## Layout Directives
- **Global:** 60px margins on all sides. Page numbers and source notes sit at the bottom right, aligned to the grid. Left-alignment is strictly enforced for all text to maximize reading speed in high-density contexts.
- **Cover:** Title, one subtitle line, one meta line. No body text, source notes, or page numbers.
- **Table of contents:** Simple grid of section titles and numbers; no plain bullet lists.
- **Section dividers:** Section number, bold title, and one lead line.
- **Closing:** Echo the cover structure and imagery, swapping the title for the final call to action.
- **Slide map:**

| id | pattern | image layout | cutouts | density |
|---|---|---|---|---|
| cover | Centered title over dark civic architecture | cover-full-bleed-center(modern ASEAN institutional building at dusk) | none | low |
| problem | Two contrasting public information examples | side@left(person looking at a mobile phone in a busy market) | none | medium |
| decisions | Two decision pathways side by side | pair(family reading product label) + pair(planner looking at dashboard map) | none | medium |
| architecture | Three stacked system layers | strip-side@left(server rack hardware) | none | high |
| registry | Six-step pipeline flow | steps(data processing pipeline nodes) | none | medium |
| benchmark | Four metric groups | grid-4(document scanning, receipt, code screen, database interface) | none | medium |
| replay | Seven-step evidence replay demo | side@right(tablet interface showing data logs) | none | high |
| openproof | Five open-source artifacts | filmstrip(code repository, terminal output, schema document, benchmark chart, signature certificate) | none | medium |
| pilot | Six field metrics with targets | inset-narrow@left(health worker operating offline device) | none | high |
| ask | Three numbered requests and timeline | side@right(officials in a structured meeting room) | none | medium |

## Design Tokens
| token | hex | usage |
|---|---|---|
| primary | #D9AC5E | Title accents, highlighted data points, key borders |
| body-text | #F0EBE0 | Primary headings, body copy, data values |
| secondary-text | #9BA3AF | Explanatory captions, source notes, disabled states |
| page-background | #0E1624 | Slide background |
| card-surface | #1C2433 | Data cards, panel backgrounds, table headers |
| divider | #2D3748 | Structural lines, subtle card borders |
| accent | #A34949 | Warning metrics, secondary chart highlights |
| accent-text | #C37878 | accent for text under 24 px (added by the slides add-on: accent is 2.67:1 on card-surface) |

| role | family | size (px) | color | applies_to |
|---|---|---|---|---|
| display | IBM Plex Serif | 64–88 | body-text | Cover titles |
| heading | IBM Plex Serif | 36–44 | body-text | Page titles |
| body | IBM Plex Sans | 22–28 | body-text | Paragraphs, bullets, card content |
| data | IBM Plex Sans | 24–48 | primary | Headline metrics, table cells |
| caption | IBM Plex Sans | 14–18 | secondary-text | Source notes, page numbers |
| code | JetBrains Mono | 16–20 | body-text | Terminal commands, SBOM references |

## Guardrails
- **Forbidden:** No rounded corners on any element; no gradients or drop shadows; no pure white (#FFFFFF) backgrounds; no abstract or metaphorical AI imagery.
- **Size floors:** body ≥20px, caption ≥14px, table ≥14px, chart labels ≥16px.

## Color contrast
Checked by the slides add-on against the Colors table (WCAG contrast: text under 24 px — under 19 px at font-weight 700+ — needs 4.5:1; larger text and meaningful graphics need 3:1).
Text under 24 px uses only colors whose row says "any text" or the listed smaller-text variant (the -text rows added to the Colors table); card titles, subheads and labels under 24 px count as smaller text unless their font-weight is 700+. Keep the original accent hex for fills, lines, charts and large numerals. Text on a card, tag or icon tile filled with one of these colors uses the token its row gives "as a fill" — never another accent.

| token | hex | lowest contrast on the deck's backgrounds | text use |
|---|---|---|---|
| primary | #D9AC5E | 7.41:1 on card-surface | any text; as a fill, text on it: page-background (8.63:1) |
| body-text | #F0EBE0 | 13.08:1 on card-surface | any text |
| secondary-text | #9BA3AF | 6.11:1 on card-surface | any text |
| accent | #A34949 | 2.67:1 on card-surface | graphics and fills only; use #C37878 (accent-text) for any text; as a fill, text on it: body-text (4.89:1) |

## Image frames
Resolved by the slides add-on from the Slide map's image layout column — canvas 1280×720 px, x, y = top-left corner. Generate one image per frame with exactly the listed aspect_ratio and place each image in its own frame (cover-fit); never reuse one image for several frames. Text boxes are where the layout expects the page text; when a layout lists no title box, the page title goes at the top of its first text box, in the same column — page titles and source notes never run across an image frame. Overlay rows put text on the image: ask the image prompt to keep that text box calm and the subject elsewhere, then look at the generated image before writing the page and move the text block to where the image is actually quiet. On an overlay cover, keep that block vertically balanced wherever it goes — about equal room above and below it on its side (the full canvas height, or the calm band it moved into) and at least 60 px from the top and bottom edges. A scrim, fade or panel under that text takes its color from the area it covers — on a dark area the palette color closest to that area's hue (or the darkest text color) at about 0.7 opacity with white text, on a light area the page background color at about 0.8 with the darkest text color — never a color the image does not have.
Rows marked (n items) list one line per item count: pick the line for the number of items the page actually has, generate each image with that line's aspect_ratio and place it at that line's coordinates. If the page's count is not listed, use another image layout from the catalog that lists that count — never drop the images or leave a gap.
A text box given as w×h is the column beside the image. Fill it in four steps: (1) estimate the content's height at the Text role sizes; (2) keep each group together — a heading with its lines, a prompt with its questions, a note directly under the group it explains — with about one line of space between groups; (3) if lines fill less than about 60% of the box width or the stack is well short of the box, raise sizes toward the top of each role's range, or set each group in a card as wide as the box; if room is still left, add one item the outline already supports (an example, a definition, a check question) or a small explanatory cutout; (4) center the whole stack vertically in the box. Never spread groups to the top, middle and bottom of the box, and never pin a single note to its bottom.

| id | layout | image frame(s): x, y, w×h → aspect_ratio | text box(es): x, y, w×h or width (lines) |
|---|---|---|---|
| cover | cover-full-bleed-center (overlay) | 0, 0, 1280×720 → 16:9 | 140, 108, 1000 wide — title (at most 2 lines, never one word on a line), one subtitle line, one meta line |
| problem | side@left | 0, 0, 480×720 → 2:3 | 540, 120, 680×544 |
| decisions | pair+pair (not in the catalog) | pick the closest layout in the slides skill's image-layouts.md | - |
| architecture | strip-side@left | 0, 0, 180×720 → 1:4 | 240, 60, 900 wide (title) |
| registry (3 items) | steps | 60, 212, 360×203 → 16:9; 460, 212, 360×203 → 16:9; 860, 212, 360×203 → 16:9 | 60, 60, 700 wide (title); 60, 492, 360 wide (3 lines); 460, 492, 360 wide (3 lines); 860, 492, 360 wide (3 lines) |
| registry (4 items) | steps | 60, 216, 260×195 → 4:3; 360, 216, 260×195 → 4:3; 660, 216, 260×195 → 4:3; 960, 216, 260×195 → 4:3 | 60, 60, 700 wide (title); 60, 488, 260 wide (3 lines); 360, 488, 260 wide (3 lines); 660, 488, 260 wide (3 lines); 960, 488, 260 wide (3 lines) |
| registry (5 items) | steps | 60, 207, 213×213 → 1:1; 297, 207, 213×213 → 1:1; 534, 207, 213×213 → 1:1; 770, 207, 213×213 → 1:1; 1007, 207, 213×213 → 1:1 | 60, 60, 700 wide (title); 60, 497, 213 wide (3 lines); 297, 497, 213 wide (3 lines); 534, 497, 213 wide (3 lines); 770, 497, 213 wide (3 lines); 1007, 497, 213 wide (3 lines) |
| registry (6 items) | steps | 60, 205, 173×217 → 4:5; 257, 205, 173×217 → 4:5; 455, 205, 173×217 → 4:5; 652, 205, 173×217 → 4:5; 849, 205, 173×217 → 4:5; 1047, 205, 173×217 → 4:5 | 60, 60, 700 wide (title); 60, 499, 173 wide (3 lines); 257, 499, 173 wide (3 lines); 455, 499, 173 wide (3 lines); 652, 499, 173 wide (3 lines); 849, 499, 173 wide (3 lines); 1047, 499, 173 wide (3 lines) |
| benchmark (4 items) | grid-4@right | 493, 120, 347×260 → 4:3; 860, 120, 347×260 → 4:3; 493, 400, 347×260 → 4:3; 860, 400, 347×260 → 4:3 | 60, 120, 380×540 |
| benchmark (6 items) | grid-4@right | 480, 147, 233×233 → 1:1; 733, 147, 233×233 → 1:1; 987, 147, 233×233 → 1:1; 480, 400, 233×233 → 1:1; 733, 400, 233×233 → 1:1; 987, 400, 233×233 → 1:1 | 60, 147, 380×486 |
| replay | side@right | 800, 0, 480×720 → 2:3 | 60, 120, 680×544 |
| openproof (4 items) | filmstrip | 60, 190, 260×325 → 4:5; 360, 190, 260×325 → 4:5; 660, 190, 260×325 → 4:5; 960, 190, 260×325 → 4:5 | 60, 60, 700 wide (title); 60, 545, 260 wide (2 lines); 360, 545, 260 wide (2 lines); 660, 545, 260 wide (2 lines); 960, 545, 260 wide (2 lines) |
| openproof (5 items) | filmstrip | 60, 192, 213×319 → 2:3; 297, 192, 213×319 → 2:3; 534, 192, 213×319 → 2:3; 770, 192, 213×319 → 2:3; 1007, 192, 213×319 → 2:3 | 60, 60, 700 wide (title); 60, 542, 213 wide (2 lines); 297, 542, 213 wide (2 lines); 534, 542, 213 wide (2 lines); 770, 542, 213 wide (2 lines); 1007, 542, 213 wide (2 lines) |
| openproof (6 items) | filmstrip | 60, 198, 173×308 → 9:16; 257, 198, 173×308 → 9:16; 455, 198, 173×308 → 9:16; 652, 198, 173×308 → 9:16; 849, 198, 173×308 → 9:16; 1047, 198, 173×308 → 9:16 | 60, 60, 700 wide (title); 60, 536, 173 wide (2 lines); 257, 536, 173 wide (2 lines); 455, 536, 173 wide (2 lines); 652, 536, 173 wide (2 lines); 849, 536, 173 wide (2 lines); 1047, 536, 173 wide (2 lines) |
| openproof (7 items) | filmstrip | 60, 223, 145×258 → 9:16; 229, 223, 145×258 → 9:16; 398, 223, 145×258 → 9:16; 567, 223, 145×258 → 9:16; 737, 223, 145×258 → 9:16; 906, 223, 145×258 → 9:16; 1075, 223, 145×258 → 9:16 | 60, 60, 700 wide (title); 60, 511, 145 wide (2 lines); 229, 511, 145 wide (2 lines); 398, 511, 145 wide (2 lines); 567, 511, 145 wide (2 lines); 737, 511, 145 wide (2 lines); 906, 511, 145 wide (2 lines); 1075, 511, 145 wide (2 lines) |
| pilot | inset-narrow@left | 60, 150, 340×510 → 2:3 | 60, 60, 1160 wide (title); 440, 150, 780×510 |
| ask | side@right | 800, 0, 480×720 → 2:3 | 60, 120, 680×544 |
