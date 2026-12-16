"""NAVER API HUB 연결 확인: 각 API 1회씩만 호출하고 상태·건수만 출력."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from public_api.clients import NaverHub  # noqa: E402

hub = NaverHub()
if not hub.ready:
    print("NAVER_HUB_CLIENT_ID/SECRET 없음"); sys.exit(2)
ok = True
for kind in ("news", "encyc", "blog"):
    try:
        r = hub.search(kind, "합계출산율", display=3)
        print(f"{kind}: OK total={r.get('total')} items={len(r.get('items', []))}")
    except Exception as e:
        ok = False; print(f"{kind}: 실패 {e}")
try:
    r = hub.trend("2025-01-01", "2025-12-31", [{"groupName": "폐교", "keywords": ["폐교", "초등학교 폐교"]}])
    print(f"trend: OK groups={len(r.get('results', []))} points={len(r['results'][0].get('data', [])) if r.get('results') else 0}")
except Exception as e:
    ok = False; print(f"trend: 실패 {e}")
for g in (*hub.guards.values(), hub.trend_guard):
    print(g.summary())
sys.exit(0 if ok else 1)
