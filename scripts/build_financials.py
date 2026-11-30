"""협력사 명단 전체의 연간·분기 재무(매출액·영업이익·당기순이익)를 모아 site/data/financials.js 를 만든다.

대상: site/data/universe.js 의 분석 대상사 명단(2026-10-26부터 이 명단만. 이전 명단은 backup/2026-10-26).
  - 명단의 회사 이름은 DART 회사 목록(corpCode)에서 이름이 정확히 같은 회사로 찾는다.
    같은 이름이 여럿이면 상장사 하나일 때만 고르고, 못 찾거나 모호하면 건너뛰고 로그에 남긴다.
  - 연간: 사업보고서 재무제표(개별) → 없으면 감사보고서 원문(외부감사 대상 비상장사).
  - 분기: 상장사만. 1분기·반기·3분기 보고서의 누적 금액을 빼서 3개월 값으로 바꾸고, 4분기는 연간 − 3분기 누적.
    2024년 1분기부터 최근 분기까지(QUARTER_START_YEAR) 담는다. 비상장사는 분기보고서가 없어 연간만 있다.

사용법: DART_API_KEY 환경변수를 설정한 뒤 `python scripts/build_financials.py`
"""
import io
import json
import os
import re
import sys
import time
import xml.etree.ElementTree as ET
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import requests

import build_company_profiles as bcp

ROOT_DIR = Path(__file__).resolve().parent.parent
COMPANIES_PATH = ROOT_DIR / "site" / "data" / "companies.js"
UNIVERSE_PATH = ROOT_DIR / "site" / "data" / "universe.js"
OUT_PATH = ROOT_DIR / "site" / "data" / "financials.js"
CORP_CODE_URL = "https://opendart.fss.or.kr/api/corpCode.xml"
BASE_GROUPS = ("g1", "g2", "g3")
TIME_BUDGET_SECONDS = 40 * 60
QUARTER_CODES = [("11013", 1), ("11012", 2), ("11014", 3), ("11011", 4)]
QUARTER_START_YEAR = 2024  # 분기 실적은 이 해 1분기부터 보여 준다(고정 시작점)
ITEMS = ("매출액", "영업이익", "당기순이익")
BS_ITEMS = ("총자산", "부채총계", "자본총계")  # 재무 안정성(부채비율)용, 같은 공시에서 함께 읽는다
PLANT_SUFFIX = re.compile(r"(천안\d?공장|\S*공장|\S*사업장|\S*지점|한국영업소|전자재료사업부지점)$")


def norm(name: str) -> str:
    s = re.sub(r"[(（][^)）]*[)）]", "", name or "")  # (주)·(유)·(천안2공장) 같은 괄호는 뗀다
    return re.sub(r"㈜|주식회사|유한회사|[\s().,·\-（）]", "", s).lower()


# 명단은 한글 표기, DART 는 영문 표기인 회사가 많아 앞부분을 바꿔 한 번 더 찾는다
ENGLISH = [("에스케이", "SK"), ("엘지", "LG"), ("오씨아이", "OCI"), ("에이치디", "HD"), ("케이씨", "KC"), ("에이피", "AP"),
           ("지에스", "GS"), ("케이피엑스", "KPX"), ("디엘", "DL"), ("에이치엘", "HL"), ("케이티", "KT"), ("씨제이", "CJ"),
           ("엘엑스", "LX"), ("에이치피에스피", "HPSP"), ("케이엑스", "KX"), ("에스에프에이", "SFA"), ("피에스", "PS")]
ALIAS = {"글로벌스탠다드테크놀로지": "GST", "원익IPS": "원익아이피에스"}
# 명단 이름 → DART 회사명이 다를 때
NAME_ALIAS = {"원익아이피에스": "원익IPS", "글로벌스탠다드테크놀로지": "GST", "아이에스시": "ISC", "원익큐엔씨": "원익QnC"}


def variants(name: str) -> list:
    base = [name, PLANT_SUFFIX.sub("", name).strip()] + ([NAME_ALIAS[name]] if name in NAME_ALIAS else [])
    out = []
    for b in base:
        out.append(b)
        for ko, en in ENGLISH:
            if norm(b).startswith(ko):
                out.append(en + norm(b)[len(ko):])
    return [norm(v) for v in out if v]


