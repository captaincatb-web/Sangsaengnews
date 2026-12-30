"""연도·분기 실적(국내업체) 화면의 '기업 규모' 필터 자료(site/data/biz-size.json)를 만든다.

- 근거: DART 정기보고서(사업·반기·분기) 'I. 회사의 개요 > 중소기업 등 해당 여부' 표의 공시 값.
  중소기업 해당 → 중소 / 중견기업 해당 → 중견 / 둘 다 미해당 → 대기업.
- DART로 확인되지 않은 곳만 다음 공식 자료로 채운다(확인 근거를 src 에 남긴다).
  ① 공정위: 상호출자제한기업집단 계열회사 → 대기업, 그 밖의 공시대상기업집단 계열회사 → 중견 (scripts/data/corp-ftc.json, import_ftc_groups.py)
  ② 중견기업 확인서가 유효한 곳 → 중견 (scripts/data/corp-mme.json, import_mme.py). 갱신 발급에 몇 달 걸리므로 끝난 뒤 180일까지는 그대로 둔다
  ③ DART 감사보고서 주석에 중소기업기본법상 중소기업이라고 적은 곳 → 중소 (scripts/data/corp-audit-size.json, build_biz_size_audit.py)
  ④ 중소기업만 받는 인증(이노비즈·메인비즈·벤처기업)이 유효한 곳 → 중소 (scripts/data/corp-innobiz.json, import_innobiz.py). 명단이 1년에 한 번 나오므로 끝난 뒤 180일까지는 그대로 둔다
  ⑤ 금융위 기업기본정보의 최근 2년 안에 개방된 중소기업 여부 Y → 중소 (scripts/data/corp-sme.json, datagokr/collect_corp_size.py). N 은 대기업·중견을 가를 수 없어 쓰지 않는다.
  ⑥ 위 어디에도 없지만 운영자가 직접 확인해 알려 준 곳 (scripts/data/corp-manual.json, src '운영자 확인'). 공식 자료가 나오면 그 값이 먼저다
- 위 자료에 규모가 없고 감사보고서 주석에 외국 회사(또는 그 한국 자회사)가 최대주주·지배기업으로 적힌 곳은 '외국계'로 따로 둔다(scripts/data/corp-foreign.json).
  본사 자산이 확인돼야 법정 규모를 가를 수 있어 대기업·중견으로 단정하지 않는다. 보고서가 3년 넘게 지나면 쓰지 않는다.
- 이름·매출로 추정하지 않는다. 어느 자료에도 없는 곳은 규모 없이 사유만 남긴다.
- 조회 실패(fail)와 공시 없음(none)을 구분한다. 실패한 곳은 이전 값이 있으면 그대로 둔다.
- API 키는 환경변수 DART_API_KEY 로만 받는다.
사용: DART_API_KEY=... python scripts/build_biz_size.py [--budget 초]   # 업체별 결과를 캐시해 이어서 받는다
"""
import io
import json
import os
import re
import sys
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path

import requests

import build_biz_quarters as bq
import build_financials as bf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data" / "biz-size.json"
CACHE = Path(os.environ.get("BIZ_SIZE_CACHE", "/tmp/biz-size-cache"))
API = "https://opendart.fss.or.kr/api/"
# '둘 다 미해당'으로 적었지만 대기업이라는 근거가 없는 곳: 원문을 확인해 규모 미확인으로 둔다
HOLD = {"엘티씨": "공시 엇갈림(2025 사업보고서 중소기업 해당, 2026 반기보고서 둘 다 미해당)",
        "테라뷰": "해외 법인(기업집단에 해당하지 않는다고 공시)"}
YN = {k: re.compile(r'AUNIT="' + k + r'"[^>]*?AUNITVALUE="([YN])"|AUNITVALUE="([YN])"[^>]*?AUNIT="' + k + '"') for k in ("SML_YN", "MID_YN")}


def parse_size(doc: str) -> str | None:
    """보고서 원문에서 규모를 읽는다. 두 항목 중 하나라도 없거나 둘 다 '해당'이면 판단하지 않는다."""
    v = {}
    for k, rx in YN.items():
        m = rx.search(doc)
        if not m:
            return None
        v[k] = m.group(1) or m.group(2)
    if v["SML_YN"] == "Y":
        return None if v["MID_YN"] == "Y" else "중소"
    return "중견" if v["MID_YN"] == "Y" else "대기업"


