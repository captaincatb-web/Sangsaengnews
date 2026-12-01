#!/usr/bin/env python3
"""기업 프로필 그룹(기본 7그룹)의 상장 상태 검토 목록을 만든다. 기업 목록은 바꾸지 않는다(삭제는 사람이 검토 후).

판정 순서
1) DART 기업개황(company.json)의 법인구분 corp_cls  — Y 유가 · K 코스닥 · N 코넥스 · E 기타
2) KIND 상장법인 목록(현재 상장)                       — 종목코드가 지금 상장돼 있는지
3) KIND 상장폐지 현황                                    — 폐지일·사유가 공식 확인되는지
4) DART 최근 1년 공시 건수(list.json)                    — 상장폐지여도 사업을 계속하는지 참고

상태(status)
- SKIPPED              DART 키가 없어 조회하지 않음
- FAILED               재시도 후에도 DART 조회 실패
- LISTED               DART 법인구분 Y·K·N
- UNLISTED             법인구분 E 이고 종목코드가 없음(원래 비상장)
- DELISTING_CANDIDATE  법인구분 E 인데 종목코드가 있음 — KIND 로 확정되지 않음(확인 필요)
- DELISTED_CONFIRMED   KIND 상장폐지 현황에 같은 종목코드가 있음
DART 법인구분 E 만으로 상장폐지로 확정하지 않는다.

결과: review/listing-review-<그룹>.json · .csv  (키는 어디에도 남기지 않는다)
사용: DART_API_KEY=... python scripts/listing_review.py [g7]
"""
from __future__ import annotations

import csv
import io
import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "site" / "data"
OUT_DIR = ROOT / "review"
DART = "https://opendart.fss.or.kr/api/{}.json"
KIND_LISTED = "https://kind.krx.co.kr/corpgeneral/corpList.do"
KIND_DELISTED = "https://kind.krx.co.kr/investwarn/delcompany.do"
UA = {"User-Agent": "Mozilla/5.0 (listing-review)"}
RETRIES = 3
KST = timezone(timedelta(hours=9))


def mask(text: str, *secrets: str) -> str:
    """로그에 키가 섞이지 않게 가린다(주소의 crtfc_key 포함)."""
    text = re.sub(r"(crtfc_key=)[^&\s]+", r"\1***", str(text))
    for s in secrets:
        if s:
            text = text.replace(s, "***")
    return text


def group_rows(gid: str) -> list[dict]:
    text = (DATA / "companies.js").read_text(encoding="utf-8")
    headers = re.compile(r'(?m)^ *id: "(g[\w-]+)",')
    start = next((header for header in headers.finditer(text) if header[1] == gid), None)
    if start is None:
        raise ValueError("기업 프로필 그룹 id를 확인해 주세요.")
    end = headers.search(text, start.end())
    block = text[start.end():end.start() if end else len(text)]
    return [{"name": n, "corp": c, "stock": s} for n, c, s in re.findall(r'\[\s*"([^"]+)",\s*"(\d{8})",\s*"([0-9A-Z]*)"', block)]


class Dart:
    def __init__(self, key: str):
        self.key = key
        self.calls = self.ok = self.failed = self.retried = 0
        self.session = requests.Session()

    def get(self, endpoint: str, **params) -> tuple[str, dict]:
        """('OK'|'NODATA'|'FAILED', data)"""
        last = ""
        for attempt in range(RETRIES):
            self.calls += 1
            if attempt:
                self.retried += 1
                time.sleep(1.5 * attempt)
            try:
                r = self.session.get(DART.format(endpoint), params={"crtfc_key": self.key, **params}, timeout=(5, 15))
                r.raise_for_status()
                d = r.json()
            except Exception as e:  # 네트워크·형식 오류 → 재시도
                last = mask(e, self.key)
                continue
            st = d.get("status")
            if st == "000":
                self.ok += 1
                return "OK", d
            if st == "013":
                self.ok += 1
                return "NODATA", d
            if st == "020":  # 요청 한도 — 잠시 쉬고 재시도
                last = "요청 한도(020)"
                time.sleep(3)
                continue
            last = f"status {st}: {d.get('message', '')}"
            break
        self.failed += 1
        print(f"[dart] {endpoint} {params.get('corp_code', '')} 실패: {mask(last, self.key)}")
        return "FAILED", {"error": mask(last, self.key)}


