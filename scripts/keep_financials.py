"""이번 수집에서 빠진 회사의 재무를, 공개 중인 사이트의 직전 값으로 채운다.

DART 응답이 느린 날은 build_financials.py 가 제한 시간에 걸려 명단 끝의 회사를 못 받는다. 그대로 두면 그 회사의 경영분석이 사라진다.
명단에서 일부러 뺀 회사는 되살리지 않는다(지금 명단에 있는 회사만 채운다). 공개 값을 받지 못하면 아무것도 바꾸지 않는다.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site/data/financials.js"
LIVE = "https://captaincatb-web.github.io/Sangsaengnews/data/financials.js"
ROWS = re.compile(r"(window\.COMPANY_FINANCIALS = )(\[.*?\])(;\n)", re.S)


def merge(now: str, live: str, names: set) -> tuple[str, list]:
    m, p = ROWS.search(now), ROWS.search(live)
    if not m or not p:
        return now, []
    rows = json.loads(m[2])
    have = {r["c"] for r in rows}
    add = [r for r in json.loads(p[2]) if r["c"] not in have and r.get("k") in names]
    if not add:
        return now, []
    body = json.dumps(rows + add, ensure_ascii=False, separators=(",", ":"))
    return now[:m.start(2)] + body + now[m.end(2):], [r["n"] for r in add]


def main() -> int:
    sys.path.insert(0, str(ROOT / "scripts"))
    from build_financials import universe_names
    try:
        with urllib.request.urlopen(LIVE, timeout=60) as r:
            live = r.read().decode("utf-8")
    except OSError as e:
        print("공개 값을 받지 못해 그대로 둡니다:", e)
        return 0
    out, added = merge(OUT.read_text(encoding="utf-8"), live, {e[1] for e in universe_names()})
    if added:
        OUT.write_text(out, encoding="utf-8")
    print(f"직전 값으로 채운 회사 {len(added)}곳")
    return 0


if __name__ == "__main__":
    sys.exit(main())
