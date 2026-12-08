import argparse
import json
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import sync_recalls as sync  # noqa: E402


FIXTURES = HERE / "fixtures"
TODAY = date(2026, 11, 24)
REQUIRED_KEYS = {
    "id",
    "product_name",
    "brand",
    "category",
    "registration_no",
    "batch_no",
    "agency",
    "country_code",
    "hazard_substance",
    "warning_level",
    "recall_date",
    "official_source_url",
    "plain_language_summary",
    "reporting_steps",
}


def source_for(agency: str) -> sync.Source:
    return next(source for source in sync.SOURCES if source.agency == agency)


class RecordContractMixin:
    def assert_record_contract(self, record: dict) -> None:
        self.assertEqual(set(record), REQUIRED_KEYS)
        self.assertIsInstance(record["id"], str)
        self.assertGreaterEqual(len(record["id"]), 6)
        self.assertIsInstance(record["product_name"], str)
        self.assertTrue(record["product_name"].strip())
        self.assertIn(record["category"], {"Food", "Medicine", "Cosmetic"})
        self.assertIn(record["country_code"], {"MM", "MY", "PH", "SG"})
        self.assertTrue(record["official_source_url"].startswith("http"))
        self.assertRegex(record["recall_date"], r"^\d{4}-\d{2}-\d{2}$")
        summary = record["plain_language_summary"]
        for lang in ("en", "my", "ms", "th", "fil"):
            self.assertIn(lang, summary)
            self.assertIsInstance(summary[lang], str)
        self.assertIsInstance(record["reporting_steps"], list)
        self.assertGreaterEqual(len(record["reporting_steps"]), 1)
        json.dumps(record)  # must be JSON serializable from the CLI


class NPRAparserTests(RecordContractMixin, unittest.TestCase):
    def test_parses_npra_table_rows_into_records(self):
        source = source_for("Malaysia NPRA")
        raw = (FIXTURES / "npra.html").read_text(encoding="utf-8")
        records = sync.parse_npra_html(raw, source, TODAY)
        self.assertEqual(len(records), 2)

        first = records[0]
        self.assert_record_contract(first)
        self.assertEqual(first["product_name"], "Test Glow Night Cream")
        self.assertEqual(first["agency"], "Malaysia NPRA")
        self.assertEqual(first["country_code"], "MY")
        self.assertEqual(first["category"], "Cosmetic")
        self.assertEqual(first["registration_no"], "NOT123456789K")
        self.assertEqual(first["hazard_substance"], "Merkuri")
        self.assertEqual(first["recall_date"], "2026-02-09")
        self.assertTrue(first["official_source_url"].endswith("/media/test-glow.html"))


class PhilippinesParserTests(RecordContractMixin, unittest.TestCase):
    def test_parses_recall_items_and_skips_contact_notices(self):
        source = source_for("Philippines FDA")
        raw = (FIXTURES / "ph_fda.xml").read_text(encoding="utf-8")
        records = sync.parse_philippines_rss(raw, source, TODAY)
        self.assertEqual(len(records), 1)

        record = records[0]
        self.assert_record_contract(record)
        self.assertIn("Iodixanol", record["product_name"])
        self.assertEqual(record["agency"], "Philippines FDA")
        self.assertEqual(record["country_code"], "PH")
        self.assertEqual(record["recall_date"], "2026-10-23")
        self.assertEqual(record["batch_no"], "VIS2026A")
        self.assertEqual(record["category"], "Medicine")
        self.assertTrue(record["official_source_url"].startswith("https://www.fda.gov.ph/"))


class HSAParserTests(RecordContractMixin, unittest.TestCase):
    def test_parses_hsa_announcement_cards(self):
        source = source_for("Singapore HSA")
        raw = (FIXTURES / "hsa.html").read_text(encoding="utf-8")
        records = sync.parse_hsa_html(raw, source, TODAY)
        self.assertEqual(len(records), 1)

        record = records[0]
        self.assert_record_contract(record)
        self.assertIn("Test Eye Drops", record["product_name"])
        self.assertEqual(record["agency"], "Singapore HSA")
        self.assertEqual(record["country_code"], "SG")
        self.assertEqual(record["registration_no"], "SIN00726P")
        self.assertEqual(record["recall_date"], "2026-11-19")
        self.assertTrue(record["official_source_url"].endswith("/announcements/recall-of-test-eye-drops/"))


