import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from public_api import free_guard as fg  # noqa: E402


def test_worst_case_within_free_share():
    fg.check_config()
    search = [a for a in fg.ALLOWED.values() if a.pool == "naver_search"]
    assert {a.name for a in search} >= {"NAVER 뉴스 검색", "NAVER 백과사전 검색", "NAVER 블로그 검색"}
    assert sum(fg.monthly_worst_case(a) for a in search) <= 155_000 * fg.SAFETY_SHARE


def test_pool_overflow_fails(monkeypatch):
    big = fg.FreeApi("X", "naverapihub.apigw.ntruss.com", ("/search/v1/x",), 155_000, 2000, 0, "", "naver_search")
    monkeypatch.setitem(fg.ALLOWED, "x", big)
    with pytest.raises(fg.BudgetExceeded):
        fg.check_config()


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


def test_naver_search_follows_2027_limits(monkeypatch):
    from public_api import clients
    sent = []
    monkeypatch.setattr(clients, "_send", lambda guard, req: sent.append(req.full_url))
    clients.NaverHub().news("반도체", display=100)
    assert "display=20" in sent[0] and "sort=" not in sent[0]
    daily = sum(a.per_run * a.runs_per_day for a in fg.ALLOWED.values() if a.pool == "naver_search")
    assert daily <= 5_000 * fg.SAFETY_SHARE
