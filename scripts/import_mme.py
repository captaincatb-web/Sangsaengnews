"""중견기업 확인서 발급 명단(중견기업정보마당 엑셀) → scripts/data/corp-mme.json (명단에 있는 회사만)

- 사업자등록번호(site/data/biz-regno.json, DART 값)로 맞춘다. 가져온 날 유효하거나 끝난 지 180일 안인 확인서만 쓰고(갱신 발급에 몇 달 걸린다) 회사명과 유효기간 종료일만 저장한다.
- 사이트가 자동 수집을 막으므로 사람이 '중견기업 확인서 → 발급정보 공개'에서 엑셀을 내려받는다: https://www.mme.or.kr/
사용(확인서가 새로 나오는 하반기에 해마다): python scripts/import_mme.py <엑셀>
"""
import datetime as dt
import json
import re
import sys
import warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "scripts" / "data" / "corp-mme.json"


def digits(v) -> str:
    return re.sub(r"\D", "", str(v or ""))


def match(table: list, regno: dict, today: str) -> dict:
    """{회사명: 유효기간 종료일}. 오늘 유효하거나 끝난 지 180일 안인 확인서만, 여러 장이면 가장 늦은 종료일."""
    head = list(table[0])
    k, a, b = (head.index(c) for c in ("사업자번호", "유효기간시작", "유효기간종료"))
    last: dict = {}
    since = (dt.date.fromisoformat(today) - dt.timedelta(days=180)).isoformat()
    for r in table[1:]:
        s, e = str(r[a] or "")[:10], str(r[b] or "")[:10]
        if len(digits(r[k])) == 10 and s <= today and e >= since:
            last[digits(r[k])] = max(last.get(digits(r[k]), ""), e)
    return {n: last[digits(v)] for n, v in sorted(regno.items()) if digits(v) in last}


def main() -> int:
    import openpyxl
    warnings.filterwarnings("ignore", module="openpyxl")
    table = list(openpyxl.load_workbook(sys.argv[1], data_only=True).active.iter_rows(values_only=True))
    if len(table) < 10_000:
        print(f"중단: {len(table)}줄만 읽혔다(전체 연도로 내려받았는지 확인 필요)")
        return 1
    today = dt.date.today().isoformat()
    rows = match(table, json.loads((ROOT / "site/data/biz-regno.json").read_text(encoding="utf-8"))["rows"], today)
    OUT.write_text(json.dumps({"source": "한국중견기업연합회 중견기업정보마당 중견기업 확인서 발급정보", "imported": today,
                               "rows": {n: {"until": u} for n, u in rows.items()}}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"발급 {len(table) - 1}건 중 유효한 명단 {len(rows)}곳")
    return 0


if __name__ == "__main__":
    sys.exit(main())
