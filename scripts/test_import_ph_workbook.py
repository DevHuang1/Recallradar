import hashlib
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT / "scrapers"))

import import_ph_workbook as importer  # noqa: E402
import sync_recalls as sync  # noqa: E402


def make_workbook(path: Path, rows: list[tuple[str, str, str, str]]) -> None:
    def esc(value: str) -> str:
        return (
            value.replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace('"', "&quot;")
        )

    all_rows = [("View", "Date Posted", "Product Name", "Advisory Number", "Category")]
    all_rows.extend(("View", date, product, advisory, category) for date, product, advisory, category in rows)
    xml_rows = []
    for index, values in enumerate(all_rows, start=1):
        cells = []
        for col, value in zip("ABCDE", values):
            cells.append(
                f'<c r="{col}{index}" t="inlineStr"><is><t>{esc(value)}</t></is></c>'
            )
        xml_rows.append(f'<row r="{index}">{"".join(cells)}</row>')
    sheet = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'<sheetData>{"".join(xml_rows)}</sheetData></worksheet>'
    )
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("xl/worksheets/sheet1.xml", sheet)


def make_record(**overrides) -> dict:
    base = sync.build_record(
        source=importer.PH_SOURCE,
        product_name="Existing Product",
        hazard="Unregistered or unnotified product",
        recall_date="2024-01-02",
        source_url="https://www.fda.gov.ph/fda-advisory-no-2024-0001-existing-product/",
        category="Food",
    )
    assert base is not None
    base.update(overrides)
    return base


def write_manifest(root: Path, records: list[dict]) -> Path:
    data_root = root / "data"
    snap = data_root / "snapshots" / "snap-test"
    live = data_root / "live"
    snap.mkdir(parents=True)
    live.mkdir(parents=True)
    payload = "".join(
        json.dumps(record, sort_keys=True, ensure_ascii=False) + "\n" for record in records
    ).encode("utf-8")
    (snap / "records.jsonl").write_bytes(payload)
    manifest = {
        "manifest_id": "manifest-test",
        "status": "ok",
        "files": [
            {
                "path": "snapshots/snap-test/records.jsonl",
                "sha256": hashlib.sha256(payload).hexdigest(),
                "row_count": len(records),
            }
        ],
    }
    manifest_path = live / "active_manifest.json"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    return manifest_path


class WorkbookParsingTests(unittest.TestCase):
    def test_parse_advisory_variants_and_rescue(self):
        self.assertEqual(
            importer.parse_advisory("FDA Advisory No.2025-0080"),
            ("2025-80", "", None),
        )
        self.assertEqual(
            importer.parse_advisory("FDA Advisory No.2025-0080-A"),
            ("2025-80", "A", None),
        )
        self.assertEqual(
            importer.parse_advisory(
                "FDA Advisory No.2024-1044 NEUROTECH Brain Memory Booster"
            ),
            ("2024-1044", "", None),
        )
        self.assertEqual(
            importer.parse_advisory(
                "", "FDA Advisory No.2022-1155 DERMEIREN SHEA BUTTER"
            ),
            ("2022-1155", "", "DERMEIREN SHEA BUTTER"),
        )
        self.assertEqual(importer.parse_advisory("FDA Advisory No.202-1272"), (None, "", None))

    def test_workbook_dedupe_suffix_and_skip_invalid(self):
        rows = [
            {
                "row": 2,
                "date": "01/12/2025",
                "product_name": "Good Product",
                "advisory_no": "FDA Advisory No.2024-1724",
                "category": "Food Advisories",
            },
            {
                "row": 3,
                "date": "01/12/2025",
                "product_name": "good product",
                "advisory_no": "FDA Advisory No.2024-1724-A",
                "category": "Food Advisories",
            },
            {
                "row": 4,
                "date": "01/01/1970",
                "product_name": "Tiada gambar ditemui",
                "advisory_no": "FDA Advisory No.2024-1725",
                "category": "Cosmetic Advisories",
            },
            {
                "row": 5,
                "date": "01/01/1970",
                "product_name": "Bad Number",
                "advisory_no": "FDA Advisory No.202-1272",
                "category": "Cosmetic Advisories",
            },
            {
                "row": 6,
                "date": "05/06/2025",
                "product_name": "FDA Advisory No.2022-1155 Embedded Product",
                "advisory_no": "",
                "category": "COVID19-Related|Device Advisories",
            },
        ]
        groups, report = importer.parse_workbook_rows(rows)
        self.assertEqual(set(groups), {"2024-1724", "2022-1155"})
        group = groups["2024-1724"]
        self.assertEqual(len(group), 1)
        row = next(iter(group.values()))
        self.assertEqual(row["suffix"], "A")
        self.assertEqual(row["workbook_date"], "2025-12-01")
        rescued = next(iter(groups["2022-1155"].values()))
        self.assertEqual(rescued["product_name"], "Embedded Product")
        self.assertEqual(rescued["category"], "Medical Devices")
        self.assertEqual(report["stats"]["skipped_placeholder"], 1)
        self.assertEqual(report["stats"]["skipped_invalid_advisory"], 1)
        self.assertEqual(report["stats"]["duplicate_rows"], 1)

    def test_category_mapping(self):
        self.assertEqual(importer.map_category("Food Advisories"), "Food")
        self.assertEqual(importer.map_category("Drugs Advisories"), "Medicine")
        self.assertEqual(importer.map_category("Cosmetic Advisories"), "Cosmetic")
        self.assertEqual(importer.map_category("Device Advisories"), "Medical Devices")
        self.assertEqual(
            importer.map_category("COVID19-Related|Device Advisories"), "Medical Devices"
        )
        self.assertIsNone(importer.map_category("General Advisories"))
        self.assertIsNone(importer.map_category(""))


