#!/usr/bin/env python3
"""후보(CANDIDATE) 기업–품목 관계를 DART 사업보고서 'II. 사업의 내용'으로 확인한다.

- 대상: public/data/db.json 의 CANDIDATE 생산 관계 중 DART 고유번호가 있는 기업
- 방법: 최근 사업보고서(정기공시 A001) 원문 → 'II. 사업의 내용' 구간 → 품목 이름·별칭 검색
- 결과: data/sources/relations/dart_verified_relations.csv (찾은 것만, 근거 문장 발췌·접수번호)
        data/review/dart-product-check.csv (전체 결과: 확인·미확인·보고서 없음·조회 실패)
- 품목 이름이 본문에 나오는 것만 확인으로 본다. 납품처·고객은 만들지 않는다.
- API 키는 환경변수 DART_API_KEY 로만 받고, 로그·결과에 남기지 않는다.
사용: DART_API_KEY=... python3 scripts/collect/dart_product_check.py
"""
from __future__ import annotations

import csv
import io
import json
import os
import re
import sys
import time
import zipfile
from datetime import date, timedelta
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
DB = ROOT / "public" / "data" / "db.json"
OUT = ROOT / "data" / "sources" / "relations" / "dart_verified_relations.csv"
REVIEW = ROOT / "data" / "review" / "dart-product-check.csv"
API = "https://opendart.fss.or.kr/api/{}"
KEY = os.environ.get("DART_API_KEY", "")
TODAY = date.today().isoformat()
CACHE = Path(os.environ.get("DART_CACHE", "/tmp/dart-business-sections"))  # 받은 '사업의 내용' 구간 캐시(재실행 시 이어서)
# 너무 흔해서 오인할 수 있는 단어는 검색어에서 뺀다
STOP = {"pump", "filter", "valve", "tank", "nozzle", "ring", "gas", "wafer", "chemical", "parts", "부품", "장비", "가스", "소재", "ti", "esc"}


def mask(text: str) -> str:
    text = re.sub(r"(crtfc_key=)[^&\s]+", r"\1***", str(text))
    return text.replace(KEY, "***") if KEY else text


def get(endpoint: str, **params):
    for i in range(3):
        try:
            r = requests.get(API.format(endpoint), params={"crtfc_key": KEY, **params}, timeout=(5, 60))
            r.raise_for_status()
            return r
        except Exception as e:  # 재시도
            err = mask(e)
            time.sleep(1.5 * (i + 1))
    print(f"[dart] {endpoint} 실패: {err}")
    return None


def latest_annual(corp: str) -> dict | None:
    r = get("list.json", corp_code=corp, bgn_de=(date.today() - timedelta(days=550)).strftime("%Y%m%d"),
            pblntf_ty="A", pblntf_detail_ty="A001", page_count="10")
    if r is None:
        return {"error": "list 실패"}
    d = r.json()
    if d.get("status") == "013":
        return None
    items = [x for x in d.get("list", []) if "사업보고서" in x.get("report_nm", "")]
    return items[0] if items else None


def business_section(rcept_no: str) -> str | None:
    CACHE.mkdir(parents=True, exist_ok=True)
    cf = CACHE / f"{rcept_no}.txt"
    if cf.exists():
        return cf.read_text(encoding="utf-8") or None
    sec = _business_section(rcept_no)
    cf.write_text(sec or "", encoding="utf-8")
    return sec


def _business_section(rcept_no: str) -> str | None:
    r = get("document.xml", rcept_no=rcept_no)
    if r is None or not r.content.startswith(b"PK"):
        return None
    texts = []
    with zipfile.ZipFile(io.BytesIO(r.content)) as z:
        for n in z.namelist():
            raw = z.read(n)
            for enc in ("utf-8", "euc-kr"):
                try:
                    texts.append(raw.decode(enc))
                    break
                except UnicodeDecodeError:
                    continue
    t = re.sub(r"<[^>]+>", " ", " ".join(texts))
    t = re.sub(r"&nbsp;|&#160;", " ", t)
    t = re.sub(r"\s+", " ", t)
    m = re.search(r"II\.\s*사업의\s*내용(.*?)(III\.\s*재무에\s*관한\s*사항)", t)
    return m.group(1) if m else None


