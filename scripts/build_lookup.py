"""여러 회사 한꺼번에 조회(lookup.html) 화면의 자료 site/data/lookup.json 을 만든다.

- 대상: 최근 정기보고서(분기·반기·사업)를 DART에 낸 모든 회사. 특정 명단을 쓰지 않는다.
- 실적: 다중회사 주요계정(fnlttMultiAcnt)의 매출액·영업이익, 개별(OFS)과 연결(CFS). 백만원.
- 최대주주: 최대주주 현황(hyslrSttus)의 최대주주 본인. 개인이면 이름을 남기지 않고 '개인'으로만 적는다.
- 조회 실패와 자료 없음을 구분한다. 받지 못한 곳은 이전 값을 그대로 두고 다음 실행 때 다시 받는다.
- 처음 한 번은 전체(1시간 안팎), 그다음부터는 새 보고서·정정 보고서를 낸 곳만 받는다. 전체를 다시 받으려면 --full
- API 키는 환경변수 DART_API_KEY 로만 받는다. 사업자등록번호는 DART 회사 정보(company.json)의 값만, 회사를 찾는 데 쓰려고 저장한다. 다른 명단에서 가져오지 않는다.
사용: DART_API_KEY=... python scripts/build_lookup.py [--budget 초]   # 응답을 캐시해 이어서 받는다
"""
import hashlib
import json
import os
import re
import sys
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

from read_annual import annual

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data" / "lookup.json"
CACHE = Path(os.environ.get("LOOKUP_CACHE", "/tmp/lookup-cache"))
API = "https://opendart.fss.or.kr/api/"
KST = timezone(timedelta(hours=9))
CODES = (("11013", 1), ("11012", 2), ("11014", 3), ("11011", 4))
FAIL = {"status": "FAIL"}
DEADLINE = [float("inf")]


def call(path: str, ttl_days: float = 1, **params) -> dict:
    """캐시를 먼저 보고, 없으면 받는다. 정상(000)과 자료 없음(013)만 캐시한다."""
    name = hashlib.sha1((path + json.dumps(params, sort_keys=True)).encode()).hexdigest()
    f = CACHE / f"{name}.json"
    if f.exists() and time.time() - f.stat().st_mtime < ttl_days * 86400:
        return json.loads(f.read_text(encoding="utf-8"))
    for i in range(3):
        if time.time() > DEADLINE[0]:
            return FAIL
        try:
            d = requests.get(API + path, params=dict(params, crtfc_key=os.environ["DART_API_KEY"]), timeout=150).json()
        except (requests.RequestException, ValueError):  # 주소에 키가 있으므로 오류 내용을 찍지 않는다
            time.sleep(2 * (i + 1))
            continue
        if d.get("status") in ("000", "013"):
            f.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
            return d
        if d.get("status") == "020":  # 하루 사용 한도 초과
            DEADLINE[0] = 0
            return FAIL
        time.sleep(2 * (i + 1))
    return FAIL


def reports(now: datetime) -> list:
    """받을 보고서(연도, 보고서 코드, 분기). 올해와 작년만 받으면 전년 비교 값으로 재작년까지 나온다."""
    y = now.year if (now.month, now.day) >= (5, 1) else now.year - 1
    # 올해 사업보고서는 6개월·3개월마다 결산하는 회사(리츠)에만 이미 나와 있다
    return [(y, c, q) for c, q in CODES] + [(y - 1, c, q) for c, q in CODES]