class MyanmarParserTests(RecordContractMixin, unittest.TestCase):
    def test_listing_and_detail_extraction(self):
        source = source_for("Myanmar FDA")
        listing = (FIXTURES / "myanmar_listing.html").read_text(encoding="utf-8")
        announcements = sync.parse_myanmar_listing(listing, source)
        self.assertEqual(len(announcements), 1)
        self.assertIn("?p=14342", announcements[0]["url"])

        detail = (FIXTURES / "myanmar_detail.html").read_text(encoding="utf-8")
        title, date_text, pdfs = sync.extract_myanmar_detail(detail)
        self.assertIn("သတိပေးချက်", title)
        self.assertEqual(date_text, "November 19, 2026")
        self.assertEqual(
            pdfs,
            ["https://www.fda.gov.mm/wp-content/uploads/2026/11/ShweNyarThu-1.pdf"],
        )

    def test_parses_brand_and_food_type_when_product_label_is_absent(self):
        source = source_for("Myanmar FDA")
        text = (FIXTURES / "myanmar_alert_brand.txt").read_text(encoding="utf-8")
        record = sync.parse_myanmar_alert_text(
            text,
            source=source,
            source_url="https://www.fda.gov.mm/wp-content/uploads/2026/11/test.pdf",
            title="ဈေးကွက်မှ ပြန်လည်ရုပ်သိမ်းစေခြင်း သတိပေးချက်",
            recall_date="November 19, 2026",
        )
        self.assertIsNotNone(record)
        self.assert_record_contract(record)
        self.assertEqual(record["product_name"], "Golden Snack")
        self.assertEqual(record["brand"], "Golden Snack")
        self.assertEqual(record["category"], "Food")
        self.assertEqual(record["batch_no"], "SN2609")
        self.assertIn("Benzoic", record["hazard_substance"])

    def test_parses_alert_pdf_text_into_record(self):
        source = source_for("Myanmar FDA")
        text = (FIXTURES / "myanmar_alert.txt").read_text(encoding="utf-8")
        record = sync.parse_myanmar_alert_text(
            text,
            source=source,
            source_url="https://www.fda.gov.mm/wp-content/uploads/2026/11/ShweNyarThu-1.pdf",
            title="ဈေးကွက်မှပြန်လည်ရုပ်သိမ်းစေခြင်း သတိပေးချက်",
            recall_date="November 19, 2026",
        )
        self.assertIsNotNone(record)
        self.assert_record_contract(record)
        self.assertEqual(record["product_name"], "Shwe Nyar Thu Whitening Cream")
        self.assertEqual(record["registration_no"], "NOT230104567K")
        self.assertEqual(record["batch_no"], "SNT2609B")
        self.assertEqual(record["category"], "Cosmetic")
        self.assertEqual(record["recall_date"], "2026-11-19")


class CategoryInferenceTests(unittest.TestCase):
    def test_agency_boilerplate_and_injection_water_do_not_force_food(self):
        title = (
            "FDA Advisory No.2026-1786-A || Babala sa Publiko Tungkol sa Pagbili at "
            "Paggamit ng Illegally Diverted at Hindi Rehistradong Gamot "
            "“Rabies Vaccine ... and Sterile Water for Injections IP”"
        )
        description = (
            "Pinapayuhan ng Food and Drug Administration (FDA) ang publiko laban sa "
            "paggamit ng hindi rehistradong gamot. The post first appeared on Food and "
            "Drug Administration."
        )
        self.assertEqual(
            sync.infer_category(title, description, default="Medicine"), "Medicine"
        )
        self.assertEqual(
            sync.infer_category("Test Glow Night Cream", "Merkuri", default="Medicine"),
            "Cosmetic",
        )
        self.assertEqual(
            sync.infer_category(
                "VitaKids Infant Milk Formula", "Cronobacter", default="Medicine"
            ),
            "Food",
        )