# ---------- 대상 기업 ----------

def base_companies() -> dict:
    """companies.js 의 1~3그룹을 {고유번호: 이름} 으로 읽는다."""
    text = COMPANIES_PATH.read_text(encoding="utf-8")
    out = {}
    for block in re.split(r'\n\s*\{\s*\n\s*id:', text)[1:]:
        gid = re.match(r'\s*"([^"]+)"', block)
        if not gid or gid.group(1) not in BASE_GROUPS:
            continue
        for name, code in re.findall(r'\[\s*"([^"]+)",\s*"(\d{8})"', block):
            out[code] = name
    return out


def universe_names() -> list:
    """universe.js 의 [이름, 키, 사업장] 줄을 읽는다."""
    text = UNIVERSE_PATH.read_text(encoding="utf-8")
    body = text[text.index("window.COMPANY_UNIVERSE = ") + len("window.COMPANY_UNIVERSE = "):].rstrip().rstrip(";")
    return json.loads(body)


def load_corp_list(api_key: str) -> list:
    resp = requests.get(CORP_CODE_URL, params={"crtfc_key": api_key}, timeout=(10, 90))
    resp.raise_for_status()
    with zipfile.ZipFile(io.BytesIO(resp.content)) as zf:
        root = ET.fromstring(zf.read(zf.namelist()[0]))
    return [{"corp_code": (e.findtext("corp_code") or "").strip(), "name": (e.findtext("corp_name") or "").strip(),
             "stock_code": (e.findtext("stock_code") or "").strip()} for e in root.iter("list")]


def bizr_of(api_key: str, corp_code: str) -> str:
    company = bcp.call(api_key, "company", corp_code=corp_code) or {}
    return re.sub(r"\D", "", company.get("bizr_no") or "")


def resolve(entries: list, corps: list, api_key: str | None = None) -> tuple:
    """명단 → ({고유번호: (이름, 명단키)}, 못 찾은 이름들, 모호한 이름들, 사업자번호 확인 결과).

    사업자등록번호가 있으면 이름 후보의 DART 회사 정보(bizr_no)와 맞춰 고른다. 지점·공장 번호(가운데 85)는
    본사 번호와 달라 맞출 수 없으므로 이름 규칙(같은 이름 중 상장사 하나)으로 고른다."""
    by_name = {}
    for c in corps:
        by_name.setdefault(norm(c["name"]), []).append(c)
    found, missing, ambiguous, checked = {}, [], [], {"일치": 0, "지점번호": 0, "불일치": []}
    for entry in entries:
        name, key = entry[0], entry[1]
        biz = re.sub(r"\D", "", entry[3]) if len(entry) > 3 and entry[3] else ""
        # 한글·영문 표기 후보를 모두 모은다(같은 이름의 소규모 회사가 먼저 걸리지 않게)
        seen, hits = set(), []
        for v in variants(name):
            for c in by_name.get(v, []):
                if c["corp_code"] not in seen:
                    seen.add(c["corp_code"]); hits.append(c)
        hits.sort(key=lambda c: not c["stock_code"])  # 상장사부터 확인
        if not hits and biz:  # 이름이 조금 달라도 앞부분이 같은 회사를 후보로 둔다
            n = variants(name)[0]
            hits = [c for k, cs in by_name.items() if len(n) >= 2 and (k.startswith(n) or n.startswith(k)) and len(k) >= 2 for c in cs][:8]
        pick = None
        if biz and api_key and hits and biz[3:5] != "85":
            pick = next((c for c in hits[:8] if bizr_of(api_key, c["corp_code"]) == biz), None)
            if pick:
                checked["일치"] += 1
            else:
                checked["불일치"].append(name)
        if not pick:
            if biz and biz[3:5] == "85":
                checked["지점번호"] += 1
            exact = [c for c in hits if norm(c["name"]) in variants(name)]
            listed = [c for c in exact if c["stock_code"]]
            cand = listed if len(exact) > 1 and len(listed) == 1 else exact
            if len(cand) == 1:
                pick = cand[0]
            elif len(cand) > 1:
                ambiguous.append(name)
                continue
        if not pick:
            missing.append(name)
            continue
        found.setdefault(pick["corp_code"], (name, key))
    return found, missing, ambiguous, checked