def universe(now: datetime, pool) -> dict:
    """최근 약 14개월 안에 정기보고서를 낸 회사(코넥스처럼 사업보고서만 한 해 한 번 내는 회사도 들어오도록). 회사 이름·시장·종목코드·가장 최근 접수번호."""
    jobs = []
    end = now
    for _ in range(5):
        beg = end - timedelta(days=88)
        jobs += [(t, f"{beg:%Y%m%d}", f"{end:%Y%m%d}") for t in ("A001", "A002", "A003")]
        end = beg - timedelta(days=1)
    page = lambda j: call("list.json", 0.8, pblntf_detail_ty=j[0], bgn_de=j[1], end_de=j[2], page_count="100", page_no=str(j[3]))
    first = [j + (1,) for j in jobs]
    res = list(pool.map(page, first))
    more = [j[:3] + (n,) for j, d in zip(first, res) for n in range(2, int(d.get("total_page") or 1) + 1)]
    res += list(pool.map(page, more))
    if any(d["status"] == "FAIL" for d in res):
        raise SystemExit("회사 목록을 다 받지 못해 멈춥니다(기존 파일 유지)")
    out = {}
    for d in res:
        for x in d.get("list", []):
            if x["corp_cls"] in "YKNE":
                v = out.setdefault(x["corp_code"], [x["corp_name"].strip(), x["corp_cls"], x["stock_code"].strip(), "", {}])
                v[3] = max(v[3], x["rcept_no"])
                m = re.search(r"사업보고서.*\((\d{4})\.(\d{2})\)", x["report_nm"])
                if m:
                    k = (int(m[1]), int(m[2]))
                    v[4][k] = max(v[4].get(k, ""), x["rcept_no"])  # 결산 연월별 가장 최근 사업보고서(정정 포함)
    return out


def num(s):
    s = re.sub(r"[,\s]", "", s or "")
    return int(s) if re.fullmatch(r"-?\d+", s) else None


def mil(v):
    return None if v is None else round(v / 1e6)


SALES = {"매출액", "영업수익", "수익(매출액)", "매출", "수익"}


def span(s):
    """'2026.04.01 ~ 2026.09.30' → (시작 연, 시작 월, 개월 수, 끝 달의 통산 번호). 기간이 아니면 None."""
    m = re.findall(r"(\d{4})\.(\d{2})\.\d{2}", s or "")
    if len(m) != 2:
        return None
    (a, b), (c, d) = [(int(u), int(v)) for u, v in m]
    return a, b, (c - a) * 12 + d - b + 1, c * 12 + d


def is_sales_row(r: dict) -> bool:
    return r.get("sj_div") in ("IS", "CIS") and r.get("currency", "KRW") == "KRW"


def terms(rows: list, q: int, out: dict) -> None:
    """한 해보다 짧게 결산하는 회사를 찾는다. 보고서의 전기가 1년 전이 아니면 그런 회사다.
    out[회사] = 결산 주기(개월). 결산월을 한 번 바꾼 회사는 0(값은 날짜로 넣되 주기는 적지 않는다)."""
    for r in rows:
        t, f, g = (span(r.get(k)) for k in ("thstrm_dt", "frmtrm_dt", "bfefrmtrm_dt"))
        if not is_sales_row(r) or not t or not f or not 0 < t[3] - f[3] < 11:
            continue
        n = t[3] - f[3]
        out[r["corp_code"]] = max(out.get(r["corp_code"], 0), n if q != 4 or (g and f[3] - g[3] == n) else 0)


def place(r: dict, field: str):
    """짧게 결산하는 회사의 값이 들어갈 칸. 달력의 분기(3개월)나 1~12월 한 해와 맞을 때만 쓰고, 6개월 값은 어느 칸에도 넣지 않는다."""
    t = span(r.get(field + "_dt"))
    if t and t[2] == 3 and t[1] in (1, 4, 7, 10):
        return t[0], (t[1] + 2) // 3
    return (t[0], "y") if t and t[2] == 12 and t[1] == 1 else None


