"""연도·분기 실적(국내업체) 화면의 '기업 규모' 필터 자료(site/data/biz-size.json)를 만든다.

- 근거: DART 정기보고서(사업·반기·분기) 'I. 회사의 개요 > 중소기업 등 해당 여부' 표의 공시 값.
  중소기업 해당 → 중소 / 중견기업 해당 → 중견 / 둘 다 미해당 → 대기업.
- 이름·매출로 추정하지 않는다. 정기보고서를 내지 않는 곳(대부분 비상장)이나 표가 없는 곳은 규모 없이 사유만 남긴다.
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
# 명단 이름이 DART 회사 목록과 달라 자동으로 못 찾는 곳(고유번호로 확인)
ALIAS = {"원익아이피에스": "01135941"}  # DART 약칭 '원익IPS'(240810)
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
    out.update({n: c for n, c in {**bq.CORP, **ALIAS}.items() if n in names})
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
            "basis": "DART 정기보고서 '중소기업 등 해당 여부' 공시 값. 중소·중견 모두 미해당이면 대기업. 정기보고서가 없는 곳은 미확인.",
            "rows": rows, "none": none, "fail": sorted(set(fail) - set(rows))}
    if not (same and OUT.exists()):
        OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    cnt = {s: sum(r["size"] == s for r in rows.values()) for s in ("대기업", "중견", "중소")}
    print(f"규모 확인 {len(rows)}곳 {cnt} · 없음 {len(none)}곳 · 실패 {len(data['fail'])}곳{' · 변경 없음' if same else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
