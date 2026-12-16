import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from public_api import free_guard as fg  # noqa: E402


def test_worst_case_within_free_share():
    fg.check_config()
    for api in fg.ALLOWED.values():
        if api.free_monthly:
            assert fg.monthly_worst_case(api) <= api.free_monthly * fg.SAFETY_SHARE


def test_rejects_unlisted_endpoint():
    g = fg.Guard("naver_news")
    with pytest.raises(fg.NotAllowed):
        g.before("https://naverapihub.apigw.ntruss.com/search/v1/shop")
    with pytest.raises(fg.NotAllowed):
        g.before("https://openapi.naver.com/v1/search/news.json")


def test_per_run_cap(monkeypatch):
    monkeypatch.setitem(fg.ALLOWED, "t", fg.FreeApi("T", "kosis.kr", ("/openapi/statisticsData.do",), None, 2, 0))
    g = fg.Guard("t")
    for _ in range(2):
        g.before("https://kosis.kr/openapi/statisticsData.do?x=1")
    with pytest.raises(fg.BudgetExceeded):
        g.before("https://kosis.kr/openapi/statisticsData.do?x=1")


@pytest.mark.parametrize("status,body", [(429, ""), (402, ""), (200, '{"errMsg":"사용한도를 초과하였습니다"}')])
def test_quota_response_stops(status, body):
    g = fg.Guard("kosis")
    with pytest.raises(fg.BudgetExceeded):
        g.after(status, body)
    with pytest.raises(fg.BudgetExceeded):
        g.before("https://kosis.kr/openapi/statisticsData.do")
