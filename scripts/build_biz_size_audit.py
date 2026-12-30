"""비상장사 규모 보충: DART 최근 감사보고서 주석의 '중소기업기본법에 의한 중소기업' 문장 → scripts/data/corp-audit-size.json

- 대상: 경영분석 명단 중 정기보고서로 규모를 확인하지 못한 곳. 2024년 이후 제출된 가장 최근의 (개별)감사보고서만 본다.
- 회사가 스스로 '중소기업기본법(중소기업법)…중소기업에 해당/중소기업으로서'라고 적은 경우만 중소로 본다.
  '중소기업 회계처리 특례'만 적은 곳(유예 기간에도 쓸 수 있다)과 중소기업에서 제외됐다고 적은 곳은 판단하지 않는다.
- 이름·매출로 추정하지 않는다. 키는 환경변수 DART_API_KEY 로만 받고 출력하지 않는다.
사용: python scripts/build_biz_size_audit.py  (다음에 build_biz_size.py 실행)
"""
from __future__ import annotations

import datetime as dt
import io
import json
import os
import re
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "scripts" / "data" / "corp-audit-size.json"
CACHE = Path(os.environ.get("BIZ_AUDIT_CACHE", "/tmp/biz-audit-cache"))
SELF = re.compile(r"중소기업\s*(?:기본)?법\s*(?:에\s*(?:의한|따른|의해|의거한)|상의?|의)?\s*중소기업\s*(?:에\s*해당|에\s*속|으로|이며|이므로|인\s)")
OUTED = re.compile(r"중소기업(?:에|의)?\s*(?:더\s*이상\s*)?(?:해당(?:하지|되지)\s*(?:않|아니)|범위에서\s*제외|에서\s*제외)|중소기업\s*유예|유예\s*기간[^.]{0,40}중소기업|전기까지[^.]{0,30}중소기업")


def plain(doc: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>|&nbsp;|&cr;", " ", doc))


def stated_sme(text: str) -> str | None:
    """중소기업이라고 직접 적은 문장(앞뒤 조금 포함). 없거나 제외됐다는 말이 함께 있으면 None."""
    m = SELF.search(text)
    if not m or OUTED.search(text):
        return None
    return text[max(0, m.start() - 30):m.end() + 40].strip()


def read_report(code: str, name: str) -> dict:
    from build_biz_size import get
    f = CACHE / f"{code}.json"
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    out: dict = {}
    j = get("list.json", corp_code=code, bgn_de="20240101", end_de=dt.date.today().strftime("%Y%m%d"), pblntf_ty="F", page_count=50).json()
    if j.get("status") not in ("000", "013"):
        raise RuntimeError(f"DART 응답 {j.get('status')}")
    reps = [x for x in j.get("list", []) if "감사보고서" in x["report_nm"] and "연결" not in x["report_nm"]]
    if reps:
        x = max(reps, key=lambda r: r["rcept_no"])
        out = {"rcp": x["rcept_no"], "rpt": re.sub(r"\s+", " ", x["report_nm"]).strip()}
        with zipfile.ZipFile(io.BytesIO(get("document.xml", rcept_no=x["rcept_no"]).content)) as z:
            raw = [z.read(i) for i in z.namelist()]
        text = ""
        for b in raw:
            try:
                text += b.decode("utf-8")
            except UnicodeDecodeError:
                text += b.decode("cp949", "replace")
        text = plain(text)
        q = stated_sme(text)
        if q:
            out["quote"] = q
        elif m := OUTED.search(text):
            out["outed"] = text[max(0, m.start() - 60):m.end() + 40].strip()
    CACHE.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    return out


def main() -> int:
    size = json.loads((ROOT / "site/data/biz-size.json").read_text(encoding="utf-8"))
    roster = json.loads((ROOT / "site/data/biz-roster.json").read_text(encoding="utf-8"))
    old = json.loads(OUT.read_text(encoding="utf-8"))["rows"] if OUT.exists() else {}
    periodic = {n for n, r in size["rows"].items() if not r.get("src")}
    todo = {e["cc"]: e["n"] for g in roster["groups"] for i in g["items"] for e in i["dom"] if e.get("cc") and e["n"] not in periodic}
    fail, rows, none = [], {}, 0

    def one(it):
        try:
            return it, read_report(*it)
        except Exception as e:  # noqa: BLE001 - 한 곳의 실패로 전체를 멈추지 않는다. 주소(키)는 남기지 않는다
            return it, type(e).__name__
    with ThreadPoolExecutor(6) as pool:
        for (code, name), r in pool.map(one, todo.items()):
            if isinstance(r, str):
                fail.append(f"{name}({r})")
                if code in old:  # 조회 실패는 '미해당'이 아니다. 전에 확인한 값을 그대로 둔다
                    rows[code] = old[code]
            elif r.get("quote"):
                rows[code] = {"n": name, "size": "중소", "rcp": r["rcp"], "rpt": r["rpt"], "quote": r["quote"]}
            elif r.get("outed"):
                rows[code] = {"n": name, "outed": r["outed"], "rcp": r["rcp"], "rpt": r["rpt"]}
            elif not r:
                none += 1
    if len(fail) > len(todo) * 0.2:
        print(f"중단: 조회 실패 {len(fail)}/{len(todo)}곳 — 저장하지 않음")
        return 1
    OUT.write_text(json.dumps({"source": "DART 감사보고서 주석(중소기업기본법상 중소기업 기재)", "updated": dt.date.today().isoformat(), "rows": dict(sorted(rows.items()))},
                              ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    said = sum(1 for r in rows.values() if r.get("size"))
    outed = len(rows) - said
    print(f"대상 {len(todo)}곳 · 중소 기재 {said}곳 · 중소 제외 기재 {outed}곳 · 감사보고서 없음 {none}곳 · 실패 {len(fail)}곳", fail[:10])
    return 0


if __name__ == "__main__":
    sys.exit(main())
