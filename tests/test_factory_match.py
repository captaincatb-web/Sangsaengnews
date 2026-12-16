import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "factory"))
from match_factories import norm  # noqa: E402


def test_norm_strips_corporate_forms():
    assert norm("(주)퓨리텍") == norm("주식회사 퓨리텍") == norm("퓨리텍(주)") == norm("㈜ 퓨리텍") == "퓨리텍"
    assert norm("린데코리아(주)") == "린데코리아"
    assert norm("AP Systems") == "apsystems"
