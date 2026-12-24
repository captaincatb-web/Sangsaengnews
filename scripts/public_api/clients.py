"""KOSIS·NAVER API HUB 호출. 모든 호출은 free_guard.Guard를 거친다. 키는 환경변수에서만 읽는다."""
from __future__ import annotations

import http.client
import json
import time
import os
import urllib.error
import urllib.parse
import urllib.request

from .free_guard import Guard

NAVER_BASE = "https://naverapihub.apigw.ntruss.com"


def _send(guard: Guard, req: urllib.request.Request, timeout: int = 60, retries: int = 2):
    """시간초과·연결 오류만 짧게 재시도(호출 수는 가드에 계속 합산). 한도 응답은 재시도하지 않는다."""
    for attempt in range(retries + 1):
        guard.before(req.full_url)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                status, body = r.status, r.read().decode("utf-8", "replace")
            break
        except urllib.error.HTTPError as e:
            status, body = e.code, e.read().decode("utf-8", "replace")
            break
        except (urllib.error.URLError, TimeoutError) as e:
            if attempt == retries:
                raise RuntimeError(f"{guard.api.name}: 연결 실패 {type(e).__name__}") from None
            time.sleep(5 * (attempt + 1))
    guard.after(status, body)
    if status >= 400:
        raise RuntimeError(f"{guard.api.name}: HTTP {status}")
    return json.loads(body)


class Kosis:
    def __init__(self):
        self.key = os.environ.get("KOSIS_API_KEY", "").strip()
        self.guard = Guard("kosis")

    def call(self, path: str, **params):
        if not self.key:
            raise RuntimeError("KOSIS_API_KEY 없음")
        params.update(apiKey=self.key, format="json", jsonVD="Y")
        url = "https://kosis.kr/openapi/" + path + "?" + urllib.parse.urlencode(params)
        return _send(self.guard, urllib.request.Request(url))


class NaverHub:
    # 2027-01-25 NAVER API HUB 검색 API 변경: display 최대 20, start 최대 181, sort=date 미제공
    MAX_DISPLAY = 20

    def __init__(self):
        self.cid = os.environ.get("NAVER_HUB_CLIENT_ID", "").strip()
        self.sec = os.environ.get("NAVER_HUB_CLIENT_SECRET", "").strip()
        self.news_guard = Guard("naver_news")
        self.trend_guard = Guard("naver_trend")
        self.guards = {"news": self.news_guard, "encyc": Guard("naver_encyc"), "blog": Guard("naver_blog")}

    @property
    def ready(self) -> bool:
        return bool(self.cid and self.sec)

    def _headers(self):
        return {"X-NCP-APIGW-API-KEY-ID": self.cid, "X-NCP-APIGW-API-KEY": self.sec}

    def search(self, kind: str, query: str, display: int = 10, sort: str = "sim"):
        """kind: news | encyc | blog. 약관상 결과는 링크 목록으로만 노출하고 장기 저장·AI 입력 금지.

        2027-01-25 적용 변경: display는 20 초과 시 오류, sort=date(날짜순)는 미제공 → 20으로 자르고
        date 요청은 보내지 않는다(start는 보내지 않으므로 기본값 1로 181 이내).
        """
        q = {"query": query, "display": min(display, self.MAX_DISPLAY)}
        if kind != "encyc":
            q["sort"] = "sim" if sort == "date" else sort
        req = urllib.request.Request(f"{NAVER_BASE}/search/v1/{kind}?{urllib.parse.urlencode(q)}",
                                     headers=self._headers())
        return _send(self.guards[kind], req)

    def news(self, query: str, display: int = 10, sort: str = "sim"):
        return self.search("news", query, display, sort)

    def trend(self, start: str, end: str, groups: list[dict], time_unit: str = "month"):
        body = json.dumps({"startDate": start, "endDate": end, "timeUnit": time_unit,
                           "keywordGroups": groups[:5]}).encode()
        req = urllib.request.Request(f"{NAVER_BASE}/search-trend/v1/search", data=body, method="POST",
                                     headers={**self._headers(), "Content-Type": "application/json"})
        return _send(self.trend_guard, req)


class DataGoKr:
    """공공데이터포털(apis.data.go.kr). 키는 DATA_GO_KR_KEY(일반 인증키 Decoding)."""
    BASE = "https://apis.data.go.kr"

    def __init__(self):
        self.key = os.environ.get("DATA_GO_KR_KEY", "").strip()
        self.guards: dict[str, Guard] = {}

    def raw(self, guard_key: str, path: str, **params) -> str:
        if not self.key:
            raise RuntimeError("DATA_GO_KR_KEY 없음")
        g = self.guards.setdefault(guard_key, Guard(guard_key))
        url = f"{self.BASE}{path}?" + urllib.parse.urlencode({"serviceKey": self.key, **params})
        status, body = 0, ""
        for n in range(3):
            g.before(url)
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=90) as r:
                    status, body = r.status, r.read().decode("utf-8", "replace")
                break
            except urllib.error.HTTPError as e:
                status, body = e.code, e.read().decode("utf-8", "replace")
                break
            except (urllib.error.URLError, TimeoutError, http.client.HTTPException, ConnectionError) as e:
                if n == 2:
                    raise RuntimeError(f"{g.api.name}: 연결 실패({type(e).__name__})") from None
                time.sleep(10 * (n + 1))
        g.after(status, body)
        if status >= 400:
            raise RuntimeError(f"{g.api.name}: HTTP {status}")
        return body
