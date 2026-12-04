"""Resumable 2025 Hyundai SCM collection from public Korean disclosures."""
import argparse
import csv
import hashlib
import io
import json
import os
import re
import sqlite3
import time
import unicodedata
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4
from zipfile import ZipFile
from zoneinfo import ZoneInfo

from lxml import html
from openpyxl import Workbook

CWD = Path(__file__).resolve().parent
ROOT = CWD.parents[2]
YEAR = 2025
OEM = "005380"
DART = "https://opendart.fss.or.kr/api/"
DART_VIEWER = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
CODE_SOURCE = "https://opendart.fss.or.kr/guide/detail.do?apiGrpCd=DS001&apiId=2019018"
KRX = "https://kind.krx.co.kr/corpgeneral/corpList.do?method=download"
KAICA = "https://www.kaica.or.kr/business/members.php"
CUSTOMERS = {
    "hyundai_parent": ("현대자동차", re.compile(r"현대자동차|현대차|Hyundai Motor", re.I)),
    "kia_parent": ("기아", re.compile(r"기아(?:자동차|[㈜(])|\bKia\b|(?<![가-힣])기아(?![가-힣])", re.I)),
    "hyundai_mobis": ("현대모비스", re.compile(r"현대모비스|Hyundai Mobis", re.I)),
    "hyundai_group": ("현대차그룹", re.compile(r"현대(?:자동차|차)\s*그룹|현대\s*[·ㆍ/]\s*기아", re.I)),
}
FINANCIAL_ITEMS = {
    "revenue_krw": ({"ifrs-full_Revenue"}, {"매출액", "수익(매출액)", "영업수익"}),
    "operating_income_krw": ({"dart_OperatingIncomeLoss"}, {"영업이익", "영업이익(손실)", "영업손익"}),
    "net_income_krw": ({"ifrs-full_ProfitLoss"}, {"당기순이익", "당기순이익(손실)", "당기순손익", "당기순손실"}),
}

class CollectionError(Exception):
    pass

class DartStatus(CollectionError):
    def __init__(self, code):
        self.code = str(code)
        super().__init__("OpenDART status " + self.code)

def now():
    return datetime.now(ZoneInfo("Asia/Seoul")).isoformat(timespec="seconds")

def normalize(value):
    text = unicodedata.normalize("NFKC", value).casefold()
    text = re.sub(r"주식회사|\(주\)", "", text)
    return re.sub(r"[^\w]", "", text)

def get(url, *, referer=None):
    headers = {"User-Agent": "Mozilla/5.0"}
    if referer:
        headers["Referer"] = referer
    for attempt in range(2):
        try:
            with urlopen(Request(url, headers=headers), timeout=18) as response:
                return response.read()
        except HTTPError as exc:
            issue = f"HTTP {exc.code}"
            if exc.code < 500 or attempt:
                break
        except (TimeoutError, URLError):
            issue = "network timeout or connection failure"
        time.sleep(1)
    raise CollectionError(issue)

def krx_companies(db):
    tree = html.fromstring(get(KRX).decode("euc-kr", errors="replace"))
    rows = []
    for tr in tree.xpath("//tr[td]"):
        fields = [" ".join(td.text_content().split()) for td in tr.xpath("./td")]
        if len(fields) >= 3 and re.fullmatch(r"[0-9A-Z]{6}", fields[2]):
            rows.append((fields[2], fields[0], fields[1], KRX, fields[5]))
    if len(rows) < 2000:
        raise CollectionError(f"KRX population incomplete, {len(rows)} rows")
    db.executemany("""INSERT INTO companies(ticker,name,market,krx_url) VALUES(?,?,?,?)
        ON CONFLICT(ticker) DO UPDATE SET name=excluded.name, market=excluded.market, krx_url=excluded.krx_url""", [row[:4] for row in rows])
    db.executemany("INSERT OR REPLACE INTO listing_evidence VALUES(?,?,?,?,?,?)",
                   ((row[0], row[4], "listed", "first_listed_after_2025" if row[4] > "2025-12-31"
                     else "historical_status_pending", KRX, now()) for row in rows))
    return len(rows)

