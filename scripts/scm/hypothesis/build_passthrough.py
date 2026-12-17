"""2020~2025 OEM·협력사 매출·영업이익(별도) 합계. 2022·2025 사업보고서 주요계정(각 3개년)을 이어 붙인다.
출력: data/scm/tier23-pass-through-2020-2025.csv. DART_API_KEY, DART_TEXT_CACHE 필요."""
import csv, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import dart_lib as L
OUT = Path(__file__).resolve().parents[3] / "data/scm/tier23-pass-through-2020-2025.csv"
GROUPS = {
    "자동차 2·3차(11개사)": "075180 080470 126640 009320 078590 041650 010580 123700 234100 198940 033310".split(),
    "반도체 2차(3개사, 삼양엔씨켐 제외)": "160980 074600 146320".split(),
    "현대자동차": ["005380"], "삼성전자": ["005930"], "SK하이닉스": ["000660"],
}
def main():
    rows = []
    for g, ts in GROUPS.items():
        for y0, yrs in ((2022, (2020, 2021, 2022)), (2025, (2023, 2024, 2025))):
            acc = {y: [0, 0, 0] for y in yrs}
            for t in ts:
                f = L.op_income(t, y0)
                for y, k in zip(yrs, ("_prev2", "_prev", "")):
                    r, o = f.get("OFS_rev" + k), f.get("OFS" + k)
                    if r is not None and o is not None:
                        acc[y][0] += r; acc[y][1] += o; acc[y][2] += 1
            for y in yrs:
                r, o, n = acc[y]
                rows.append({"group": g, "year": y, "firms": n, "revenue_eok": round(r / 1e8), "op_eok": round(o / 1e8),
                             "op_margin_pct": round(o / r * 100, 1) if r else "N/A"})
    with OUT.open("w", encoding="utf-8", newline="") as fp:
        w = csv.DictWriter(fp, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    print("wrote", OUT, len(rows))
if __name__ == "__main__":
    main()
