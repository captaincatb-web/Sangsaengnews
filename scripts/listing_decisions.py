#!/usr/bin/env python3
"""상장 상태 검토 결과(review/listing-review-<그룹>.json)를 사람이 결정할 목록으로 나눈다. 기업 목록은 바꾸지 않는다.

분류
- 유지: 상장 중이거나, 상장폐지여도 최근 1년 DART 공시가 있음(사업 지속)
- 이름 확인: KIND 폐지 당시 이름이 현재 목록 이름과 다름(사명 변경 가능) — 같은 회사인지 확인
- 합병 확인: 폐지 사유가 피흡수합병 — 사업은 인수 회사에서 이어질 수 있음, 인수 회사 연결 검토
- 정리 후보: 폐지가 확정되고 최근 공시가 없음 — 목록에서 뺄지 결정
사용: python scripts/listing_decisions.py [g7]  → review/listing-decisions-<그룹>.csv
"""
import csv
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def squash(s: str) -> str:
    return re.sub(r"[\s()㈜*]|주식회사", "", (s or "").lower())


def decide(it: dict) -> tuple[str, str]:
    st, kd = it["status"], it.get("kind_delisted") or {}
    if st == "LISTED":
        return "유지", "상장 중"
    if it.get("filings_365d"):
        return "유지", f"최근 1년 DART 공시 {it['filings_365d']}건(사업 지속)"
    if st in ("FAILED", "SKIPPED", "DELISTING_CANDIDATE", "UNLISTED"):
        return "재확인", f"상태 {st}"
    if "합병" in kd.get("reason", ""):
        return "합병 확인", f"{kd.get('date')} 피흡수합병 — 인수 회사로 연결할지 검토"
    if kd.get("name") and squash(kd["name"]) != squash(it["name"]):
        return "이름 확인", f"KIND 폐지 당시 이름 '{kd['name']}' — 같은 회사인지 확인"
    return "정리 후보", f"{kd.get('date')} 상장폐지({kd.get('reason', '')[:40]}) · 최근 공시 없음"


def main() -> int:
    gid = sys.argv[1] if len(sys.argv) > 1 else "g7"
    src = ROOT / "review" / f"listing-review-{gid}.json"
    d = json.loads(src.read_text(encoding="utf-8"))
    rows = []
    for it in d["items"]:
        group, why = decide(it)
        kd = it.get("kind_delisted") or {}
        rows.append({"분류": group, "회사": it["name"], "고유번호": it["corp"], "종목코드": it.get("stock", ""),
                     "상태": it["status"], "폐지일": kd.get("date", ""), "KIND 이름": kd.get("name", ""),
                     "최근1년공시": it.get("filings_365d") or 0, "근거": why, "결정": ""})
    order = {"정리 후보": 0, "합병 확인": 1, "이름 확인": 2, "재확인": 3, "유지": 4}
    rows.sort(key=lambda r: (order[r["분류"]], r["회사"]))
    out = ROOT / "review" / f"listing-decisions-{gid}.csv"
    with out.open("w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    summary = {}
    for r in rows:
        summary[r["분류"]] = summary.get(r["분류"], 0) + 1
    print(f"{gid} 기준 {d['checked_at']} · {summary} → {out.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
