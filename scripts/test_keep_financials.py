"""keep_financials.py 규칙: 이번에 빠진 회사만, 지금 명단에 있을 때만 직전 값으로 채운다."""
import json

from keep_financials import ROWS, merge

F = lambda *r: f"// x\nwindow.COMPANY_FINANCIALS = {json.dumps([dict(c=c, n=n, k=n, s=[s]) for c, n, s in r], ensure_ascii=False)};\nwindow.COMPANY_FINANCIALS_META = {{}};\n"  # noqa: E731
live = F(("1", "가", 1), ("2", "나", 2), ("3", "다", 3))
out, add = merge(F(("1", "가", 9)), live, {"가", "나"})
assert add == ["나"] and [(r["c"], r["s"]) for r in json.loads(ROWS.search(out)[2])] == [("1", [9]), ("2", [2])] and out.endswith("META = {};\n")
assert merge(live, live, {"가", "나", "다"}) == (live, []) and merge(live, "<html>", {"가"}) == (live, [])
print("직전 재무 값 채우기 규칙 통과")