def kaica_list(db, list_name, cache):
    source = KAICA.replace("members.php", list_name + ".php")
    by_name = name_index(db)
    found, page = set(), 1
    cache.mkdir(parents=True, exist_ok=True)
    while page <= 100:
        query = source + "?" + urlencode({"page": page})
        cached = cache / f"{list_name}-{page}.html"
        raw = cached.read_bytes() if cached.exists() else get(query, referer=source)
        tree = html.fromstring(raw)
        records = []
        for tr in tree.xpath("//tr[td]"):
            tds = tr.xpath("./td")
            cells = [" ".join(td.text_content().split()) for td in tds]
            if len(cells) != 5 or not cells[0].isdigit():
                continue
            detail = urljoin(query, tds[1].xpath("string(.//a/@href)"))
            codes = parse_qs(urlsplit(detail).query).get("no")
            if not codes:
                raise CollectionError(f"KAICA {list_name} page {page}: no detail identifier")
            number, name, location, product, size = cells
            if int(number) in found:
                raise CollectionError(f"KAICA {list_name} page {page}: repeated display number")
            found.add(int(number))
            matches = by_name[normalize(name)]
            ticker = matches[0] if len(matches) == 1 else None
            records.append((list_name, codes[0], int(number), name, location, product, size, page,
                            detail, query, now(), ticker,
                            "unique_name_match" if ticker else "ambiguous" if matches else "unmatched"))
        if not records:
            raise CollectionError(f"KAICA {list_name} page {page}: empty table")
        with db:
            db.executemany("INSERT OR REPLACE INTO universe VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", records)
        if not cached.exists():
            cached.write_bytes(raw)
        if 1 in found:
            break
        page += 1
    if set(range(1, max(found) + 1)) != found:
        raise CollectionError(f"KAICA {list_name}: incomplete sequence")
    with db:
        db.execute("DELETE FROM universe WHERE list_name=? AND page>?", (list_name,page))
    return len(found), page

def name_index(db):
    result = defaultdict(list)
    for row in db.execute("SELECT ticker,name FROM companies WHERE krx_url IS NOT NULL"):
        result[normalize(row["name"])].append(row["ticker"])
    return result

def xml_from_zip(payload, filename=None):
    with ZipFile(io.BytesIO(payload)) as archive:
        candidates = [item for item in archive.infolist() if item.filename.lower().endswith(".xml")]
        if filename:
            candidates = [item for item in candidates if item.filename == filename]
        if not candidates or sum(item.file_size for item in candidates) > 90_000_000:
            raise CollectionError("unexpected or oversized DART ZIP")
        data = archive.read(max(candidates, key=lambda item: item.file_size))
    if b"<!ENTITY" in data.upper():
        raise CollectionError("unexpected XML entity declaration")
    return data

class Dart:
    def __init__(self, key, max_calls=200, as_of=None):
        self.key = key
        self.calls = 0
        self.max_calls = max_calls
        self.as_of = as_of or now()[:10]

    def data(self, endpoint, **params):
        if not self.key:
            raise CollectionError("DART_API_KEY missing")
        if self.calls >= self.max_calls:
            raise DartStatus("local_limit")
        if self.calls:
            time.sleep(0.65)
        self.calls += 1
        url = DART + endpoint + "?" + urlencode({"crtfc_key": self.key, **params})
        payload = get(url)
        if payload.startswith(b"PK"):
            return payload
        try:
            if payload.lstrip().startswith(b"<"):
                status = ET.fromstring(payload).findtext("status")
                raise DartStatus(status) if status else CollectionError("unexpected DART XML response")
            result = json.loads(payload)
        except (ValueError, ET.ParseError) as exc:
            raise CollectionError("unrecognized OpenDART response") from exc
        if result.get("status") != "000":
            raise DartStatus(result.get("status"))
        return result

    def match(self, db):
        payload = self.data("corpCode.xml")
        doc = ET.fromstring(xml_from_zip(payload,"CORPCODE.xml"))
        by_ticker = defaultdict(set)
        for item in doc.findall("list"):
            ticker, code = (item.findtext(key, "").strip() for key in ("stock_code", "corp_code"))
            if ticker and re.fullmatch(r"\d{8}", code):
                by_ticker[ticker].add(code)
        with db:
            for row in db.execute("SELECT ticker FROM companies").fetchall():
                codes = by_ticker[row["ticker"]]
                if len(codes) == 1:
                    db.execute("UPDATE companies SET corp_code=?,corp_code_url=? WHERE ticker=?",
                               (next(iter(codes)), CODE_SOURCE, row["ticker"]))
        return db.execute("SELECT count(*) FROM companies WHERE corp_code IS NOT NULL").fetchone()[0]

    def latest_report(self, code):
        result = self.data("list.json", corp_code=code, bgn_de=str(YEAR + 1) + "0101",
                           end_de=self.as_of.replace("-", ""), last_reprt_at="N", pblntf_detail_ty="A001", page_count=100)
        reports = [row for row in result["list"]
                   if re.search(fr"사업보고서\s*\({YEAR}\.\d\d\)", row["report_nm"])]
        if not reports:
            raise CollectionError(f"no annual report for {YEAR}")
        return max(reports, key=lambda row: row["rcept_no"])["rcept_no"]

    def finances(self, code):
        for basis in ("OFS", "CFS"):
            try:
                payload = self.data("fnlttSinglAcntAll.json", corp_code=code, bsns_year=YEAR,
                                    reprt_code="11011", fs_div=basis)
            except DartStatus as exc:
                if exc.code == "013":
                    continue
                raise
            records = [r for r in payload["list"] if r.get("sj_div") in {"IS", "CIS"} and r.get("currency") == "KRW"]
            values = {}
            selected = []
            for field, (ids, names) in FINANCIAL_ITEMS.items():
                exact = [r for r in records if r.get("account_id") in ids]
                alternatives = [r for r in records if re.sub(r"\s", "", r.get("account_nm", "")) in names]
                rows = exact or alternatives
                amounts = {number(r.get("thstrm_amount")) for r in rows}
                amounts.discard(None)
                if len(amounts) == 1:
                    values[field] = amounts.pop()
                    selected.extend(rows)
                else:
                    values[field] = None
            if not any(value is not None for value in values.values()) and basis == "CFS" and not records:
                continue
            receipts = {r["rcept_no"] for r in selected}
            if len(receipts) != 1:
                raise CollectionError("financial report receipt missing or ambiguous")
            yield basis, next(iter(receipts)), values