# ---------- 분기 ----------

def quarter_series(api_key: str, corp_code: str, this_year: int, count: int | None = None) -> dict | None:
    """누적 금액에서 3개월 값을 만든다. QUARTER_START_YEAR 1분기부터 최근 분기까지(count 를 주면 최근 count 개만)를 {labels, sales, op, net}(억원) 으로 돌려준다."""
    cum = {}
    for year in range(QUARTER_START_YEAR, this_year + 1):
        for code, q in QUARTER_CODES:
            if year == this_year and q == 4:
                continue
            rows = bcp.statement_rows(api_key, corp_code, year, code)
            for wait in (1.5, 3.0):  # 호출 한도 등 일시 오류로 빈 응답이 오면 두 번 더 확인한다(그대로 두면 그 분기가 통째로 빠져 합산에서 회사가 제외됨)
                if rows:
                    break
                time.sleep(wait)
                rows = bcp.statement_rows(api_key, corp_code, year, code)
            if rows:
                cum[(year, q)] = bcp.quarter_values(rows)
    return quarters_from_cumulative(cum, count, QUARTER_START_YEAR if count is None else None)


def quarters_from_cumulative(cum: dict, count: int | None = 8, start_year: int | None = None) -> dict | None:
    out = []
    for (year, q) in sorted(cum):
        cur = cum[(year, q)]
        prev = cum.get((year, q - 1)) if q > 1 else {}
        if prev is None or cur.get("매출액") is None:
            continue
        vals = {k: (cur[k] - (prev.get(k) or 0) if cur.get(k) is not None and (q == 1 or prev.get(k) is not None) else None)
                for k in ITEMS}
        out.append((f"'{year % 100}.{q}Q", vals))
    if start_year is not None:
        out = [o for o in out if 2000 + int(o[0][1:3]) >= start_year]
    if count is not None:
        out = out[-count:]
    if not out:
        return None
    return {"labels": [o[0] for o in out],
            "sales": [bcp.eok(o[1]["매출액"]) for o in out],
            "op": [bcp.eok(o[1]["영업이익"]) for o in out],
            "net": [bcp.eok(o[1]["당기순이익"]) for o in out]}


# ---------- 연간 ----------

def acc_month(api_key: str, corp_code: str):
    """결산월(1~12). 알 수 없으면 None."""
    c = bcp.call(api_key, "company", corp_code=corp_code) or {}
    try:
        m = int(str(c.get("acc_mt") or "").strip())
        return m if 1 <= m <= 12 else None
    except ValueError:
        return None


def fy_shift(acc_mt) -> int:
    """DART 사업연도(시작한 해) → 결산 종료연도 보정값. 12월 결산이 아니면 사업연도가 끝나는 해는 시작한 해+1."""
    return 1 if acc_mt and int(acc_mt) != 12 else 0


def annual_series(api_key: str, corp_code: str, this_year: int, acc_mt=None) -> tuple:
    """(연도 목록, {항목: [억원...]}, 출처) 최근 3개년. 사업보고서 → 감사보고서 순.
    연도는 모두 '회계기간 종료연도'로 돌려준다(3월 결산 2024.04~2025.03 → 2025). 올해(this_year) 이후에 끝나는 기간은 쓰지 않는다
    (12월 결산이 아닌 곳은 종료연도 this_year-1 까지: 2023·2024·2025 를 얻으려고 사업연도 한 해 더 앞까지 읽는다)."""
    mt = acc_mt if acc_mt is not None else acc_month(api_key, corp_code)
    sh = fy_shift(mt)
    fy = {}
    for year in (this_year - 1, this_year - 2):
        rows = bcp.statement_rows(api_key, corp_code, year, bcp.ANNUAL)
        if rows:
            fy.update(bcp.annual_by_year(rows, year))
            for y, vals in bcp.annual_by_year(bcp.statement_rows(api_key, corp_code, year - 1, bcp.ANNUAL), year - 1).items():
                fy.setdefault(y, vals)
            if sh:  # 종료연도 3개년을 채우려면 사업연도가 한 해 더 앞선 보고서도 필요하다
                for y, vals in bcp.annual_by_year(bcp.statement_rows(api_key, corp_code, year - 2, bcp.ANNUAL), year - 2).items():
                    fy.setdefault(y, vals)
            source = "사업보고서"
            break
    else:
        fy, _auditors, _overview = bcp.audit_financials(api_key, corp_code)
        source = "감사보고서"
    fy = {y + sh: v for y, v in fy.items() if y + sh <= this_year - 1}  # 종료연도 기준으로 바꾸고 아직 끝나지 않은 해는 버린다
    years = sorted(y for y, v in fy.items() if v.get("매출액") is not None)[-3:]
    if not years:
        return [], {}, ""
    return years, {k: [bcp.eok(fy[y].get(k)) for y in years] for k in ITEMS + BS_ITEMS}, source


