import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT / "scrapers"))

import import_ph_device_advisories as importer  # noqa: E402
import sync_recalls as sync  # noqa: E402


class DirectWarningFilterTests(unittest.TestCase):
    def test_keeps_direct_product_warnings_and_recalls(self):
        titles = [
            "FDA Advisory No.2026-1960 || Public Health Warning Against the Purchase and Use of the Unnotified Medical Device Product “MEDASSURE® URINE BAG”",
            "FDA Advisory No.2025-0089 || Public Health Warning Against the Purchase and Use of the Medical Device Product “DIO IMPLANT”",
            "FDA Advisory No.2023-0129 || Public Health Warning Against the Purchase and Use of the Unregistered Drug Product “Panyawan Trading Liniment Oil 60 mL”",
            "FDA Advisory No.2021-2524-A || Babala sa Publiko Tungkol sa Pagbili at Paggamit ng mga Sumusunod na Hindi Rehistradong Gamot:",
            "FDA Advisory No.2022-1599 || Voluntary Recall of NIM Trivantage EMG Endotracheal Tube",
            "FDA Advisory No.2024-1099 || Public Health Warning Against the Purchase and Use of the Following Unnotified OPPO Medical Device Products:",
        ]
        for title in titles:
            with self.subTest(title=title):
                self.assertTrue(importer.is_direct_product_warning(title))

    def test_excludes_admin_lifting_expired_and_generic_notices(self):
        titles = [
            "FDA Advisory No.2023-2411 || Lifting of the FDA Advisory No. 2022-1234",
            "FDA Advisory No.2022-9999 || Termination of the Recall of Product X",
            "FDA Advisory No.2022-0001 || Clarification of FDA Advisory No. 2021-3487 “Voluntary Recall of Rüsch Endotracheal Tube”",
            "FDA Advisory No.2026-0649 || Update on Availability of Services",
            "FDA Advisory No.2024-0559 || Public Health Warning Against the Purchase and Use of the Medical Device Product “DIGITAL THERMOMETER” with Expired Certificate of Product Registration (CPR)",
            "FDA Advisory No.2024-0900 || Public Health Warning Against the Purchase and Use of the Following Medical Device Products with Expired Certificate of Product Registration:",
            "FDA Advisory No.2023-0100 || Public Health Warning Against the Purchase and Use of the Misbranded Medical Device Product “FACE MASK”",
            "FDA Advisory No.2021-0100 || Public Health Warning Against False, Deceptive and Misleading Health Claims of Pantyliners",
            "FDA Advisory No.2021-0101 || Public Health Warning Against the Illicit Online Selling of Medicines used for treatment of COVID-19",
            "FDA Advisory No.2021-0102 || Public Health Warning Against the Purchase of COVID-19 Vaccines from Online Selling Platforms and Social Media Market Places",
            "FDA Advisory No.2021-0103 || PUBLIC HEALTH WARNING ON THE USE OF ULTRAVIOLET (UV) EMITTING DEVICES",
        ]
        for title in titles:
            with self.subTest(title=title):
                self.assertFalse(importer.is_direct_product_warning(title))

    def test_expired_notice_kept_when_title_also_says_unregistered(self):
        title = (
            "FDA Advisory No.2024-0001 || Public Health Warning Against the Purchase and Use of the "
            "Unregistered Medical Device Product “SURESHOT DISPOSABLE SYRINGE” with Expired Certificate of Product Registration"
        )
        self.assertTrue(importer.is_direct_product_warning(title))