def keywords(db: dict, item_id: str) -> list[str]:
    tables = {x["id"]: x for t in ("equipment_categories", "part_categories", "material_categories") for x in db[t]}
    kids = {}
    for x in tables.values():
        if x.get("parent_id"):
            kids.setdefault(x["parent_id"], []).append(x["id"])
    ids, stack = [], [item_id]
    while stack:
        i = stack.pop()
        ids.append(i)
        stack += kids.get(i, [])
    words = set()
    for i in ids:
        x = tables[i]
        for w in [x.get("name_ko"), x.get("name_en"), *x.get("aliases", [])]:
            if w and len(w) >= 2 and w.lower() not in STOP:
                words.add(w)
    return sorted(words, key=len, reverse=True)


def find(text: str, words: list[str]):
    for w in words:
        pat = re.escape(w) if re.search(r"[가-힣]", w) else r"(?<![A-Za-z])" + re.escape(w) + r"(?![A-Za-z])"
        m = re.search(pat, text, re.I)
        if m:
            s, e = max(0, m.start() - 60), min(len(text), m.end() + 60)
            return w, text[s:e].strip()
    return None, None


def main() -> int:
    sys.stdout.reconfigure(line_buffering=True)
    if not KEY:
        print("DART_API_KEY 없음 — SKIPPED")
        return 0
    db = json.loads(DB.read_text(encoding="utf-8"))
    co = {c["id"]: c for c in db["companies"]}
    cands = [r for r in db["relations"] if r["status"] == "CANDIDATE" and r["type"].startswith("COMPANY_MANUFACTURES")
             and co[r["from"]].get("dart_corp")]
    reports, review, found = {}, [], []
    for r in cands:
        c = co[r["from"]]
        corp = c["dart_corp"]
        if corp not in reports:
            rep = latest_annual(corp)
            sec = business_section(rep["rcept_no"]) if rep and "rcept_no" in rep else None
            reports[corp] = (rep, sec)
            time.sleep(0.2)
        rep, sec = reports[corp]
        row = {"company": c["name_ko"] or c["name_en"], "dart_corp": corp, "type": r["type"], "item_id": r["to"],
               "result": "", "keyword": "", "rcept_no": (rep or {}).get("rcept_no", ""), "report": (rep or {}).get("report_nm", ""), "snippet": ""}
        if rep is None:
            row["result"] = "사업보고서 없음(비상장·외감 등)"
        elif "error" in (rep or {}):
            row["result"] = "조회 실패"
        elif not sec:
            row["result"] = "사업의 내용 구간 찾기 실패"
        else:
            w, snip = find(sec, keywords(db, r["to"]))
            if w:
                row.update(result="확인", keyword=w, snippet=snip)
                found.append(row)
            else:
                row["result"] = "본문에 품목 이름 없음"
        review.append(row)
        print(f"{row['result']}\t{row['company']}\t{r['to']}\t{row['keyword']}")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["dart_corp", "type", "object", "status", "evidence_kind", "evidence_url", "evidence_text", "checked", "note"])
        for x in found:
            w.writerow([x["dart_corp"], x["type"], x["item_id"], "VERIFIED", "dart_business_report",
                        f"https://dart.fss.or.kr/dsaf001/main.do?rcpNo={x['rcept_no']}", x["snippet"], TODAY,
                        f"{x['report']} 'II. 사업의 내용'에 '{x['keyword']}' 기재"])
    REVIEW.parent.mkdir(parents=True, exist_ok=True)
    with REVIEW.open("w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=list(review[0].keys()))
        w.writeheader()
        w.writerows(review)
    text = OUT.read_text(encoding="utf-8") + REVIEW.read_text(encoding="utf-8-sig")
    assert KEY not in text, "결과에 키가 섞였습니다"
    summary = {}
    for x in review:
        summary[x["result"]] = summary.get(x["result"], 0) + 1
    print(f"후보 {len(review)}건 · {summary} · 기업 {len(reports)}곳")
    return 0


if __name__ == "__main__":
    sys.exit(main())
