#!/usr/bin/env python3
"""Export public fields from the fixed G7 listing review for GitHub Pages."""

import json
import re
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "review" / "listing-review-g7.json"
OUTPUT = ROOT / "site" / "data" / "listing-review-g7.json"
ORDER = {
    status: index for index, status in enumerate((
        "DELISTED_CONFIRMED", "DELISTING_CANDIDATE", "FAILED", "SKIPPED", "UNLISTED", "LISTED",
    ))
}


def public_review(report: dict) -> dict:
    if report["group"] != "g7":
        raise ValueError("Expected the G7 listing review")
    checked_at = datetime.fromisoformat(report["checked_at"])
    if checked_at.utcoffset() is None:
        raise ValueError("The review timestamp must include a time zone")

    rows = []
    for company in report["items"]:
        name, corp, status = (company[key] for key in ("name", "corp", "status"))
        if not name.strip() or not re.fullmatch(r"[0-9]{8}", corp) or status not in ORDER:
            raise ValueError("Invalid company in the G7 listing review")
        row = {"name": name, "corp": corp, "status": status}
        stock = company.get("dart_stock") or company.get("stock") or ""
        if re.fullmatch(r"[0-9A-Z]{6}", stock):
            row["stock"] = stock
        kind_listed = company.get("kind_listed")
        if isinstance(kind_listed, bool):
            row["kind_listed"] = kind_listed
        history = company.get("kind_delisted")
        if history and status in {"DELISTED_CONFIRMED", "DELISTING_CANDIDATE"}:
            row["delisted_on"] = date.fromisoformat(history["date"]).isoformat()
        filings = company.get("filings_365d")
        if type(filings) is int and filings > 0:
            row["filings_365d"] = filings
        rows.append(row)

    rows.sort(key=lambda row: (ORDER[row["status"]], row["name"]))
    return {"checked_at": checked_at.isoformat(), "items": rows}


def main() -> None:
    report = {"checked_at": None, "items": []}
    if SOURCE.is_file():
        report = public_review(json.loads(SOURCE.read_text(encoding="utf-8")))
    OUTPUT.write_text(json.dumps(report, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Public G7 listing review: {len(report['items'])} companies")


if __name__ == "__main__":
    main()
