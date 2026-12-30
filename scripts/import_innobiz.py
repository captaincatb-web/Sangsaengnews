"""중소벤처기업부 이노비즈·메인비즈(기술혁신형·경영혁신형 중소기업) 명단 CSV → scripts/data/corp-innobiz.json (명단에 있는 회사만)

- 둘 다 중소기업만 받는 인증이다. 유효기간은 build_biz_size.py 가 본다. 인증 뒤 중견이 된 곳이 있을 수 있어 다른 근거가 없을 때만 쓴다.
- 이름이 아니라 사업자등록번호(site/data/biz-regno.json, DART 값)로 맞춘다. 대표자 등 다른 항목은 저장하지 않는다.
- 벤처기업 명단(공공데이터포털 15084581)에는 사업자등록번호가 없어 회사명·대표자 성·시군구가 모두 맞은 곳만 사람이 넣는다(src: 벤처기업). 이 줄은 다시 가져와도 남는다.
- 원본(무료, 로그인 없이 내려받기): 이노비즈 https://www.data.go.kr/data/15134641/fileData.do , 이노비즈·메인비즈 묶음(zip) https://www.data.go.kr/data/3033893/fileData.do
사용(해마다 갱신 뒤): python scripts/import_innobiz.py <CSV> [<CSV> ...]   # 열 이름으로 이노비즈·메인비즈를 구분한다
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
    k, e = (head.index(c) for c in (("사업자등록번호", "인증만료일") if "인증만료일" in head else ("사업자번호", "확인서유효기간종료일")))
    last: dict = {}
    for r in table[1:]:
        if len(r) == len(head) and digits(r[k]) and re.fullmatch(r"\d{4}-\d\d-\d\d", r[e].strip()):
            no = digits(r[k]).zfill(10)
            last[no] = max(last.get(no, ""), r[e].strip())
    return {n: last[digits(v)] for n, v in sorted(regno.items()) if digits(v) in last}


def read(path: str) -> list:
    raw = Path(path).read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp949")
    return list(csv.reader(text.splitlines()))


def main() -> int:
    regno = json.loads((ROOT / "site/data/biz-regno.json").read_text(encoding="utf-8"))["rows"]
    old = json.loads(OUT.read_text(encoding="utf-8"))["rows"] if OUT.exists() else {}
    rows = {n: r for n, r in old.items() if r.get("src") == "벤처기업"}
    for path in sys.argv[1:]:
        table = read(path)
        if len(table) < 10_000:
            print(f"중단: {len(table)}줄만 읽혔다(형식 확인 필요)")
            return 1
        src = "메인비즈" if "인증만료일" in table[0] else "이노비즈"
        found = match(table, regno)
        print(f"{src} {len(table) - 1}줄 중 명단 {len(found)}곳")
        for n, u in found.items():
            if u > rows.get(n, {}).get("until", ""):
                rows[n] = {"until": u, "src": src}
    OUT.write_text(json.dumps({"source": "중소벤처기업부 기술혁신형·경영혁신형 중소기업 명단(공공데이터포털 15134641·3033893), 벤처기업 명단(15084581)",
                               "imported": dt.date.today().isoformat(), "rows": dict(sorted(rows.items()))}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"모두 {len(rows)}곳")
    return 0


if __name__ == "__main__":
    sys.exit(main())