class MatchingTests(unittest.TestCase):
    def test_phrase_match_rejects_generic_ingredient_overlap(self):
        self.assertIsNone(
            importer.phrase_match_kind(
                importer.clean_phrase("SHAPES BAKESHOP Peanut Butter Oven Baked"),
                importer.clean_phrase("JOEPITS Peanuts Spicy"),
            )
        )

    def test_phrase_match_accepts_same_product_variants(self):
        self.assertEqual(
            importer.phrase_match_kind(
                importer.clean_phrase("COLMAN'S Tartare Sauce"),
                importer.clean_phrase("COLMAN’S Tartare Sauce"),
            ),
            "exact",
        )
        self.assertEqual(
            importer.phrase_match_kind(
                importer.clean_phrase("ORGANIC NONI SOAP"),
                importer.clean_phrase("and Use of Unauthorized Cosmetic ORGANIC NONI SOAP"),
            ),
            "wb_in_existing",
        )

    def test_inherited_warning_prefix_cleanup_is_conservative(self):
        self.assertEqual(
            importer.clean_inherited_product_name(
                "and Use of Unnotified Cosmetic ARIBEN SOAP"
            ),
            "ARIBEN SOAP",
        )
        self.assertEqual(
            importer.clean_inherited_product_name(
                "and Consumption of the Unregistered Food Product “GUMMIOLOGY Probiotic"
            ),
            "GUMMIOLOGY Probiotic",
        )
        self.assertEqual(
            importer.clean_inherited_product_name(
                "and Use of the Non-Compliant Cosmetic Product ” CRYSTALDERM SOAP “"
            ),
            "CRYSTALDERM SOAP",
        )
        self.assertEqual(
            importer.clean_inherited_product_name(
                "and Use of the following Unauthorized Cosmetic Products:"
            ),
            "and Use of the following Unauthorized Cosmetic Products:",
        )
        self.assertEqual(
            importer.clean_inherited_product_name("THE ORDINARY Niacinamide 10%"),
            "THE ORDINARY Niacinamide 10%",
        )

    def test_generic_notice_detection(self):
        self.assertTrue(
            importer.notice_is_generic(
                "and Consumption of the following Unregistered Food Products:",
                "https://www.fda.gov.ph/fda-advisory-no-2020-364-public-health-warning-against-the-purchase-and-consumption-of-the-following-unregistered-food-products/",
            )
        )
        self.assertFalse(
            importer.notice_is_generic(
                "COLMAN’S Tartare Sauce",
                "https://www.fda.gov.ph/fda-advisory-no-2024-1724-public-health-warning-against-the-purchase-and-consumption-of-the-unregistered-food-product-colmans-tartare-sauce/",
            )
        )