class SyncStatusHelperTests(unittest.TestCase):
    def test_last_success_helper_reads_global_and_per_source_values(self):
        status = {
            "last_success_unix": 1700000000,
            "sources": {
                "Malaysia NPRA": {
                    "status": "ok",
                    "last_success_unix": 1700000100,
                    "source_url": "https://example.test",
                    "errors": [],
                }
            },
        }
        self.assertEqual(sync.previous_last_success(status), 1700000000)
        self.assertEqual(
            sync.previous_last_success(status, source_for("Malaysia NPRA")), 1700000100
        )
        self.assertIsNone(sync.previous_last_success(None))
        self.assertIsNone(sync.previous_last_success(status, source_for("Singapore HSA")))

    def test_atomic_write_json_replaces_file(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "status.json"
            sync.atomic_write_json(path, {"status": "ok", "last_run_unix": 1})
            self.assertEqual(json.loads(path.read_text()), {"status": "ok", "last_run_unix": 1})
            sync.atomic_write_json(path, {"status": "error", "last_run_unix": 2})
            self.assertEqual(json.loads(path.read_text()), {"status": "error", "last_run_unix": 2})
            leftovers = list(Path(directory).glob("*.tmp"))
            self.assertEqual(leftovers, [])


class SyncRunFailureTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.directory = Path(self.temp.name)
        self.data_path = self.directory / "asean_recalls.json"
        self.status_path = self.directory / "sync_status.json"
        my = source_for("Malaysia NPRA")
        sg = source_for("Singapore HSA")
        self.old_my = sync.build_record(
            source=my,
            product_name="Old My Product",
            hazard="Mercury",
            recall_date="2026-01-01",
            source_url="https://example.test/old-my",
            registration_no="NOT000000001K",
            category="Cosmetic",
        )
        self.old_sg = sync.build_record(
            source=sg,
            product_name="Old SG Product",
            hazard="Contamination",
            recall_date="2026-01-02",
            source_url="https://example.test/old-sg",
            category="Medicine",
        )
        self.fresh_my = sync.build_record(
            source=my,
            product_name="Fresh My Product",
            hazard="Hydroquinone",
            recall_date="2026-02-01",
            source_url="https://example.test/fresh-my",
            registration_no="NOT000000002K",
            category="Cosmetic",
        )
        self.data_path.write_text(
            json.dumps([self.old_my, self.old_sg]), encoding="utf-8"
        )
        self.status_path.write_text(
            json.dumps(
                {
                    "status": "ok",
                    "last_run_unix": 100,
                    "last_success_unix": 111,
                    "errors": [],
                    "sources": {
                        "Malaysia NPRA": {
                            "status": "ok",
                            "last_success_unix": 222,
                            "source_url": my.source_url,
                            "errors": [],
                        },
                        "Singapore HSA": {
                            "status": "ok",
                            "last_success_unix": 444,
                            "source_url": sg.source_url,
                            "errors": [],
                        },
                    },
                }
            ),
            encoding="utf-8",
        )

    def tearDown(self):
        self.temp.cleanup()

    def args(self, *, only, dry_run=False):
        return argparse.Namespace(
            dry_run=dry_run,
            only=only,
            timeout=1,
            max_items=10,
            verbose=False,
            allow_disabled=True,
        )

    def parse_fake(self, source, timeout, max_items):
        if source.agency == "Malaysia NPRA":
            return [self.fresh_my]
        raise sync.ParserError("HTTP 503 from test source")

    def test_partial_failure_keeps_failed_agency_records_and_last_success(self):
        with mock.patch.object(sync, "DATA_FILE", self.data_path), mock.patch.object(
            sync, "STATUS_FILE", self.status_path
        ), mock.patch.object(sync, "parse_source", side_effect=self.parse_fake):
            with self.assertLogs(sync.LOGGER, level="ERROR") as logs:
                summary = sync.run_sync(self.args(only="Malaysia NPRA,Singapore HSA"))

        self.assertTrue(summary["wrote_data"])
        self.assertEqual(summary["status"]["status"], "partial")
        self.assertEqual(summary["status"]["last_success_unix"], 111)
        self.assertEqual(
            summary["status"]["sources"]["Singapore HSA"]["last_success_unix"], 444
        )
        self.assertTrue(
            any("Singapore HSA" in error for error in summary["status"]["errors"])
        )
        self.assertEqual(
            summary["status"]["sources"]["Singapore HSA"]["outcome"], "error"
        )
        self.assertEqual(summary["status"]["alerts"][0]["type"], "source_error")
        self.assertTrue(any("outcome=error" in message for message in logs.output))
        records = json.loads(self.data_path.read_text(encoding="utf-8"))
        products = {record["product_name"] for record in records}
        self.assertIn("Fresh My Product", products)
        self.assertIn("Old SG Product", products)
        self.assertNotIn("Old My Product", products)

    def test_zero_record_source_is_success_and_replaces_old_records(self):
        def parse_zero_records(source, timeout, max_items):
            if source.agency == "Malaysia NPRA":
                return []
            raise sync.ParserError("HTTP 503 from test source")

        with mock.patch.object(sync, "DATA_FILE", self.data_path), mock.patch.object(
            sync, "STATUS_FILE", self.status_path
        ), mock.patch.object(sync, "parse_source", side_effect=parse_zero_records):
            with self.assertLogs(sync.LOGGER, level="WARNING") as logs:
                summary = sync.run_sync(self.args(only="Malaysia NPRA,Singapore HSA"))

        self.assertTrue(summary["wrote_data"])
        self.assertEqual(summary["status"]["status"], "partial")
        self.assertIn("Malaysia NPRA", summary["successful"])
        self.assertNotIn("Malaysia NPRA", summary["failed"])
        self.assertEqual(
            summary["status"]["sources"]["Malaysia NPRA"]["status"], "ok"
        )
        self.assertEqual(
            summary["status"]["sources"]["Malaysia NPRA"]["outcome"], "zero_records"
        )
        self.assertEqual(
            summary["status"]["alerts"][0]["type"], "zero_record_success"
        )
        self.assertTrue(any("outcome=zero_records" in message for message in logs.output))
        self.assertEqual(
            summary["status"]["sources"]["Malaysia NPRA"]["records"], 0
        )
        self.assertEqual(
            summary["status"]["sources"]["Malaysia NPRA"]["last_success_unix"],
            summary["status"]["last_run_unix"],
        )
        records = json.loads(self.data_path.read_text(encoding="utf-8"))
        products = {record["product_name"] for record in records}
        self.assertNotIn("Old My Product", products)
        self.assertIn("Old SG Product", products)

    def test_all_failed_run_never_wipes_data_and_preserves_global_success(self):
        before = self.data_path.read_bytes()
        with mock.patch.object(sync, "DATA_FILE", self.data_path), mock.patch.object(
            sync, "STATUS_FILE", self.status_path
        ), mock.patch.object(
            sync,
            "parse_source",
            side_effect=sync.ParserError("simulated source outage"),
        ):
            summary = sync.run_sync(self.args(only=None))

        self.assertFalse(summary["wrote_data"])
        self.assertEqual(self.data_path.read_bytes(), before)
        self.assertEqual(summary["status"]["status"], "error")
        self.assertEqual(summary["status"]["last_success_unix"], 111)

    def test_dry_run_writes_neither_data_nor_status(self):
        data_before = self.data_path.read_bytes()
        status_before = self.status_path.read_bytes()
        with mock.patch.object(sync, "DATA_FILE", self.data_path), mock.patch.object(
            sync, "STATUS_FILE", self.status_path
        ), mock.patch.object(sync, "parse_source", side_effect=self.parse_fake):
            summary = sync.run_sync(
                self.args(only="Malaysia NPRA,Singapore HSA", dry_run=True)
            )

        self.assertTrue(summary["dry_run"])
        self.assertFalse(summary["wrote_data"])
        self.assertEqual(self.data_path.read_bytes(), data_before)
        self.assertEqual(self.status_path.read_bytes(), status_before)


if __name__ == "__main__":
    unittest.main()
