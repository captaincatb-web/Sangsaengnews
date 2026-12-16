"""생활 통계 원자료 수집(KOSIS). 결과: site/data/life/raw/<tbl>.json

공개 통계만 저장한다. 값은 KOSIS 원문 그대로 두고, 가공은 build_life.py에서 한다.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from public_api.clients import Kosis  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "data" / "life-raw"  # 원자료(공개 사이트에는 올리지 않음)
THIS_YEAR = dt.date.today().year
k = Kosis()


def meta(org, tbl):
    m = k.call("statisticsData.do", method="getMeta", type="ITM", orgId=org, tblId=tbl)
    if not isinstance(m, list):
        raise RuntimeError(f"{tbl} meta 오류: {str(m)[:120]}")
    objs: dict[str, list] = {}
    for r in m:
        objs.setdefault(r["OBJ_ID"], []).append((r["ITM_ID"], r["ITM_NM"]))
    return objs


def plus(codes):
    return "+".join(codes) + "+"


def fetch(org, tbl, *, itm, objs, prd, start, end, note=""):
    params = dict(method="getList", orgId=org, tblId=tbl, itmId=itm, prdSe=prd,
                  startPrdDe=start, endPrdDe=end)
    for i, v in enumerate(objs, 1):
        params[f"objL{i}"] = v
    rows = k.call("Param/statisticsParameterData.do", **params)
    if not isinstance(rows, list):
        raise RuntimeError(f"{tbl} 데이터 오류: {str(rows)[:160]}")
    keep = []
    for r in rows:
        dims = [[r.get(f"C{i}"), r.get(f"C{i}_NM")] for i in range(1, 9) if r.get(f"C{i}")]
        val = r.get("DT")
        try:
            val = float(val)
        except (TypeError, ValueError):
            val = None
        keep.append({"d": dims, "i": r.get("ITM_ID"), "in": r.get("ITM_NM"), "p": r.get("PRD_DE"),
                     "v": val, "u": r.get("UNIT_NM")})
    tblnm = rows[0].get("TBL_NM") if rows else ""
    doc = {"org": org, "tbl": tbl, "name": tblnm, "note": note, "collected": dt.date.today().isoformat(),
           "source": f"https://kosis.kr/statHtml/statHtml.do?orgId={org}&tblId={tbl}", "rows": keep}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{tbl}.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
    periods = sorted({r["p"] for r in keep})
    print(f"{tbl} {tblnm}: {len(keep)}행, {periods[:1]}~{periods[-1:]}")
    return doc


def first_obj(objs, *, exclude=("ITEM",)):
    return [k_ for k_ in objs if k_ not in exclude]


def main():
    ok = True
    jobs = []

    # 1) 시군구 출생아수·합계출산율
    jobs.append(lambda: fetch("101", "DT_1B81A23", itm="T1+T2+", objs=["ALL"], prd="Y",
                              start="2000", end=str(THIS_YEAR), note="출생"))

    # 2) 시군구 초등학교 학생수 (항목·분류는 메타에서 확인)
    def students():
        o = meta("101", "DT_1YL21241")
        print("  DT_1YL21241 분류:", {k_: v[:4] for k_, v in o.items()})
        items = plus([c for c, _ in o["ITEM"]])
        return fetch("101", "DT_1YL21241", itm=items, objs=["ALL"] * len(first_obj(o)), prd="Y",
                     start="2000", end=str(THIS_YEAR), note="초등학생")
    jobs.append(students)

    # 3) 시군구 0~12세 주민등록인구(최근 2개 연도)
    def kids():
        o = meta("101", "DT_1B04006")
        ages = [c for c, n in o["YRE"] if re.fullmatch(r"(\d+)세", n) and int(n[:-1]) <= 12]
        return fetch("101", "DT_1B04006", itm="T2+", objs=["ALL", plus(ages)], prd="Y",
                     start=str(THIS_YEAR - 2), end=str(THIS_YEAR), note="0~12세 인구")
    jobs.append(kids)

    # 4) 시군구 순이동률(전체 연령·남녀 계) 최근 10년
    jobs.append(lambda: fetch("101", "DT_1B26006", itm="T30+", objs=["ALL", "0+", "000+"], prd="Y",
                              start=str(THIS_YEAR - 11), end=str(THIS_YEAR), note="순이동률"))

    # 5) 시도 임금(상용, 전산업, 전규모)
    def wages():
        o = meta("118", "DT_118N_MON061")
        zone, ind, size = first_obj(o)
        return fetch("118", "DT_118N_MON061", itm=plus([c for c, _ in o["ITEM"]]),
                     objs=["ALL", o[ind][0][0] + "+", o[size][0][0] + "+"], prd="Y",
                     start="2020", end=str(THIS_YEAR), note="임금")
    jobs.append(wages)

    # 6) 시도 소비자물가지수(연)
    jobs.append(lambda: fetch("101", "INH_1J22003", itm="T+", objs=["ALL"], prd="Y",
                              start="2000", end=str(THIS_YEAR), note="물가"))
    # 7) 시군구 아파트매매가격지수(월)
    jobs.append(lambda: fetch("101", "DT_1YL20163E", itm="sales+", objs=["ALL"], prd="M",
                              start="202101", end=f"{THIS_YEAR}12", note="아파트값"))
    # 8) 시도 1인당 가계총처분가능소득
    jobs.append(lambda: fetch("101", "INH_1C96_04", itm="T3+", objs=["ALL"], prd="Y",
                              start="2000", end=str(THIS_YEAR), note="소득"))

    for job in jobs:
        try:
            job()
        except Exception as e:
            ok = False
            print("실패:", e)
    print(k.guard.summary())
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
