"""연도·분기 실적(국내업체) 표의 사업자등록번호 자료(site/data/biz-regno.json)를 만든다.

- 출처는 DART 기업개황(company.json)의 bizr_no 뿐이다. 사내 자료·업체 제공 자료의 번호는 쓰지 않는다.
- 공개는 이 화면(management-quarters.html)에만 허용된 예외다(2026-12-29 사용자 승인). 다른 자료·화면으로 옮기지 않는다.
- 자릿수·검증숫자가 맞지 않으면 넣지 않는다. 조회 실패(fail)와 번호 없음(none)을 구분한다.
- API 키는 환경변수 DART_API_KEY 로만 받는다.
사용: DART_API_KEY=... python scripts/build_biz_regno.py   # 업체별 결과를 캐시해 이어서 받는다
"""
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import build_biz_size as bs

OUT = bs.ROOT / "site" / "data" / "biz-regno.json"
CACHE = Path(os.environ.get("BIZ_REGNO_CACHE", "/tmp/biz-regno-cache"))


def clean(raw: str) -> str | None:
    """국세청 검증숫자까지 맞는 10자리만 000-00-00000 꼴로 돌려준다."""
    d = re.sub(r"\D", "", raw or "")
    if len(d) != 10 or d == "0" * 10:
        return None
    n = [int(c) for c in d]
    s = sum(a * b for a, b in zip(n, (1, 3, 7, 1, 3, 7, 1, 3, 5))) + n[8] * 5 // 10
    return f"{d[:3]}-{d[3:5]}-{d[5:]}" if (10 - s % 10) % 10 == n[9] else None


def main() -> int:
    if not os.environ.get("DART_API_KEY"):
        print("DART_API_KEY 없음 — 건너뜀")
        return 0
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {"rows": {}}
    names, code = bs.codes()
    CACHE.mkdir(parents=True, exist_ok=True)

    def work(n):
        c = code.get(n)
        if not c:
            return n, "none", None
        cf = CACHE / f"{c}.json"
        if cf.exists():
            j = json.loads(cf.read_text(encoding="utf-8"))
        else:
            try:
                j = bs.get("company.json", corp_code=c).json()
            except (RuntimeError, ValueError):
                return n, "fail", old["rows"].get(n)
            if j.get("status") != "000":
                return n, "fail", old["rows"].get(n)
            j = {"bizr_no": j.get("bizr_no", ""), "corp_name": j.get("corp_name", "")}
            cf.write_text(json.dumps(j, ensure_ascii=False), encoding="utf-8")
        v = clean(j["bizr_no"])
        return n, "ok" if v else "none", v

    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(work, names))
    rows = {n: v for n, _, v in res if v}
    none, fail = [n for n, s, _ in res if s == "none"], [n for n, s, v in res if s == "fail" and not v]
    print(f"번호 확인 {len(rows)}곳 · 없음 {len(none)}곳 {none} · 실패 {len(fail)}곳")
    if len(rows) < 0.9 * len(old["rows"]):
        print("중단: 이전보다 크게 줄었다")
        return 1
    if rows != old["rows"]:
        OUT.write_text(json.dumps({"version": 1, "updated": datetime.now().strftime("%Y-%m-%d"), "basis": "DART 기업개황(company.json) 공시 값",
                                   "rows": rows, "none": none, "fail": fail}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return 2 if fail else 0


if __name__ == "__main__":
    sys.exit(main())
