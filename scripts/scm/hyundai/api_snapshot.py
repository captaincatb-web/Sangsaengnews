"""Verify the 2025 public Hyundai SCM sample using authenticated OpenDART."""
import argparse
import csv
import os
from pathlib import Path
import re
import sqlite3
import xml.etree.ElementTree as ET

from collect import CollectionError, Dart, DART_VIEWER, now, xml_from_zip, YEAR

# OEM plus the two existing direct-dependence observations and the recent disclosures.
TARGETS = {
    "005380": "현대자동차",
    "012330": "현대모비스",
    "011210": "현대위아",
    "018880": "한온시스템",
    "019540": "일지테크",
    "024910": "경창산업",
    "170030": "현대공업",
    "033530": "에스제이지세종",
}
FIELDS = (
    "ticker", "company", "corp_code", "year", "annual_receipt", "annual_url",
    "document_status", "cfs_revenue_krw", "cfs_receipt", "cfs_url", "cfs_status", "collected_on",
)


def safe_status(exc):
    match = re.fullmatch(r"OpenDART status ([0-9]{3})", str(exc))
    return "API_" + match[1] if match else "unavailable"


def snapshot(dart):
    with sqlite3.connect(":memory:") as db:
        db.row_factory = sqlite3.Row
        db.execute("CREATE TABLE companies(ticker TEXT PRIMARY KEY, corp_code TEXT, corp_code_url TEXT)")
        db.executemany("INSERT INTO companies(ticker) VALUES (?)", ((code,) for code in TARGETS))
        dart.match(db)
        identities = dict(db.execute("SELECT ticker,corp_code FROM companies"))
    if identities["005380"] != "00164742":
        raise CollectionError("unexpected Hyundai Motor identity")
    for ticker, company in TARGETS.items():
        code = identities[ticker]
        result = dict.fromkeys(FIELDS, "")
        result.update(ticker=ticker, company=company, corp_code=code or "", year=YEAR, collected_on=now()[:10])
        result["document_status"] = result["cfs_status"] = "identity_unavailable"
        if not code:
            yield result
            continue
        try:
            receipt = dart.latest_report(code)
            if not re.fullmatch(r"\d{14}", receipt):
                raise CollectionError("invalid annual receipt")
            result.update(annual_receipt=receipt, annual_url=DART_VIEWER + receipt)
            ET.fromstring(xml_from_zip(dart.data("document.xml", rcept_no=receipt)))
            result["document_status"] = "verified"
        except (CollectionError, ET.ParseError, OSError, ValueError) as exc:
            result["document_status"] = safe_status(exc)
        try:
            result["cfs_status"] = "not_reported"
            for basis, receipt, values in dart.finances(code):
                amount = values["revenue_krw"]
                if basis == "CFS" and amount is not None and amount > 0 and re.fullmatch(r"\d{14}", receipt):
                    result.update(cfs_revenue_krw=amount, cfs_receipt=receipt, cfs_url=DART_VIEWER + receipt, cfs_status="verified")
        except (CollectionError, ET.ParseError, OSError, ValueError) as exc:
            result["cfs_status"] = safe_status(exc)
        yield result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        rows = list(snapshot(Dart(os.getenv("DART_API_KEY"), max_calls=40)))
    except (CollectionError, ET.ParseError, OSError, ValueError) as exc:
        parser.exit(1, "OpenDART snapshot unavailable (" + safe_status(exc) + ").\n")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print("2025 annual report XML verified:", sum(row["document_status"] == "verified" for row in rows), "/", len(rows))
    print("2025 consolidated revenue verified:", sum(row["cfs_status"] == "verified" for row in rows), "/", len(rows))


if __name__ == "__main__":
    main()