def number(value):
    compact = (str(value) if value is not None else "").replace(",", "").replace(" ", "")
    if re.fullmatch(r"\([-+]?\d+\)", compact):
        return -abs(int(compact[1:-1]))
    return int(compact) if re.fullmatch(r"[-+]?\d+", compact) else None

def table_rows(table):
    spans = {}
    for index, tr in enumerate(table.iter("TR"), 1):
        entries = {}
        for col, (text, end) in list(spans.items()):
            if end >= index:
                entries[col] = text
            else:
                del spans[col]
        column = 0
        for td in list(tr):
            if td.tag not in {"TD", "TH", "TE", "TU"}:
                continue
            while column in entries:
                column += 1
            text = " ".join(" ".join(td.itertext()).split())
            colspan = min(100, int(td.get("COLSPAN", "1")))
            rowspan = min(500, int(td.get("ROWSPAN", "1")))
            for cell_column in range(column, column + max(colspan, 1)):
                entries[cell_column] = text
                if rowspan > 1:
                    spans[cell_column] = (text, index + rowspan - 1)
            column += max(colspan, 1)
        yield index, list(dict.fromkeys(entries[col] for col in sorted(entries) if entries[col]))


def parser_findings(raw):
    tree = ET.fromstring(raw)
    reported = set()
    sections = r"사업의 (내용|개요)|주요 제품|매출|수주|재무제표 주석|특수관계자|주요계약|대주주"
    for section in tree.iter():
        title_el = section.find("TITLE")
        if title_el is None:
            continue
        title = "".join(title_el.itertext()).strip()
        if not re.search(sections, title):
            continue
        excerpts = []
        for index, element in enumerate(section.iter("P"), 1):
            excerpts.append((f"{title} · 문단 {index}", " ".join(" ".join(element.itertext()).split())))
        for index, table in enumerate(section.iter("TABLE"), 1):
            for row, values in table_rows(table):
                excerpts.append((f"{title} · 표 {index}, 행 {row}", " | ".join(values)))
        for locator, text in excerpts:
            if not (5 < len(text) < 1800):
                continue
            for scope, (_, pattern) in CUSTOMERS.items():
                match = pattern.search(text)
                if match:
                    reported.add((locator, scope, text[max(0, match.start() - 115):match.end() + 185]))
    return sorted(reported)

def save_report(db, dart, cache, ticker, receipt):
    cache.mkdir(parents=True, exist_ok=True)
    target = cache / (receipt + ".zip")
    payload = target.read_bytes() if target.exists() else dart.data("document.xml", rcept_no=receipt)
    content = xml_from_zip(payload)
    findings = parser_findings(content)
    if not target.exists():
        temporary = target.with_suffix(".tmp")
        temporary.write_bytes(payload)
        temporary.replace(target)
    db.execute("INSERT OR REPLACE INTO documents VALUES(?,?,?,?,?,?)",
               (receipt, ticker, YEAR, DART_VIEWER + receipt, hashlib.sha256(content).hexdigest(), now()))
    db.executemany("INSERT OR IGNORE INTO findings(ticker,receipt,fiscal_year,section,customer_scope,excerpt) VALUES(?,?,?,?,?,?)",
                   ((ticker, receipt, YEAR, *finding) for finding in findings))
    return len(findings)

def progress(db, ticker, task, status, note):
    db.execute("INSERT OR REPLACE INTO progress VALUES(?,?,?,?,?,?)", (ticker, task, YEAR, status, note, now()))

def issue(db, run, task, ticker, exc):
    detail = str(exc) if isinstance(exc, CollectionError) else type(exc).__name__
    db.execute("INSERT INTO issues VALUES(?,?,?,?,?)", (run, task, ticker, detail, now()))
    return detail

