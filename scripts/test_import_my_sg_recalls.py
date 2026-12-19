import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT / "scrapers"))

import import_my_sg_recalls as importer  # noqa: E402
import sync_recalls as sync  # noqa: E402


MY_TABLE_HTML = """
<table>
  <tr>
    <th>No</th><th>Product Name</th><th>Registration Number</th>
    <th>Active ingredients</th><th>Batch Number</th><th>Reason for Recall</th>
    <th>Degree and Level of Recall</th><th>Registration Holder</th><th>Date of recall</th>
  </tr>
  <tr>
    <td>1</td><td>Coredin Paediatric Linctus</td><td>MAL19880311AZ</td>
    <td>Ammonium Chloride</td><td>19574, 19616</td>
    <td>Presence of particles in the product</td><td>Voluntary recall</td>
    <td>TERAPUTICS SDN BHD</td><td>30 January 2026</td>
  </tr>
  <tr>
    <td>2</td><td><a href="/easyarticles/images/notice.pdf">Vamlo Tablets 10mg</a></td>
    <td>MAL07010993AZ</td><td>Amlodipine</td><td>24030132</td>
    <td>Out of specification result</td><td>Voluntary recall</td>
    <td>RANBAXY (MALAYSIA) SDN. BHD.</td><td>13 February 2026</td>
  </tr>
  <tr><td colspan="9">Last updated 07/08/2026</td></tr>
</table>
"""


class MalaysiaParserTests(unittest.TestCase):
    def test_parses_product_recall_table_and_official_links(self):
        records, report = importer.parse_my_product_recall_html(MY_TABLE_HTML)
        self.assertEqual(len(records), 2)
        self.assertEqual(report["stats"]["rows_seen"], 3)
        self.assertEqual(report["stats"]["skipped_blank_product"], 1)
        first, second = records
        self.assertEqual(first["agency"], "Malaysia NPRA")
        self.assertEqual(first["product_name"], "Coredin Paediatric Linctus")
        self.assertEqual(first["registration_no"], "MAL19880311AZ")
        self.assertEqual(first["batch_no"], "19574, 19616")
        self.assertEqual(first["brand"], "TERAPUTICS SDN BHD")
        self.assertEqual(first["recall_date"], "2026-01-30")
        self.assertEqual(first["category"], "Medicine")
        self.assertEqual(first["official_source_url"], importer.MY_RECALL_PAGE)
        self.assertEqual(
            second["official_source_url"],
            "https://www.npra.gov.my/easyarticles/images/notice.pdf",
        )

    def test_rejects_invalid_or_missing_dates(self):
        html = MY_TABLE_HTML.replace("30 January 2026", "")
        records, report = importer.parse_my_product_recall_html(html)
        self.assertEqual(len(records), 1)
        self.assertEqual(report["stats"]["skipped_invalid_date"], 1)


