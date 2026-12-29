#!/usr/bin/env python3
"""경영분석 보충 실적: 기업 프로필(site/data/profiles.js, DART 개별 재무)에서 2023~2025 매출액·영업이익(억 원)을 뽑아
site/data/biz-profile-fin.json 으로 저장한다. 배포 때 build_company_profiles.py 다음에 실행한다.

- 경영분석 화면은 성장 분석 자료·본사 공시 수집 값을 먼저 쓰고, 같은 이름의 값이 없을 때만 이 값을 쓴다.
- 배포 때 DART 조회가 일시 실패해 빠진 회사는 이전에 같은 방식으로 받아 둔 값(scripts/data/biz-profile-fin-base.json)으로 채운다.
- 3개년 매출액이 모두 확인된 회사만 넣는다. 값을 추정하지 않는다.
사용: python scripts/build_biz_profile_fin.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "site" / "data"
YEARS = [2023, 2024, 2025]
BASE = ROOT / "scripts" / "data" / "biz-profile-fin-base.json"


def load_profiles() -> dict:
    text = (DATA / "profiles.js").read_text(encoding="utf-8")
    m = re.search(r"window\.COMPANY_PROFILES\s*=\s*(\{.*?\});\s*\n", text, re.S)
    return json.loads(m.group(1)) if m else {}


def fill_missing(rows: list, names: dict, base: dict) -> list:
    """이번에 빠진 회사만 이전 값으로 채운다. 연도 구성이 다르거나 명단에 없는 회사는 채우지 않는다."""
    if base.get("years") != YEARS:
        return []
    have = {r["cc"] for r in rows}
    return [{**r, "n": names[r["cc"]]} for r in base.get("rows", []) if r["cc"] in names and r["cc"] not in have]


def main() -> int:
    names = {}
    text = (DATA / "companies.js").read_text(encoding="utf-8")
    for row in re.finditer(r'\[\s*"([^"]+)",\s*"(\d{8})"', text):
        names.setdefault(row.group(2), row.group(1))
    rows = []
    for code, p in load_profiles().items():
        perf = (p or {}).get("performance") or {}
        yrs = perf.get("years") or []
        pick = lambda k: [(perf.get(k) or [None] * len(yrs))[yrs.index(y)] if y in yrs else None for y in YEARS]
        r, o = pick("매출액"), pick("영업이익")
        if code not in names or not all(isinstance(v, (int, float)) for v in r):
            continue
        src = "감사보고서" if p.get("fin_source") == "audit" else "사업보고서"
        rows.append({"n": names[code], "cc": code, "s": "별도", "r": r, "o": o, "src": f"DART {src}(기업 프로필)"})
    kept = fill_missing(rows, names, json.loads(BASE.read_text(encoding="utf-8")) if BASE.exists() else {})
    rows += kept
    if kept:
        print(f"이전 값으로 채움 {len(kept)}곳: " + ", ".join(r["n"] for r in kept[:20]))
    out = {"years": YEARS, "basis": "개별(별도) 재무제표, 억 원", "rows": rows}
    (DATA / "biz-profile-fin.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"저장 site/data/biz-profile-fin.json · {len(rows)}곳")
    return 0


if __name__ == "__main__":
    sys.exit(main())