def finance(rows: list, y: int, q: int, out: dict, short=()) -> None:
    """한 보고서의 주요계정을 out[회사][기준][(연도, 분기|'9m'|'y')] = [매출, 영업이익] 에 넣는다.
    그 기간 보고서의 값을 먼저 쓰고, 다음 해 보고서의 전년 비교 값은 빈 곳에만 쓴다."""
    for r in rows:
        if not is_sales_row(r):
            continue
        nm = re.sub(r"\s", "", r["account_nm"])
        i = 0 if nm in SALES else 1 if nm in ("영업이익", "영업이익(손실)") else None
        if i is None:
            continue
        b = out.setdefault(r["corp_code"], {}).setdefault(r["fs_div"], {})
        got = ([((y, "y"), "thstrm_amount", 2), ((y - 1, "y"), "frmtrm_amount", 1), ((y - 2, "y"), "bfefrmtrm_amount", 0)] if q == 4 else
               [((y, q), "thstrm_amount", 2), ((y - 1, q), "frmtrm_amount", 1)]
               + ([((y, "9m"), "thstrm_add_amount", 2), ((y - 1, "9m"), "frmtrm_add_amount", 1)] if q == 3 else []))
        if r["corp_code"] in short:
            got = [(k, f + "_amount", n) for f, n in (("thstrm", 2), ("frmtrm", 1), ("bfefrmtrm", 0)) if (k := place(r, f))]
        for key, field, rank in got:
            v = mil(num(r.get(field)))
            cell = b.setdefault(key, [None, None, -1, -1])
            if v is not None and rank > cell[i + 2]:
                cell[i], cell[i + 2] = v, rank


def table(b: dict, per: list) -> list | None:
    """기간 순서대로 [매출 목록, 영업이익 목록]. 4분기는 같은 출처의 연간 − 3분기 누적일 때만 만든다."""
    out = [[], []]
    for y, q in per:
        for i in (0, 1):
            if q == 4 and (y, 4) not in b:  # 짧게 결산하는 회사는 10~12월 값이 공시에 바로 있다
                f, n = b.get((y, "y")), b.get((y, "9m"))
                ok = f and n and f[i] is not None and n[i] is not None and f[i + 2] == n[i + 2]
                out[i].append(f[i] - n[i] if ok else None)
            else:
                c = b.get((y, "y" if q == 0 else q))
                out[i].append(c[i] if c else None)
    return out if any(v is not None for k in out for v in k) else None


CORPY = re.compile(r"㈜|\(주\)|\(유\)|\(재\)|\(사\)|주식회사|유한|합자|합명|홀딩스|지주|그룹|조합|펀드|재단|공사|은행|보험|증권|전자|화학|산업|투자|파트너|캐피탈|"
                   r"학교|정부|(재정|경제|교통|자원)부$|기금|법인|협회|공단|"
                   r"(?i:\b(co|ltd|inc|corp|corporation|company|llc|lp|l\.p|limited|gmbh|ag|b\.v|n\.v|s\.a|plc|holdings?|group|fund|partners|pte|investment|kabushiki)\b)")


def norm(s: str) -> str:
    return re.sub(r"㈜|\(주\)|\(유\)|주식회사|유한회사|[\s.,()]", "", s or "").lower()


SELF = re.compile("본인|本人|최대주주|모회사|지배")
OTHER = re.compile("^(?!본인).*(특수|특별관계)|친인척|친족|계열|관계사|관계회사|변경전|전최대|최대주주의(?!본인)|자회사|종속")


def holder(d: dict, names: set):
    """최대주주 본인 → [이름, 지분율]. 개인은 ['개인', 지분율], 못 읽으면 None."""
    best = rest = None
    for r in d.get("list") or []:
        nm = re.sub(r"\s+", " ", r.get("nm") or "").strip()
        rel = re.sub(r"\s", "", r.get("relate") or "")
        kind = re.sub(r"\s", "", r.get("stock_knd") or "")
        if not nm or nm in ("계", "합계", "소계", "-") or re.search("우선|없는|무의결", kind):
            continue
        try:
            p = float(re.sub(r"[,%\s]", "", r.get("trmend_posesn_stock_qota_rt") or ""))
        except ValueError:
            continue
        if not 0 < p <= 100:
            continue
        # 보고서마다 표현이 달라 '본인·최대주주·모회사'로 적힌 줄을 먼저 보고, 없으면 지분이 가장 많은 줄을 쓴다
        own = SELF.search(rel) and not OTHER.search(rel)
        if own and (best is None or p > best[1]):
            best = [nm, p]
        if rest is None or p > rest[1]:
            rest = [nm, p]
    best = best or rest
    if not best:
        return None
    person = re.fullmatch(r"[가-힣]{2,3}", best[0])
    if not CORPY.search(best[0]) and (person or norm(best[0]) not in names):
        # 회사인지 확실하지 않은 이름은 드러내지 않는다: 한글 2~3자는 개인으로, 그 밖은 '확인 필요'로 둔다
        best[0] = "개인" if person else "?"
    return best