def run_batch(db, dart, cache, run, count, priority=None, include_konex=False):
    rows = db.execute("""SELECT c.ticker,c.corp_code,min(t.priority) AS priority
        FROM companies c JOIN targets t USING(ticker)
        WHERE (? OR coalesce(c.market,'')<>'코넥스') AND NOT EXISTS
            (SELECT 1 FROM progress p WHERE p.ticker=c.ticker AND p.fiscal_year=?
                AND p.task='dart' AND (p.status='collected' OR p.checked_on >=
                    (SELECT started_on FROM runs WHERE run_id=?)))
        GROUP BY c.ticker HAVING (? IS NULL OR min(t.priority)=?) ORDER BY priority,c.ticker LIMIT ?""",
        (int(include_konex), YEAR, run, priority, priority, count)).fetchall()
    for row in rows:
        ticker, code = row["ticker"], row["corp_code"]
        if not dart.key or not code:
            with db:
                progress(db, ticker, "dart", "blocked", "DART_API_KEY missing" if not dart.key else "OpenDART corp_code missing")
            continue
        try:
            history = list(dart.finances(code))
            receipt = dart.latest_report(code)
            with db:
                for basis, financial_receipt, values in history:
                    status = "official_api" if financial_receipt == receipt else "needs_version_review"
                    db.execute("INSERT OR REPLACE INTO finances VALUES(?,?,?,?,?,?,?,?,?,?)",
                               (ticker, YEAR, basis, *values.values(), "as_reported",
                                DART_VIEWER + financial_receipt, financial_receipt, status))
            with db:
                count = save_report(db, dart, cache, ticker, receipt)
                status = "collected" if history else "partial"
                progress(db, ticker, "dart", status, f"{count} candidate passages for review")
        except (CollectionError, ET.ParseError, ValueError, OSError) as exc:
            with db:
                progress(db, ticker, "dart", "retry", issue(db, run, "dart", ticker, exc))
            if isinstance(exc, DartStatus) and exc.code in {"010", "011", "012", "020", "800", "901", "local_limit"}:
                return False
    return bool(rows)


def handoff_seed(db, path):
    contents = path.read_text(encoding="utf-8")
    cited = path.name
    block = re.search(r"```csv\nseed_name,priority\n(.+?)\n```", contents, re.S)
    if not block:
        raise CollectionError("seed CSV missing in handoff")
    source_rows = list(csv.reader(block[1].splitlines()))
    if len(source_rows) != 54 or len({row[0] for row in source_rows}) != 54:
        raise CollectionError("handoff must contain 54 distinct seeds")
    lookup = name_index(db)
    aliases = {"SJG세종": "에스제이지세종", "대유에이텍": "디와이에이", "동원금속": "동원모빌리티"}
    for name, priority in source_rows:
        matches = lookup[normalize(name)] or lookup[normalize(aliases.get(name, name))]
        ticker = matches[0] if len(matches) == 1 else None
        status = "matched" if ticker else "ambiguous" if matches else "not_matched"
        db.execute("INSERT OR REPLACE INTO seeds VALUES(?,?,?,?,?)", (name, int(priority[1]), ticker, status, cited))
        if ticker:
            db.execute("INSERT OR REPLACE INTO targets VALUES(?,?,?,?)", (ticker,"handoff",int(priority[1]),cited))
    provisional = re.search(r"### 2\.3 .*?\n(.*?)### 2\.4", contents, re.S)
    by_name = {name for name, _ in source_rows}
    observations = []
    for line in provisional[1].splitlines():
        cells = [cell.strip() for cell in line.strip("|").split("|")]
        if len(cells) != 7:
            continue
        name = cells[0].split("(")[0]
        if name not in by_name:
            continue
        def scaled(text, multiplier):
            try:
                return Decimal(text.replace(",", "")) * multiplier
            except ArithmeticError:
                return None
        def ratio(text):
            value = scaled(text, Decimal(".01"))
            return None if value is None else float(value)
        def won(text):
            value = scaled(text, 100_000_000)
            return None if value is None else int(value)
        observations.append((name, YEAR, ratio(cells[1]), won(cells[2]), won(cells[3]), ratio(cells[4]), cells[5], cited))
    if len(observations) != 10:
        raise CollectionError("handoff must contain 10 provisional ratios")
    db.executemany("""INSERT OR REPLACE INTO legacy_observations(name,fiscal_year,reported_hyundai_ratio,
        reported_revenue_krw,reported_hyundai_sales_krw,reported_kia_ratio,prior_basis,source) VALUES(?,?,?,?,?,?,?,?)""",
        observations)
    routes = re.search(r"### 2\.5 .*?\n(.*?)### 2\.6", contents, re.S)
    for line in routes[1].splitlines():
        cells = [cell.strip() for cell in line.strip("|").split("|")]
        if len(cells) == 4 and cells[2] not in {"판매자 매출 대비 비중(%)", "---:"}:
            try:
                percentage = float(cells[2]) / 100
            except ValueError:
                if cells[2] != "N/A":
                    continue
                percentage = None
            db.execute("INSERT OR REPLACE INTO legacy_routes(seller,buyer,reported_ratio,note,source) VALUES(?,?,?,?,?)",
                       (cells[0], cells[1], percentage, cells[3], cited))


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def match_official_mirror(db, path, source):
    listing = set(row[0] for row in db.execute("SELECT ticker FROM companies"))
    matches = defaultdict(set)
    for row in read_csv(path):
        if row["stock_code"] in listing and re.fullmatch(r"\d{8}", row["corp_code"]):
            matches[row["stock_code"]].add(row["corp_code"])
    for ticker, codes in matches.items():
        if len(codes) == 1:
            db.execute("UPDATE companies SET corp_code=?,corp_code_url=? WHERE ticker=? AND corp_code IS NULL",
                       (next(iter(codes)), source, ticker))


