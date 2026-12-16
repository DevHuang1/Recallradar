# Real Product-Label OCR Fixtures

Collected on 2026-12-16 using Firecrawl image/product search, then downloaded from the cited public source pages. Images were resized to a maximum dimension of 1400 px and converted to JPEG (quality 85) for repeatable evaluation; no labels, text, or fields were edited.

Total: **29** real/real-world label images: food 13, cosmetics 7, medicines 7, devices 2.

## What this set tests

- Front-of-pack product-name extraction on real photos, including glare, shrink-wrap, angled boxes, hand-held items, small text, and non-Latin packaging.
- Registration/approval identifier extraction on four visible labels: EpiPen Jr (`NDC 49502-501-01`), Jardiance (`NDC 0597-0152-07`), TD Gold test strips (`NDC: 47884-0188-50`) and Zyprexa (Chinese approval number `H20020002`).
- Batch/lot extraction on four visible codes: Member's Mark (`1110118HUV3419-1`), Peach hand cream crimp (`8BV`), Panadol blister (`320949P`) and Risperdal blister stamp (`01-5009`).
- All remaining images are front-of-pack photos without a visible registration or batch field; any non-empty output on those images is counted as a false-positive identifier. This is still a small, opportunistic web-photo set rather than a controlled batch/lot benchmark.
- Limits: no controlled blur/glare matrix, only 4 visible batch/lot examples, and only 2 device images. Not a regulatory validation set.

## Sources and licenses

| File | Category | Source | License / attribution |
|---|---|---|---|
| `baked-cheetos.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/0028400528887/baked-cheetos) | Open Food Facts contributors, CC BY-SA 3.0 |
| `co-op-chocolate-cookie.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/5000129401363/chocolate-cookie-co-op) | Open Food Facts contributors, CC BY-SA 3.0 |
| `epi-pen-jr.jpg` | device | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Epi-Pen_Jr._(1).JPG) | CC BY 3.0 — Intropin |
| `fairprice-chocolate-chip-cookies.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/8888030307083/chocolate-chip-cookies-fairprice) | Open Food Facts contributors, CC BY-SA 3.0 |
| `gardasil-vaccine.jpg` | medicine | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Gardasil_vaccine.jpg) | CC BY-SA 4.0 — Whispyhistory |
| `great-value-sweet-potatoes.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/0078742361840/sweet-potatoes-great-value) | Open Food Facts contributors, CC BY-SA 3.0 |
| `jardiance-10mg-box.jpg` | medicine | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Jardiance_10mg_box,_angle_view.jpg) | CC BY-SA 4.0 — Grendelkhan |
| `knorr-protein-cup.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/0048001018877/protein-cup-creamy-parmesan-herb-pasta-knorr) | Open Food Facts contributors, CC BY-SA 3.0 |
| `members-mark-cheddar-puffs.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/0193968520687/organic-white-cheddar-puffs-member-s-mark) | Open Food Facts contributors, CC BY-SA 3.0 |
| `milo-200ml.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/9556001183538) | Open Food Facts contributors, CC BY-SA 3.0 |
| `milo-boost-up.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/9556001314130) | Open Food Facts contributors, CC BY-SA 3.0 |
| `milo-classic.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/9556001004543) | Open Food Facts contributors, CC BY-SA 3.0 |
| `nestle-crunch-packaging.jpg` | food | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:USA_snack_Nestl%C3%A9_Crunch_%E7%BE%8E%E5%9C%8B%E5%8E%9F%E7%94%A2_Chocolate_bars_%E9%9B%80%E5%B7%A2_%E6%9C%B1%E5%8F%A4%E5%8A%9B_%E5%B7%A7%E5%85%8B%E5%8A%9B_001_Packaging.jpg) | CC BY-SA 3.0 — Captain USA |
| `obf-0745314805070.jpg` | cosmetic | [Open Beauty Facts](https://world.openbeautyfacts.org/product/0745314805070) | Open Beauty Facts contributors, CC BY-SA 3.0 |
| `obf-8961014249002.jpg` | cosmetic | [Open Beauty Facts](https://world.openbeautyfacts.org/product/8961014249002) | Open Beauty Facts contributors, CC BY-SA 3.0 |
| `obf-atoderm-bioderma.jpg` | cosmetic | [Open Beauty Facts](https://world.openbeautyfacts.org/product/3701129805343/atoderm-bioderma) | Open Beauty Facts contributors, CC BY-SA 3.0 |
| `obf-la-roche-posay.jpg` | cosmetic | [Open Beauty Facts](https://world.openbeautyfacts.org/product/3337872418570/la-roche-posay) | Open Beauty Facts contributors, CC BY-SA 3.0 |
| `obf-peach-nature-republic.jpg` | cosmetic | [Open Beauty Facts](https://world.openbeautyfacts.org/product/8806173456208/peach-nature-republic) | Open Beauty Facts contributors, CC BY-SA 3.0 |
| `obf-ponds-moisturizer.jpg` | cosmetic | [Open Beauty Facts](https://world.openbeautyfacts.org/product/0065656000088/pond-s-moisturizer-unilever) | Open Beauty Facts contributors, CC BY-SA 3.0 |
| `open-nature-oat-milk.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/0021130327416/open-nature-unsweetened-original-oat-milk) | Open Food Facts contributors, CC BY-SA 3.0 |
| `panadol-box.jpg` | medicine | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Panadol.jpg) | Public domain — Editor182 ( talk ) |
| `plavix-box.jpg` | medicine | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Plavix_2007-04-19.jpg) | CC BY-SA 2.5 — Trounce |
| `poppycock-package.jpg` | food | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Package_of_Poppycock.jpg) | CC BY-SA 4.0 — Logo Fever |
| `risperdal-tablets.jpg` | medicine | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Risperdal_tablets.jpg) | CC BY-SA 3.0 — Housed |
| `southern-grove-almonds.jpg` | food | [Open Food Facts](https://world.openfoodfacts.org/product/4099100148343/whole-natural-almonds-southern-grove) | Open Food Facts contributors, CC BY-SA 3.0 |
| `sunscreen-labeling.jpg` | cosmetic | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:New_Sunscreen_Labeling_(5830397070).jpg) | Public domain — The U.S. Food and Drug Administration |
| `td-gold-test-strips.jpg` | device | [DailyMed](https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=c7b67525-a5f7-477f-a7bb-e1b51748445a) | DailyMed / U.S. NLM public label image (see source page) |
| `trazodon-box.jpg` | medicine | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Trazodon_neuraxpharm_Schachtel.jpg) | CC BY-SA 3.0 — Troll Sockenpuppe |
| `zyprexa-box.jpg` | medicine | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Zyprexa_(1).JPG) | CC BY-SA 3.0 — The original uploader was Snowyowls at Chinese Wikipedia . |

## Reproduce

```bash
python3 scripts/evaluate_ocr.py \
  --base-url http://127.0.0.1:8080 \
  --labels fixtures/ocr/labels.real.json \
  --images fixtures/ocr/real \
  --json fixtures/ocr/report.real.json
```

Ground truth is in `fixtures/ocr/labels.real.json`. Expected product names are short canonical names/phrases visible on the packaging; `sunscreen-labeling.jpg` is a public-domain FDA labeling illustration and `td-gold-test-strips.jpg` is a packaging artwork/dieline from DailyMed, kept as dense-label stress cases.
