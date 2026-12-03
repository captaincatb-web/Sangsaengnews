"""Build the published SCM pilot view from reviewed CSVs."""
import csv
import json
import shutil
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "scm"
DESTINATION = ROOT / "site" / "data" / "scm-pilot.json"


def read(name):
    with (DATA / name).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def index_by_year(rows):
    index = {}
    for row in rows:
        key = (row["company_id"], row["fiscal_year"])
        if key in index:
            raise ValueError(f"Duplicate SCM observation: {key}")
        index[key] = row
    return index


def number(value):
    return None if value == "N/A" else int(value)


def build():
    financials = index_by_year(read("tier1-financials.csv"))
    sales = index_by_year(read("tier1-oem-sales.csv"))
    references = index_by_year(read("reference-disclosures.csv"))
    sources = {row["source_id"]: row for row in read("sources.csv")}
    companies = []

    def citations(key_list):
        return [sources[key] for key in dict.fromkeys(key_list.split("|"))]
    for edge in read("tier1-supply-chain.csv"):
        company = edge["company_id"]
        reporting = [financials[company, year] for year in ("2025", "2024")]
        measured = sales[company, "2025"]
        reference = references[company, "2025"]
        if (edge["tier"], edge["transaction"], edge["verification"], edge["observed_year"]) != ("1", "direct", "verified", "2025"):
            raise ValueError(f"Unverified or out-of-scope SCM edge: {edge['edge_id']}")
        if measured["edge_id"] != edge["edge_id"] or measured["is_estimate"] != "false":
            raise ValueError(f"Invalid or estimated observation for {company}")
        if any(row["accounting_basis"] != "consolidated" for row in reporting):
            raise ValueError(f"Unexpected accounting basis for {company}")

        revenue = number(measured["oem_sales_krw"])
        denominator = number(measured["denominator_krw"])
        percent = None if measured["dependency_pct"] == "N/A" else Decimal(measured["dependency_pct"])
        if percent is None:
            if revenue is not None:
                raise ValueError(f"Missing ratio for {company}")
        elif (measured["grade"] != "A" or not denominator or revenue is None
              or not 0 <= revenue <= denominator or abs(percent - Decimal(revenue) * 100 / denominator) > Decimal("0.00005")):
            raise ValueError(f"Invalid OEM ratio for {company}")

        companies.append({
            "name": edge["company"],
            "ticker": edge["ticker"],
            "industry": edge["industry"],
            "products": edge["products"],
            "evidence": edge["evidence"],
            "supplySources": citations(edge["source_ids"]),
            "financials": {
                row["fiscal_year"]: number(row["revenue_krw"]) for row in reporting
            },
            "financialScope": reporting[0]["revenue_scope"],
            "financialSources": citations("|".join(row["source_id"] for row in reporting)),
            "oem": {
                "grade": measured["grade"],
                "amount": revenue,
                "base": denominator if percent is not None else None,
                "percent": float(percent) if percent is not None else None,
                "scope": measured["measurement_scope"] if percent is not None else None,
                "note": measured["notes"],
                "sources": citations(measured["numerator_source_id"]),
                "baseSources": citations(measured["denominator_source_id"]) if percent is not None else [],
            },
            "reference": {
                "label": reference["reported_customer_or_scope"],
                "amount": number(reference["amount_krw"]),
                "note": reference["notes"],
                "sources": citations(reference["source_id"]),
            },
        })

    if not companies or len({company["ticker"] for company in companies}) != len(companies):
        raise ValueError("SCM pilot must contain unique listed companies")
    buyers = {company["ticker"]: company for company in companies}
    relationships = []
    seen = set()
    for row in read("upstream-relationships.csv"):
        key = (row["supplier_ticker"], row["buyer_ticker"])
        if key in seen or row["supplier_ticker"] == row["buyer_ticker"]:
            raise ValueError(f"Invalid SCM upstream edge: {key}")
        seen.add(key)
        buyer = buyers[row["buyer_ticker"]]
        share = None if row["buyer_share_pct"] == "N/A" else float(row["buyer_share_pct"])
        amount = number(row["amount_krw"])
        if (share is not None and (not 0 <= share <= 100 or amount is None)
                or amount is not None and amount <= 0):
            raise ValueError(f"Invalid reported transaction for {key}")
        relationships.append({
            "supplier": row["supplier"],
            "supplierTicker": row["supplier_ticker"],
            "buyer": buyer["name"],
            "buyerTicker": buyer["ticker"],
            "industry": buyer["industry"],
            "product": row["product"],
            "evidenceType": row["evidence_type"],
            "amount": amount,
            "amountScope": row["amount_scope"],
            "share": share,
            "shareScope": row["buyer_share_scope"],
            "note": row["notes"],
            "sources": citations(row["source_ids"]),
        })

    return {
        "asOf": max(row["collected_on"] for row in sources.values()),
        "companies": companies,
        "relationships": relationships,
    }


if __name__ == "__main__":
    DESTINATION.write_text(json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    shutil.copyfile(DATA / "upstream-relationships.csv", DESTINATION.with_name("scm-relationships.csv"))
