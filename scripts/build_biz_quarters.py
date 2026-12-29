"""경영분석(management.html) 국내업체 분기 실적을 DART 분기·반기·사업보고서로 모아 site/data/biz-quarters.json 을 만든다.

- 대상: site/data/biz-roster.json 의 국내업체(dom). 이름은 DART 회사 목록에서 build_financials 와 같은 규칙으로 찾는다.
- 분기: 상장사만(비상장사는 분기보고서가 없다). 누적 금액에서 3개월 값을 만들고 4분기는 연간 − 3분기 누적.
- 기준: 개별(별도) 재무제표, 억원. START_YEAR 1분기부터 최근 공시 분기까지.
- 못 찾거나 분기 공시가 없으면 값 없이 사유만 남긴다(값을 만들지 않는다).
- API 키는 환경변수 DART_API_KEY 로만 받는다.
사용: DART_API_KEY=... python scripts/build_biz_quarters.py          # 증분: 업체마다 다음 분기 공시만 확인, 새 공시가 있으면 그 업체만 다시 받음
      DART_API_KEY=... python scripts/build_biz_quarters.py --full   # 전체 다시 받기(정정 공시 반영 등)
- 자동 갱신: .github/workflows/biz-quarters.yml (평일, 새 분기가 나오면 커밋 → 그날 밤 사이트 배포에 반영)
"""
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import build_company_profiles as bcp
import build_financials as bf

ROOT = Path(__file__).resolve().parent.parent
ROSTER = ROOT / "site" / "data" / "biz-roster.json"
OUT = ROOT / "site" / "data" / "biz-quarters.json"
START_YEAR = 2024
# 명단 이름과 DART 이름이 달라 자동으로 못 찾는 곳: 고유번호를 직접 지정(DART 회사 목록으로 확인)
CORP = {"고영테크놀러지": "00579999",      # DART 이름 '고영'(098460)
        "마이크로컨텍솔루션": "00568188",  # DART 이름 '마이크로컨텍솔'(098120)
        "원익아이피에스": "01135941",      # DART 약칭 '원익IPS'(240810)
        "신성이엔지": "00136271"}         # 같은 이름 상장 2곳 중 현재 상장사(011930)
# 법인 변경 등으로 분기 수치의 범위가 다른 곳(화면에 함께 표시)
NOTES = {"한화비전": "상장 법인(489790) 개별(별도) 기준. 2024-09 신설·2025-01 舊한화비전 흡수합병 후 실적만 있음(합병 전 분기 없음). "
                     "IR의 시큐리티 부문 관리손익(연결)과 기준이 달라 연간 비교값과 맞지 않습니다."}
CACHE = Path(os.environ.get("BIZ_Q_CACHE", "/tmp/biz-quarters-cache"))  # 회사별 결과 캐시(재실행 시 이어서)


def series(api_key: str, corp_code: str, this_year: int) -> dict | None:
    cum = {}
    for year in range(START_YEAR, this_year + 1):
        for code, q in bf.QUARTER_CODES:
            if year == this_year and q == 4:
                continue
            rows = bcp.statement_rows(api_key, corp_code, year, code)
            for wait in (1.5, 3.0):
                if rows:
                    break
                time.sleep(wait)
                rows = bcp.statement_rows(api_key, corp_code, year, code)
            if rows:
                cum[(year, q)] = bcp.quarter_values(rows)
    return bf.quarters_from_cumulative(cum, None, START_YEAR)


def load_corps(key: str) -> list:
    """DART 회사 목록(하루 한 번 받아 캐시한다. 내려받기가 몇 분씩 걸릴 때가 있다)."""
    cf = CACHE / f"corp-list-{datetime.now():%Y%m%d}.json"
    if cf.exists():
        return json.loads(cf.read_text(encoding="utf-8"))
    corps = bf.load_corp_list(key)
    CACHE.mkdir(parents=True, exist_ok=True)
    cf.write_text(json.dumps(corps, ensure_ascii=False), encoding="utf-8")
    return corps


def next_quarter(label: str) -> tuple:
    """"'26.3Q" → (2026, 4), "'26.4Q" → (2027, 1)"""
    y, q = 2000 + int(label[1:3]), int(label[4])
    return (y, q + 1) if q < 4 else (y + 1, 1)


def has_report(key: str, code: str, year: int, q: int) -> bool:
    reprt = dict((n, c) for c, n in bf.QUARTER_CODES)[q]
    return bool(bcp.statement_rows(key, code, year, reprt))


