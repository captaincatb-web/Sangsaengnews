"""금융위원회 기업기본정보(기업개요조회)의 중소기업 여부(smenpYn) → scripts/data/corp-sme.json

- 대상: 경영분석 명단 전체. DART로 규모를 확인하지 못한 곳부터 받고, 확인된 곳도 받아 값이 맞는지 대조한다
- 법인등록번호는 배포된 기업 프로필(profiles.js)의 값으로만 찾는다(이름으로 찾지 않는다). 응답의 DART 고유번호가 다르면 쓰지 않는다.
- 회사마다 기간별 이력이 여러 행 온다. 값이 적힌 행 중 최종개방일자가 가장 늦은 것을 쓴다. 빈 값은 빈 값으로 둔다.
- 출력에는 법인등록번호를 남기지 않는다. 키는 환경변수 DATA_GO_KR_KEY 로만 받는다.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "scripts" / "datagokr"))
from collect_fsc_fin import load_profiles  # noqa: E402
from public_api.clients import DataGoKr  # noqa: E402
from public_api.free_guard import BudgetExceeded  # noqa: E402

OUT = ROOT / "scripts" / "data" / "corp-sme.json"
PATH = "/1160100/service/GetCorpBasicInfoService_V2/getCorpOutline_V2"


def pick(items: list, corp: str) -> dict:
    """이력 행 → {"sme": "Y"|"N"|"", "at": 최종개방일자}. DART 고유번호가 다른 행은 버린다."""
    rows = [r for r in items if (r.get("fssCorpUnqNo") or "").strip() in ("", corp)]
    rows.sort(key=lambda r: str(r.get("lastOpegDt") or ""))
    for r in reversed(rows):
        v = (r.get("smenpYn") or "").strip().upper()
        if v in ("Y", "N"):
            return {"sme": v, "at": str(r.get("lastOpegDt") or "")}
    return {"sme": "", "rows": len(rows)}


def fetch(api, crno: str) -> list:
    txt = api.raw("fsc_corp", PATH, resultType="json", crno=crno, pageNo=1, numOfRows=100)
    try:
        j = json.loads(txt)
    except ValueError:  # 오류는 XML로 온다. 키가 섞이지 않게 오류 이름만 남긴다
        m = re.search(r"<(?:returnAuthMsg|errMsg)>([^<]{1,80})<", txt)
        raise RuntimeError("응답 오류: " + (m.group(1) if m else "JSON 아님")) from None
    h = j["response"]["header"]
    if h.get("resultCode") not in ("00", "000"):
        raise RuntimeError(f"resultCode {h.get('resultCode')} {h.get('resultMsg')}")
    it = (j["response"]["body"].get("items") or {})
    it = it.get("item") if isinstance(it, dict) else it
    return it if isinstance(it, list) else [it] if it else []


def main() -> int:
    size = json.loads((ROOT / "site/data/biz-size.json").read_text(encoding="utf-8"))
    roster = json.loads((ROOT / "site/data/biz-roster.json").read_text(encoding="utf-8"))
    cc = {e["n"]: e.get("cc") for g in roster["groups"] for i in g["items"] for e in i["dom"]}
    prof = load_profiles()
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {"rows": {}}
    rows, noreg, fails, api = dict(old["rows"]), [], 0, DataGoKr()
    try:
        for n in [*[x for x in size["none"] if (rows.get(cc.get(x)) or {}).get("sme") is None], *sorted(size["rows"])]:
            c = cc.get(n)
            crno = re.sub(r"\D", "", (prof.get(c) or {}).get("jurir_no") or "") if c else ""
            if len(crno) != 13:
                noreg.append(n)
                continue
            try:
                rows[c] = {"n": n, **pick(fetch(api, crno), c)}
            except BudgetExceeded:
                raise
            except RuntimeError as e:
                fails += 1
                print("실패:", e)
                if fails >= 5 and not rows:
                    print("::error::기업기본정보 API를 쓸 수 없음(활용신청 여부 확인)")
                    return 1
    except BudgetExceeded as e:
        print("중단:", e)
    known = [(rows[cc[n]]["sme"], z["size"]) for n, z in size["rows"].items() if z.get("rcp") and cc.get(n) in rows]
    print("DART와 대조(금융위 값, DART 규모):", dict(Counter(known)))
    print("결과", dict(Counter(r["sme"] or "값 없음" for r in rows.values())), "· 법인등록번호 모름", len(noreg), noreg[:20], "· 실패", fails)
    OUT.write_text(json.dumps({"source": "금융위원회_기업기본정보(공공데이터포털 15043184) 중소기업 여부", "updated": dt.date.today().isoformat(), "rows": dict(sorted(rows.items()))},
                              ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