def collect(api_key: str, corp_code: str, name: str, key: str | None) -> dict | None:
    company = bcp.call(api_key, "company", corp_code=corp_code)
    if not company:
        return None
    this_year = datetime.now().year
    mt = acc_month(api_key, corp_code)
    years, rows, source = annual_series(api_key, corp_code, this_year, mt)
    listed = bool(company.get("stock_code"))
    rec = {"c": corp_code, "n": name, "k": key, "l": 1 if listed else 0, "cls": company.get("corp_cls", ""),
           "ind": company.get("induty_code", ""), "mt": company.get("acc_mt", ""), "ad": company.get("adres", ""),
           "y": years, "s": rows.get("매출액", []), "o": rows.get("영업이익", []), "ni": rows.get("당기순이익", []),
           "ta": rows.get("총자산", []), "tl": rows.get("부채총계", []), "te": rows.get("자본총계", []),
           "src": source}
    # 임직원 수(사업보고서 '직원 현황' 합계). 감사보고서만 내는 회사는 공시하지 않는다
    if source == "사업보고서" and years:
        emp = []
        for y in years:
            try:
                emp.append(bcp.fetch_employees(api_key, corp_code, y - fy_shift(mt)).get("count"))
            except bcp.DartUnreachable:
                raise
            except Exception as e:  # 임직원 수를 못 읽어도 실적은 저장한다
                print(f"[employees] {corp_code} {name} {y}: {e}")
                emp.append(None)
        if any(v is not None for v in emp):
            rec["e"] = emp
        # 인력 이동 흐름(최근 5년 증감)용: 결산 종료연도 기준 최근 6개년 임직원 수 {연도: 명}. 위에서 읽은 해는 다시 조회하지 않는다
        hist = {y: v for y, v in zip(years, emp) if v}
        for y in range(this_year - 6, this_year):
            if y in hist or y in years:
                continue
            try:
                v = bcp.fetch_employees(api_key, corp_code, y - fy_shift(mt)).get("count")
            except bcp.DartUnreachable:
                raise
            except Exception as e:
                print(f"[employees-history] {corp_code} {name} {y}: {e}")
                v = None
            if v:
                hist[y] = v
        if hist:
            rec["eh"] = {str(y): hist[y] for y in sorted(hist)}
    if listed:
        try:
            rec["q"] = quarter_series(api_key, corp_code, this_year)
        except bcp.DartUnreachable:
            raise
        except Exception as e:  # 분기를 못 읽어도 연간은 저장한다
            print(f"[quarter] {corp_code} {name}: {e}")
        if rec.get("q"):
            try:
                rec["qe"] = quarter_employees(api_key, corp_code, rec["q"]["labels"], dict(zip(rec["y"], rec.get("e") or [])))
            except bcp.DartUnreachable:
                raise
            except Exception as e:
                print(f"[quarter-employees] {corp_code} {name}: {e}")
    return rec


def employee_total(api_key: str, corp_code: str, year: int, reprt_code: str) -> int | None:
    data = bcp.call(api_key, "empSttus", corp_code=corp_code, bsns_year=str(year), reprt_code=reprt_code)
    total = sum(bcp.to_number(r.get("sm")) or 0 for r in (data or {}).get("list", []))
    return total or None


