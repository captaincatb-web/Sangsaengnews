#!/usr/bin/env python3
"""경영분석(구분별 업체 비교) 명단: scripts/data/biz-roster.tsv → site/data/biz-roster.json

- 구분1(설비·부품·원자재) › 구분2 › 구분3 3단계. 국내업체는 개별(별도) 실적, 글로벌업체는 해외 본사 연결 실적으로 비교한다.
- 재무 연결은 기존 업체 비교 명단(pair-roster.json)의 확인된 연결 정보(본사·한국 법인)를 재사용하고,
  없으면 성장 분석 자료(growth-companies.json)·본사 공시 수집(pair-extra.json)에서 **이름이 같은 행**만 연결한다.
- 연결되는 행이 없으면 수치를 비워 둔다('자료 없음'). 추정하지 않는다.
사용: python scripts/build_biz_roster.py
"""
from __future__ import annotations

import csv
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "site" / "data"
SRC = ROOT / "scripts" / "data" / "biz-roster.tsv"
OUT = DATA / "biz-roster.json"
# 기존 명단에 없는 글로벌 업체의 본사 연결(본사 공시 수집 자료의 이름과 같게)
NEW_GLOBAL = {
    "Pfeiffer Vacuum Technology": {"f": "Pfeiffer Vacuum Technology AG", "k": "hq", "m": "Pfeiffer Vacuum Technology AG"},
    "TERADYNE": {"f": "Teradyne, Inc.", "k": "hq", "m": "TERADYNE", "kx": "테라다인코리아"},
    "머크퍼포먼스머티리얼즈": {"f": "머크퍼포먼스머티리얼즈 유한회사", "k": "par",
                         "p": {"n": "Merck KGaA", "m": "Merck KGaA", "b": "머크퍼포먼스머티리얼즈는 Merck KGaA(독일) 한국 법인으로 본사 연결 실적을 참조"}},
}


def key(s: str) -> str:
    return re.sub(r"[\s()㈜,.]|주식회사|유한회사", "", (s or "").lower())


def main() -> int:
    rows = list(csv.DictReader(SRC.open(encoding="utf-8"), delimiter="\t"))
    old = {}
    for g in json.loads((DATA / "pair-roster.json").read_text(encoding="utf-8"))["groups"]:
        for it in g["items"]:
            for side in ("dom", "glo"):
                for e in it[side]:
                    for nm in (e["n"], e.get("f"), e.get("km"), e.get("kx")):
                        if nm:
                            old.setdefault(key(nm), (side, e))
    G = json.loads((DATA / "growth-companies.json").read_text(encoding="utf-8"))
    growth = {r["n"] for m in G["modes"] for r in m.get("rows", [])}
    extra = {r["n"] for r in json.loads((DATA / "pair-extra.json").read_text(encoding="utf-8")).get("rows", [])}
    gkey = {key(n): n for n in growth | extra}

    groups, missing = [], []
    def item(g1, g2):
        gr = next((x for x in groups if x["g"] == g1), None) or groups.append({"g": g1, "items": []}) or groups[-1]
        return next((x for x in gr["items"] if x["i"] == g2), None) or gr["items"].append({"i": g2, "dom": [], "glo": []}) or gr["items"][-1]

    for r in rows:
        g1, g2, g3 = r["구분1"].strip(), r["구분2"].strip(), r["구분3"].strip()
        it = item(g1, g2)
        for side, col in (("dom", "국내업체"), ("glo", "글로벌업체")):
            n = (r.get(col) or "").strip()
            if not n:
                continue
            o = old.get(key(n))
            if o and o[0] == side:
                e = {k: v for k, v in o[1].items() if k != "n"}
            elif side == "glo" and n in NEW_GLOBAL:
                e = dict(NEW_GLOBAL[n])
            else:
                m = gkey.get(key(n))
                e = {"f": n, **({"m": m} if m else {})}
            e = {"n": n, "s": g3, **e}
            if "f" not in e:
                e["f"] = n
            linked = (e.get("p") and (e["p"].get("m") or e["p"].get("x") or e["p"].get("n") in extra)) or e.get("m") in growth | extra \
                or key(e.get("m") or e["n"]) in gkey
            if not linked:
                missing.append(f"{side}:{n}")
            it[side].append(e)

    dom = sum(len(it["dom"]) for g in groups for it in g["items"])
    glo = sum(len(it["glo"]) for g in groups for it in g["items"])
    subs = {(g["g"], it["i"], e["s"]) for g in groups for it in g["items"] for side in ("dom", "glo") for e in it[side]}
    out = {
        "version": 1,
        "levels": ["구분1", "구분2", "구분3"],
        "basis": [
            "당사 거래업체 중 지정 명단(국내 %d개사 · 글로벌 %d개사)" % (dom, glo),
            "구분1(설비·부품·원자재) › 구분2(%d개) › 구분3(%d개)" % (len({(g['g'], it['i']) for g in groups for it in g['items']}), len(subs)),
            "국내업체 / 글로벌업체(본사 소재지 기준) 구분",
        ],
        "basis_note": "글로벌 업체는 본사 실적으로 보여 줍니다(한국 법인·지점·현지 법인의 자체 실적이 아님).",
        "groups": groups,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"저장 {OUT.relative_to(ROOT)} · 국내 {dom} · 글로벌 {glo} · 구분3 {len(subs)} · 재무 미연결 {len(missing)}: {missing}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
