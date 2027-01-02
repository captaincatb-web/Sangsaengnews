"""받아 둔 재료(fetch_unlisted.py) → site/data/lookup-more.json : 비상장사 연간 매출·영업이익

rows: [이름, 법인등록번호, 개별 [매출 3년, 영업이익 3년] | 0, 연결 | 0, 결산월, 최근 감사보고서 접수번호, 최근 감사보고서의 결산 연도(음수 = 원문을 아직 안 읽음, 양수 = 읽음, 1 = 원문에서 읽지 못함, 0 = 결산 연도를 모름), 연결감사보고서 접수번호, 영문 이름, 사업자등록번호(금융위원회 기업기본정보, 회사를 찾는 데만 쓴다)]  값은 백만 원
- 대상은 최근 2년 안에 감사보고서를 낸 회사 중 정기보고서 자료(lookup.json)에 없는 곳. 값이 없어도 이름과 보고서 링크는 남긴다.
- 금융위원회 자료의 0은 빠진 값인 경우가 있어(정기보고서 회사와 대조해 확인) 빈칸으로 둔다.
- 감사보고서 원문에서 읽은 값은 새 감사보고서가 나올 때까지 지킨다.
"""
from __future__ import annotations

import csv
import datetime as dt
import gzip
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "site/data/lookup-more.json"
EXTRA = Path(__file__).with_name("extra_unlisted.json")


def add_extra(rows, extra, years, periodic):
    """감사보고서가 없는 회사를 직접 확인한 값으로 붙인다. 다른 자료에 이미 있으면 넣지 않는다."""
    have = {r[1] for r in rows} | {r[4] for r in periodic}
    for r in extra["rows"]:
        if r[1] in have:
            continue
        r = list(r)
        for i in (2, 3):
            if r[i]:
                at = {(k, y): r[i][k * len(extra["years"]) + j] for k in (0, 1) for j, y in enumerate(extra["years"])}
                r[i] = [at.get((k, y)) for k in (0, 1) for y in years]
                r[i] = r[i] if any(v is not None for v in r[i]) else 0
        rows.append(r)
    return sorted(rows, key=lambda r: (r[0], r[1]))


def read(path: Path):
    with gzip.open(path, "rt", encoding="utf-8") as f:
        it = csv.reader(f, delimiter="\t", quoting=csv.QUOTE_NONE)
        next(it)
        yield from it


def mil(v: str):
    try:
        n = float(v)
    except ValueError:
        return None
    return (round(n / 1e6, 1 if abs(n) < 1e8 else None) or None) if n else None


def choose(rows: list):
    """같은 회사·연도의 행이 여럿이면 값이 있는 가장 늦은 기준일. 같은 기준일에 값이 다르면 어느 쪽인지 알 수 없어 비운다."""
    rows = [r for r in rows if r[4] in ("KRW", "") and (mil(r[5]) is not None or mil(r[6]) is not None)]
    if not rows:
        return None
    top = max(r[3] for r in rows)
    vals = {(mil(r[5]), mil(r[6])) for r in rows if r[3] == top}
    return vals.pop() if len(vals) == 1 else None


def crno_of(rows: list) -> str:
    ok = [r for r in rows if re.fullmatch(r"\d{13}", r[0]) and r[0].strip("0")]
    return max(ok, key=lambda r: r[6])[0] if ok else ""


def biz_of(rows: list, no: str) -> str:
    """법인등록번호가 같은 행 중 가장 늦게 공개된 올바른 사업자등록번호(검증 숫자까지 맞는 것). 없으면 빈칸"""
    def ok(b):
        if not re.fullmatch(r"\d{10}", b) or not b.strip("0"):
            return False
        n = [int(x) for x in b]
        t = sum(x * w for x, w in zip(n, (1, 3, 7, 1, 3, 7, 1, 3, 5))) + n[8] * 5 // 10
        return (10 - t % 10) % 10 == n[9]
    got = [(r[6], r[7]) for r in rows if no and r[0] == no and len(r) > 7 and ok(r[7])]
    return max(got)[1] if got else ""