def quarter_employees(api_key: str, corp_code: str, labels: list, annual: dict) -> dict:
    """분기 라벨 중 2Q(반기보고서)·4Q(사업보고서) 시점의 임직원 수. 1Q·3Q 분기보고서는 직원 현황을 싣지 않는다."""
    out = {}
    for label in labels:
        m = re.match(r"'(\d\d)\.(\d)Q$", label)
        if not m:
            continue
        year, q = 2000 + int(m.group(1)), int(m.group(2))
        if q == 2:
            v = employee_total(api_key, corp_code, year, "11012")
        elif q == 4:
            v = annual.get(year)
        else:
            continue
        if v:
            out[label] = v
    return out


def main() -> int:
    sys.stdout.reconfigure(line_buffering=True)
    api_key = os.environ.get("DART_API_KEY")
    if not api_key:
        print("DART_API_KEY 환경변수가 없습니다.")
        return 1
    entries = universe_names()
    targets = {}  # 명단에 있는 회사만 모은다(지정 기업 1~3그룹은 따로 더하지 않는다)
    corps = load_corp_list(api_key)
    found, missing, ambiguous, checked = resolve(entries, corps, api_key)
    for code, (name, key) in found.items():
        targets[code] = (targets[code][0], targets[code][1] or key) if code in targets else (name, key)
    print(f"대상 {len(targets)}곳 (명단 {len(entries)}곳 중 찾음 {len(found)}곳)")
    print(f"명단에서 못 찾음 {len(missing)}곳: {', '.join(missing)}")
    print(f"이름이 겹쳐 건너뜀 {len(ambiguous)}곳: {', '.join(ambiguous)}")
    print(f"사업자번호 확인: 일치 {checked['일치']}곳, 지점·공장 번호라 이름으로 매칭 {checked['지점번호']}곳, "
          f"번호가 맞는 후보 없음(이름으로 매칭 시도) {len(checked['불일치'])}곳: {', '.join(checked['불일치'])}")

    started, records = time.monotonic(), {}
    stop = [False]

    def work(item):
        code, (name, key) = item
        if stop[0] or time.monotonic() - started > TIME_BUDGET_SECONDS:
            return
        try:
            rec = collect(api_key, code, name, key)
        except bcp.DartUnreachable as e:
            stop[0] = True
            print(f"OpenDART 에 접속할 수 없어 중단합니다: {e}")
            return
        if rec:
            records[code] = rec
            print(f"[{len(records)}/{len(targets)}] {code} {name} 연간 {len(rec['y'])}개년"
                  f"{', 분기 ' + str(len(rec['q']['labels'])) + '개' if rec.get('q') else ''}")

    with ThreadPoolExecutor(max_workers=bcp.WORKERS) as pool:
        list(pool.map(work, targets.items()))
    if not records:
        print("받은 데이터가 없어 financials.js 를 바꾸지 않습니다.")
        return 1
    # OpenDART 접속이 끊기거나 시간이 모자라 일부만 받았으면 저장하지 않는다(일부만 배포되면 대시보드 기업 수가 줄어든다).
    # 실패로 끝내면 배포 워크플로가 지난번 전체 수집 값을 다시 쓴다
    if stop[0] or len(records) < 0.85 * len(targets):
        print(f"일부만 받아({len(records)}/{len(targets)}곳{', OpenDART 접속 중단' if stop[0] else ''}) financials.js 를 바꾸지 않습니다. 지난번 저장 값을 씁니다.")
        return 1
    ordered = [records[c] for c in targets if c in records]
    meta = {"updated": datetime.now().strftime("%Y-%m-%d"), "missing": missing, "ambiguous": ambiguous}
    OUT_PATH.write_text(
        "// scripts/build_financials.py 가 생성한 파일입니다. 직접 수정하지 마세요.\n"
        f"window.COMPANY_FINANCIALS = {json.dumps(ordered, ensure_ascii=False, separators=(',', ':'))};\n"
        f"window.COMPANY_FINANCIALS_META = {json.dumps(meta, ensure_ascii=False, separators=(',', ':'))};\n",
        encoding="utf-8")
    print(f"{len(ordered)}개 기업을 저장했습니다: {OUT_PATH}")
    # 화면 검증용: 배포 전 브랜치 빌드에서도 결과를 확인할 수 있도록 한 줄로 남긴다
    print("[financials-json] " + json.dumps(ordered, ensure_ascii=False, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
