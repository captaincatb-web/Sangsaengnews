"""경영분석(management.html) 명단 전체의 재무정보 확보 현황을 점검해 data/review/biz-coverage.csv 를 만든다.

화면(site/pair-compare.js)과 같은 규칙으로 각 업체의 비교 기준 실적을 찾고, 없으면 사유를 나눈다.
- 국내업체: 개별(별도) 3개년 → 없으면 검증 보정 자료(site/data/biz-overrides.json)
- 글로벌업체: 해외 본사 연결 3개년(비상장 본사 등 지정한 곳만 개별 참고)
사유 구분: 기업 매핑 실패 / 비교 기준 재무 미확인(다른 기준만 있음) / 영업이익 미공시 / 사업 부문 실적(엄격 비교 제외) 등.
값을 만들거나 기업을 지우지 않는다. 검토가 필요한 항목만 표시한다.
사용: python scripts/biz_coverage_report.py
"""
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "site" / "data"
OUT = ROOT / "data" / "review" / "biz-coverage.csv"
BIG = 30000  # 억 원. 국내 전사 매출이 이보다 크면 복합 사업 여부를 사람이 확인하도록 표시한다


def main() -> int:
    R = json.loads((DATA / "biz-roster.json").read_text(encoding="utf-8"))
    G = json.loads((DATA / "growth-companies.json").read_text(encoding="utf-8"))
    X = json.loads((DATA / "pair-extra.json").read_text(encoding="utf-8"))
    P = json.loads((DATA / "pair-parent-consolidated.json").read_text(encoding="utf-8"))
    OV = json.loads((DATA / "biz-overrides.json").read_text(encoding="utf-8"))["companies"]
    periods = {c["name"]: c.get("periods") or [] for c in P.get("companies", [])}
    idx = defaultdict(lambda: {"c": None, "s": None})
    for m in G["modes"]:
        if m["id"] in ("blend", "cons_listed"):
            for r in m["rows"]:
                k = "c" if r["s"] == "연결" else "s"
                idx[r["n"]][k] = idx[r["n"]][k] or r
    for r in X["rows"]:
        k = "c" if r["s"] == "연결" else "s"
        if r.get("ov") or not idx[r["n"]][k]:
            idx[r["n"]][k] = r
    rows, keys = [], Counter()
    for g in R["groups"]:
        for it in g["items"]:
            for side in ("dom", "glo"):
                for e in it[side]:
                    p = e.get("p")
                    nm = (p.get("m") or p.get("n")) if p else (e.get("m") or e["n"])
                    c = idx.get(nm) or {"c": None, "s": None}
                    ov = OV.get(e["n"])
                    flags = []
                    if side == "dom":
                        row, want, other = c["s"], "개별(별도)", c["c"]
                    else:
                        row = c["c"] or (c["s"] if (e.get("sf") or (p and p.get("f"))) else None)
                        want, other = "본사 연결", c["s"]
                    basis = row["s"] if row else ""
                    status, reason = "", ""
                    if ov:
                        status = "사업 부문 실적(검증 보정)"
                        basis = ov["basis"]
                        reason = ("엄격 비교 제외: " + ov.get("strict_reason", "")) if not ov.get("comparable") else ""
                        flags.append("분할·합병·사명 변경")
                        flags += [f"{y['y']} {y['status']}" for y in ov["years"] if y["status"] != "공식 자료 확인"]
                    elif row is None:
                        if nm not in idx:
                            status, reason = "기업 매핑 실패", "공개 성장 비교 자료·별도 수집 자료에서 같은 이름의 실적을 찾지 못함"
                        else:
                            status, reason = "비교 기준 재무 미확인", f"{want} 3개년 미확인" + (" (다른 재무 기준 값만 있음)" if other else "")
                    elif not all(isinstance(v, (int, float)) for v in row["o"]):
                        status, reason = "영업이익 미공시", "매출만 확인. 영업이익 합계·이익률 계산에서 제외"
                    else:
                        status = "확보"
                    if row or ov:
                        keys[nm] += 1
                    if side == "dom" and row and row["r"][2] and row["r"][2] >= BIG:
                        flags.append("복합 사업 검토(전사 매출 3조 이상, 부문 실적 미반영)")
                    if p:
                        flags.append(f"본사 실적 참조({p['n']}, 그룹 전사 실적 · 반도체 부문 실적 미반영)")
                    pr = periods.get(p["n"] if p else "") or periods.get(nm) or []
                    if pr and not pr[-1].endswith("12-31"):
                        flags.append(f"비12월 결산({pr[-1]})")
                    if side == "glo" and not pr:
                        flags.append("회계기간 미저장(결산월 확인 필요)")
                    if side == "glo" and not e.get("ct"):
                        flags.append("본사 국가 미확인")
                    rows.append({"구분1": g["g"], "구분2": it["i"], "구분3": e.get("s", ""), "국내/해외": "국내" if side == "dom" else "해외",
                                 "국가": e.get("ct", "미확인"), "기업명": e["n"], "연결 실적명": nm, "재무 기준": basis, "상태": status,
                                 "사유": reason, "검토 표시": " / ".join(flags),
                                 "2023 매출": row["r"][0] if row else "", "2024 매출": row["r"][1] if row else "", "2025 매출": row["r"][2] if row else "",
                                 "출처": (row or {}).get("src", "") if not ov else " ".join(s["url"] for y in ov["years"] for s in y["sources"])})
    dup = {k for k, n in keys.items() if n > 1}
    for r in rows:
        if r["연결 실적명"] in dup:
            r["검토 표시"] = " / ".join(filter(None, [r["검토 표시"], "같은 실적이 여러 분류에 등록(합계 1회만 반영)"]))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    by = Counter((r["국내/해외"], r["상태"]) for r in rows)
    print("상태별:", dict(by))
    for side in ("국내", "해외"):
        s = [r for r in rows if r["국내/해외"] == side]
        ok = sum(r["상태"] in ("확보", "사업 부문 실적(검증 보정)") for r in s)
        print(f"{side} {len(s)}곳 · 3개년 실적 확보 {ok}곳 ({ok / len(s) * 100:.1f}%)")
    g1 = defaultdict(lambda: [0, 0])
    for r in rows:
        g1[(r["구분1"], r["국내/해외"])][0] += 1
        g1[(r["구분1"], r["국내/해외"])][1] += r["상태"] in ("확보", "사업 부문 실적(검증 보정)")
    print("구분1별:", {f"{k[0]}·{k[1]}": f"{v[1]}/{v[0]}" for k, v in sorted(g1.items())})
    print("검토 표시:", Counter(f.split("(")[0] for r in rows for f in r["검토 표시"].split(" / ") if f))
    print(f"저장 {OUT.relative_to(ROOT)} ({len(rows)}행)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