def build(audit, corp, fin, periodic, years, old, eng=None):
    by_corp, vals = defaultdict(list), defaultdict(list)
    for r in corp:
        by_corp[r[1]].append(r)
    for r in fin:
        if r[2] in ("110", "120"):
            vals[(r[0], r[1], r[2])].append(r)
    known = {r[7] for r in periodic} | {r[4] for r in periodic if r[4]}
    reps = defaultdict(dict)
    for c, kind, name, rcp, title in audit:
        reps[c][kind] = (name, rcp, title)
    keep = {(r[5], r[7]): r for r in old if r[6] > 0}
    was = {r[5]: r[8] for r in old if len(r) > 8 and r[8]}  # 영문 이름을 못 받은 날은 전에 받은 것을 지킨다
    prev = {(r[5], r[7]): r for r in old}
    had = {r[5]: r[9] for r in old if len(r) > 9 and r[9]}
    rows = []
    for c, k in reps.items():
        name, rcp, title = k.get("F001") or k["F002"]
        no = crno_of(by_corp.get(c, []))
        if c in known or (no and no in known):
            continue
        m = re.search(r"\((\d{4})\.(\d{2})\)", title)
        got = {}
        for d in ("120", "110"):
            v = [choose(vals.get((no, str(y), d), [])) or (None, None) for y in years] if no else []
            got[d] = [x[0] for x in v] + [x[1] for x in v] if any(a is not None or b is not None for a, b in v) else 0
        row = [name, no, got["120"], got["110"], m[2] if m else "12", rcp, -int(m[1]) if m else 0, k["F002"][1] if len(k) > 1 else "", (eng or {}).get(c) or was.get(rcp, ""),
               biz_of(by_corp.get(c, []), no) or had.get(rcp, "")]
        o = keep.get((rcp, row[7]))
        if o:
            row[6] = o[6]
            for i in (2, 3):
                a, b = o[i] or [None] * 6, row[i] or [None] * 6
                n = [x if x is not None else y for x, y in zip(a, b)]
                row[i] = n if any(x is not None for x in n) else 0
        o = prev.get((rcp, row[7]))
        for i in (2, 3) if o else ():  # 금융위원회가 더는 주지 않는 지난 연도 값은 전에 받은 것을 지킨다(보고서가 그대로인 회사만)
            n = [x if x is not None else y for x, y in zip(row[i] or [None] * (2 * len(years)), o[i] or [None] * (2 * len(years)))]
            row[i] = n if any(x is not None for x in n) else 0
        rows.append(row)
    return sorted(rows, key=lambda r: (r[0], r[1]))


def main() -> int:
    src, today = Path(sys.argv[1]), dt.date.today()
    periodic = json.loads((ROOT / "site/data/lookup.json").read_text(encoding="utf-8"))
    years = [p[0] for p in periodic["periods"] if not p[1]]
    # 정기보고서에 최근 연간 실적이 없는 회사(정기보고서를 그만 낸 곳 등)는 여기서도 채운다. 겹치면 화면에서 한 줄로 합친다
    last = max((p[0], i) for i, p in enumerate(periodic["periods"]) if not p[1])[1]
    periodic["rows"] = [r for r in periodic["rows"] if any(t and (t[0][last] is not None or t[1][last] is not None) for t in r[5])]
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    corp = list(read(src / "corp.tsv.gz"))
    rows = build(read(src / "audit.tsv.gz"), corp, read(src / "fin.tsv.gz"), periodic["rows"], years,
                 old["rows"] if old.get("years") == years else [], dict(read(src / "eng.tsv.gz")) if (src / "eng.tsv.gz").exists() else {})
    rows = add_extra(rows, json.loads(EXTRA.read_text(encoding="utf-8")), years, periodic["rows"])
    for r in rows:
        if len(r) < 10:  # 직접 붙인 회사
            r.append(biz_of(corp, r[1]))
    if len(rows) < max(30000, 0.9 * len(old.get("rows") or [])):
        print("회사 수가 너무 적어 저장하지 않음", len(rows))
        return 1
    OUT.write_text(json.dumps({"updated": today.isoformat(), "unit": "백만원", "years": years, "rows": rows}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print("비상장사", len(rows), "곳, 값 있음", sum(bool(r[2] or r[3]) for r in rows), "곳, 법인등록번호 없음", sum(not r[1] for r in rows), "곳, 사업자등록번호 있음", sum(bool(r[9]) for r in rows), "곳,", OUT.stat().st_size // 1024, "KB")
    for i, y in enumerate(years):
        print(y, "개별 매출", sum(bool(r[2] and r[2][i] is not None) for r in rows), "연결 매출", sum(bool(r[3] and r[3][i] is not None) for r in rows))
    return 0


if __name__ == "__main__":
    sys.exit(main())
