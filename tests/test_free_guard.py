import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from public_api import free_guard as fg  # noqa: E402


def test_worst_case_within_free_share():
    fg.check_config()
    search = [a for a in fg.ALLOWED.values() if a.pool == "naver_search"]
    assert {a.name for a in search} >= {"NAVER 뉴스 검색", "NAVER 백과사전 검색", "NAVER 블로그 검색"}
    assert sum(fg.monthly_worst_case(a) for a in search) <= 775_000 * fg.SAFETY_SHARE
    # 2027-01-25 변경: Application당 일 5,000건을 검색 API가 함께 쓴다
    assert all(a.free_daily == 5_000 for a in search)
    assert sum(a.per_run * a.runs_per_day for a in search) <= 5_000 * 0.5
    assert all(a.min_interval >= 1 / 20 for a in search)


def test_pool_daily_overflow_fails(monkeypatch):
    big = fg.FreeApi("X", "naverapihub.apigw.ntruss.com", ("/search/v1/x",), 775_000, 900, 0, "", "naver_search", 5_000)
    monkeypatch.setitem(fg.ALLOWED, "x", big)
    with pytest.raises(fg.BudgetExceeded):
        fg.check_config()


def test_pool_overflow_fails(monkeypatch):
    big = fg.FreeApi("X", "naverapihub.apigw.ntruss.com", ("/search/v1/x",), 775_000, 2000, 0, "", "naver_search")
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


def _naver_query(monkeypatch, call):
    from urllib.parse import parse_qs, urlsplit

    from public_api import clients

    urls = []
    monkeypatch.setattr(clients, "_send", lambda guard, req, **kw: urls.append(req.full_url) or {})
    call(clients.NaverHub())
    assert len(urls) == 1
    u = urlsplit(urls[0])
    return u.path, {k: v[0] for k, v in parse_qs(u.query).items()}


def test_naver_search_display_capped_at_20(monkeypatch):
    path, q = _naver_query(monkeypatch, lambda hub: hub.search("news", "반도체", display=100))
    assert path == "/search/v1/news"
    assert q["display"] == "20"
    assert q["sort"] == "sim"
    assert "start" not in q


def test_naver_news_never_sends_sort_date(monkeypatch):
    _, q = _naver_query(monkeypatch, lambda hub: hub.news("반도체"))
    assert q["sort"] == "sim"
    _, q = _naver_query(monkeypatch, lambda hub: hub.search("news", "반도체", display=50, sort="date"))
    assert q["sort"] == "sim"
    assert q["display"] == "20"
    _, q = _naver_query(monkeypatch, lambda hub: hub.search("blog", "반도체"))
    assert q["sort"] == "sim"
    assert q["display"] == "10"