def yearly(reps: dict):
    """가장 최근 사업보고서 ((결산 연, 월), 접수번호). 한 해에 두 번 이상 결산했으면 1년치가 아닐 수 있어 None."""
    ks = sorted(reps)
    if not ks or any((b[0] - a[0]) * 12 + b[1] - a[1] < 11 for a, b in zip(ks, ks[1:])):
        return None
    return ks[-1], reps[ks[-1]]


def blank(r: list) -> bool:
    return not any(v is not None for t in r[5] if t for k in t for v in k)


def document(rcp: str):
    """사업보고서 원문 zip. 원문이 없으면 빈 값, 받지 못하면 None."""
    for i in range(4):
        if time.time() > DEADLINE[0]:
            return None
        try:
            b = requests.get(API + "document.xml", params={"crtfc_key": os.environ["DART_API_KEY"], "rcept_no": rcp}, timeout=90).content
        except requests.RequestException:  # 주소에 키가 있어 오류 내용은 적지 않는다
            time.sleep(2 * (i + 1))
            continue
        if b[:2] == b"PK":
            return b
        if re.search(rb"<status>01[34]", b[:400]):
            return b""
        time.sleep(2 * (i + 1))
    return None


def put(row: list, end: tuple, got: dict, per: list) -> None:
    """원문에서 읽은 연간 값을 연간 칸에 넣는다. 연도 이름은 DART 자료와 같게 사업연도가 시작한 해로 적는다."""
    y = end[0] if end[1] == 12 else end[0] - 1
    for i, fs in enumerate(("OFS", "CFS")):
        t = [[(got.get(fs, {}).get(p - y) or [None, None])[k] if q == 0 else None for p, q in per] for k in (0, 1)]
        row[5][i] = t if any(v is not None for k in t for v in k) else None


def from_documents(rows: list, uni: dict, old: dict, per: list, pool, most: int = 400) -> int:
    """DART 주요계정에 값이 하나도 없는 회사의 연간 실적을 사업보고서 원문에서 채운다. 한 번 읽은 보고서는 행 끝에 접수번호를 남겨 다시 받지 않는다."""
    todo = []
    for r in rows:
        a = yearly(uni[r[7]][4])
        if not a or (len(r) > 12 and r[12]) or (len(r) > 13 and r[13] == a[1]) or not (blank(r) or len(r) > 13):
            continue
        o = old.get(r[7])
        if o and len(o) > 13 and o[13] == a[1]:  # 분기 보고서만 새로 나온 회사: 읽어 둔 연간 값을 그대로 쓴다
            r[5], r[12:] = o[5], o[12:]
            continue
        todo.append((r, a))
    todo = todo[:most]
    n = 0
    for (r, (end, rcp)), b in zip(todo, pool.map(lambda j: document(j[1][1]), todo)):
        if b is None:
            continue
        try:
            got = annual(b) if b else {}
        except (ValueError, zipfile.BadZipFile):
            got = {}
        put(r, end, got, per)
        r[12:] = [0, rcp]
        n += bool(got)
    print("사업보고서 원문", len(todo), "건 중 읽음", n, flush=True)
    return len(todo)


def biz_no(v) -> str:
    n = re.sub(r"\D", "", v or "")
    return n if len(n) == 10 and n.strip("0") else ""