def load_rows(name: str) -> dict:
    f = ROOT / "scripts" / "data" / name
    return json.loads(f.read_text(encoding="utf-8")).get("rows", {}) if f.exists() else {}


def grace(today: str) -> str:
    """확인서·인증의 갱신 여유: 끝난 뒤 180일까지 인정하는 기준일."""
    return f"{datetime.fromisoformat(today) - timedelta(days=180):%Y-%m-%d}" if today else ""


def supplement(name: str, code: str | None, ftc: dict, sme: dict, audit: dict | None = None,
               inno: dict | None = None, today: str = "", mme: dict | None = None, foreign: dict | None = None, manual: dict | None = None) -> dict | None:
    """DART에 규모가 없는 회사의 보충 값. 공정위 계열회사 여부가 먼저다(계열회사는 중소기업이 될 수 없다)."""
    f = ftc.get(name)
    if f:
        return {"size": f["size"], "src": "공정위", "group": f["group"]}
    m = (mme or {}).get(name)
    if m and m["until"] >= grace(today):
        return {"size": "중견", "src": "중견기업 확인서", "until": m["until"]}
    a = (audit or {}).get(code or "")
    if a and a.get("outed"):  # 감사보고서에 중소기업에서 제외됐다고 적힌 곳: 다른 명단의 '중소'를 쓰지 않는다
        return None
    if a:
        return {"size": a["size"], "src": "감사보고서", "rcp": a["rcp"], "rpt": a["rpt"]}
    i = (inno or {}).get(name)
    if i and i["until"] >= grace(today):
        return {"size": "중소", "src": i.get("src", "이노비즈"), "until": i["until"]}
    s = sme.get(code or "") or {}
    if s.get("sme") == "Y" and (not today or s.get("at", "") >= f"{int(today[:4]) - 2}{today[5:7]}{today[8:]}"):  # 오래된 값은 쓰지 않는다
        return {"size": "중소", "src": "금융위", "at": s.get("at", "")}
    h = (manual or {}).get(name)
    if h:
        return {"size": h["size"], "src": "운영자 확인", "at": h["at"]}
    g = (foreign or {}).get(name)
    if g and (not today or int(g["rcp"][:4]) >= int(today[:4]) - 3):
        return {"size": "외국계", "src": "감사보고서", "parent": g["parent"], "rcp": g["rcp"], "rpt": g["rpt"]}
    return None


def get(path: str, **params) -> requests.Response:
    for wait in (1, 3, None):
        try:
            r = requests.get(API + path, params={"crtfc_key": os.environ["DART_API_KEY"], **params}, timeout=(8, 40))
            r.raise_for_status()
            return r
        except requests.RequestException:
            if wait is None:
                raise RuntimeError("DART 연결 실패") from None  # 주소에 키가 들어 있어 원래 오류는 남기지 않는다
            time.sleep(wait)


def lookup(code: str) -> dict:
    begin = (datetime.now() - timedelta(days=550)).strftime("%Y%m%d")
    j = get("list.json", corp_code=code, bgn_de=begin, pblntf_ty="A", last_reprt_at="Y", page_count=20).json()
    if j.get("status") == "013":
        return {"why": "정기보고서 없음"}
    if j.get("status") != "000":
        raise RuntimeError(f"DART 응답 {j.get('status')}")
    for r in [x for x in j["list"] if re.search(r"(사업|반기|분기)보고서", x["report_nm"])][:4]:
        z = get("document.xml", rcept_no=r["rcept_no"]).content
        if not z.startswith(b"PK"):
            continue
        with zipfile.ZipFile(io.BytesIO(z)) as f:
            main = next((n for n in f.namelist() if n == r["rcept_no"] + ".xml"), f.namelist()[0])
            size = parse_size(f.read(main).decode("utf-8", "replace"))
        if size:
            return {"size": size, "rcp": r["rcept_no"], "rpt": re.sub(r"^\[[^\]]*\]\s*", "", r["report_nm"]).strip()}
    return {"why": "보고서에 해당 여부 표 없음"}


