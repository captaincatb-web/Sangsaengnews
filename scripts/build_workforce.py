#!/usr/bin/env python3
"""인력 이동 흐름(workforce.html)용 대상별 임직원 수 수집 → site/data/workforce.js

대상 두 가지
- partners: 협력사(수집 대상) = site/data/companies.js 의 1~6그룹 기업
- semi:     반도체 회사 = 국내 상장사 중 DART 업종코드가 반도체 제조업(KSIC 261)·반도체 제조용 기계 제조업(29271)인 곳
            + site/data/master.js(SEMI_MASTER)의 반도체 소부장 상장사

회사마다 DART '직원 현황'(empSttus)으로 결산 종료연도 기준 최근 6개년(사업보고서)과
최근 두 해의 반기(2Q) 임직원 수, 본사 주소를 모은다. 사업보고서를 내지 않는 비상장사는 값이 없을 수 있다.
사용: DART_API_KEY=... python scripts/build_workforce.py
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_company_profiles as bcp  # noqa: E402

DATA = Path(__file__).resolve().parents[1] / "site" / "data"
OUT = DATA / "workforce.js"
TIME_BUDGET_SECONDS = 35 * 60


def partners() -> dict:
    """companies.js 의 ["표시 이름", "DART 고유번호", ...] 줄 → {고유번호: 이름}"""
    text = (DATA / "companies.js").read_text(encoding="utf-8")
    return {code: name for name, code in re.findall(r'\[\s*"([^"]+)",\s*"(\d{8})"', text)}


SEMI_INDUSTRY = re.compile(r"^(261|29271)")


def master_semis() -> dict:
    text = (DATA / "master.js").read_text(encoding="utf-8")
    body = text[text.index("{"): text.rindex("}") + 1]
    master = json.loads(body)
    return {r["corp"]: r["n"] for r in master.get("rows", []) if r.get("corp")}


def industry_semis(api_key: str) -> dict:
    """전체 상장사의 DART 회사 정보에서 업종코드가 반도체인 곳 {고유번호: 이름}"""
    from build_financials import load_corp_list

    listed = [c for c in load_corp_list(api_key) if c["stock_code"]]
    print(f"상장사 {len(listed)}곳 업종 확인")

    def ind(c):
        info = bcp.call(api_key, "company", corp_code=c["corp_code"]) or {}
        return c, info.get("induty_code") or ""

    out = {}
    with ThreadPoolExecutor(max_workers=bcp.WORKERS) as pool:
        for c, code in pool.map(ind, listed):
            if SEMI_INDUSTRY.match(code):
                out[c["corp_code"]] = c["name"]
                INDUSTRY[c["corp_code"]] = (code, c["stock_code"])
    print(f"업종코드 261·29271 상장사 {len(out)}곳")
    return out


INDUSTRY: dict = {}  # 고유번호 → (업종코드, 종목코드)


def employees(api_key: str, corp: str, year: int, reprt: str) -> int | None:
    data = bcp.call(api_key, "empSttus", corp_code=corp, bsns_year=str(year), reprt_code=reprt)
    total = sum(bcp.to_number(r.get("sm")) or 0 for r in (data or {}).get("list", []))
    return total or None


def collect(api_key: str, corp: str, name: str, this_year: int) -> dict | None:
    company = bcp.call(api_key, "company", corp_code=corp)
    if not company:
        return None
    mt = company.get("acc_mt") or "12"
    shift = 1 if mt.isdigit() and int(mt) != 12 else 0  # 12월 결산이 아니면 사업연도가 끝나는 해 = 시작한 해 + 1
    eh = {}
    for end in range(this_year - 6, this_year):
        v = employees(api_key, corp, end - shift, bcp.ANNUAL)
        if v:
            eh[str(end)] = v
    qe = {}
    for year in (this_year - 1, this_year):  # 반기보고서(2Q). 같은 분기끼리 1년 비교용
        v = employees(api_key, corp, year, "11012")
        if v:
            qe[f"'{year % 100:02d}.2Q"] = v
    if not eh and not qe:
        return None
    return {"c": corp, "n": name, "ad": company.get("adres", ""), "eh": eh, "qe": qe}


def main() -> int:
    sys.stdout.reconfigure(line_buffering=True)
    api_key = os.environ.get("DART_API_KEY")
    if not api_key:
        print("DART_API_KEY 환경변수가 없습니다.")
        return 1
    pops = {"partners": partners(), "semi": {**industry_semis(api_key), **master_semis()}}
    names = {**pops["semi"], **pops["partners"]}
    print(f"협력사 {len(pops['partners'])}곳 · 반도체 회사 {len(pops['semi'])}곳 · 중복 제외 {len(names)}곳")
    this_year, started, rows = datetime.now().year, time.monotonic(), []

    def work(item):
        corp, name = item
        if time.monotonic() - started > TIME_BUDGET_SECONDS:
            return None
        try:
            return collect(api_key, corp, name, this_year)
        except bcp.DartUnreachable:
            raise
        except Exception as e:  # 한 회사 실패로 전체를 멈추지 않는다
            print(f"[workforce] {corp} {name}: {e}")
            return None

    with ThreadPoolExecutor(max_workers=bcp.WORKERS) as pool:
        for rec in pool.map(work, sorted(names.items())):
            if rec:
                rows.append(rec)
    if not rows:
        print("임직원 자료를 하나도 받지 못해 파일을 바꾸지 않습니다.")
        return 1
    got = {r["c"] for r in rows}
    # 프로필(companies.js 1~6그룹)에 없는 반도체 회사 → 7그룹 후보. 배포 기록에서 찾기 쉽게 한 줄씩 남긴다
    extra = sorted((c for c in pops["semi"] if c not in pops["partners"]), key=lambda c: names[c])
    print(f"프로필에 없는 반도체 회사 {len(extra)}곳")
    for c in extra:
        code, stock = INDUSTRY.get(c, ("", ""))
        print(f"PROFILE_MISSING\t{c}\t{names[c]}\t{stock}\t{code}")
    out = {
        "generatedAt": datetime.now().isoformat(timespec="seconds"),
        "populations": {
            "partners": {"label": "협력사(수집 대상)", "codes": sorted(c for c in pops["partners"] if c in got)},
            "semi": {"label": "반도체 회사", "codes": sorted(c for c in pops["semi"] if c in got)},
        },
        "rows": rows,
        "missingProfiles": [{"c": c, "n": names[c], "stock": INDUSTRY.get(c, ("", ""))[1], "ind": INDUSTRY.get(c, ("", ""))[0]} for c in extra],
    }
    OUT.write_text("// scripts/build_workforce.py 가 배포할 때 새로 만듭니다(인력 이동 흐름: 대상별 최근 6개년 임직원 수).\n"
                   "window.WORKFORCE = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"저장: {OUT} · 자료 있는 회사 {len(rows)}곳 (협력사 {len(out['populations']['partners']['codes'])} · 반도체 {len(out['populations']['semi']['codes'])})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
