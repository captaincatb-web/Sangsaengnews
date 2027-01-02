"""사업보고서 원문(OpenDART document.xml 의 zip)에서 연간 매출액·영업이익을 읽는다. DART 주요계정 자료가 없는 회사(코넥스 등)에만 쓴다.

- 당기·전기: 보고서에 붙은 감사보고서(개별 _00760, 연결 _00761)를 datagokr/read_audit.py 규칙으로 읽는다.
- 첨부가 없으면 본문의 '재무제표'·'연결재무제표' 항목만 읽는다(요약표는 연결·개별을 가리기 어려워 쓰지 않는다).
- 전전기: 본문 표 가운데 당기·전기가 감사보고서 값과 모두 같은 행의 셋째 칸만 쓴다. 같은 표를 찾지 못하면 비운다.
- 확실하지 않으면 값을 만들지 않고 비운다.
"""
from __future__ import annotations

import io
import re
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "datagokr"))
from read_audit import OP, SALE, consolidated, label, number, read, signed, statements, text  # noqa: E402


def files(raw: bytes) -> tuple[str, list[str]]:
    """zip → (본문, 첨부 감사보고서들). 첨부는 파일 이름이 _00760·_00761 로 끝난다."""
    body, audits = "", []
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        for i in sorted(z.infolist(), key=lambda i: i.filename):
            b = z.read(i)
            try:
                t = b.decode("utf-8")
            except UnicodeDecodeError:
                t = b.decode("cp949", "replace")
            if re.search(r"_0076\d\.xml$", i.filename):
                audits.append(t)
            else:
                body = max(body, t, key=len)
    return body, audits


def sections(body: str) -> dict:
    """본문의 재무제표 항목 → {"CFS": 글, "OFS": 글}. 주석·요약 항목은 뺀다."""
    ms, out = list(re.finditer(r"<TITLE\b[^>]*>(.*?)</TITLE>", body, re.S)), {}
    for m, n in zip(ms, ms[1:] + [None]):
        t = re.sub(r"^[\d.\-\s]+", "", text(m[1])).replace(" ", "")
        if t in ("재무제표", "연결재무제표"):
            out.setdefault("CFS" if t[0] == "연" else "OFS", body[m.end():n.start() if n else len(body)])
    return out


def third(body: str, got: dict) -> dict:
    """본문에서 당기·전기가 got 과 같은 표를 찾아 전전기 값을 돌려준다. 표마다 값이 다르면 비운다."""
    found = {"sale": set(), "op": set()}
    for unit, rows, _ in statements(body):
        if re.search(r"증감|차이|증가|감소|변동", "".join(t for r in rows[:3] for _, t in r)):
            continue  # 셋째 칸이 전전기가 아니라 증감액인 표
        out, tol = {}, max(1.0, (unit or 0) / 1e6)
        for r in rows:
            lab = label(r[0][1])
            key = "sale" if SALE.match(lab) else "op" if OP.match(lab) else None
            if not key or key in out or not unit:
                continue
            v = [n for _, t in r[1:] if (n := number(t)) is not None and ("," in t or n == 0 or abs(n) >= 1000)]
            if len(v) != 3:
                continue
            v = [x * unit / 1e6 for x in signed(lab, tuple(v)) if x is not None]
            if len(v) == 3 and None not in got[key] and all(abs(a - b) <= tol for a, b in zip(v, got[key])) and (v[2] == 0 or abs(abs(v[0] - v[1]) - abs(v[2])) > 2 * tol):
                out[key] = v[2]
        if "sale" in out and "op" in out:
            for k, x in out.items():
                found[k].add((x, tol))
    out = {}
    for k, v in found.items():
        if v:
            x, tol = min(v, key=lambda q: q[1])  # 단위가 가장 작은 표
            if all(abs(x - y) <= max(tol, t) for y, t in v):
                out[k] = x
    return out


def annual(raw: bytes) -> dict:
    """{"OFS"|"CFS": {0: [매출, 영업이익], -1: …, -2: …}} 백만 원. 0 = 당기, -1 = 전기, -2 = 전전기"""
    body, audits = files(raw)
    out = {}
    docs = [("CFS" if consolidated(d) else "OFS", d) for d in audits] or list(sections(body).items())
    for fs, doc in docs:
        got = read(doc)
        if not got or fs in out:
            continue
        old = third(body, got)
        cells = {0: [got["sale"][0], got["op"][0]], -1: [got["sale"][1], got["op"][1]], -2: [old.get("sale"), old.get("op")]}
        out[fs] = {k: [None if x is None else round(x) for x in v] for k, v in cells.items() if any(x is not None for x in v)}
    return {k: v for k, v in out.items() if v}