class ExtractionTests(unittest.TestCase):
    def test_quoted_title_with_inch_marks_keeps_full_official_name(self):
        body = importer.notice_body(
            "FDA Advisory No.2023-1425 || Public Health Warning Against the Purchase and Use of the "
            "Unnotified Medical Device Product “SURRMED® STERILIZED GAUZE PAD 8PLY OF 4”x4” 28&#215;24”"
        )
        self.assertEqual(
            importer.title_quoted_products(body),
            ["SURRMED® STERILIZED GAUZE PAD 8PLY OF 4 x4 28×24"],
        )

    def test_quoted_title_with_brand_quote_and_full_name(self):
        body = importer.notice_body(
            "FDA Advisory No. 2019-214 || Public Health Warning Against the Purchase and Use of the "
            "Unregistered Medical Device “ETHICON” HOSPITAL PACK CHROMIC STERILE CATGUT SUTURE”"
        )
        self.assertEqual(
            importer.title_quoted_products(body),
            ["ETHICON HOSPITAL PACK CHROMIC STERILE CATGUT SUTURE"],
        )

    def test_numbered_quoted_products_in_title(self):
        body = importer.notice_body(
            "FDA Advisory No.2025-1399 || Public Health Warning Against the Purchase and Use of the "
            "Following Unnotified Medical Device Products: 1. “LP SUPPORT HINGED KNEE STABILIZER” "
            "2. “LP SUPPORT STANDARD KNEE SUPPORT (OPEN PATELLA)”"
        )
        self.assertEqual(
            importer.title_quoted_products(body),
            ["LP SUPPORT HINGED KNEE STABILIZER", "LP SUPPORT STANDARD KNEE SUPPORT (OPEN PATELLA)"],
        )

    def test_single_title_names_without_quotes(self):
        cases = [
            (
                "FDA Advisory No.2021-1678 || Public Health Warning Against the Purchase and Use of the "
                "Unnotified Medical Device Product LONG BONE PLASTER OF PARIS BANDAGE 6”X 5Y",
                "LONG BONE PLASTER OF PARIS BANDAGE 6”X 5Y",
            ),
            (
                "FDA Advisory No.2022-1209 || Public Health Warning Against the Purchase and Use of "
                "Unauthorized Cosmetic MIRACLE WHITE HERBAL PAPAYA SOAP",
                "MIRACLE WHITE HERBAL PAPAYA SOAP",
            ),
            (
                "FDA Advisory No. 2019-193 || Public Health Warning Against the Purchase and Use of the "
                "Unregistered Medical Device Arturo Fixotherm SP-FT-001 Digital Fever Thermometer,advertised for sale in Shopee website",
                "Arturo Fixotherm SP-FT-001 Digital Fever Thermometer",
            ),
            (
                "FDA Advisory No.2021-1297 || Public Health Warning Against the Purchase and Use of the "
                "Unnotified Medical Device Product XIMISO WATERPROOF PLASTERS",
                "XIMISO WATERPROOF PLASTERS",
            ),
        ]
        for title, expected in cases:
            with self.subTest(title=title):
                products, source = importer.extract_notice_products({"id": 1, "title": title}, {})
                self.assertEqual(products, [expected])
                self.assertEqual(source, "title_text")

    def test_content_list_products_ignores_tables_and_extracts_items(self):
        html = """
        <p>The FDA warns the public NOT TO PURCHASE AND USE the following unnotified medical device products:</p>
        <p>1. “ALPHA MEDICAL MASK 10”</p>
        <p>2. BETA SURGICAL GOWN (LARGE)<br />3. GAMMA GAUZE PAD</p>
        <table><tr><td>1. TABLE CELL NOT A PRODUCT</td><td>Mfd by: Maker</td></tr></table>
        <p>-LIVZON</p>
        <p>• DELTA TEST KIT Mfd by: Example Maker</p>
        <p>The FDA verified through post-marketing surveillance that these products are not notified.</p>
        """
        self.assertEqual(
            importer.content_list_products(html),
            ["ALPHA MEDICAL MASK 10", "BETA SURGICAL GOWN (LARGE)", "GAMMA GAUZE PAD", "DELTA TEST KIT"],
        )

    def test_generic_header_title_falls_back_to_content_list(self):
        post = {
            "id": 88951,
            "title": "FDA Advisory No.2024-1099 || Public Health Warning Against the Purchase and Use of the Following Unnotified OPPO Medical Device Products:",
        }
        contents = {
            "88951": """
            <p>The FDA warns the public NOT TO PURCHASE AND USE the unnotified medical device products:</p>
            <p>1. “HERNIA TRUSS DOUBLE-SIDED ELASTIC”</p>
            <p>2. “COLLAR WITH TRACHEA OPENING FOAM”</p>
            <p>The FDA verified through post-marketing surveillance that the products are not notified.</p>
            """
        }
        products, source = importer.extract_notice_products(post, contents)
        self.assertEqual(
            products,
            ["HERNIA TRUSS DOUBLE-SIDED ELASTIC", "COLLAR WITH TRACHEA OPENING FOAM"],
        )
        self.assertEqual(source, "content_list")

    def test_generic_gamot_header_falls_back_to_content_list(self):
        post = {
            "id": 39328,
            "title": "FDA Advisory No.2021-2524-A || Babala sa Publiko Tungkol sa Pagbili at Paggamit ng mga Sumusunod na Hindi Rehistradong Gamot:",
        }
        contents = {
            "39328": """
            <p>Pinapayuhan ng FDA ang publiko laban sa pagbili at paggamit ng mga sumusunod na hindi rehistradong gamot:</p>
            <p>1. Baizi Yangxin Wan [as reflected in the package insert]</p>
            <p>2. OTC Metronidazole Vaginal Effervescent Tablets</p>
            """
        }
        products, source = importer.extract_notice_products(post, contents)
        self.assertEqual(
            products,
            ["Baizi Yangxin Wan [as reflected in the package insert]", "OTC Metronidazole Vaginal Effervescent Tablets"],
        )
        self.assertEqual(source, "content_list")

    def test_rejects_generic_class_names(self):
        for name in [
            "(IN FOREIGN CHARACTERS)",
            "CONDOMS (IN FOREIGN CHARACTERS)",
            "PLASTERS (IN FOREIGN CHARACTERS)",
            "Devices Advertised for Sale Online",
            "that is being Advertised and Offer for Sale Online",
            "with Expired Certificate of Product Registration",
            "OPPO Medical Device Products",
            "TOXIC “QUOTED” NAME",
            "Gamot",
        ]:
            with self.subTest(name=name):
                self.assertFalse(importer.is_valid_product_name(name))

    def test_product_name_with_inch_mark_is_valid(self):
        self.assertTrue(
            importer.is_valid_product_name(
                "LONG BONE PLASTER OF PARIS BANDAGE 6”X 5Y"
            )
        )


