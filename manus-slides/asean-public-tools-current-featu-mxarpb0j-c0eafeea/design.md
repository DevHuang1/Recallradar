## Design Concept
This deck serves as a general product overview and project update for a public-interest technology initiative. Grounded in the "General" profile, the design adopts the structural rigor of Stripe's corporate decks—emphasizing high-density, sharp-cornered structural divisions and clear data presentation—paired with the typographic discipline of the Swiss International Style to manage complex information architectures. The color story rejects the glowing neon clichés of AI and tech presentations, opting instead for a steady, accessible "harbor" palette: a light mineral background and neutral surfaces support deep slate typography, interrupted only by a purposeful terracotta accent that centers the human, SDG-aligned mission. Typography relies on the Plain serif set, pairing the sturdy, plain-spoken authority of Merriweather for headings with the high-legibility engineered sans-serif Inter for dense technical and operational data.

## Visual Language
- **Imagery**: Photography must depict concrete, real-world ASEAN contexts—bustling public markets, flooded agricultural fields, physical server infrastructure, and citizens interacting with mobile devices in domestic or market settings. Avoid abstract "AI" network nodes or glowing digital overlays; show the physical reality of the tool's impact. Use natural, documentary-style lighting.
- **Containers**: Card-based and structured grid layouts. **0 px** corner radius on all cards, panels, and framed images. Edge treatment: none (rely on the tonal contrast between the surface and background tokens for separation). Framed images have no borders or strokes. 
- **Icons**: Solid, utilitarian style. Used strictly to anchor list items or diagram nodes, never as standalone decoration.
- **Dataviz**: Flat, solid fills only. Use the accent color for the focal data point (e.g., the current month's food price) and the secondary text color for baseline/historical data. Tables use a 1px border in the secondary text color for horizontal dividers only.
- **Motif**: A hairline 1px horizontal rule in the secondary-text color, placed immediately below the page heading and spanning the full width of the content area, anchoring the page structure.

## Layout Directives
- **Global**: 60px margins on all sides. Left-aligned text discipline. Page numbers in the bottom-right corner at 14px. Motif directly under the heading. 
- **Cover**: Title, subtitle, and meta line strictly aligned. No lists, icons, or secondary text.
- **Table of Contents**: Not present in this outline.
- **Section Dividers**: Not present in this outline.
- **Closing**: Not present in this outline.
- **Slide Map**:

| id | pattern | image layout | cutouts | density |
|---|---|---|---|---|
| cover | title over full-bleed scene | cover-full-bleed-scrim(busy ASEAN public food market) | none | low |
| overview | two tools side-by-side | pair(person scanning food product with phone, flooded agricultural field) | none | medium |
| recallradar | four sequential user steps | steps(shopper scanning barcode, official regulatory document, family reading smartphone, cooking safe food) | none | medium |
| grounded_ai | technical architecture layers | inset-narrow@right(organized data center racks) | none | medium |
| inclusive_offline | six accessibility features | list-thumbs(person using phone offline, user speaking into smartphone, senior citizen reading large text, family sharing device, local community center, physical lock) | none | high |
| food_monitor | two regional market comparisons | compare-cols(flooded market street in Malaysia, bustling produce market in Myanmar) | none | high |
| ops_scale | eight operational capabilities | strip-side@left(telecommunications tower) | none | high |
| current_state | three columns of progress | cards-3(working prototype on desk, researcher interviewing household, planner at whiteboard) | none | medium |

## Design Tokens
- **Colors**:

| token | hex | usage |
|---|---|---|
| body-text | #15232F | Primary text, headings, icons, structural lines |
| secondary-text | #4A5C6B | Subtitles, captions, table borders, baseline chart data |
| background | #F1F6F8 | Global page background |
| surface | #E5EBED | Cards, panels, and diagram nodes |
| accent | #DA6D5D | Highlighted metrics, focal chart series, key takeaways |
| accent-text | #B93C2A | accent for text under 24 px (added by the slides add-on: accent is 2.75:1 on surface) |

- **Text roles**:

| role | family | size (px) | color | applies_to |
|---|---|---|---|---|
| display | Merriweather | 64-80 | body-text | Cover title |
| heading | Merriweather | 36-44 | body-text | Page titles |
| body | Inter | 22-28 | body-text | Paragraphs, bullets, diagram text |
| data | Inter | 24-32 | accent-text | Key metrics and chart values |
| caption | Inter | 14-18 | secondary-text | Page numbers, footnotes, source citations |

## Guardrails
- **Forbidden**: No drop shadows, gradients, or 3D effects on any element.
- **Forbidden**: No rounded corners (must remain strictly 0px).
- **Forbidden**: No abstract or metaphorical AI imagery (e.g., glowing brains or binary code); all images must represent physical reality.
- **Forbidden**: Do not use more than the 4 defined semantic hues (including grays) on any single page.

## Color contrast
Checked by the slides add-on against the Colors table (WCAG contrast: text under 24 px — under 19 px at font-weight 700+ — needs 4.5:1; larger text and meaningful graphics need 3:1).
Text under 24 px uses only colors whose row says "any text" or the listed smaller-text variant (the -text rows added to the Colors table); card titles, subheads and labels under 24 px count as smaller text unless their font-weight is 700+. Keep the original accent hex for fills, lines, charts and large numerals. Text on a card, tag or icon tile filled with one of these colors uses the token its row gives "as a fill" — never another accent.

| token | hex | lowest contrast on the deck's backgrounds | text use |
|---|---|---|---|
| body-text | #15232F | 13.27:1 on surface | any text |
| secondary-text | #4A5C6B | 5.74:1 on surface | any text |
| accent | #DA6D5D | 2.75:1 on surface | graphics and fills only; use #B93C2A (accent-text) for any text; as a fill, text on it: body-text (4.81:1) |

## Image frames
Resolved by the slides add-on from the Slide map's image layout column — canvas 1280×720 px, x, y = top-left corner. Generate one image per frame with exactly the listed aspect_ratio and place each image in its own frame (cover-fit); never reuse one image for several frames. Text boxes are where the layout expects the page text; when a layout lists no title box, the page title goes at the top of its first text box, in the same column — page titles and source notes never run across an image frame. Overlay rows put text on the image: ask the image prompt to keep that text box calm and the subject elsewhere, then look at the generated image before writing the page and move the text block to where the image is actually quiet. On an overlay cover, keep that block vertically balanced wherever it goes — about equal room above and below it on its side (the full canvas height, or the calm band it moved into) and at least 60 px from the top and bottom edges. A scrim, fade or panel under that text takes its color from the area it covers — on a dark area the palette color closest to that area's hue (or the darkest text color) at about 0.7 opacity with white text, on a light area the page background color at about 0.8 with the darkest text color — never a color the image does not have.
Rows marked (n items) list one line per item count: pick the line for the number of items the page actually has, generate each image with that line's aspect_ratio and place it at that line's coordinates. If the page's count is not listed, use another image layout from the catalog that lists that count — never drop the images or leave a gap.
A text box given as w×h is the column beside the image. Fill it in four steps: (1) estimate the content's height at the Text role sizes; (2) keep each group together — a heading with its lines, a prompt with its questions, a note directly under the group it explains — with about one line of space between groups; (3) if lines fill less than about 60% of the box width or the stack is well short of the box, raise sizes toward the top of each role's range, or set each group in a card as wide as the box; if room is still left, add one item the outline already supports (an example, a definition, a check question) or a small explanatory cutout; (4) center the whole stack vertically in the box. Never spread groups to the top, middle and bottom of the box, and never pin a single note to its bottom.

| id | layout | image frame(s): x, y, w×h → aspect_ratio | text box(es): x, y, w×h or width (lines) |
|---|---|---|---|
| cover | cover-full-bleed-scrim (overlay) | 0, 0, 1280×720 → 16:9 | 60, 232, 470 wide — title (at most 2 lines, never one word on a line), one subtitle line, one meta line |
| overview | pair | 150, 136, 400×500 → 4:5; 730, 136, 400×500 → 4:5 | 380, 56, 520 wide (title); 250, 656, 200 wide (title); 830, 656, 200 wide (title) |
| recallradar (3 items) | steps | 60, 212, 360×203 → 16:9; 460, 212, 360×203 → 16:9; 860, 212, 360×203 → 16:9 | 60, 60, 700 wide (title); 60, 492, 360 wide (3 lines); 460, 492, 360 wide (3 lines); 860, 492, 360 wide (3 lines) |
| recallradar (4 items) | steps | 60, 216, 260×195 → 4:3; 360, 216, 260×195 → 4:3; 660, 216, 260×195 → 4:3; 960, 216, 260×195 → 4:3 | 60, 60, 700 wide (title); 60, 488, 260 wide (3 lines); 360, 488, 260 wide (3 lines); 660, 488, 260 wide (3 lines); 960, 488, 260 wide (3 lines) |
| recallradar (5 items) | steps | 60, 207, 213×213 → 1:1; 297, 207, 213×213 → 1:1; 534, 207, 213×213 → 1:1; 770, 207, 213×213 → 1:1; 1007, 207, 213×213 → 1:1 | 60, 60, 700 wide (title); 60, 497, 213 wide (3 lines); 297, 497, 213 wide (3 lines); 534, 497, 213 wide (3 lines); 770, 497, 213 wide (3 lines); 1007, 497, 213 wide (3 lines) |
| recallradar (6 items) | steps | 60, 205, 173×217 → 4:5; 257, 205, 173×217 → 4:5; 455, 205, 173×217 → 4:5; 652, 205, 173×217 → 4:5; 849, 205, 173×217 → 4:5; 1047, 205, 173×217 → 4:5 | 60, 60, 700 wide (title); 60, 499, 173 wide (3 lines); 257, 499, 173 wide (3 lines); 455, 499, 173 wide (3 lines); 652, 499, 173 wide (3 lines); 849, 499, 173 wide (3 lines); 1047, 499, 173 wide (3 lines) |
| grounded_ai | inset-narrow@right | 880, 150, 340×510 → 2:3 | 60, 60, 1160 wide (title); 60, 150, 780×510 |
| inclusive_offline (3 items) | list-thumbs | 60, 155, 215×143 → 3:2; 60, 328, 215×143 → 3:2; 60, 502, 215×143 → 3:2 | 60, 60, 700 wide (title); 300, 194, 920 wide (2 lines); 300, 367, 920 wide (2 lines); 300, 540, 920 wide (2 lines) |
| inclusive_offline (4 items) | list-thumbs | 60, 175, 285×190 → 3:2; 660, 175, 285×190 → 3:2; 60, 435, 285×190 → 3:2; 660, 435, 285×190 → 3:2 | 60, 60, 700 wide (title); 370, 237, 250 wide (2 lines); 970, 237, 250 wide (2 lines); 370, 497, 250 wide (2 lines); 970, 497, 250 wide (2 lines) |
| inclusive_offline (6 items) | list-thumbs | 60, 155, 215×143 → 3:2; 660, 155, 215×143 → 3:2; 60, 328, 215×143 → 3:2; 660, 328, 215×143 → 3:2; 60, 502, 215×143 → 3:2; 660, 502, 215×143 → 3:2 | 60, 60, 700 wide (title); 300, 194, 320 wide (2 lines); 900, 194, 320 wide (2 lines); 300, 367, 320 wide (2 lines); 900, 367, 320 wide (2 lines); 300, 540, 320 wide (2 lines); 900, 540, 320 wide (2 lines) |
| inclusive_offline (8 items) | list-thumbs | 60, 155, 150×100 → 3:2; 660, 155, 150×100 → 3:2; 60, 285, 150×100 → 3:2; 660, 285, 150×100 → 3:2; 60, 415, 150×100 → 3:2; 660, 415, 150×100 → 3:2; 60, 545, 150×100 → 3:2; 660, 545, 150×100 → 3:2 | 60, 60, 700 wide (title); 235, 172, 385 wide (2 lines); 835, 172, 385 wide (2 lines); 235, 302, 385 wide (2 lines); 835, 302, 385 wide (2 lines); 235, 432, 385 wide (2 lines); 835, 432, 385 wide (2 lines); 235, 562, 385 wide (2 lines); 835, 562, 385 wide (2 lines) |
| food_monitor (2 items) | compare-cols | 60, 214, 560×315 → 16:9; 660, 214, 560×315 → 16:9 | 60, 60, 700 wide (title); 60, 551, 560 wide (title); 660, 551, 560 wide (title) |
| food_monitor (3 items) | compare-cols | 60, 251, 360×240 → 3:2; 460, 251, 360×240 → 3:2; 860, 251, 360×240 → 3:2 | 60, 60, 700 wide (title); 60, 513, 360 wide (title); 460, 513, 360 wide (title); 860, 513, 360 wide (title) |
| food_monitor (4 items) | compare-cols | 60, 241, 260×260 → 1:1; 360, 241, 260×260 → 1:1; 660, 241, 260×260 → 1:1; 960, 241, 260×260 → 1:1 | 60, 60, 700 wide (title); 60, 523, 260 wide (title); 360, 523, 260 wide (title); 660, 523, 260 wide (title); 960, 523, 260 wide (title) |
| ops_scale | strip-side@left | 0, 0, 180×720 → 1:4 | 240, 60, 900 wide (title) |
| current_state (2 items) | cards-3 | 60, 195, 560×315 → 16:9; 660, 195, 560×315 → 16:9 | 60, 60, 900 wide (title); 60, 540, 560 wide (2 lines); 660, 540, 560 wide (2 lines) |
| current_state (3 items) | cards-3 | 60, 217, 360×270 → 4:3; 460, 217, 360×270 → 4:3; 860, 217, 360×270 → 4:3 | 60, 60, 900 wide (title); 60, 517, 360 wide (2 lines); 460, 517, 360 wide (2 lines); 860, 517, 360 wide (2 lines) |
| current_state (4 items) | cards-3 | 60, 222, 260×260 → 1:1; 360, 222, 260×260 → 1:1; 660, 222, 260×260 → 1:1; 960, 222, 260×260 → 1:1 | 60, 60, 900 wide (title); 60, 512, 260 wide (2 lines); 360, 512, 260 wide (2 lines); 660, 512, 260 wide (2 lines); 960, 512, 260 wide (2 lines) |
| current_state (5 items) | cards-3 | 60, 219, 213×266 → 4:5; 297, 219, 213×266 → 4:5; 534, 219, 213×266 → 4:5; 770, 219, 213×266 → 4:5; 1007, 219, 213×266 → 4:5 | 60, 60, 900 wide (title); 60, 515, 213 wide (2 lines); 297, 515, 213 wide (2 lines); 534, 515, 213 wide (2 lines); 770, 515, 213 wide (2 lines); 1007, 515, 213 wide (2 lines) |
