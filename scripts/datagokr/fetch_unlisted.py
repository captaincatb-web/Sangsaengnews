"""비상장사 연간 실적의 재료를 한꺼번에 받는다 → 폴더(인자) 안의 fin.tsv.gz · corp.tsv.gz · audit.tsv.gz

- fin: 금융위원회 기업 재무정보(요약재무제표)를 사업연도 단위로 전체
- corp: 금융위원회 기업기본정보 중 DART 고유번호가 있는 행의 법인등록번호·사업자등록번호·DART 고유번호·이름·개방일자
  (대표자·주소·전화는 받는 즉시 버리고 저장하지 않는다)
- audit: DART에 최근 2년 안에 감사보고서를 낸 비상장사 목록과 접수번호
"""
from __future__ import annotations

import datetime as dt
import gzip
import html
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from public_api.clients import DataGoKr  # noqa: E402
from public_api.free_guard import BudgetExceeded  # noqa: E402

FIN = "/1160100/service/GetFinaStatInfoService_V2/getSummFinaStat_V2"
CORP = "/1160100/service/GetCorpBasicInfoService_V2/getCorpOutline_V2"
FIN_F = ("crno", "bizYear", "fnclDcd", "basDt", "curCd", "enpSaleAmt", "enpBzopPft", "enpCrtmNpf")
CORP_F = ("crno", "fssCorpUnqNo", "corpNm", "enpPbanCmpyNm", "enpStacMm", "corpRegMrktDcd", "lastOpegDt", "bzno")
SIZE = {"fsc_fin": 10000, "fsc_corp": 4000}  # 기업기본정보는 항목이 많아 크게 받으면 상대 서버가 끊는다


def clean(v) -> str:
    return " ".join(str(v if v is not None else "").split())


def page(api, key, path, n, **q):
    for i in range(6):
        try:
            r = json.loads(api.raw(key, path, resultType="json", numOfRows=SIZE[key], pageNo=n, **q))["response"]
            if r["header"].get("resultCode") not in ("00", "000"):
                raise RuntimeError(f"resultCode {r['header'].get('resultCode')}")
            it = (r["body"].get("items") or {}).get("item") or []
            return int(r["body"]["totalCount"]), it if isinstance(it, list) else [it]
        except BudgetExceeded:
            raise
        except (ValueError, KeyError, RuntimeError) as e:  # 연결이 끊기거나 응답이 깨지면 쉬었다 다시 받는다
            print(f"  {key} {q} {n}쪽 다시 받기({type(e).__name__}: {str(e)[:80]})", flush=True)
            time.sleep(15 * (i + 1))
    raise RuntimeError(f"{key} {q} {n}쪽을 받지 못함")


