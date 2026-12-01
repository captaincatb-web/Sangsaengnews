#!/usr/bin/env python3
"""시설–기업 연결 검토 목록: 이전 빌드(0.1.1)의 추정 연결(normalized·subsidiary)과 현재 연결을 비교한다.
사용: python3 scripts/validate/facility_review.py <0.1.1 db.json> [<0.1.0 db.json>]  → data/review/facility-match-review-v011.csv
"""
import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RISKY = re.compile(r"\b(holdings?|group|technolog(y|ies)|tech|international|semiconductors?|solutions?|systems?|electronics?)\b", re.I)


def main() -> int:
    old = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    new = json.loads((ROOT / "public" / "data" / "db.json").read_text(encoding="utf-8"))
    oname = {c["id"]: c["name_ko"] or c["name_en"] for c in old["companies"]}
    nname = {c["id"]: c["name_ko"] or c["name_en"] for c in new["companies"]}
    newf = defaultdict(list)
    for f in new["facilities"]:
        newf[f["owner_name"]].append(f)
    base_linked = set()
    if len(sys.argv) > 2:  # 0.1.0 에서 이미 연결돼 있던 시설은 제외(신규 연결만)
        base = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
        base_linked = {(f["owner_name"], f["lat"], f["lng"]) for f in base["facilities"] if f["company_id"]}
    groups = defaultdict(lambda: {"n": 0})
    for f in old["facilities"]:
        if f.get("match") == "exact" and (f["owner_name"], f["lat"], f["lng"]) not in base_linked and base_linked:
            f = {**f, "match": "alias_added"}
        if f.get("match") in ("normalized", "subsidiary", "alias_added"):
            g = groups[(f["owner_name"], f["match"], f["company_id"])]
            g["n"] += 1
    out = []
    for (owner, mt, cid), g in groups.items():
        nf = newf.get(owner, [{}])[0]
        ncid, ntype = nf.get("company_id"), nf.get("link_type")
        same_name = (oname.get(cid) or "") == (nname.get(ncid) or "")
        decision = ("유지(추정 → 후보 표시)" if ncid and ntype == "subsidiary_inferred" else
                    "유지" if ncid and same_name else "변경" if ncid else "연결 해제")
        reason = {"exact": "공식 법인명 별칭으로 완전 일치", "legal_suffix": "법인 형태 표기만 다름",
                  "subsidiary_inferred": "지역 법인 추정 → CANDIDATE(모회사 확인 필요)",
                  "ambiguous": "같은 이름 기업 여러 개 — 자동 연결 안 함"}.get(ntype, "위험 단어(Holdings·Technology 등)를 지워야만 일치 → 자동 연결 중단")
        out.append({"operator_name": owner, "facilities": g["n"], "old_type": mt, "old_company": oname.get(cid, ""),
                    "new_type": ntype or "", "new_company": nname.get(ncid, ""), "new_status": nf.get("link_status") or "",
                    "risky_words": ";".join(sorted({m.group(0).lower() for m in RISKY.finditer(owner)})),
                    "decision": decision, "reason": reason})
    out.sort(key=lambda x: (-x["facilities"], x["operator_name"]))
    path = ROOT / "data" / "review" / "facility-match-review-v011.csv"
    path.parent.mkdir(exist_ok=True)
    with path.open("w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=list(out[0].keys()))
        w.writeheader()
        w.writerows(out)
    tot = sum(x["facilities"] for x in out)
    by = defaultdict(int)
    for x in out:
        by[x["decision"]] += x["facilities"]
    cnt = lambda t: sum(x["facilities"] for x in out if x["old_type"] == t)
    print(f"0.1.1 신규 연결 {tot}건(정규화 {cnt('normalized')} · 지역 법인 {cnt('subsidiary')} · 별칭 추가 {cnt('alias_added')}) → {dict(by)}")
    print(f"저장: {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