def main() -> int:
    sys.stdout.reconfigure(line_buffering=True)
    full = "--full" in sys.argv[1:]
    key = os.environ.get("DART_API_KEY")
    if not key:
        print("DART_API_KEY 없음 — 건너뜀")
        return 0
    roster = json.loads(ROSTER.read_text(encoding="utf-8"))
    names = sorted({e["n"] for g in roster["groups"] for it in g["items"] for e in it.get("dom", [])})
    old = {} if full or not OUT.exists() else json.loads(OUT.read_text(encoding="utf-8"))
    old_rows = old.get("rows", {})
    corps = load_corps(key)
    found, missing, ambiguous, _ = bf.resolve([[n, n] for n in names], corps)
    # 프로필 기업(companies.js)에서 온 명단 행은 DART 고유번호(cc)가 이미 확인돼 있다
    cc = {e["n"]: e["cc"] for g in roster["groups"] for it in g["items"] for e in it.get("dom", []) if e.get("cc")}
    for n, code in {**cc, **CORP}.items():
        if n in names:
            found[code] = (n, n)
            missing = [m for m in missing if m != n]
            ambiguous = [m for m in ambiguous if m != n]
    stock = {c["corp_code"]: c["stock_code"] for c in corps}
    rows, why = {}, {n: "DART 회사 목록에서 못 찾음" for n in missing}
    why.update({n: "같은 이름 회사가 여럿" for n in ambiguous})
    now = datetime.now()
    this_year = now.year
    changed = []

    def work(item):
        code, (name, _) = item
        if not stock.get(code):
            why[name] = "비상장(분기 공시 없음)"
            return
        prev = old_rows.get(name)
        try:
            if prev and prev.get("c") == code and prev.get("labels") and prev["labels"][0] >= f"'{START_YEAR % 100}.1Q":
                y, q = next_quarter(prev["labels"][-1])
                if (y, q) > (this_year, (now.month - 1) // 3) or not has_report(key, code, y, q):
                    rows[name] = prev  # 새 분기 공시 없음: 그대로
                    return
            cf = CACHE / f"{code}-{now:%Y%m%d}.json"
            if cf.exists():
                q = json.loads(cf.read_text(encoding="utf-8")) or None
            else:
                q = series(key, code, this_year)
                CACHE.mkdir(parents=True, exist_ok=True)
                cf.write_text(json.dumps(q, ensure_ascii=False), encoding="utf-8")
        except Exception as e:  # 한 곳 실패가 전체를 막지 않게(이전 값 유지)
            if prev:
                rows[name] = prev
            else:
                why[name] = "조회 실패"
            print(f"[biz-quarters] {name}: 조회 실패 {type(e).__name__}")
            return
        if q:
            # 신설·합병 직후처럼 앞쪽 분기 매출이 0이면(사업이 아직 없던 법인) 비교에서 뺀다. 값을 만들지 않는다
            while q["labels"] and q["sales"][0] == 0:
                for k in ("labels", "sales", "op", "net"):
                    q[k] = q[k][1:]
        if q and q["labels"]:
            rows[name] = {"c": code, **q}
            if name in NOTES:
                rows[name]["note"] = NOTES[name]
            if rows[name] != prev:
                changed.append(name)
            print(f"{name} 분기 {len(q['labels'])}개 ({q['labels'][-1]})")
        elif prev:
            rows[name] = prev
        else:
            why[name] = "분기 실적 없음"

    with ThreadPoolExecutor(max_workers=bcp.WORKERS) as pool:
        list(pool.map(work, found.items()))
    # 분기 공시는 상장사만 있으므로, 비상장사를 빼고 받은 비율을 본다
    listed = sum(1 for code in found if stock.get(code))
    if len(rows) < 0.5 * listed:
        print(f"받은 곳이 너무 적어({len(rows)}/상장 {listed}) 저장하지 않습니다.")
        return 1
    if old and not changed and set(rows) == set(old_rows):
        print(f"새 분기 공시 없음 — 파일을 바꾸지 않습니다({len(rows)}곳).")
        return 0
    out = {"version": 1, "updated": now.strftime("%Y-%m-%d"), "unit": "억 원",
           "basis": "DART 분기·반기·사업보고서, 개별(별도) 재무제표. 4분기 = 연간 − 3분기 누적. 상장사만.",
           "rows": {n: rows[n] for n in sorted(rows)}, "none": {n: why[n] for n in sorted(why)}}
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    assert key not in text
    OUT.write_text(text + "\n", encoding="utf-8")
    print(f"저장: 분기 {len(rows)}곳 · 없음 {len(why)}곳 · 갱신 {len(changed)}곳 {changed[:20]} → {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
