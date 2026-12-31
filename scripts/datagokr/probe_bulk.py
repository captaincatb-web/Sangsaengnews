"""금융위원회 재무정보·기업기본정보를 회사 지정 없이 연도 단위로 받을 수 있는지 확인(개수와 항목 이름만 출력)."""
import json
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from public_api.clients import DataGoKr  # noqa: E402

FIN = "/1160100/service/GetFinaStatInfoService_V2/getSummFinaStat_V2"
CORP = "/1160100/service/GetCorpBasicInfoService_V2/getCorpOutline_V2"
SAFE = ("bizYear", "basDt", "fnclDcd", "fnclDcdNm", "curCd", "corpRegMrktDcdNm", "enpMainBizNm", "fstOpegDt", "lastOpegDt")
api = DataGoKr()


def probe(key, path, **q):
    t = time.time()
    try:
        b = json.loads(api.raw(key, path, resultType="json", **q))["response"]["body"]
        it = (b.get("items") or {}).get("item") or []
        print(q, "전체", b.get("totalCount"), "받음", len(it), f"{time.time() - t:.1f}초", flush=True)
        return it if isinstance(it, list) else [it]
    except Exception as e:  # noqa: BLE001 - 시험용. 주소·키가 섞이지 않게 종류만 적는다
        print(q, "실패", type(e).__name__, str(e)[:120], flush=True)
        return []


for q in (dict(bizYear="2025", numOfRows=1000, pageNo=1), dict(bizYear="2025", numOfRows=10000, pageNo=1),
          dict(bizYear="2024", numOfRows=10000, pageNo=2), dict(bizYear="2023", numOfRows=10, pageNo=1)):
    it = probe("fsc_fin", FIN, **q)
    if it:
        print("  항목", sorted(it[0]), "\n  회사", len({r.get("crno") for r in it}), Counter(str(r.get("fnclDcdNm")) for r in it).most_common(4),
              "매출 있음", sum(r.get("enpSaleAmt") not in (None, "") for r in it), Counter(str(r.get("basDt"))[4:] for r in it).most_common(3))
for q in (dict(numOfRows=1000, pageNo=1), dict(numOfRows=10000, pageNo=30)):
    it = probe("fsc_corp", CORP, **q)
    if it:
        print("  항목", sorted(it[0]), "\n  회사", len({r.get("crno") for r in it}), "DART번호 있음", sum(bool((r.get("fssCorpUnqNo") or "").strip()) for r in it),
              Counter(str(r.get("lastOpegDt"))[:4] for r in it).most_common(4))