class ParseAndMergeTests(unittest.TestCase):
    def test_builds_records_with_official_urls_dates_categories_and_hazards(self):
        advisories = [
            {
                "id": 1,
                "date": "2026-12-17T16:08:42",
                "link": "https://www.fda.gov.ph/fda-advisory-no-2026-1960-example/",
                "title": "FDA Advisory No.2026-1960 || Public Health Warning Against the Purchase and Use of the Unnotified Medical Device Product “MEDASSURE® URINE BAG”",
            },
            {
                "id": 2,
                "date": "2022-05-06T00:00:00",
                "link": "https://www.fda.gov.ph/fda-advisory-no-2022-0506-example/",
                "title": "FDA Advisory No.2022-0506 || Voluntary Recall of NIM Trivantage EMG Endotracheal Tube",
            },
            {
                "id": 3,
                "date": "2022-06-29T00:00:00",
                "link": "https://www.fda.gov.ph/fda-advisory-no-2022-1209-example/",
                "title": "FDA Advisory No.2022-1209 || Public Health Warning Against the Purchase and Use of Unauthorized Cosmetic MIRACLE WHITE HERBAL PAPAYA SOAP",
            },
            {
                "id": 4,
                "date": "2024-08-13T00:00:00",
                "link": "https://www.fda.gov.ph/fda-advisory-no-2024-1099-example/",
                "title": "FDA Advisory No.2024-1099 || Public Health Warning Against the Purchase and Use of the Following Unnotified OPPO Medical Device Products:",
            },
            {
                "id": 5,
                "date": "2024-01-01T00:00:00",
                "link": "https://www.fda.gov.ph/fda-advisory-no-2024-0001-example/",
                "title": "FDA Advisory No.2024-0001 || Lifting of FDA Advisory No. 2023-0001",
            },
            {
                "id": 6,
                "date": "2024-01-02T00:00:00",
                "link": "https://evil.example/fake-fda-notice/",
                "title": "FDA Advisory No.2024-0002 || Public Health Warning Against the Purchase and Use of the Unnotified Medical Device Product “FAKE”",
            },
            {
                "id": 7,
                "date": "2024-01-03T00:00:00",
                "link": "https://www.fda.gov.ph/fda-advisory-no-2024-0003-example/",
                "title": "FDA Advisory No.2024-0003 || Public Health Warning Against the Purchase and Use of the Medical Device Product “DIGITAL THERMOMETER” with Expired Certificate of Product Registration (CPR)",
            },
        ]
        contents = {
            "4": "<p>1. “HERNIA TRUSS DOUBLE-SIDED ELASTIC”</p><p>2. “COLLAR WITH TRACHEA OPENING FOAM”</p>"
        }
        records, report = importer.parse_fda_device_advisories(advisories, contents)
        by_name = {record["product_name"]: record for record in records}
        self.assertEqual(
            set(by_name),
            {
                "MEDASSURE® URINE BAG",
                "NIM Trivantage EMG Endotracheal Tube",
                "MIRACLE WHITE HERBAL PAPAYA SOAP",
                "HERNIA TRUSS DOUBLE-SIDED ELASTIC",
                "COLLAR WITH TRACHEA OPENING FOAM",
            },
        )
        bag = by_name["MEDASSURE® URINE BAG"]
        self.assertEqual(bag["agency"], "Philippines FDA")
        self.assertEqual(bag["country_code"], "PH")
        self.assertEqual(bag["category"], "Medical Devices")
        self.assertEqual(bag["hazard_substance"], "Unregistered or unnotified product")
        self.assertEqual(bag["recall_date"], "2026-12-17")
        self.assertEqual(bag["official_source_url"], "https://www.fda.gov.ph/fda-advisory-no-2026-1960-example/")
        self.assertEqual(bag["warning_level"], "Official public alert")
        recall = by_name["NIM Trivantage EMG Endotracheal Tube"]
        self.assertEqual(recall["category"], "Medical Devices")
        self.assertEqual(recall["hazard_substance"], "Voluntary product recall")
        cosmetic = by_name["MIRACLE WHITE HERBAL PAPAYA SOAP"]
        self.assertEqual(cosmetic["category"], "Cosmetic")
        self.assertEqual(cosmetic["hazard_substance"], "Unregistered or unnotified product")
        self.assertEqual(report["stats"]["posts_seen"], 7)
        self.assertEqual(report["stats"]["skipped_not_direct_warning"], 2)
        self.assertNotIn("FAKE", by_name)
        self.assertNotIn("DIGITAL THERMOMETER", by_name)
        self.assertTrue(all(record["official_source_url"].startswith("https://www.fda.gov.ph/") for record in records))
        self.assertTrue(all(record["id"].startswith("SYNC-PH-") for record in records))

    def test_existing_urls_and_natural_keys_are_not_duplicated(self):
        base = [
            {
                "id": "SYNC-PH-BASE",
                "agency": "Philippines FDA",
                "product_name": "Already There",
                "category": "Medical Devices",
                "recall_date": "2025-01-01",
                "official_source_url": "https://www.fda.gov.ph/already/",
            }
        ]
        advisories = [
            {
                "id": 10,
                "date": "2025-01-01T00:00:00",
                "link": "https://www.fda.gov.ph/already/",
                "title": "FDA Advisory No.2025-1 || Public Health Warning Against the Purchase and Use of the Unnotified Medical Device Product “ALREADY THERE”",
            }
        ]
        records, report = importer.parse_fda_device_advisories(advisories, {}, base)
        self.assertEqual(records, [])
        self.assertEqual(report["stats"]["skipped_existing_or_duplicate_url"], 1)

    def test_expand_records_preserves_base_records(self):
        base = [
            {
                "id": "SYNC-PH-BASE",
                "agency": "Philippines FDA",
                "product_name": "Base Product",
                "category": "Medicine",
                "recall_date": "2026-01-01",
                "official_source_url": "https://www.fda.gov.ph/example/",
            }
        ]
        advisories = [
            {
                "id": 11,
                "date": "2026-12-17T00:00:00",
                "link": "https://www.fda.gov.ph/new/",
                "title": "FDA Advisory No.2026-1 || Public Health Warning Against the Purchase and Use of the Unnotified Medical Device Product “NEW GAUZE”",
            }
        ]
        combined, report = importer.expand_records(base, advisories, {})
        self.assertEqual(combined[0], base[0])
        self.assertEqual(report["base_records"], 1)
        self.assertEqual(report["added_records"], 1)
        self.assertEqual(report["total_records"], 2)
        self.assertEqual(len({record["id"] for record in combined}), 2)
        self.assertEqual(combined[1]["official_source_url"], "https://www.fda.gov.ph/new/")
        self.assertEqual(combined[1]["recall_date"], "2026-12-17")

    def test_all_built_records_have_required_nonempty_summary_and_steps(self):
        advisories = [
            {
                "id": 12,
                "date": "2026-12-17T00:00:00",
                "link": "https://www.fda.gov.ph/new2/",
                "title": "FDA Advisory No.2026-2 || Babala sa Publiko Tungkol sa Pagbili at Paggamit ng mga Sumusunod na Hindi Rehistradong Gamot:",
            }
        ]
        contents = {"12": "<p>1. Baizi Yangxin Wan</p>"}
        records, _ = importer.parse_fda_device_advisories(advisories, contents)
        self.assertEqual(len(records), 1)
        record = records[0]
        self.assertEqual(record["category"], "Medicine")
        self.assertEqual(record["hazard_substance"], "Unregistered or unnotified product")
        self.assertTrue(record["plain_language_summary"]["en"])
        self.assertTrue(record["reporting_steps"])
        self.assertTrue(sync.natural_key(record))


if __name__ == "__main__":
    unittest.main()
