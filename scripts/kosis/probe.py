"""KOSIS 통계표 구조 탐색: 메타(분류·항목)와 주기만 받아 요약 출력."""
import json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from public_api.clients import Kosis  # noqa: E402

TABLES = [("101", "DT_1B81A23"), ("101", "DT_1B04006"), ("101", "DT_1B26006"), ("101", "DT_1BPB002E"),
          ("118", "DT_118N_MON061"), ("101", "DT_1J22003"), ("101", "INH_1J22003"),
          ("101", "DT_1YL20163E"), ("101", "INH_1C96_04")]
SEARCH = ["초등학교 학생수 시군구", "학교수 학생수 시도", "교육기본통계 학생수", "학급당 학생수 시군구"]

k = Kosis()
out = {}
for org, tbl in TABLES:
    print(f"\n### {org}/{tbl}")
    try:
        meta = k.call("statisticsData.do", method="getMeta", type="ITM", orgId=org, tblId=tbl)
    except Exception as e:
        print("  meta 실패", e); continue
    if not isinstance(meta, list):
        print("  meta:", json.dumps(meta, ensure_ascii=False)[:200]); continue
    by = {}
    for m in meta:
        by.setdefault((m.get("OBJ_ID"), m.get("OBJ_NM")), []).append((m.get("ITM_ID"), m.get("ITM_NM")))
    for (oid, onm), items in by.items():
        print(f"  {oid} {onm}: {len(items)}개 예) {items[:6]}")
    out[tbl] = {"meta": meta}
    try:
        prd = k.call("statisticsData.do", method="getMeta", type="PRD", orgId=org, tblId=tbl)
        print("  주기:", [(p.get("PRD_SE"), p.get("PRD_DE")) for p in prd][-3:] if isinstance(prd, list) else str(prd)[:150])
    except Exception as e:
        print("  PRD 실패", e)
for q in SEARCH:
    print(f"\n## {q}")
    res = k.call("statisticsSearch.do", method="getList", searchNm=q, sort="RANK", startCount=1, resultCount=12)
    for t in res if isinstance(res, list) else []:
        print(f"  {t.get('ORG_ID')}/{t.get('TBL_ID')} | {t.get('TBL_NM')} | {t.get('STRT_PRD_DE')}~{t.get('END_PRD_DE')} | {t.get('ORG_NM','')}")
print("\n" + k.guard.summary())
Path("kosis-probe.json").write_text(json.dumps(out, ensure_ascii=False))
