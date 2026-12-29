"""무료 범위 안에서만 외부 API를 호출하도록 막는 공통 가드.

원칙
- 허용 목록(ALLOWED)에 있는 무료 엔드포인트만 호출한다. 그 밖의 주소는 호출 전에 거부한다.
- 실행 1회당 호출 상한(per_run)을 넘기면 더 호출하지 않는다.
- 하루 실행 횟수(MAX_RUNS_PER_DAY)를 가정해 월 최대 호출량을 계산하고,
  그 값이 무료 한도의 20%를 넘으면 시작 단계에서 실패시킨다(설정 실수 방지).
- 한도 초과·요금 관련 응답(HTTP 429, 402, 쿼터 오류 문구)을 받으면 그 API는 즉시 중단하고 재시도하지 않는다.
- 키 값은 로그·예외 메시지에 남기지 않는다.
"""
from __future__ import annotations

import time
import urllib.parse
from dataclasses import dataclass, field

MAX_RUNS_PER_DAY = 3          # 정기 2회 + 수동 1회 여유
SAFETY_SHARE = 0.20           # 무료 월 한도의 20%까지만 쓰도록 설계
DAILY_SHARE = 0.50            # 무료 일 한도의 50%까지만


@dataclass(frozen=True)
class FreeApi:
    name: str
    host: str
    paths: tuple[str, ...]
    free_monthly: int | None   # 무료 월 한도(없으면 None = 무료·무제한, 속도 제한만)
    per_run: int               # 실행 1회당 최대 호출 수
    min_interval: float        # 호출 간 최소 간격(초)
    note: str = ""
    pool: str = ""             # 같은 무료 한도를 함께 쓰는 묶음 이름
    free_daily: int | None = None   # 일일 무료 트래픽(공공데이터포털 개발계정 등)
    runs_per_day: int = MAX_RUNS_PER_DAY


ALLOWED: dict[str, FreeApi] = {
    # KOSIS: 무료. 분당 200회, 요청 1회당 40,000셀 제한 → 0.35초 간격, 실행당 600회
    "kosis": FreeApi("KOSIS", "kosis.kr",
                     ("/openapi/statisticsSearch.do", "/openapi/statisticsList.do",
                      "/openapi/statisticsData.do", "/openapi/Param/statisticsParameterData.do",
                      "/openapi/statisticsBigData.do", "/openapi/statisticsExplData.do"),
                     None, 600, 0.35, "분당 200회·요청당 40,000셀"),
    # NAVER API HUB 무료 요금제: 검색 합산 일 5,000건·초당 20건(2027-01-25 적용, 이전 월 775,000건), 검색어 트렌드 월 50,000건
    # 검색 API(뉴스·백과사전·블로그)는 일 5,000건을 함께 쓴다 → pool로 하루 사용량을 합산 검사
    "naver_news": FreeApi("NAVER 뉴스 검색", "naverapihub.apigw.ntruss.com",
                          ("/search/v1/news",), None, 150, 0.2, "검색 API 합산 일 5,000건", "naver_search", 5_000),
    "naver_encyc": FreeApi("NAVER 백과사전 검색", "naverapihub.apigw.ntruss.com",
                           ("/search/v1/encyc",), None, 50, 0.2, "검색 API 합산 일 5,000건", "naver_search", 5_000),
    "naver_blog": FreeApi("NAVER 블로그 검색", "naverapihub.apigw.ntruss.com",
                          ("/search/v1/blog",), None, 100, 0.2, "검색 API 합산 일 5,000건", "naver_search", 5_000),
    "naver_trend": FreeApi("NAVER 검색어 트렌드", "naverapihub.apigw.ntruss.com",
                           ("/search-trend/v1/search",), 50_000, 100, 0.2, "월 50,000건"),
}

