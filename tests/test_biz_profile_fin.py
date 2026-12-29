import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_biz_profile_fin import YEARS, fill_missing  # noqa: E402


def row(cc, r=1):
    return {"n": "옛이름", "cc": cc, "r": [r, r, r], "o": [0, 0, 0]}


def test_fills_only_missing_companies():
    names = {"1": "가", "2": "나"}
    out = fill_missing([row("1", 9)], names, {"years": YEARS, "rows": [row("1"), row("2"), row("3")]})
    assert [(x["cc"], x["n"]) for x in out] == [("2", "나")]  # 새로 받은 1은 그대로, 명단에 없는 3은 넣지 않는다


def test_ignores_base_of_other_years():
    assert fill_missing([], {"1": "가"}, {"years": [2022, 2023, 2024], "rows": [row("1")]}) == []
