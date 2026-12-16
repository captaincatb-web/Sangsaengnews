"""국토부 아파트 매매 실거래가 → 시군구·월별 집계(건수·중위가격). 개별 거래는 저장하지 않는다.

- 시군구 코드: data/life-raw/DT_1B04006.json(주민등록 인구, 행정구역 코드)의 말단 시군구
- 한 번 실행에 무료 가드 한도(per_run) 안에서 최근 월부터 채우고, 신고 기한(30일)이 지나지 않은 달은 다시 받는다.
- 결과: data/life-raw/apt-trade.json  {sgg: {"n": 이름, "sido": 시도, "m": {YYYYMM: [건수, 중위가(만원), 중위 ㎡당(만원), 59~85㎡ 건수, 59~85㎡ 중위가, 수집일]}}}
"""
from __future__ import annotations

import datetime as dt
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from public_api.clients import DataGoKr  # noqa: E402
from public_api.free_guard import ALLOWED, BudgetExceeded  # noqa: E402

OUT = ROOT / "data/life-raw/apt-trade.json"
PATH = "/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade"
MONTHS = 13          # 최근 13개월(전년 같은 달 비교용)
ROWS = 1000


def regions():
    d = json.loads((ROOT / "data/life-raw/DT_1B04006.json").read_text())
    names = {}
    for r in d["rows"]:
        c, n = r["d"][0]
        names[c] = n
    sido = {c: n for c, n in names.items() if len(c) == 2 and c != "00"}
    five = {c: n for c, n in names.items() if len(c) == 5 and "출장소" not in n}
    out = {}
    def is_gu_of(k, c):  # k가 시 c 아래의 구인지 (예: 41110 수원시 → 41111 장안구)
        return k != c and k[:4] == c[:4] and c.endswith("0") and five[c].endswith("시") and five[k].endswith("구")
    for c, n in five.items():
        if any(is_gu_of(k, c) for k in five):
            continue  # 구가 있는 시는 구 단위로 받는다
        parent = next((p for p in five if is_gu_of(c, p)), None)
        label = f"{five[parent]} {n}" if parent else n
        out[c] = {"n": label, "sido": sido.get(c[:2], "")}
    return out


def months(today: dt.date):
    y, m = today.year, today.month
    res = []
    for _ in range(MONTHS):
        m -= 1
        if m == 0:
            y, m = y - 1, 12
        res.append(f"{y}{m:02d}")
    return res  # 최근(지난달) → 과거


def settled(ym: str, fetched: str) -> bool:
    """신고 기한(계약 후 30일) + 여유를 지나 받은 값이면 다시 받지 않는다."""
    y, m = int(ym[:4]), int(ym[4:])
    m += 2
    if m > 12:
        y, m = y + 1, m - 12
    return fetched >= f"{y}-{m:02d}-01"


def fetch(api: DataGoKr, sgg: str, ym: str):
    prices, m2, mid = [], [], []
    page = 1
    while True:
        body = api.raw("molit_apt_trade", PATH, LAWD_CD=sgg, DEAL_YMD=ym, pageNo=page, numOfRows=ROWS)
        root = ET.fromstring(body)
        code = (root.findtext(".//resultCode") or "").strip()
        if code not in ("000", "00"):
            raise RuntimeError(f"resultCode {code} {root.findtext('.//resultMsg')}")
        items = root.findall(".//item")
        for it in items:
            if (it.findtext("cdealType") or "").strip():  # 해제된 거래 제외
                continue
            amt = re.sub(r"\D", "", it.findtext("dealAmount") or "")
            ar = float(it.findtext("excluUseAr") or 0)
            if not amt or ar <= 0:
                continue
            p = int(amt)
            prices.append(p)
            m2.append(p / ar)
            if 59 <= ar <= 85:
                mid.append(p)
        total = int(root.findtext(".//totalCount") or 0)
        if page * ROWS >= total:
            break
        page += 1
    r = lambda v: round(median(v)) if v else None  # noqa: E731
    return [len(prices), r(prices), round(median(m2), 1) if m2 else None, len(mid), r(mid)]


def main():
    today = dt.date.today()
    data = json.loads(OUT.read_text()) if OUT.exists() else {}
    regs = regions()
    for c, e in data.items():   # 이름·시도 표기는 항상 최신 규칙으로
        if c in regs:
            e.update(regs[c])
    api = DataGoKr()
    cap = ALLOWED["molit_apt_trade"].per_run
    iso = today.isoformat()
    def dead(c):  # 3개월 이상 받아 봤는데 모두 0건 → 코드가 바뀐 지역일 수 있어 더 부르지 않는다
        m = data.get(c, {}).get("m", {})
        return len(m) >= 3 and all(v[0] == 0 for v in m.values())
    todo = [(ym, c) for ym in months(today) for c in regs
            if not dead(c) and not (ym in data.get(c, {}).get("m", {}) and settled(ym, data[c]["m"][ym][5]))]
    # 신고 기한이 지난 달을 먼저 채우고, 아직 잠정인 달(다시 받아야 함)은 뒤로 미룬다
    todo.sort(key=lambda t: (not settled(t[0], iso), -int(t[0])))
    print(f"시군구 {len(regs)}곳, 받아야 할 (지역·월) {len(todo)}건, 이번 실행 최대 {cap}회")
    done = 0
    try:
        for ym, c in todo:
            if api.guards.get("molit_apt_trade") and api.guards["molit_apt_trade"].used >= cap - 3:
                break
            row = fetch(api, c, ym)
            ent = data.setdefault(c, {"m": {}})
            ent.update(regs[c])
            ent["m"][ym] = row + [today.isoformat()]
            done += 1
    except (BudgetExceeded, RuntimeError) as e:
        print("중단:", e)
    finally:
        OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True))
        print(f"이번에 채운 (지역·월) {done}건 / 남은 {len(todo) - done}건")
        print(" / ".join(g.summary() for g in api.guards.values()))


if __name__ == "__main__":
    main()