def kind_table(html: str) -> list[list[str]]:
    rows = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S | re.I):
        cells = [re.sub(r"<[^>]+>|&nbsp;", " ", c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, re.S | re.I)]
        cells = [re.sub(r"\s+", " ", c).strip() for c in cells]
        if any(cells):
            rows.append(cells)
    return rows


def kind_listed_codes() -> tuple[str, set[str]]:
    """KIND 상장법인 목록(전체 시장) → 현재 상장 종목코드"""
    try:
        r = requests.get(KIND_LISTED, params={"method": "download", "searchType": "13"}, headers=UA, timeout=30)
        r.raise_for_status()
        html = r.content.decode("euc-kr", errors="ignore")
        codes = {c for row in kind_table(html) for c in row if re.fullmatch(r"[0-9A-Z]{6}", c)}
        return ("OK" if len(codes) > 1000 else "FAILED"), codes
    except Exception as e:
        print(f"[kind] 상장법인 목록 실패: {e}")
        return "FAILED", set()


def parse_kind_delisted(html: str) -> dict[str, dict]:
    """KIND 상장폐지 현황 Excel의 종목코드 열로 폐지 기록을 확인한다."""
    rows = kind_table(html)
    if not rows or rows[0][:5] != ["번호", "회사명", "종목코드", "폐지일자", "폐지사유"]:
        return {}
    records = {}
    for row in rows[1:]:
        if len(row) < 5:
            continue
        _, name, code, when, reason = row[:5]
        if not re.fullmatch(r"[0-9A-Z]{6}", code) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", when):
            continue
        record = {"name": name, "date": when, "reason": reason}
        # 엑셀은 폐지일 내림차순이다. 같은 종목이 여럿이면 최신 기록을 남긴다.
        records.setdefault(code, record)
        records.setdefault("name:" + re.sub(r"\s", "", name), record)
    return records


def kind_delisted(since: str = "2000-01-01") -> tuple[str, dict[str, dict]]:
    """KIND 상장폐지 현황 → {종목코드 또는 회사명: {date, reason, name}}"""
    try:
        r = requests.post(KIND_DELISTED, data={
            "method": "searchDelCompanySub", "forward": "delcompany_down", "currentPageSize": "3000",
            "pageIndex": "1", "tabType": "1", "orderMode": "2", "orderStat": "D",
            "searchMode": "", "searchCodeType": "", "searchCorpName": "", "marketType": "", "repIsuSrtCd": "",
            "fromDate": since, "toDate": datetime.now(KST).date().isoformat()}, headers=UA, timeout=60)
        r.raise_for_status()
        records = parse_kind_delisted(r.content.decode("euc-kr"))
        return ("OK" if records else "FAILED"), records
    except Exception as e:
        print(f"[kind] 상장폐지 현황 실패: {e}")
        return "FAILED", {}


def judge(cls: str, dart_stock: str, list_stock: str, kind_del: dict | None) -> str:
    if cls in ("Y", "K", "N"):
        return "LISTED"
    if kind_del:
        return "DELISTED_CONFIRMED"
    if dart_stock or list_stock:
        return "DELISTING_CANDIDATE"
    return "UNLISTED"