# 공공데이터포털: 개발계정 일일 트래픽(보수적으로 1,000건 가정)의 절반까지만, 하루 1회 실행
DATA_GO_KR = "apis.data.go.kr"
ALLOWED.update({
    "molit_apt_trade": FreeApi("국토부 아파트 매매 실거래가", DATA_GO_KR,
                               ("/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade",), None, 450, 0.6,
                               "개발계정 일일 트래픽", "", 1000, 1),
    "fsc_fin": FreeApi("금융위원회 기업 재무정보", DATA_GO_KR,
                       ("/1160100/service/GetFinaStatInfoService_V2/getSummFinaStat_V2",
                        "/1160100/service/GetFinaStatInfoService_V2/getBs_V2",
                        "/1160100/service/GetFinaStatInfoService_V2/getIncoStat_V2"), None, 450, 0.6,
                       "개발계정 일일 트래픽", "", 1000, 1),
    # 기업 규모 확인용. 두 API 모두 무료·개발계정 일 10,000건
    "fsc_corp": FreeApi("금융위원회 기업기본정보", DATA_GO_KR,
                        ("/1160100/service/GetCorpBasicInfoService_V2/getCorpOutline_V2",), None, 900, 0.3,
                        "개발계정 일일 트래픽", "", 10_000, 1),
})

QUOTA_WORDS = ("quota", "limit exceeded", "rate limit", "사용한도", "한도를 초과", "billing", "payment",
               "limited_number_of_service_requests", "트래픽 초과", "service_key_is_not_registered")


class BudgetExceeded(RuntimeError):
    pass


class NotAllowed(RuntimeError):
    pass


def monthly_worst_case(api: FreeApi) -> int:
    return api.per_run * MAX_RUNS_PER_DAY * 31


def check_config() -> None:
    """무료 한도 대비 최악의 일·월 사용량이 안전 비율을 넘으면 실패. 같은 pool은 한도를 함께 쓰므로 합산한다."""
    daily: dict[str, list[FreeApi]] = {}
    for key, api in ALLOWED.items():
        if api.free_daily:
            daily.setdefault(api.pool or key, []).append(api)
    for name, apis in daily.items():
        worst = sum(a.per_run * a.runs_per_day for a in apis)
        limit = min(a.free_daily for a in apis)
        if worst > limit * DAILY_SHARE:
            raise BudgetExceeded(f"{name}: 하루 최대 {worst}건 > 일일 무료 {limit}의 {int(DAILY_SHARE*100)}%")
    pools: dict[str, list[FreeApi]] = {}
    for key, api in ALLOWED.items():
        if api.free_monthly is not None:
            pools.setdefault(api.pool or key, []).append(api)
    for name, apis in pools.items():
        worst = sum(monthly_worst_case(a) for a in apis)
        limit = min(a.free_monthly for a in apis)
        if worst > limit * SAFETY_SHARE:
            raise BudgetExceeded(f"{name}: 월 최대 {worst}건 > 무료 한도 {limit}의 {int(SAFETY_SHARE*100)}%")


@dataclass
class Guard:
    key: str
    used: int = 0
    stopped: str = ""
    _last: float = field(default=0.0, repr=False)

    @property
    def api(self) -> FreeApi:
        return ALLOWED[self.key]

    def before(self, url: str) -> None:
        u = urllib.parse.urlsplit(url)
        if u.scheme != "https" or u.hostname != self.api.host or u.path not in self.api.paths:
            raise NotAllowed(f"{self.api.name}: 허용되지 않은 주소 {u.hostname}{u.path}")
        if self.stopped:
            raise BudgetExceeded(f"{self.api.name}: 중단됨({self.stopped})")
        if self.used >= self.api.per_run:
            raise BudgetExceeded(f"{self.api.name}: 실행당 상한 {self.api.per_run}회 도달")
        wait = self.api.min_interval - (time.monotonic() - self._last)
        if wait > 0:
            time.sleep(wait)
        self._last = time.monotonic()
        self.used += 1

    def after(self, status: int, body: str = "") -> None:
        low = (body or "")[:500].lower()
        if status in (402, 429) or any(w in low for w in QUOTA_WORDS):
            self.stopped = f"HTTP {status} 한도/요금 응답"
            raise BudgetExceeded(f"{self.api.name}: {self.stopped} → 오늘은 더 호출하지 않음")

    def summary(self) -> str:
        return f"{self.api.name}: {self.used}/{self.api.per_run}회" + (f" (중단: {self.stopped})" if self.stopped else "")


check_config()
