"""생활 통계 분석 파일 생성: site/data/life/raw/*.json → site/data/life/life.json

원칙: 원자료에 없는 값은 만들지 않는다. 전망은 공개된 계산식으로만 만들고 '추정'으로 표시한다.
"""
from __future__ import annotations

import datetime as dt
import json
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "life-raw"
OUT = ROOT / "site" / "data" / "life" / "life.json"


def load(tbl):
    return json.loads((RAW / f"{tbl}.json").read_text())


def src(doc):
    return {"name": doc["name"], "url": doc["source"], "collected": doc["collected"], "tbl": doc["tbl"]}


def norm_code(c: str) -> str:
    # 교육통계는 광주·전남을 '12' 접두(통합 행정구역 표기)로 붙여 둔다 → 출생 통계 코드와 맞춘다
    return c[2:] if c.startswith("12") and len(c) in (4, 7) else c


def hier(codes_names):
    """코드 길이로 시도/시군구 구분. 시도는 2자리, 시군구는 5자리."""
    sido = {c: n for c, n in codes_names.items() if len(c) == 2 and c != "00"}
    out = {}
    for c, n in codes_names.items():
        if len(c) == 5:
            out[c] = {"c": c, "sido": sido.get(c[:2], ""), "n": n}
    return sido, out


def r1(x, d=1):
    return None if x is None else round(x, d)


# ---------------- 1) 초등학생 수 전망 ----------------
def school():
    b, st, mig = load("DT_1B81A23"), load("DT_1YL21241"), load("DT_1B26006")
    births, names = {}, {}
    for r in b["rows"]:
        if r["i"] == "T1" and r["v"] is not None:
            c = r["d"][0][0]; names[c] = r["d"][0][1]
            births.setdefault(c, {})[int(r["p"])] = r["v"]
    # 교육통계와 출생통계의 군 코드가 다른 경우가 있어, 같은 시도 안에서 이름으로 맞춘다
    bsido = {c: n for c, n in names.items() if len(c) == 2}
    by_name = {(c[:2], n): c for c, n in names.items() if len(c) == 5}
    studs = {}
    for r in st["rows"]:
        if r["v"] is None:
            continue
        c = norm_code(r["d"][0][0])
        if len(c) == 5 and c not in births:
            c = by_name.get((c[:2], r["d"][0][1]), c)
        names.setdefault(c, r["d"][0][1])
        studs.setdefault(c, {})[int(r["p"])] = r["v"]
    sido, regions = hier(names)
    # 순이동률: 코드 체계가 달라 (시도명, 시군구명)으로 맞춘다
    mnames = {}
    for r in mig["rows"]:
        mnames[r["d"][0][0]] = r["d"][0][1]
    msido = {c: n for c, n in mnames.items() if len(c) == 2}
    migv = {}
    for r in mig["rows"]:
        c = r["d"][0][0]
        if len(c) == 5 and r["v"] is not None:
            migv.setdefault((msido.get(c[:2], ""), r["d"][0][1]), {})[int(r["p"])] = r["v"]

    last_b = max(y for s in births.values() for y in s)
    last_s = max(y for s in studs.values() for y in s)
    horizon = last_b + 7          # 마지막 출생 연도 + 7 = 그 아이들이 입학하는 해
    rows = []
    for c, meta in sorted({**{k: v for k, v in regions.items()}, **{k: {"c": k, "sido": "", "n": n} for k, n in sido.items()}, "00": {"c": "00", "sido": "", "n": "전국"}}.items()):
        S, B = studs.get(c, {}), births.get(c, {})
        if not S or not B or "변동전" in meta["n"]:
            continue

        def cohort(y):
            ys = range(y - 12, y - 6)          # 1~6학년 = 7~12년 전 출생
            return sum(B[x] for x in ys) if all(x in B for x in ys) else None

        ratios = [S[y] / cohort(y) for y in sorted(S)[-3:] if cohort(y)]
        if not ratios:
            continue
        ratio = mean(ratios)
        proj = {y: round(cohort(y) * ratio) for y in range(last_s + 1, horizon + 1) if cohort(y)}
        base = S.get(last_s)
        end = proj.get(horizon)
        m = migv.get((meta["sido"], meta["n"]), {})
        rows.append({
            "c": c, "sido": meta["sido"], "n": meta["n"], "level": "전국" if c == "00" else ("시도" if len(c) == 2 else "시군구"),
            "students": {str(y): int(v) for y, v in sorted(S.items()) if y >= 2000},
            "births": {str(y): int(v) for y, v in sorted(B.items())},
            "proj": {str(y): v for y, v in proj.items()},
            "ratio": r1(ratio, 3), "ratio_years": len(ratios),
            # 비율이 1에서 크게 벗어나면 전입·전출(신도시, 대학가 등) 영향이 커서 전망이 흔들릴 수 있다
            "caution": ratio > 1.3 or ratio < 0.7 or len(ratios) < 3,
            "base_year": last_s, "base": int(base) if base else None,
            "end_year": horizon, "end": end,
            "change_pct": r1((end / base - 1) * 100) if base and end else None,
            "peak_year": max(S, key=S.get), "peak": int(max(S.values())),
            "mig_rate": m.get(max(m)) if m else None, "mig_year": max(m) if m else None,
        })
    return {
        "method": (f"{horizon}년까지의 초등학생 수 = (해당 연도 기준 7~12년 전 출생아 수 합계) × (최근 3개 연도 실제 초등학생 수 ÷ 같은 방식 출생아 합계 평균). "
                   "비율에는 전입·전출과 학교 선택이 반영되어 있고, 앞으로도 같은 흐름이 이어진다고 가정한 추정입니다. 학교 통폐합 시점을 예측하지 않습니다."),
        "base_year": last_s, "end_year": horizon,
        "sources": [src(b), src(st), src(mig)],
        "regions": rows,
    }


