"""중소벤처기업부 '기술혁신형 중소기업(이노비즈) 생산품 목록' CSV → scripts/data/corp-innobiz.json (명단에 있는 회사만)

- 이노비즈는 중소기업만 받는 인증이다. 확인서 유효기간이 남은 곳만 쓴다. 인증 뒤 중견이 된 곳이 있을 수 있어 다른 근거가 없을 때만 쓴다.
- 이름이 아니라 사업자등록번호(site/data/biz-regno.json, DART 값)로 맞춘다. 대표자 등 다른 항목은 저장하지 않는다.
- 원본(무료, 로그인 없이 내려받기): https://www.data.go.kr/data/15134641/fileData.do
사용(해마다 9월 갱신 뒤): python scripts/import_innobiz.py <내려받은 CSV>
"""
import csv
import datetime as dt
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "scripts" / "data" / "corp-innobiz.json"


def digits(v) -> str:
    return re.sub(r"\D", "", str(v or ""))


def match(table: list, regno: dict) -> dict:
    """{회사명: 유효기간 종료일}. 같은 번호가 여러 줄이면 가장 늦은 종료일."""
    head = table[0]
    k, e = head.index("사업자번호"), head.index("확인서유효기간종료일")
    last: dict = {}
    for r in table[1:]:
        if len(r) == len(head) and digits(r[k]) and re.fullmatch(r"\d{4}-\d\d-\d\d", r[e].strip()):
            no = digits(r[k]).zfill(10)
            last[no] = max(last.get(no, ""), r[e].strip())
    return {n: last[digits(v)] for n, v in sorted(regno.items()) if digits(v) in last}


def main() -> int:
    raw = Path(sys.argv[1]).read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp949")
    table = list(csv.reader(text.splitlines()))
    if len(table) < 10_000:
        print(f"중단: {len(table)}줄만 읽혔다(형식 확인 필요)")
        return 1
    regno = json.loads((ROOT / "site/data/biz-regno.json").read_text(encoding="utf-8"))["rows"]
    rows = match(table, regno)
    OUT.write_text(json.dumps({"source": "중소벤처기업부 기술혁신형 중소기업 생산품 목록(공공데이터포털 15134641)", "imported": dt.date.today().isoformat(),
                               "rows": {n: {"until": u} for n, u in rows.items()}}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"인증 {len(table) - 1}줄 중 명단 {len(rows)}곳")
    return 0


if __name__ == "__main__":
    sys.exit(main())