def review(gid: str = "g7") -> dict:
    key = os.environ.get("DART_API_KEY", "")
    rows = group_rows(gid)
    now = datetime.now(KST).isoformat(timespec="seconds")
    if not key:
        items = [{**r, "status": "SKIPPED", "note": "DART 키 없음"} for r in rows]
        return {"group": gid, "checked_at": now, "dart": {"status": "SKIPPED"}, "kind": {"status": "SKIPPED"}, "items": items,
                "summary": {"total": len(rows), "SKIPPED": len(rows)}}
    dart = Dart(key)
    k_listed_st, listed_codes = kind_listed_codes()
    k_del_st, delisted = kind_delisted()
    since = (date.today() - timedelta(days=365)).strftime("%Y%m%d")

    def one(r):
        st, d = dart.get("company", corp_code=r["corp"])
        if st != "OK":
            return {**r, "status": "FAILED", "dart_error": d.get("error", st)}
        cls, dstock = d.get("corp_cls", ""), d.get("stock_code", "") or ""
        code = dstock or r["stock"]
        kdel = delisted.get(code) if code else None  # 확정은 종목코드 일치만
        kname = None if kdel else delisted.get("name:" + re.sub(r"\s", "", d.get("stock_name") or d.get("corp_name") or ""))
        kind_listed = code in listed_codes if k_listed_st == "OK" else None
        kind_conflict = cls == "E" and kind_listed and kdel is not None
        item = {**r, "dart_name": d.get("corp_name", ""), "corp_cls": cls, "dart_stock": dstock,
                "kind_listed": kind_listed, "kind_delisted": kdel, "kind_name_only": kname,
                "status": judge(cls, dstock, r["stock"], None if kind_conflict else kdel)}
        if kind_conflict:
            item["note"] = "KIND 현재 목록과 상장폐지 이력에 모두 있음 — 확인 필요"
        elif cls in ("Y", "K", "N") and kind_listed is False and code:
            item["note"] = "DART 상장 · KIND 현재 목록에 없음 — 확인 필요"
        if item["status"] != "LISTED":  # 상장폐지여도 사업을 계속하면 공급망 DB 에는 남긴다 — 최근 공시로 참고
            fst, fl = dart.get("list", corp_code=r["corp"], bgn_de=since, page_count="100")
            item["filings_365d"] = (int(fl.get("total_count", 0)) if fst == "OK" else 0) if fst != "FAILED" else None
            item["keep_in_supply_chain"] = "검토" if item["filings_365d"] is None else ("유지(최근 공시 있음)" if item["filings_365d"] else "검토(최근 공시 없음)")
        return item

    with ThreadPoolExecutor(max_workers=4) as pool:
        items = list(pool.map(one, rows))
    summary = {"total": len(items)}
    for it in items:
        summary[it["status"]] = summary.get(it["status"], 0) + 1
    return {
        "group": gid, "checked_at": now,
        "dart": {"status": "OK" if dart.failed == 0 else ("PARTIAL" if dart.ok else "FAILED"), "calls": dart.calls, "ok": dart.ok,
                 "failed": dart.failed, "retried": dart.retried,
                 "success_rate": round(dart.ok / max(1, dart.ok + dart.failed), 4)},
        "kind": {"listed_status": k_listed_st, "listed_codes": len(listed_codes), "delisted_status": k_del_st,
                 "delisted_codes": sum(not k.startswith("name:") for k in delisted)},
        "summary": summary, "items": items,
    }


def save(result: dict) -> Path:
    OUT_DIR.mkdir(exist_ok=True)
    base = OUT_DIR / f"listing-review-{result['group']}"
    text = json.dumps(result, ensure_ascii=False, indent=1)
    key = os.environ.get("DART_API_KEY", "")
    assert not key or key not in text, "결과에 키가 섞였습니다"
    base.with_suffix(".json").write_text(text + "\n", encoding="utf-8")
    cols = ["status", "name", "corp", "stock", "corp_cls", "dart_stock", "kind_listed", "kind_delisted", "filings_365d", "keep_in_supply_chain", "note", "dart_error"]
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(cols)
    order = {"DELISTED_CONFIRMED": 0, "DELISTING_CANDIDATE": 1, "FAILED": 2, "UNLISTED": 3, "SKIPPED": 4, "LISTED": 5}
    for it in sorted(result["items"], key=lambda x: (order.get(x["status"], 9), x["name"])):
        kd = it.get("kind_delisted")
        w.writerow([it.get(c) if c != "kind_delisted" else (f"{kd['date']} {kd['reason']}" if kd else "") for c in cols])
    base.with_suffix(".csv").write_text(buf.getvalue(), encoding="utf-8-sig")
    return base


def main() -> int:
    sys.stdout.reconfigure(line_buffering=True)
    gid = sys.argv[1] if len(sys.argv) > 1 else "g7"
    result = review(gid)
    base = save(result)
    s, d, k = result["summary"], result["dart"], result["kind"]
    print(f"[listing-review] {gid} {s} · DART {d} · KIND {k}")
    for it in result["items"]:
        if it["status"] not in ("LISTED",):
            print(f"REVIEW\t{it['status']}\t{it['corp']}\t{it['name']}\t{it['stock']}\t{it.get('corp_cls', '')}\t{it.get('keep_in_supply_chain', '')}")
    print(f"저장: {base}.json / .csv")
    return 0


if __name__ == "__main__":
    sys.exit(main())
