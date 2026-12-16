"""한국산업단지공단 전국등록공장현황(CSV)에서 프로필 기업과 회사명이 같은 공장만 골라 site/data/factory-sites.js로 저장.

사용: python3 scripts/factory/match_factories.py <등록공장현황.csv> [기준일 YYYY-MM-DD]
- 원본 CSV(22만 건)는 저장소에 올리지 않는다. 결과에는 회사명이 일치한 공장의 주소·단지명·생산품만 남긴다.
- 원본에는 대표자명·사업자번호가 없다. 회사명만 같은 다른 회사일 수 있어 화면에서는 '확인 필요'를 함께 표시한다.
"""
from __future__ import annotations

import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "site" / "data" / "factory-sites.js"
PAREN = re.compile(r"\((주|유|사|재|합|합자|합명|유한|株)\)|㈜|㈔")
WORDS = re.compile(r"주식회사|유한책임회사|유한회사|합자회사|합명회사|농업회사법인|영농조합법인")
NONWORD = re.compile(r"[^0-9a-z가-힣]")


def norm(name: str) -> str:
    s = (name or "").lower()
    s = PAREN.sub("", s)
    s = WORDS.sub("", s)
    return NONWORD.sub("", s)


def load_companies():
    text = (ROOT / "site" / "data" / "companies.js").read_text(encoding="utf-8")
    out = {}
    for m in re.finditer(r'\["([^"]+)",\s*"(\d{8})",\s*"[^"]*"(?:,\s*"([^"]*)")?\]', text):
        name, code, note = m.group(1), m.group(2), m.group(3) or ""
        keys = {norm(name)}
        dm = re.search(r"DART 법인명\s*([^\s,·]+)", note)
        if dm:
            keys.add(norm(dm.group(1)))
        for k in keys:
            if len(k) >= 2:
                out.setdefault(k, set()).add(code)
    return out


def main():
    src = Path(sys.argv[1])
    as_of = sys.argv[2] if len(sys.argv) > 2 else ""
    if not as_of:
        m = re.search(r"(\d{4})(\d{2})(\d{2})", src.name)
        as_of = f"{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else ""
    names = load_companies()
    hits = defaultdict(list)
    total = 0
    with src.open(encoding="cp949", errors="replace", newline="") as f:
        for row in csv.DictReader(f):
            total += 1
            codes = names.get(norm(row.get("회사명", "")))
            if not codes:
                continue
            addr = re.sub(r"\s+", " ", (row.get("공장주소") or "").strip())
            if not addr:
                continue
            prod = re.sub(r"\s+", " ", (row.get("생산품") or "").strip())
            if len(prod) > 80:
                prod = prod[:79].rstrip(", ") + "…"
            for code in codes:
                hits[code].append([addr, (row.get("단지명") or "").strip(), prod, row.get("회사명", "").strip()])
    by_code = {}
    for code, rows in sorted(hits.items()):
        seen, uniq = set(), []
        for r in rows:
            if r[0] not in seen:
                seen.add(r[0]); uniq.append(r)
        by_code[code] = uniq
    doc = {
        "as_of": as_of,
        "source": "한국산업단지공단 전국등록공장현황(공공데이터포털)",
        "fields": ["공장주소", "단지명", "생산품", "등록 회사명"],
        "by_code": by_code,
    }
    OUT.write_text("// 한국산업단지공단 전국등록공장현황 중 프로필 기업과 회사명이 같은 공장. scripts/factory/match_factories.py로 생성\n"
                   f"window.FACTORY_SITES = {json.dumps(doc, ensure_ascii=False, separators=(',', ':'))};\n", encoding="utf-8")
    n = sum(len(v) for v in by_code.values())
    print(f"원본 {total:,}건 → 일치 기업 {len(by_code)}곳, 공장 {n:,}건 → {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024}KB)")
    big = sorted(by_code.items(), key=lambda kv: -len(kv[1]))[:12]
    print("공장 수 많은 순:", [(c, len(v), v[0][3]) for c, v in big])


if __name__ == "__main__":
    main()
