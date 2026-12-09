"""OpenDART 공통 도구: 상장사 이름표, 2025 사업보고서 접수번호, 원문 평문. 키는 DART_API_KEY 환경변수로만 읽는다."""
import io, json, os, re, sys, zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "hyundai"))
import dart_text_check as d  # noqa: E402  (call·full_text·annual_receipt·corp_codes 재사용)

KEY = os.environ.get("DART_API_KEY") or sys.exit("DART_API_KEY 없음")


def listed_names():
    cache = d.CACHE / "listed-names.json"
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    raw = zipfile.ZipFile(io.BytesIO(d.call("corpCode.xml", KEY))).read("CORPCODE.xml").decode("utf-8")
    out = {}
    for block in re.findall(r"<list>(.*?)</list>", raw, re.S):
        stock = re.search(r"<stock_code>\s*(\d{6})\s*</stock_code>", block)
        if stock:
            name = re.search(r"<corp_name>(.*?)</corp_name>", block).group(1).strip()
            corp = re.search(r"<corp_code>(\d{8})</corp_code>", block).group(1)
            out[stock.group(1)] = {"name": name, "corp": corp}
    d.CACHE.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    return out


def report(ticker):
    """(접수번호, 보고서명, 평문 전체). 2025 사업보고서가 없으면 (None, None, '')."""
    names = listed_names()
    if ticker not in names:
        return None, None, ""
    receipt, title = d.annual_receipt(KEY, names[ticker]["corp"])
    return (receipt, title, d.full_text(KEY, receipt)) if receipt else (None, None, "")


def revenue(ticker, year=2025):
    """주요계정 API(fnlttSinglAcnt) 매출액(원). {'CFS': 연결, 'OFS': 별도}. 없으면 None."""
    cache = d.CACHE / f"acnt-{ticker}-{year}.json"
    if cache.exists():
        data = json.loads(cache.read_text(encoding="utf-8"))
    else:
        corp = listed_names()[ticker]["corp"]
        data = json.loads(d.call("fnlttSinglAcnt.json", KEY, corp_code=corp, bsns_year=str(year), reprt_code="11011"))
        if data.get("status") in ("000", "013"):
            cache.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    out = {}
    for row in data.get("list", []):
        if row.get("account_nm") in ("매출액", "수익(매출액)", "영업수익") and row.get("sj_div") == "IS":
            v = row.get("thstrm_amount", "").replace(",", "")
            if v.lstrip("-").isdigit():
                out.setdefault(row["fs_div"], int(v))
    return out


def op_income(ticker, year=2025):
    """주요계정 영업이익(원) {'CFS','OFS'} (전기 값 포함: {'CFS_prev',...})."""
    revenue(ticker, year)  # 캐시 채움
    data = json.loads((d.CACHE / f"acnt-{ticker}-{year}.json").read_text(encoding="utf-8"))
    out = {}
    for row in data.get("list", []):
        if row.get("account_nm") == "영업이익" and row.get("sj_div") == "IS":
            for k, f in (("", "thstrm_amount"), ("_prev", "frmtrm_amount"), ("_prev2", "bfefrmtrm_amount")):
                v = row.get(f, "").replace(",", "")
                if v.lstrip("-").isdigit():
                    out.setdefault(row["fs_div"] + k, int(v))
        if row.get("account_nm") in ("매출액", "수익(매출액)", "영업수익") and row.get("sj_div") == "IS":
            for k, f in (("_rev", "thstrm_amount"), ("_rev_prev", "frmtrm_amount"), ("_rev_prev2", "bfefrmtrm_amount")):
                v = row.get(f, "").replace(",", "")
                if v.lstrip("-").isdigit():
                    out.setdefault(row["fs_div"] + k, int(v))
    return out