class EndToEndTests(unittest.TestCase):
    def test_refresh_replaces_verified_notices_and_never_invents_urls(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            colman_url = (
                "https://www.fda.gov.ph/fda-advisory-no-2024-1724-public-health-"
                "warning-against-the-purchase-and-consumption-of-the-unregistered-"
                "food-product-colmans-tartare-sauce/"
            )
            generic_url = (
                "https://www.fda.gov.ph/fda-advisory-no-2021-0001-public-health-"
                "warning-against-the-purchase-and-consumption-of-the-following-"
                "unregistered-food-products/"
            )
            caffee_url = (
                "https://www.fda.gov.ph/fda-advisory-no-2025-0053-public-health-"
                "warning-against-the-purchase-and-consumption-of-the-unregistered-"
                "food-product-caffee-dvita-matcha-green-tea-drink-mix/"
            )
            joyce_url = (
                "https://www.fda.gov.ph/fda-advisory-no-2025-0052-public-health-"
                "warning-against-the-purchase-and-consumption-of-the-unregistered-"
                "food-product-joyce-salted-peanuts/"
            )
            records = [
                make_record(
                    id="SYNC-PH-OLDCOLMAN0001",
                    product_name="COLMAN’S Tartare Sauce",
                    official_source_url=colman_url,
                    recall_date="2025-01-13",
                    category="Food",
                ),
                make_record(
                    id="SYNC-PH-OLDKEEP00001",
                    product_name="and Use of Unnotified Cosmetic KEEP THIS SOAP",
                    brand="and",
                    official_source_url="https://www.fda.gov.ph/fda-advisory-no-2022-0999-public-health-warning-against-the-purchase-and-use-of-unnotified-cosmetic-keep-this-soap/",
                    recall_date="2022-09-09",
                    category="Cosmetic",
                    hazard_substance="Unregistered or unnotified product",
                ),
                make_record(
                    id="SYNC-PH-OLDGENERIC01",
                    product_name="and Consumption of the following Unregistered Food Products:",
                    brand="and",
                    official_source_url=generic_url,
                    recall_date="2021-05-05",
                    category="Food",
                ),
                make_record(
                    id="SYNC-PH-OLDJOYCE001",
                    product_name="JOYCE Salted Peanuts",
                    official_source_url=joyce_url,
                    recall_date="2025-01-27",
                    category="Food",
                ),
                make_record(
                    id="SYNC-PH-OLDCAFFEE01",
                    product_name="CAFFEE D’VITA Matcha Green Tea Drink Mix",
                    official_source_url=caffee_url,
                    recall_date="2025-01-28",
                    category="Food",
                ),
                make_record(
                    id="SYNC-MY-PLACEHOLDER",
                    agency="Malaysia NPRA",
                    country_code="MY",
                    product_name="Tiada gambar ditemui",
                    official_source_url="https://www.npra.gov.my/example",
                    hazard_substance="Mercury",
                ),
                make_record(
                    id="SYNC-SG-KEEP000001",
                    agency="Singapore HSA",
                    country_code="SG",
                    product_name="Keep This Product",
                    official_source_url="https://www.hsa.gov.sg/announcements/keep",
                    hazard_substance="Recall",
                ),
            ]
            manifest_path = write_manifest(root, records)

            workbook = root / "book.xlsx"
            make_workbook(
                workbook,
                [
                    (
                        "01/12/2025",
                        "COLMAN'S Tartare Sauce",
                        "FDA Advisory No.2024-1724",
                        "Food Advisories",
                    ),
                    (
                        "01/12/2025",
                        "Second Product in Same Notice",
                        "FDA Advisory No.2024-1724-A",
                        "Food Advisories",
                    ),
                    (
                        "05/05/2021",
                        "CLEAN FOOD PRODUCT",
                        "FDA Advisory No.2021-0001",
                        "Food Advisories",
                    ),
                    (
                        "01/12/2025",
                        "CAFFEE D'VITA Matcha Green Tea Drink Mix",
                        "FDA Advisory No.2025-0052",
                        "Food Advisories",
                    ),
                    (
                        "01/12/2025",
                        "Workbook Only Product",
                        "FDA Advisory No.2024-9999",
                        "Food Advisories",
                    ),
                ],
            )
            combined, report = importer.build_import(workbook, manifest_path)

            ids = {record["id"] for record in combined}
            self.assertEqual(len(ids), len(combined))
            by_url: dict[str, list[dict]] = {}
            for record in combined:
                by_url.setdefault(record["official_source_url"], []).append(record)

            self.assertEqual(
                sorted(record["product_name"] for record in by_url[colman_url]),
                ["COLMAN'S Tartare Sauce", "Second Product in Same Notice"],
            )
            self.assertEqual(
                [record["product_name"] for record in by_url[generic_url]],
                ["CLEAN FOOD PRODUCT"],
            )
            self.assertEqual(
                [record["product_name"] for record in by_url[caffee_url]],
                ["CAFFEE D'VITA Matcha Green Tea Drink Mix"],
            )
            self.assertEqual(
                [record["id"] for record in by_url[joyce_url]],
                ["SYNC-PH-OLDJOYCE001"],
            )
            self.assertNotIn("SYNC-PH-OLDCOLMAN0001", ids)
            self.assertNotIn("SYNC-MY-PLACEHOLDER", ids)
            self.assertIn("SYNC-SG-KEEP000001", ids)
            self.assertNotIn("Workbook Only Product", {r["product_name"] for r in combined})
            kept_soap = next(record for record in combined if record["id"] == "SYNC-PH-OLDKEEP00001")
            self.assertEqual(kept_soap["product_name"], "KEEP THIS SOAP")
            self.assertEqual(kept_soap["brand"], "KEEP")
            self.assertIn("https://www.fda.gov.ph/fda-advisory-no-2022-0999-public-health-warning-against-the-purchase-and-use-of-unnotified-cosmetic-keep-this-soap/", {record["official_source_url"] for record in combined})
            self.assertTrue(
                all(
                    record["official_source_url"]
                    in {
                        colman_url,
                        generic_url,
                        caffee_url,
                        joyce_url,
                        "https://www.fda.gov.ph/fda-advisory-no-2022-0999-public-health-warning-against-the-purchase-and-use-of-unnotified-cosmetic-keep-this-soap/",
                        "https://www.npra.gov.my/example",
                        "https://www.hsa.gov.sg/announcements/keep",
                    }
                    for record in combined
                )
            )
            self.assertEqual(report["refresh"]["new_ph_records"], 4)
            self.assertEqual(report["refresh"]["inherited_ph_names_cleaned"], 1)
            self.assertEqual(report["refresh"]["placeholder_records_removed"], 1)
            self.assertEqual(report["plan"]["mapped_cross_base_product"], 1)
            self.assertEqual(report["plan"]["mapped_same_base_generic"], 1)

    def test_manifest_hash_mismatch_refuses_to_load(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest_path = write_manifest(root, [make_record(id="SYNC-PH-ONE")])
            records_path = root / "data" / "snapshots" / "snap-test" / "records.jsonl"
            records_path.write_text(records_path.read_text() + "\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                importer.load_manifest_records(manifest_path)

    def test_manifest_in_manifests_directory_resolves_data_root(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            live_manifest = write_manifest(root, [make_record(id="SYNC-PH-ONE")])
            manifests_dir = root / "data" / "manifests"
            manifests_dir.mkdir()
            archived = manifests_dir / "manifest-old.json"
            archived.write_text(live_manifest.read_text(), encoding="utf-8")
            records, _ = importer.load_manifest_records(archived)
            self.assertEqual(len(records), 1)


if __name__ == "__main__":
    unittest.main()
