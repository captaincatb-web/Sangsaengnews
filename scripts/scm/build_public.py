"""Build the published SCM pilot view from reviewed CSVs."""
import csv
import json
import re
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
    used_sources = set()

    def citations(key_list):
        keys = dict.fromkeys(key_list.split("|"))
        used_sources.update(keys)
        return [sources[key] for key in keys]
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
        "asOf": max(sources[key]["collected_on"] for key in used_sources),
        "companies": companies,
        "relationships": relationships,
        "structure": industry_structure(sources),
        "hyundaiDirectory": hyundai_directory(companies, relationships, citations),
        "hyundaiOpenDart": hyundai_open_dart(),
    }


def hyundai_open_dart():
    """Accept only 2025 observations with receipts from the public OpenDART snapshot."""
    dart_viewer = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
    records = []
    seen = set()
    for row in read("hyundai-dart-2025.csv"):
        ticker = row["ticker"]
        if not re.fullmatch(r"\d{6}", ticker) or ticker in seen or row["year"] != "2025":
            raise ValueError(f"Invalid Hyundai OpenDART record: {ticker}")
        seen.add(ticker)
        filing = bool(row["annual_receipt"])
        financial = row["cfs_status"] == "verified"
        for verified, field, url in ((filing, "annual_receipt", "annual_url"), (financial, "cfs_receipt", "cfs_url")):
            receipt = row[field]
            if verified and (not re.fullmatch(r"\d{14}", receipt) or row[url] != dart_viewer + receipt):
                raise ValueError(f"Invalid Hyundai OpenDART source: {ticker}")
        revenue = int(row["cfs_revenue_krw"]) if financial else None
        if financial and revenue <= 0:
            raise ValueError(f"Invalid Hyundai OpenDART revenue: {ticker}")
        records.append({
            "name": row["company"], "ticker": ticker, "filingListed": filing,
            "annualUrl": row["annual_url"] if filing else None,
            "financialUrl": row["cfs_url"] if financial else None, "revenue": revenue,
        })
    return records


def hyundai_directory(companies, relationships, citations):
    """Trace reported transactions to Hyundai without revisiting a company within a path."""
    oem = "005380"
    names = {oem: "현대자동차"}
    incoming = {}
    dart_viewer = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
    text_checks = {}
    if (DATA / "hyundai-dart-text-check.csv").exists():
        for row in read("hyundai-dart-text-check.csv"):
            receipts = [row[field] for field in ("supplier_receipt", "buyer_receipt")]
            if any(r != "N/A" and not re.fullmatch(r"\d{14}", r) for r in receipts):
                raise ValueError(f"Invalid DART text check receipt: {row['supplier']} → {row['buyer']}")
            text_checks[(row["supplier_ticker"], row["buyer_ticker"])] = {
                "result": row["result"], "note": row["review_note"], "checkedOn": row["checked_on"],
                "supplierUrl": dart_viewer + receipts[0] if receipts[0] != "N/A" else None,
                "buyerUrl": dart_viewer + receipts[1] if receipts[1] != "N/A" else None,
            }

    def add(supplier, ticker, buyer, product, note, evidence_sources):
        if len(ticker) != 6 or not ticker.isdigit() or ticker == buyer or not evidence_sources:
            raise ValueError(f"Invalid Hyundai structure edge: {ticker} → {buyer}")
        if ticker in names and names[ticker] != supplier:
            raise ValueError(f"Inconsistent Hyundai supplier name: {ticker}")
        names[ticker] = supplier
        edges = incoming.setdefault(buyer, {})
        if ticker in edges:
            raise ValueError(f"Duplicate Hyundai structure edge: {ticker} → {buyer}")
        edges[ticker] = {"product": product, "note": note, "sources": evidence_sources,
                         "dartText": text_checks.get((ticker, buyer))}

    for company in companies:
        if company["industry"] == "automotive":
            add(company["name"], company["ticker"], oem, company["products"], company["evidence"], company["supplySources"])
    for edge in relationships:
        if edge["industry"] == "automotive":
            add(edge["supplier"], edge["supplierTicker"], edge["buyerTicker"], edge["product"], edge["note"], edge["sources"])
    for row in read("hyundai-structure-edges.csv"):
        add(row["supplier"], row["supplier_ticker"], row["buyer_ticker"], row["product"], row["evidence"], citations(row["source_ids"]))

    frontier = [(oem,)]
    result = []
    reached = set()
    for tier in range(1, 4):
        candidates = {}
        next_paths = []
        for path in frontier:
            buyer = path[0]
            for supplier in incoming.get(buyer, {}):
                if supplier in path:
                    continue
                new_path = (supplier, *path)
                next_paths.append(new_path)
                reached.add((supplier, buyer))
                entry = candidates.setdefault(supplier, {"name": names[supplier], "ticker": supplier, "paths": []})
                entry["paths"].append([
                    {"from": names[start], "to": names[end], **incoming[end][start]}
                    for start, end in zip(new_path, new_path[1:])
                ])
        result.append({"tier": tier, "companies": sorted(candidates.values(), key=lambda company: company["name"])})
        frontier = next_paths
    if any((supplier, buyer) not in reached for buyer, edges in incoming.items() for supplier in edges):
        raise ValueError("Hyundai evidence includes an edge outside the verified Tier 1–3 paths")
    return result


TIERS = {"1", "2-3", "1-3", "1+2", "1-2", "1 vs 2-3", "전체"}


def industry_structure(sources):
    """산업별 공급망 구조(① 1~3차 규모·연결): 공식 보고서·통계의 공개 수치만. 정의가 다른 수치는 정의를 함께 싣는다."""
    rows, seen = [], set()
    for row in read("industry-structure.csv"):
        if row["metric_id"] in seen or row["industry"] not in ("semiconductor", "automotive") or row["tier"] not in TIERS:
            raise ValueError(f"Invalid SCM structure row: {row['metric_id']}")
        seen.add(row["metric_id"])
        if row["value"] == "N/A":
            values = None
        else:
            parts = row["value"].split("|")
            if not all(part.isdigit() for part in parts):
                raise ValueError(f"Non-numeric SCM structure value: {row['metric_id']}")
            values = [int(part) for part in parts]
        keys = list(dict.fromkeys(row["source_ids"].split("|")))
        missing = [key for key in keys if key not in sources]
        if missing:
            raise ValueError(f"Unknown SCM structure source {missing} in {row['metric_id']}")
        rows.append({
            "id": row["metric_id"], "industry": row["industry"], "scope": row["scope"], "tier": row["tier"],
            "metric": row["metric"], "values": values, "unit": row["unit"], "year": row["year"],
            "definition": row["definition"], "verification": row["verification"], "note": row["notes"],
            "sources": [sources[key] for key in keys],
        })
    return rows


if __name__ == "__main__":
    DESTINATION.write_text(json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    shutil.copyfile(DATA / "upstream-relationships.csv", DESTINATION.with_name("scm-relationships.csv"))