def codes() -> tuple:
    roster = json.loads(bq.ROSTER.read_text(encoding="utf-8"))
    dom = [e for g in roster["groups"] for it in g["items"] for e in it.get("dom", [])]
    names = sorted({e["n"] for e in dom})
    quarters = json.loads(bq.OUT.read_text(encoding="utf-8"))["rows"]
    out = {n: r["c"] for n, r in quarters.items() if n in names and r.get("c")}
    out.update({e["n"]: e["cc"] for e in dom if e.get("cc")})
    out.update({n: c for n, c in bq.CORP.items() if n in names})
    rest = [n for n in names if n not in out]
    if rest:
        found, *_ = bf.resolve([[n, n] for n in rest], bq.load_corps(os.environ["DART_API_KEY"]))
        out.update({v[0]: c for c, v in found.items()})
    return names, out


def main() -> int:
    if not os.environ.get("DART_API_KEY"):
        print("DART_API_KEY 없음 — 건너뜀")
        return 0
    budget = float(sys.argv[sys.argv.index("--budget") + 1]) if "--budget" in sys.argv else 1e9
    t0, stamp = time.time(), datetime.now().strftime("%Y%m")
    old = json.loads(OUT.read_text(encoding="utf-8")).get("rows", {}) if OUT.exists() else {}
    names, code = codes()
    CACHE.mkdir(parents=True, exist_ok=True)
    fail, left = [], []

    def work(n):
        c = code.get(n)
        if not c:
            return n, {"why": "DART 회사 목록에서 못 찾음"}
        cf = CACHE / f"{c}-{stamp}.json"
        if cf.exists():
            return n, json.loads(cf.read_text(encoding="utf-8"))
        if time.time() - t0 > budget:
            left.append(n)
            return n, None
        try:
            r = lookup(c)
        except (RuntimeError, zipfile.BadZipFile, ValueError) as e:
            fail.append(n)
            print("실패", n, str(e)[:60])
            return n, old.get(n)
        cf.write_text(json.dumps(r, ensure_ascii=False), encoding="utf-8")
        return n, r

    with ThreadPoolExecutor(6) as ex:
        res = dict(ex.map(work, names))
    if left:
        print(f"남은 업체 {len(left)}곳 — 다시 실행하면 이어서 받는다")
        return 3
    res = {n: {"why": HOLD[n]} if n in HOLD and r and r.get("size") == "대기업" else r for n, r in res.items()}
    ftc, sme = load_rows("corp-ftc.json"), load_rows("corp-sme.json")
    audit, inno, today = load_rows("corp-audit-size.json"), load_rows("corp-innobiz.json"), f"{datetime.now():%Y-%m-%d}"
    mme, foreign = load_rows("corp-mme.json"), load_rows("corp-foreign.json")
    res = {n: r if r and r.get("size") else supplement(n, code.get(n), ftc, sme, audit, inno, today, mme, foreign, load_rows("corp-manual.json")) or r for n, r in res.items()}
    rows = {n: r for n, r in res.items() if r and r.get("size")}
    none = {n: r["why"] for n, r in res.items() if r and not r.get("size")}
    if len(rows) < 0.9 * len(old):
        print(f"중단: 규모 확인 {len(rows)}곳으로 이전 {len(old)}곳보다 크게 줄었다")
        return 1
    new_big = sorted(n for n, r in rows.items() if r["size"] == "대기업" and old and old.get(n, {}).get("size") != "대기업")
    if new_big:
        print("확인 필요 — 새로 대기업이 된 곳:", ", ".join(new_big))
    same = rows == old
    data = {"version": 1, "updated": datetime.now().strftime("%Y-%m-%d"),
            "basis": "DART 정기보고서 '중소기업 등 해당 여부' 공시 값. 중소·중견 모두 미해당이면 대기업. 정기보고서가 없는 곳은 공정위 기업집단 계열회사 명단, 중견기업 확인서 발급 명단, 감사보고서 주석, 이노비즈·메인비즈·벤처기업 인증 명단, 금융위 기업기본정보로 확인하고, 거기에도 없으면 운영자가 직접 확인한 값을 쓴다(src: 운영자 확인). 규모 자료가 없고 감사보고서에 외국 회사가 최대주주·지배기업으로 적힌 곳은 외국계, 그 밖은 미확인.",
            "rows": rows, "none": none, "fail": sorted(set(fail) - set(rows))}
    if not (same and OUT.exists()):
        OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    cnt = {s: sum(r["size"] == s for r in rows.values()) for s in ("대기업", "중견", "중소", "외국계")}
    print(f"규모 확인 {len(rows)}곳 {cnt} · 없음 {len(none)}곳 · 실패 {len(data['fail'])}곳{' · 변경 없음' if same else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