# ---------------- 2) 실질임금 ----------------
SHORT = {"서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천", "광주광역시": "광주",
         "대전광역시": "대전", "울산광역시": "울산", "세종특별자치시": "세종", "경기도": "경기", "강원특별자치도": "강원",
         "충청북도": "충북", "충청남도": "충남", "전북특별자치도": "전북", "전라남도": "전남", "경상북도": "경북",
         "경상남도": "경남", "제주특별자치도": "제주", "전국": "전국"}


def wage():
    w, cpi = load("DT_118N_MON061"), load("INH_1J22003")
    pay = {}
    for r in w["rows"]:
        z = r["d"][0][1]
        if r["v"] is None:
            continue
        pay.setdefault(z, {}).setdefault(int(r["p"]), {})[r["i"]] = r["v"]
    cp = {}
    for r in cpi["rows"]:
        if r["v"] is not None:
            cp.setdefault(SHORT.get(r["d"][0][1], r["d"][0][1]), {})[int(r["p"])] = r["v"]
    regions = []
    for z, years in sorted(pay.items()):
        c = cp.get(z) or cp.get("전국")
        series = {}
        for y, it in sorted(years.items()):
            if "index5" in it and "index8" in it:
                total = it["index5"] + it["index8"]          # 임금총액 = 월급여액(정액+초과) + 특별급여
                series[str(y)] = {"total": round(total), "regular": round(it.get("index6", 0)),
                                  "hours": it.get("index2"), "cpi": c.get(y),
                                  "real": round(total / c[y] * 100) if c.get(y) else None}
        ys = sorted(series)
        a, z_ = series[ys[0]], series[ys[-1]]
        regions.append({"n": z, "years": series,
                        "nominal_pct": r1((z_["total"] / a["total"] - 1) * 100),
                        "cpi_pct": r1((z_["cpi"] / a["cpi"] - 1) * 100) if a["cpi"] and z_["cpi"] else None,
                        "real_pct": r1((z_["real"] / a["real"] - 1) * 100) if a["real"] and z_["real"] else None,
                        "from": ys[0], "to": ys[-1]})
    return {"method": "임금총액(상용근로자, 1인 이상 사업체, 전산업, 월평균) = 월급여액 + 특별급여. 실질임금 = 임금총액 ÷ 같은 지역 소비자물가지수(2020=100) × 100.",
            "cpi": {k: {str(y): v for y, v in sorted(s.items())} for k, s in cp.items()},
            "sources": [src(w), src(cpi)], "regions": regions}


# ---------------- 3) 집값 vs 소득 ----------------
def house():
    a, inc = load("DT_1YL20163E"), load("INH_1C96_04")
    names, idx = {}, {}
    for r in a["rows"]:
        c = r["d"][0][0]; names[c] = r["d"][0][1]
        if r["v"] is not None:
            idx.setdefault(c, {})[r["p"]] = round(r["v"], 2)
    # 부동산원 지역코드: a0 전국, a7 서울 … 시도는 'a'+숫자 1~2자리
    sido_codes = sorted([c for c in names if len(c) <= 3], key=lambda c: (len(c), c))
    def parent(c):
        best = ""
        for s in sido_codes:
            if c != s and c.startswith(s) and s != "a0" and len(s) > len(best):
                best = s
        return best
    regions = []
    for c in sorted(names, key=lambda c: (len(c) > 3, c)):
        s = idx.get(c, {})
        if not s:
            continue
        ms = sorted(s)
        yearly = {}
        for m in ms:
            yearly.setdefault(m[:4], []).append(s[m])
        regions.append({"c": c, "n": names[c], "sido": names.get(parent(c), "") if len(c) > 3 else "",
                        "level": "전국" if c == "a0" else ("시도" if len(c) <= 3 else "시군구"),
                        "monthly": s, "first": ms[0], "last": ms[-1],
                        "peak_month": max(s, key=s.get), "peak": max(s.values()),
                        "from_peak_pct": r1((s[ms[-1]] / max(s.values()) - 1) * 100),
                        "since_first_pct": r1((s[ms[-1]] / s[ms[0]] - 1) * 100),
                        "yearly": {y: round(mean(v), 2) for y, v in yearly.items()}})
    incs = {}
    for r in inc["rows"]:
        if r["v"] is not None:
            incs.setdefault(SHORT.get(r["d"][0][1], r["d"][0][1]), {})[r["p"]] = r["v"]
    comp = []
    for reg in regions:
        if reg["level"] == "시군구":
            continue
        key = SHORT.get(reg["n"], reg["n"])
        i = incs.get(key)
        if not i:
            continue
        common = [y for y in sorted(reg["yearly"]) if y in i]
        if len(common) < 2:
            continue
        y0, y1 = common[0], common[-1]
        comp.append({"n": key, "from": y0, "to": y1,
                     "house_pct": r1((reg["yearly"][y1] / reg["yearly"][y0] - 1) * 100),
                     "income_pct": r1((i[y1] / i[y0] - 1) * 100),
                     "income": {y: i[y] for y in sorted(i)}})
    return {"method": ("아파트매매가격지수(한국부동산원, 2026.6=100, 월)와 1인당 가계총처분가능소득(시도, 천원)의 변화율을 같은 기간으로 비교합니다. "
                       "지수는 가격 수준(원)이 아니라 변화만 보여 줍니다. 연도 값은 그해 월별 지수의 평균이며, 첫해는 6월부터입니다."),
            "sources": [src(a), src(inc)], "regions": regions, "compare": comp}