def accept_published_pilot(db):
    data = ROOT / "data" / "scm"
    sources = {row["source_id"]: row for row in read_csv(data / "sources.csv")}
    def original(source_id):
        return sources[source_id.split("|")[0]]
    for item in read_csv(data / "tier1-supply-chain.csv"):
        if item["industry"] != "automotive" or item["verification"] != "verified":
            continue
        ticker = item["ticker"]
        source = original(item["source_ids"])
        db.execute("INSERT OR IGNORE INTO companies(ticker,name) VALUES(?,?)", (ticker,item["company"]))
        db.execute("INSERT OR REPLACE INTO targets VALUES(?,?,?,?)", (ticker,"site_pilot",3,source["url"]))
        db.execute("INSERT OR REPLACE INTO transactions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                   (ticker, OEM, YEAR, "HMC_LEGAL", "UNKNOWN", item["products"], item["evidence"], None,
                    None, None, source["url"], source["section"], "confirmed_direct"))
    automotive = {row[0] for row in db.execute("SELECT ticker FROM targets WHERE seed_set='site_pilot'")}
    for item in read_csv(data / "tier1-oem-sales.csv"):
        ticker = item["company_id"].split(":")[-1]
        if ticker not in automotive or item["grade"] != "A" or item["fiscal_year"] != str(YEAR):
            continue
        source = original(item["numerator_source_id"])
        db.execute("INSERT OR REPLACE INTO transactions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                   (ticker, OEM, YEAR, "HMC_LEGAL", "CFS", "공시된 직접 매출", item["notes"],
                    number(item["oem_sales_krw"]), number(item["denominator_krw"]),
                    float(item["dependency_pct"]), source["url"], source["section"], "confirmed_direct"))
    for item in read_csv(data / "upstream-relationships.csv"):
        if item["buyer_ticker"] not in automotive:
            continue
        db.execute("INSERT OR IGNORE INTO companies(ticker,name) VALUES(?,?)", (item["supplier_ticker"],item["supplier"]))
        source = original(item["source_ids"])
        db.execute("INSERT OR REPLACE INTO transactions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                   (item["supplier_ticker"], item["buyer_ticker"], YEAR, "OTHER_LEGAL", "UNKNOWN",
                    item["product"], item["notes"], number(item["amount_krw"]), None,
                    None, source["url"], source["section"], "indirect_path_candidate"))


def apply_review(db, path):
    for row in read_csv(path):
        if not row["source_url"].startswith("https://") or row["fiscal_year"] != str(YEAR):
            raise CollectionError("review needs a 2025 primary URL")
        ticker = row["ticker"]
        receipt = row["receipt"] or None
        if row.get("seller_name"):
            db.execute("INSERT OR IGNORE INTO companies(ticker,name) VALUES(?,?)",(ticker,row["seller_name"]))
        if row.get("seed_name"):
            db.execute("UPDATE seeds SET ticker=?,status=? WHERE name=? AND ticker IS NULL",
                       (ticker,"historical_identity_reviewed",row["seed_name"]))
            db.execute("INSERT OR IGNORE INTO targets VALUES(?,?,?,?)",(ticker,"handoff",0,row["source_url"]))
        if row["ratio_status"]:
            db.execute("INSERT OR REPLACE INTO reviewed VALUES(?,?,?,?,?,?,?)",
                       (ticker, YEAR, receipt, row["source_url"], row["relation_status"], row["ratio_status"], row["note"]))
        if row["basis"] in {"CFS", "OFS"} and any(number(row[key]) is not None for key in FINANCIAL_ITEMS):
            db.execute("INSERT OR REPLACE INTO finances VALUES(?,?,?,?,?,?,?,?,?,?)",
                       (ticker, YEAR, row["basis"], *(number(row[key]) for key in FINANCIAL_ITEMS),
                        "as_reported", row["source_url"], receipt, "public_original_review"))
        if row["scope"] in {"HMC_SUBS", "HMC_KIA", "HMG_GROUP"}:
            db.execute("INSERT OR REPLACE INTO grouped_customer_sales VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                       (ticker,YEAR,row["scope"],row["buyer_name"],row["ratio_basis"],
                        number(row["customer_amount_krw"]),number(row["denominator_krw"]),
                        float(row["customer_pct"]) if row["customer_pct"] else None,
                        row["relation_url"] or row["source_url"],row["section"],row["note"],row["relation_status"]))
        buyer = row["buyer_ticker"]
        if buyer:
            if row.get("buyer_name"):
                db.execute("INSERT OR IGNORE INTO companies(ticker,name) VALUES(?,?)",(buyer,row["buyer_name"]))
            db.execute("INSERT OR REPLACE INTO transactions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                       (ticker, buyer, YEAR, row["scope"], row["ratio_basis"] or row["basis"], row["product"],
                        row["note"], number(row["customer_amount_krw"]), number(row["denominator_krw"]),
                        float(row["customer_pct"]) if row["customer_pct"] else None, row["relation_url"] or row["source_url"],
                        row["section"], row["relation_status"]))