def whole(api, pool, key, path, pick, **q):
    """전체 쪽을 받아 고른 항목만 돌려준다. 받은 행 수가 전체 건수와 다르면 멈춘다."""
    total, first = page(api, key, path, 1, **q)
    pages = -(-total // SIZE[key])
    out, got = pick(first), len(first)
    for _, it in pool.map(lambda n: page(api, key, path, n, **q), range(2, pages + 1)):
        got += len(it)
        out += pick(it)
    print(f"{key} {q or ''} 전체 {total}행, 받음 {got}행, 남김 {len(out)}행", flush=True)
    if abs(got - total) > max(50, total * 0.001):
        raise RuntimeError(f"{key} {q}: 받은 행 수가 다름")
    return out


def dart(**q):
    url = "https://opendart.fss.or.kr/api/list.json?crtfc_key=" + os.environ["DART_API_KEY"] + "".join(f"&{k}={v}" for k, v in q.items())
    for i in range(6):
        try:
            d = json.load(urllib.request.urlopen(url, timeout=40))
            if d.get("status") in ("000", "013"):
                return d
        except Exception:  # noqa: BLE001 - 주소에 키가 있어 오류 내용은 적지 않는다
            pass
        time.sleep(2 * (i + 1))
    raise RuntimeError("DART 목록을 받지 못함")


def audits(pool, today):
    """최근 약 2년의 감사보고서(F001)·연결감사보고서(F002). 회사마다 가장 최근 것 하나씩."""
    spans, end = [], today
    while (today - end).days < 730:
        beg = end - dt.timedelta(days=88)
        spans += [(t, beg, end) for t in ("F001", "F002")]
        end = beg - dt.timedelta(days=1)
    last: dict[tuple, tuple] = {}
    for t, a, b in spans:
        q = dict(bgn_de=f"{a:%Y%m%d}", end_de=f"{b:%Y%m%d}", pblntf_detail_ty=t, corp_cls="E", page_count=100)
        d = dart(**q, page_no=1)
        rest = pool.map(lambda n: dart(**q, page_no=n), range(2, int(d.get("total_page") or 1) + 1))
        for x in [d, *rest]:
            for r in x.get("list") or []:
                k = (r["corp_code"], t)
                if k not in last or r["rcept_no"] > last[k][1]:
                    last[k] = (r["corp_name"], r["rcept_no"], r["report_nm"])
    print("감사보고서를 낸 비상장사", len({k[0] for k in last}), "곳", flush=True)
    return [(c, t, *v) for (c, t), v in sorted(last.items())]


def english():
    """DART 회사 목록 파일의 영문 이름: [고유번호, 영문 이름]. 서버가 느려 몇 분 걸리기도 한다."""
    url = "https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key=" + os.environ["DART_API_KEY"]
    for i in range(3):
        try:
            z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(url, timeout=120).read()))
            t = z.read(z.namelist()[0]).decode("utf-8")
            got = re.findall(r"<corp_code>(\d{8})</corp_code>.*?<corp_eng_name>([^<]*)</corp_eng_name>", t, re.S)
            return [(c, html.unescape(n)) for c, n in got if n.strip()]
        except Exception:  # noqa: BLE001 - 주소에 키가 있어 오류 내용은 적지 않는다
            time.sleep(5 * (i + 1))
    return []


def save(path: Path, head, rows):
    with gzip.open(path, "wt", encoding="utf-8") as f:
        f.write("\t".join(head) + "\n")
        f.writelines("\t".join(clean(v) for v in r) + "\n" for r in rows)


def main() -> int:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    today, api = dt.date.today(), DataGoKr()

    def get_audit():
        with ThreadPoolExecutor(5) as pool:
            save(out / "audit.tsv.gz", ("corp_code", "kind", "name", "rcept_no", "report"), audits(pool, today))

    def get_fin():
        rows = []
        with ThreadPoolExecutor(3) as pool:
            for y in range(today.year - 3, today.year + 1):
                rows += whole(api, pool, "fsc_fin", FIN, lambda it: [[r.get(k) for k in FIN_F] for r in it], bizYear=str(y))
        save(out / "fin.tsv.gz", FIN_F, rows)

    def get_corp():
        with ThreadPoolExecutor(4) as pool:
            save(out / "corp.tsv.gz", CORP_F, whole(api, pool, "fsc_corp", CORP, lambda it: [[r.get(k) for k in CORP_F] for r in it if clean(r.get("fssCorpUnqNo"))]))

    def get_eng():
        rows = english()  # 못 받아도 멈추지 않는다: build_unlisted.py 가 전에 받은 영문 이름을 지킨다
        print("영문 이름", len(rows), "곳", flush=True)
        if rows:
            save(out / "eng.tsv.gz", ("corp_code", "name"), rows)

    bad = 0
    with ThreadPoolExecutor(4) as top:  # 서로 다른 자료라 함께 받는다. 하나가 실패해도 나머지는 끝까지 받는다
        for name, f in [(g.__name__, top.submit(g)) for g in (get_audit, get_fin, get_corp, get_eng)]:
            try:
                f.result()
            except Exception as e:  # noqa: BLE001
                bad += 1
                print(f"{name} 실패: {type(e).__name__} {str(e)[:120]}", flush=True)
    print(" / ".join(g.summary() for g in api.guards.values()))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