# ---------------- 3-2) 아파트 실거래가(국토부, 시군구·월 집계) ----------------
def settled(ym: str, fetched: str) -> bool:
    y, m = int(ym[:4]), int(ym[4:]) + 2
    if m > 12:
        y, m = y + 1, m - 12
    return fetched >= f"{y}-{m:02d}-01"


def apt():
    f = RAW / "apt-trade.json"
    if not f.exists():
        return None
    raw = json.loads(f.read_text())
    inc = load("INH_1C96_04")
    incs = {}
    for r in inc["rows"]:
        if r["v"] is not None:
            incs.setdefault(SHORT.get(r["d"][0][1], r["d"][0][1]), {})[r["p"]] = r["v"]
    regions = []
    for c, e in sorted(raw.items()):
        ms = e.get("m", {})
        if not ms:
            continue
        # [건수, 중위가(만원), 중위 ㎡당(만원), 59~85㎡ 건수, 59~85㎡ 중위가, 수집일]
        series = {ym: v[:5] + [0 if settled(ym, v[5]) else 1] for ym, v in sorted(ms.items())}
        ok = [ym for ym, v in series.items() if not v[5] and v[0]]
        sido = SHORT.get(e.get("sido", ""), e.get("sido", ""))
        reg = {"c": c, "n": e.get("n", c), "sido": sido, "m": series}
        if ok:
            last = ok[-1]
            v = series[last]
            reg["last"] = last
            prev = f"{int(last[:4]) - 1}{last[4:]}"
            pv = series.get(prev)
            if pv and pv[4] and v[4] and v[3] >= 5 and pv[3] >= 5:
                reg["yoy84"] = r1((v[4] / pv[4] - 1) * 100)
            i = incs.get(sido)
            if i and v[4] and v[3] >= 5:
                y = max(i)
                reg["pir"] = {"year": y, "income": i[y], "x": r1(v[4] * 10 / i[y])}   # 만원 → 천원 환산
        regions.append(reg)
    collected = sorted({v[5] for e in raw.values() for v in e.get("m", {}).values()})
    return {"method": ("국토교통부 아파트 매매 실거래가(공공데이터포털)를 시군구·계약월별로 모아 건수와 중위 거래가격만 계산했습니다. "
                       "해제된 거래는 빼고, 59~85㎡는 전용면적 기준입니다. 신고 기한(계약 후 30일)이 지나지 않은 달은 '잠정'으로 표시합니다. "
                       "소득 배수는 59~85㎡ 중위가 ÷ 그 시도 1인당 연간 가계총처분가능소득(최신 연도)이며, 가구 소득이 아니라 1인 기준입니다. "
                       "거래 5건 미만인 달은 비교에서 뺍니다. 2026년 행정구역이 바뀐 곳(광주·전남, 인천 일부, 화성시 등)은 "
                       "국토부 지역 코드 확인 전까지 비어 있을 수 있습니다."),
            "sources": [{"name": "국토교통부_아파트 매매 실거래가 자료", "tbl": "RTMSDataSvcAptTrade",
                         "url": "https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EC%95%84%ED%8C%8C%ED%8A%B8+%EB%A7%A4%EB%A7%A4+%EC%8B%A4%EA%B1%B0%EB%9E%98%EA%B0%80",
                         "collected": collected[-1] if collected else ""}],
            "regions": regions}


def main():
    doc = {"generated": dt.date.today().isoformat(), "school": school(), "wage": wage(), "house": house()}
    a = apt()
    if a:
        doc["house"]["apt"] = a
    OUT.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
    s = doc["school"]
    print(f"school {len(s['regions'])}개 지역 ({s['base_year']}→{s['end_year']}), wage {len(doc['wage']['regions'])}개 시도, house {len(doc['house']['regions'])}개 지역 / 비교 {len(doc['house']['compare'])}개")
    print(f"life.json {OUT.stat().st_size//1024}KB")


if __name__ == "__main__":
    main()