def main() -> int:
    if "--budget" in sys.argv:
        DEADLINE[0] = time.time() + float(sys.argv[sys.argv.index("--budget") + 1])
    CACHE.mkdir(parents=True, exist_ok=True)
    now = datetime.now(KST)
    rep = reports(now)
    top = rep[0][0]
    # 화면의 기간: 분기는 재작년 1분기부터, 연간(0)은 3개년
    per = [[y, q] for y in (top - 2, top - 1) for q in (1, 2, 3, 4)] + [[top, q] for q in (1, 2, 3)] + [[y, 0] for y in (top - 3, top - 2, top - 1)]
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() and "--full" not in sys.argv else {}
    keep = {r[7]: r for r in old.get("rows", [])} if old.get("periods") == per else {}
    with ThreadPoolExecutor(8) as pool:
        uni = universe(now, pool)
        ids = sorted(c for c in uni if c not in keep or keep[c][9] < uni[c][3])  # 새 보고서(정정 포함)를 낸 곳만
        print("전체", len(uni), "받을 곳", len(ids), flush=True)
        jobs = [(y, c, q, ",".join(ids[i:i + 50])) for y, c, q in rep for i in range(0, len(ids), 50)]
        ttl = 5 if not keep else .5
        fin_res = list(pool.map(lambda j: call("fnlttMultiAcnt.json", ttl, bsns_year=str(j[0]), reprt_code=j[1], corp_code=j[3]), jobs))
        print("실적", sum(d["status"] != "FAIL" for d in fin_res), "/", len(jobs), flush=True)
        reg = dict(zip(ids, pool.map(lambda c: call("company.json", 90, corp_code=c), ids)))
        print("번호", sum(d["status"] != "FAIL" for d in reg.values()), flush=True)

        names = {norm(v[0]) for v in uni.values()}

        def hold(c):  # 최근 보고서에 주주 칸이 비어 있으면 그 전 보고서를 본다
            for y, code in ((top, "11014"), (top, "11012"), (top - 1, "11011")):
                d = call("hyslrSttus.json", ttl, corp_code=c, bsns_year=str(y), reprt_code=code)
                if d["status"] == "FAIL" or holder(d, names):
                    return d, f"{y}.{dict(CODES)[code] * 3:02d}"
            return d, ""
        hol = dict(zip(ids, pool.map(hold, ids)))
        print("주주", sum(d["status"] != "FAIL" for d, _ in hol.values()), flush=True)
    bad = {c for j, d in zip(jobs, fin_res) if d["status"] == "FAIL" for c in j[3].split(",")}
    bad |= {c for c in ids if reg[c]["status"] == "FAIL" or hol[c][0]["status"] == "FAIL"}
    if bad:
        print("받지 못한 곳", len(bad), "- 다음 실행 때 다시 받습니다.")
        if not keep:  # 처음 만들 때는 빠진 곳 없이 모두 받은 뒤에만 저장한다
            return 1
    ids = [c for c in ids if c not in bad]
    fin, short = {}, {}
    for (_, _, q, _), d in zip(jobs, fin_res):
        terms(d.get("list") or [], q, short)
    for (y, _, q, _), d in zip(jobs, fin_res):
        finance(d.get("list") or [], y, q, fin, short)
    rows = [r for c, r in keep.items() if c in uni and c not in set(ids)]
    for c in ids:
        nm, cls, stock, rcp = uni[c][:4]
        r, (d, at), f = reg[c], hol[c], fin.get(c, {})
        h = holder(d, names)
        rows.append([nm, (r.get("corp_name") or "").strip(), cls, stock, re.sub(r"\D", "", r.get("jurir_no") or ""),
                     [table(f.get(k, {}), per) for k in ("OFS", "CFS")],
                     h + [at, d["list"][0].get("rcept_no") or ""] if h else None, c, (r.get("acc_mt") or "").strip(), rcp, biz_no(r.get("bizr_no")), " ".join((r.get("corp_name_eng") or "").split())]
                    + ([short[c]] if short.get(c) else []))  # 한 해보다 짧게 결산하는 회사만 결산 주기(개월)
    with ThreadPoolExecutor(8) as pool:
        read = from_documents(rows, uni, keep, per, pool)
    if keep and not ids and not read:
        print("새로 저장할 공시 없음")
        return 1 if bad else 0
    rows.sort(key=lambda r: r[7])
    if len(rows) < len(keep) * .9:
        print("회사 수가 크게 줄어 저장하지 않습니다", len(keep), "→", len(rows))
        return 1
    data = {"updated": f"{now:%Y-%m-%d}", "unit": "백만원", "periods": per, "rows": rows}
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("저장", len(rows), "곳, 실적 있음", sum(any(r[5]) for r in rows), "곳, 최대주주", sum(bool(r[6]) for r in rows), "곳", OUT.stat().st_size // 1024, "KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