def attribution(db, basis="OFS"):
    if basis != "OFS":
        return []
    rows = db.execute("""SELECT
        a.seller,b.seller AS intermediate,b.buyer AS oem,a.fiscal_year,a.basis,
        COALESCE(CAST(a.amount_krw AS REAL)/a.denominator_krw,a.disclosed_pct/100.0) AS ratio1,
        COALESCE(CAST(b.amount_krw AS REAL)/b.denominator_krw,b.disclosed_pct/100.0) AS ratio2,
        a.source_url AS upstream_source,b.source_url AS oem_source
        FROM transactions a JOIN transactions b ON a.buyer=b.seller AND a.fiscal_year=b.fiscal_year
        WHERE b.buyer=? AND b.customer_scope='HMC_LEGAL' AND a.customer_scope='OTHER_LEGAL'
        AND a.status='verified_ofs_full_year_total_sales' AND b.status='verified_ofs_full_year_total_sales'
        AND a.basis=? AND b.basis=a.basis AND a.seller<>b.buyer
        AND (a.amount_krw IS NOT NULL OR a.disclosed_pct IS NOT NULL)
        AND (b.amount_krw IS NOT NULL OR b.disclosed_pct IS NOT NULL)
        AND a.denominator_krw IS NOT NULL AND b.denominator_krw IS NOT NULL""", (OEM,basis)).fetchall()
    by_path = defaultdict(list)
    for row in rows:
        by_path[(row["seller"],row["intermediate"],row["oem"])].append(dict(row))
    result = []
    for observations in by_path.values():
        if len(observations) == 1:
            row = observations[0]
            result.append({**row,"attributed_ratio":row["ratio1"]*row["ratio2"],"status":"model_estimate"})
    totals = defaultdict(float)
    for path in result:
        totals[path["seller"]] += path["attributed_ratio"]
    for path in result:
        if totals[path["seller"]] > 1:
            path["status"] = "needs_overlap_review"
    return result


def metrics(db):
    queries = {
        "handoff_candidates": "SELECT count(*) FROM seeds",
        "handoff_krx_matches": "SELECT count(*) FROM seeds JOIN listing_evidence USING(ticker) WHERE current_status='listed'",
        "handoff_identified_including_historical": "SELECT count(*) FROM seeds WHERE ticker IS NOT NULL",
        "target_queue": "SELECT count(DISTINCT ticker) FROM targets",
        "handoff_corp_code_matches": "SELECT count(*) FROM seeds JOIN companies USING(ticker) WHERE corp_code IS NOT NULL",
        "legacy_ratios": "SELECT count(*) FROM legacy_observations",
        "krx_listings": "SELECT count(*) FROM listing_evidence WHERE current_status='listed'",
        "kaica_directory": "SELECT count(*) FROM universe WHERE list_name='company'",
        "kaica_members": "SELECT count(*) FROM universe WHERE list_name='members'",
        "kaica_unique_organizations": "SELECT count(DISTINCT external_id) FROM universe",
        "kaica_krx_matches": "SELECT count(DISTINCT ticker) FROM universe WHERE ticker IS NOT NULL",
        "public_reviewed_companies": "SELECT count(DISTINCT ticker) FROM reviewed",
        "p0_originals_reviewed": "SELECT count(DISTINCT r.ticker) FROM reviewed r JOIN seeds s USING(ticker) WHERE s.priority=0",
        "p0_ratio_verified": """SELECT count(DISTINCT r.ticker) FROM reviewed r JOIN seeds s USING(ticker)
            WHERE s.priority=0 AND r.ratio_status='verified_hmc_legal'""",
        "full_financial_companies": """SELECT count(DISTINCT ticker) FROM finances
            WHERE revenue_krw IS NOT NULL AND operating_income_krw IS NOT NULL AND net_income_krw IS NOT NULL
            AND verification IN ('official_api','public_original_review')""",
        "confirmed_direct": """SELECT count(DISTINCT seller) FROM transactions WHERE
            customer_scope='HMC_LEGAL' AND status IN ('confirmed_direct','verified_ofs_full_year_total_sales')""",
        "upstream_links": "SELECT count(*) FROM transactions WHERE status='indirect_path_candidate'",
        "api_document_count": "SELECT count(*) FROM documents",
        "errors": "SELECT count(*) FROM issues",
    }
    values = {key: db.execute(query).fetchone()[0] for key, query in queries.items()}
    values["calculated_attribution_paths"] = len(attribution(db))
    return values


def safe_cell(value):
    if value is None:
        return "N/A"
    if isinstance(value, str) and value[:1] in {"=", "+", "-", "@", "\t", "\r"}:
        return "'" + value
    return value