class SingaporeParserTests(unittest.TestCase):
    def test_batch_extraction_handles_explicit_batch_patterns(self):
        self.assertEqual(
            importer.hsa_batch(
                "Retail-level recall of WEI BAO CAPSULES (Batch no.: C2503E; Expiry: 02/2028) due to contamination."
            ),
            "C2503E",
        )
        self.assertEqual(
            importer.hsa_batch(
                "Retail-level recall of 2 batches of Medicube Cream (Batch nos: 2E122I.2E117I and 2E191G.2E193G) due to Sudan IV detected."
            ),
            "2E122I.2E117I AND 2E191G.2E193G",
        )
        self.assertEqual(
            importer.hsa_batch(
                "Retail-level recall of one batch (230829D) of Craft by Wakan Nattokinase due to concerns."
            ),
            "230829D",
        )
        self.assertEqual(
            importer.hsa_batch("Retail-level recall of one batch of Naropin Injection 1% due to defects."),
            "",
        )

    def test_product_name_cleanup_for_recalls_and_actions(self):
        self.assertEqual(
            importer.hsa_product_name(
                "Recall of one batch of Win Brand Strong Osteoarthritis Plaster", "recall"
            ),
            "Win Brand Strong Osteoarthritis Plaster",
        )
        self.assertEqual(
            importer.hsa_product_name(
                "Voluntary withdrawal of Esmya™ (ulipristal acetate) Tablet 5mg by Zuellig Pharma Pte Ltd",
                "safety alert",
            ),
            "Esmya™ (ulipristal acetate) Tablet 5mg",
        )
        self.assertEqual(
            importer.hsa_product_name(
                "Illegal product-Huo Luo Jing Dan [活絡金丹] adulterated with undeclared medicinal ingredients",
                "safety alert",
            ),
            "Huo Luo Jing Dan [活絡金丹]",
        )

    def test_filters_safety_alerts_and_keeps_only_official_hsa_links(self):
        existing = {"https://www.hsa.gov.sg/announcements/already-present/"}
        raw = {
            "notices": [
                {
                    "id": "recall-one",
                    "date": "2026-11-19",
                    "kind": "recall",
                    "title": "Recall of Fucithalmic Eye Drops 1% (fusidic acid)",
                    "description": "Retail-level recall of one batch of Fucithalmic Eye Drops 1% (SIN00726P), due to suspected aseptic process simulation failure.",
                    "product_type": "Therapeutic Products",
                    "notice_url": "https://www.hsa.gov.sg/announcements/recall-one/",
                },
                {
                    "id": "risk-only",
                    "date": "2024-12-30",
                    "kind": "safety alert",
                    "title": "Potential risk of psychiatric withdrawal events with domperidone",
                    "description": None,
                    "product_type": "Therapeutic Products",
                    "notice_url": "https://www.hsa.gov.sg/announcements/risk-only/",
                },
                {
                    "id": "direct-alert",
                    "date": "2011-08-22",
                    "kind": "safety alert",
                    "title": "Counterfeit coloured contact lenses sold in Singapore",
                    "description": None,
                    "product_type": "Therapeutic Products",
                    "notice_url": "https://www.hsa.gov.sg/announcements/direct-alert/",
                },
                {
                    "id": "already",
                    "date": "2026-11-06",
                    "kind": "recall",
                    "title": "Recall of Meravo Film-coated Tablet 100mg",
                    "description": "",
                    "product_type": "Therapeutic Products",
                    "notice_url": "https://www.hsa.gov.sg/announcements/already-present/",
                },
                {
                    "id": "other-domain",
                    "date": "2026-11-06",
                    "kind": "recall",
                    "title": "Recall of Test Product",
                    "description": "",
                    "product_type": "Therapeutic Products",
                    "notice_url": "https://example.com/not-official/",
                },
                {
                    "id": "cosmetic",
                    "date": "2026-09-18",
                    "kind": "recall",
                    "title": "NU SKIN ageLOC Dermatic Effects",
                    "description": "Retail-level recall of all batches due to theophylline detected.",
                    "product_type": "Cosmetic products",
                    "notice_url": "https://www.hsa.gov.sg/announcements/cosmetic/",
                },
            ]
        }
        records, report = importer.parse_sg_hsa_pipeworx(raw, existing)
        names = {record["product_name"] for record in records}
        self.assertIn("Fucithalmic Eye Drops 1% (fusidic acid)", names)
        self.assertIn("Counterfeit coloured contact lenses sold in Singapore", names)
        self.assertIn("NU SKIN ageLOC Dermatic Effects", names)
        self.assertNotIn("Meravo Film-coated Tablet 100mg", names)
        self.assertEqual(report["stats"]["skipped_non_action_safety_alert"], 1)
        self.assertEqual(report["stats"]["skipped_existing_or_duplicate_url"], 1)
        self.assertEqual(report["stats"]["skipped_non_hsa_url"], 1)
        first = next(record for record in records if "Fucithalmic" in record["product_name"])
        self.assertEqual(first["official_source_url"], "https://www.hsa.gov.sg/announcements/recall-one/")
        self.assertEqual(first["registration_no"], "SIN00726P")
        self.assertEqual(first["hazard_substance"], "suspected aseptic process simulation failure")
        cosmetic = next(record for record in records if "NU SKIN" in record["product_name"])
        self.assertEqual(cosmetic["category"], "Cosmetic")
        self.assertEqual(cosmetic["recall_date"], "2026-09-18")
        self.assertEqual(cosmetic["agency"], "Singapore HSA")


class MergeTests(unittest.TestCase):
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
        combined, report = importer.expand_records(
            base,
            MY_TABLE_HTML,
            {"notices": []},
        )
        self.assertEqual(combined[0], base[0])
        self.assertEqual(report["added_records"], 2)
        self.assertEqual(report["base_records"], 1)
        self.assertEqual(len({record["id"] for record in combined}), len(combined))


if __name__ == "__main__":
    unittest.main()
