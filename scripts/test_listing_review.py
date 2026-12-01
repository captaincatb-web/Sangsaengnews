#!/usr/bin/env python3
"""listing_review.py 판정 규칙 점검(네트워크 없이 가짜 응답). 사용: python scripts/test_listing_review.py"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import listing_review as lr  # noqa: E402

KEY = "TESTKEY1234567890"


class Resp:
    def __init__(self, data=None, text="", status=200):
        self._d, self.text, self.status_code, self.content = data, text, status, text.encode("euc-kr", "ignore")

    def raise_for_status(self):
        if self.status_code >= 400:
            raise lr.requests.HTTPError(f"500 for url: https://opendart.fss.or.kr/api/company.json?crtfc_key={KEY}&corp_code=1")

    def json(self):
        return self._d


COMPANY = {
    "00000001": {"status": "000", "corp_cls": "K", "stock_code": "111111", "corp_name": "상장사"},
    "00000002": {"status": "000", "corp_cls": "E", "stock_code": "222222", "corp_name": "폐지확정"},
    "00000003": {"status": "000", "corp_cls": "E", "stock_code": "333333", "corp_name": "폐지후보"},
    "00000004": {"status": "000", "corp_cls": "E", "stock_code": "", "corp_name": "비상장"},
}


class FakeSession:
    def get(self, url, params=None, timeout=None):
        corp = params.get("corp_code")
        if url.endswith("company.json"):
            if corp == "00000005":
                return Resp(status=500)
            return Resp(COMPANY[corp])
        if url.endswith("list.json"):
            return Resp({"status": "000", "total_count": 3} if corp == "00000003" else {"status": "013"})
        raise AssertionError(url)


def run():
    rows = [{"name": "상장사", "corp": "00000001", "stock": "111111"}, {"name": "폐지확정", "corp": "00000002", "stock": "222222"},
            {"name": "폐지후보", "corp": "00000003", "stock": "333333"}, {"name": "비상장", "corp": "00000004", "stock": ""},
            {"name": "실패", "corp": "00000005", "stock": "555555"}]
    lr.group_rows = lambda gid: rows
    lr.kind_listed_codes = lambda: ("OK", {"111111"})
    lr.kind_delisted = lambda since="": ("OK", {"222222": {"name": "폐지확정", "date": "2025-03-02", "reason": "감사의견 거절"}})
    lr.RETRIES, lr.time.sleep = 2, lambda s: None
    orig = lr.requests.Session
    lr.requests.Session = FakeSession
    os.environ.pop("DART_API_KEY", None)
    skipped = lr.review("g7")
    assert skipped["summary"] == {"total": 5, "SKIPPED": 5}, skipped["summary"]
    os.environ["DART_API_KEY"] = KEY
    try:
        res = lr.review("g7")
    finally:
        lr.requests.Session = orig
    st = {it["name"]: it["status"] for it in res["items"]}
    assert st == {"상장사": "LISTED", "폐지확정": "DELISTED_CONFIRMED", "폐지후보": "DELISTING_CANDIDATE", "비상장": "UNLISTED", "실패": "FAILED"}, st
    cand = next(i for i in res["items"] if i["name"] == "폐지후보")
    assert cand["filings_365d"] == 3 and cand["keep_in_supply_chain"].startswith("유지")
    assert res["dart"]["failed"] == 1 and res["dart"]["retried"] >= 1 and 0 < res["dart"]["success_rate"] < 1
    text = json.dumps(res, ensure_ascii=False)
    assert KEY not in text, "키 노출"
    assert "crtfc_key=***" in next(i for i in res["items"] if i["name"] == "실패")["dart_error"]
    assert lr.mask(f"x?crtfc_key={KEY}&a=1", KEY) == "x?crtfc_key=***&a=1"
    rows_html = lr.kind_table("<table><tr><td>1</td><td>폐지</td><td>222222</td><td>2025-03-02</td><td>사유</td></tr></table>")
    assert rows_html == [["1", "폐지", "222222", "2025-03-02", "사유"]]
    print("PASS listing_review: SKIPPED·FAILED·LISTED·UNLISTED·후보·확정 구분, 재시도·성공률 기록, 키 미노출")


if __name__ == "__main__":
    run()