def export(db, output):
    output.mkdir(parents=True, exist_ok=True)
    sales_columns = """s.name AS seller_name,t.seller,b.name AS buyer_name,t.buyer,t.fiscal_year,t.customer_scope,t.basis,
        t.product,t.amount_krw,t.denominator_krw,t.disclosed_pct,
        CASE WHEN t.amount_krw IS NOT NULL AND t.denominator_krw IS NOT NULL
             THEN 100.0*t.amount_krw/t.denominator_krw END AS calculated_pct,
        t.status,t.source_url,t.section,t.evidence"""
    sales = f"SELECT {sales_columns} FROM transactions t JOIN companies s ON s.ticker=t.seller JOIN companies b ON b.ticker=t.buyer"
    views = {
        "companies": ("상장후보", """SELECT s.name AS seed_name,s.priority,s.status,s.ticker,c.name,c.market,c.corp_code,c.corp_code_url,
            l.listed_since,l.current_status,l.historical_status,l.source_url AS listing_source
            FROM seeds s LEFT JOIN companies c USING(ticker) LEFT JOIN listing_evidence l USING(ticker)
            ORDER BY s.priority,s.name"""),
        "universe": ("공개기업목록", "SELECT * FROM universe ORDER BY list_name,display_no DESC"),
        "direct": ("1차확정", sales + " WHERE t.customer_scope='HMC_LEGAL' AND t.status IN ('confirmed_direct','verified_ofs_full_year_total_sales')"),
        "financials_2025": ("2025재무", """SELECT c.name,f.* FROM finances f JOIN companies c USING(ticker) ORDER BY ticker,basis"""),
        "customer_sales_2025": ("고객별매출", sales + " ORDER BY t.seller,t.customer_scope,t.basis"),
        "edges": ("2차경로", sales + " WHERE t.status IN ('indirect_path_candidate','verified_ofs_full_year_total_sales') AND t.buyer<>'005380'"),
        "grouped_customer_sales": ("그룹·합산매출", "SELECT c.name,g.* FROM grouped_customer_sales g JOIN companies c USING(ticker)"),
        "review_queue": ("원문검토대기", """SELECT f.*,d.source_url FROM findings f JOIN documents d USING(receipt)
            ORDER BY ticker,f.receipt,section"""),
        "review_decisions": ("공시검토결과", "SELECT c.name,r.* FROM reviewed r JOIN companies c USING(ticker) ORDER BY ticker"),
        "legacy_observations": ("기존잠정값", "SELECT * FROM legacy_observations ORDER BY name"),
        "legacy_routes": ("기존잠정경로", "SELECT * FROM legacy_routes ORDER BY seller,buyer"),
        "sources": ("출처", """SELECT source_url FROM universe UNION SELECT corp_code_url FROM companies WHERE corp_code_url IS NOT NULL
             UNION SELECT source_url FROM listing_evidence UNION SELECT source_url FROM finances UNION SELECT source_url FROM transactions UNION SELECT source_url FROM reviewed"""),
        "checkpoints": ("진행률", "SELECT * FROM progress ORDER BY fiscal_year,ticker,task"),
        "run_history": ("실행이력", "SELECT * FROM runs ORDER BY started_on"),
        "issues": ("오류", "SELECT * FROM issues ORDER BY logged_on"),
    }
    counts = metrics(db)
    rows_by_output = {}
    for filename, (sheet, query) in views.items():
        cursor = db.execute(query)
        rows_by_output[filename] = (sheet, [col[0] for col in cursor.description], [tuple(row) for row in cursor])
    paths = attribution(db)
    columns = ["seller","intermediate","oem","fiscal_year","basis","ratio1","ratio2","upstream_source","oem_source","attributed_ratio","status"]
    attribution_rows = [tuple(row[key] for key in columns) for row in paths]
    with db:
        db.execute("DELETE FROM attribution_paths WHERE fiscal_year=? AND basis='OFS'", (YEAR,))
        db.executemany("INSERT INTO attribution_paths VALUES(?,?,?,?,?,?,?,?,?,?,?)", attribution_rows)
    rows_by_output["attribution_2025"] = ("Attribution", columns, attribution_rows)
    workbook = Workbook()
    workbook.active.title = "요약"
    workbook.active.append(["지표","건수"])
    for item in counts.items():
        workbook.active.append(item)
    for name, (sheet, headers, rows) in rows_by_output.items():
        target = workbook.create_sheet(sheet)
        target.append(headers)
        tmp = output / (name + ".tmp")
        with tmp.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(headers)
            for row in rows:
                formatted = [safe_cell(value) for value in row]
                writer.writerow(formatted)
                target.append(formatted)
        tmp.replace(output / (name + ".csv"))
    for sheet in workbook:
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
    temporary = output / "hyundai_scm_2025.tmp"
    workbook.save(temporary)
    temporary.replace(output / "hyundai_scm_2025.xlsx")
    report = ["# 현대자동차 SCM 조사 진행률", "", f"집계 시각 {now()} KST", ""]
    report.extend(f"- {key} · {count}" for key,count in counts.items())
    report.extend(["", "잠정 거래비중은 원문 검증 및 Attribution 집계에서 제외합니다.",
                   "과거 상장 상태와 거래 비중이 미확인인 행은 해당 상태로 기록합니다."])
    (output / "progress.md").write_text("\n".join(report)+"\n", encoding="utf-8")
    print(json.dumps(counts,ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["doctor","init","collect-universe","match-identities","run","review-import","review-export",
                 "build-edges","attribution","export","status"])
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--year", type=int, default=YEAR, choices=[2025])
    parser.add_argument("--as-of", help="latest permissible receipt date (YYYY-MM-DD)")
    parser.add_argument("--handoff", type=Path)
    parser.add_argument("--corp-code-csv", type=Path)
    parser.add_argument("--corp-code-source", default="https://huggingface.co/datasets/eddmpython/dartlab-data/blob/main/metadata/dartList.parquet")
    parser.add_argument("--file", type=Path)
    parser.add_argument("--batch-size", type=int, default=10, choices=range(10,21), metavar="10–20")
    parser.add_argument("--priority",choices=["P0","P1","P2"])
    parser.add_argument("--include-konex",action="store_true")
    parser.add_argument("--resume",action="store_true",help="completed reports are always skipped")
    parser.add_argument("--max-batches", type=int, default=1)
    parser.add_argument("--max-calls", type=int, default=200)
    args = parser.parse_args()
    args.work.mkdir(parents=True,exist_ok=True)
    if args.as_of:
        try:
            datetime.strptime(args.as_of,"%Y-%m-%d")
        except ValueError:
            parser.error("--as-of must be YYYY-MM-DD")
    dart = Dart(os.getenv("DART_API_KEY"), args.max_calls, args.as_of)
    if args.command == "doctor":
        print("DART_API_KEY", "configured" if dart.key else "missing")
        print("SQLite", sqlite3.sqlite_version)
    db = sqlite3.connect(args.work / "hyundai_scm.sqlite", timeout=15)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA journal_mode=WAL")
    db.executescript((CWD/"schema.sql").read_text())
    run = uuid4().hex
    with db:
        db.execute("INSERT INTO runs VALUES(?,?,?,?)", (run,now(),None,"running"))
    state = "completed"
    try:
        if args.command == "init":
            if args.handoff is None:
                parser.error("init needs --handoff")
            with db:
                krx_companies(db)
                handoff_seed(db,args.handoff)
                accept_published_pilot(db)
        elif args.command == "collect-universe":
            with db:
                krx_companies(db)
            for kind in ("company","members"):
                try:
                    print("KAICA",kind,*kaica_list(db, kind, args.work / "raw" / "kaica"),flush=True)
                except CollectionError as exc:
                    state = "partial"
                    with db:
                        issue(db,run,"KAICA "+kind,None,exc)
            with db:
                db.execute("""INSERT OR REPLACE INTO targets
                    SELECT u.ticker,'kaica',4,min(u.source_url) FROM universe u
                    JOIN listing_evidence l ON u.ticker=l.ticker
                    WHERE l.listed_since <= '2025-12-31' GROUP BY u.ticker""")
        elif args.command == "match-identities":
            if args.corp_code_csv:
                with db:
                    match_official_mirror(db,args.corp_code_csv,args.corp_code_source)
            else:
                dart.match(db)
        elif args.command == "review-import":
            if not args.file:
                parser.error("review-import needs --file")
            with db:
                apply_review(db,args.file)
        elif args.command == "run":
            if not dart.key:
                state = "blocked"
                with db:
                    issue(db,run,"OpenDART",None,CollectionError("DART_API_KEY missing"))
            for _ in range(max(1,args.max_batches) if dart.key else 1):
                priority = None if args.priority is None else int(args.priority[1])
                should_continue = run_batch(db,dart,args.work/"raw"/"dart",run,args.batch_size,priority,args.include_konex)
                export(db,args.work/"outputs")
                if not dart.key or not should_continue:
                    break
            if dart.key and db.execute("SELECT count(*) FROM issues WHERE run_id=?", (run,)).fetchone()[0]:
                state = "partial"
        elif args.command == "doctor" and dart.key:
            payload = dart.data("company.json", corp_code="00164742")
            if payload.get("stock_code") != OEM:
                raise CollectionError("OpenDART returned an unexpected company")
            print("OpenDART company.json", payload["status"])
    except (CollectionError, ET.ParseError, ValueError, OSError) as exc:
        state = "blocked" if isinstance(exc, DartStatus) or not dart.key and args.command == "match-identities" else "partial"
        with db:
            print(issue(db,run,args.command,None,exc),flush=True)
    finally:
        with db:
            db.execute("UPDATE runs SET completed_on=?,status=? WHERE run_id=?", (now(),state,run))
        export(db,args.work/"outputs")
        db.close()
    return int(state != "completed")


if __name__ == "__main__":
    raise SystemExit(main())
