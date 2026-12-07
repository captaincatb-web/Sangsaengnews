import io
import json
import sqlite3
import unittest
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

import api_snapshot
import collect


class CollectionTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript((Path(__file__).parent / "schema.sql").read_text())
        self.addCleanup(self.db.close)

    def test_names_numbers_and_codes(self):
        self.assertEqual(collect.normalize("㈜ 현대 자동차"), "현대자동차")
        self.assertNotEqual(collect.normalize("현대자동차"), collect.normalize("현대자동차 인도"))
        self.assertEqual(collect.number("(1,125)"), -1125)
        self.assertEqual(collect.number("0"), 0)
        self.assertIsNone(collect.number("—"))

    def test_open_dart_errors_do_not_log_a_secret(self):
        for status in ("013", "020", "010"):
            with patch.object(collect, "get", return_value=json.dumps({"status": status}).encode()):
                with self.assertRaises(collect.DartStatus) as raised:
                    collect.Dart("secret-value").data("list.json")
                self.assertEqual(raised.exception.code, status)
                self.assertNotIn("secret-value", str(raised.exception))
        with patch.object(collect, "get", return_value=b'<result><status>014</status></result>'):
            with self.assertRaisesRegex(collect.DartStatus, "014"):
                collect.Dart("secret-value").data("document.xml")

    def test_zip_and_unconfirmed_findings(self):
        raw = ('<DOCUMENT><SECTION-1><TITLE>4. 매출 및 수주상황</TITLE>'
               '<TABLE><TR><TD>현대차그룹 30%</TD></TR></TABLE></SECTION-1></DOCUMENT>').encode()
        output = io.BytesIO()
        with ZipFile(output, "w") as archive:
            archive.writestr("document.xml", raw)
        item = collect.xml_from_zip(output.getvalue())
        scopes = {scope for _, scope, _ in collect.parser_findings(item)}
        self.assertIn("hyundai_group", scopes)
        self.assertEqual(self.db.execute("SELECT count(*) FROM transactions").fetchone()[0], 0)

    def test_snapshot_keeps_consolidated_accounts_and_annual_receipts_distinct(self):
        report = "20260318001394"
        financial = "20260319001394"
        zipped = io.BytesIO()
        with ZipFile(zipped, "w") as archive:
            archive.writestr("report.xml", "<DOCUMENT/>")
        archive = zipped.getvalue()

        test = self

        class FakeDart:
            def match(self, db):
                test.assertEqual(db.execute("SELECT ticker FROM companies").fetchone()["ticker"], "005380")
                db.execute("UPDATE companies SET corp_code='00164742' WHERE ticker='005380'")

            def latest_report(self, code):
                return report

            def data(self, endpoint, **params):
                return archive

            def finances(self, code):
                yield "OFS", report, {"revenue_krw": 25}
                yield "CFS", financial, {"revenue_krw": 100}

        with patch.object(api_snapshot, "TARGETS", {"005380": "현대자동차"}):
            row, = list(api_snapshot.snapshot(FakeDart()))
        self.assertEqual((row["document_status"], row["annual_receipt"]), ("verified", report))
        self.assertEqual((row["cfs_status"], row["cfs_receipt"], row["cfs_revenue_krw"]), ("verified", financial, 100))

    def test_attribution_rejects_group_and_mixed_basis(self):
        for ticker in ("000001", "000002", collect.OEM):
            self.db.execute("INSERT INTO companies(ticker,name) VALUES(?,?)", (ticker, ticker))
        def trade(seller, buyer, scope, basis, amount, kind):
            self.db.execute("INSERT INTO transactions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                            (seller, buyer, 2025, scope, basis, "item", "example",
                             amount, 100, None, "https://example.com/report", "notes", kind))

        allowed = "verified_ofs_full_year_total_sales"
        trade("000001", "000002", "OTHER_LEGAL", "OFS", 30, allowed)
        trade("000002", collect.OEM, "HMC_LEGAL", "CFS", 50, allowed)
        trade("000002", collect.OEM, "HMC_SUBS", "OFS", 50, allowed)
        self.assertEqual(collect.attribution(self.db), [])
        trade("000002", collect.OEM, "HMC_LEGAL", "OFS", 50, allowed)
        self.assertEqual(collect.attribution(self.db)[0]["attributed_ratio"], 0.15)
        self.assertEqual(collect.attribution(self.db, "CFS"), [])


if __name__ == "__main__":
    unittest.main()
