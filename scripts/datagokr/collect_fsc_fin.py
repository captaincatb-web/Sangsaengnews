"""금융위원회 기업 재무정보(요약재무제표) → site/data/fsc-fin.js

- 대상: 배포된 기업 프로필(profiles.js)의 법인등록번호(jurir_no)
- 한 번 실행에 무료 가드 한도 안에서, 아직 없거나 30일 지난 회사부터 받는다.
- 값은 응답 그대로(원 단위)를 억원으로만 바꿔 저장한다. 없는 값은 만들지 않는다.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from public_api.clients import DataGoKr  # noqa: E402
from public_api.free_guard import ALLOWED, BudgetExceeded  # noqa: E402

OUT = ROOT / "site/data/fsc-fin.js"
PATH = "/1160100/service/GetFinaStatInfoService_V2/getSummFinaStat_V2"
PROFILES_URL = "https://captaincatb-web.github.io/Sangsaengnews/data/profiles.js"
STALE_DAYS = 30
YEARS = 4
# [응답 필드, 저장 이름]
FIELDS = [("enpSaleAmt", "매출액"), ("enpBzopPft", "영업이익"), ("enpCrtmNpf", "당기순이익"),
          ("enpTastAmt", "총자산"), ("enpTdbtAmt", "부채총계"), ("enpTcptAmt", "자본총계")]
HEAD = "window.FSC_FIN = "


def load_profiles():
    local = ROOT / "site/data/profiles.js"
    txt = local.read_text() if local.exists() else ""
    if "jurir_no" not in txt:
        txt = urllib.request.urlopen(PROFILES_URL, timeout=90).read().decode()
    body = txt[txt.index("{"):]
    body = body[:body.index(";\nwindow.")] if ";\nwindow." in body else body.rstrip().rstrip(";")
    return json.loads(body)


def load_out():
    if not OUT.exists():
        return {"fields": [f[1] for f in FIELDS], "by_code": {}}
    t = OUT.read_text()
    return json.loads(t[len(HEAD):].rstrip().rstrip(";"))


def eok(v):
    try:
        return round(int(v) / 1e8, 1)
    except (TypeError, ValueError):
        return None


def fetch(api, crno, year=None):
    params = dict(resultType="json", crno=crno, pageNo=1, numOfRows=40)
    if year:
        params["bizYear"] = year
    j = json.loads(api.raw("fsc_fin", PATH, **params))
    hdr = j["response"]["header"]
    if hdr.get("resultCode") not in ("00", "000"):
        raise RuntimeError(f"resultCode {hdr.get('resultCode')} {hdr.get('resultMsg')}")
    items = j["response"]["body"].get("items") or {}
    items = items.get("item") or []
    return items if isinstance(items, list) else [items]


def main():
    today = dt.date.today()
    prof = load_profiles()
    out = load_out()
    by = out["by_code"]
    api = DataGoKr()
    cap = ALLOWED["fsc_fin"].per_run
    targets = []
    for code, p in prof.items():
        crno = re.sub(r"\D", "", p.get("jurir_no") or "")
        if len(crno) != 13:
            continue
        old = by.get(code)
        if old and (today - dt.date.fromisoformat(old["at"])).days < STALE_DAYS:
            continue
        targets.append((0 if not old else 1, code, crno))
    targets.sort()
    print(f"법인등록번호 있는 회사 {sum(1 for p in prof.values() if len(re.sub(r'[^0-9]', '', p.get('jurir_no') or '')) == 13)}곳, 이번 대상 {len(targets)}곳")
    yrs = [str(today.year - i) for i in range(1, YEARS + 1)]
    done = 0
    all_years = True   # bizYear 없이 여러 해를 한 번에 주는지 확인되면 1회로 끝낸다
    try:
        for _, code, crno in targets:
            g = api.guards.get("fsc_fin")
            if g and g.used + len(yrs) + 1 > cap:
                break
            items = []
            if all_years:
                try:
                    items = [it for it in fetch(api, crno) if str(it.get("bizYear")) >= yrs[-1]]
                except RuntimeError as e:
                    print("연도 없이 조회 불가 → 연도별로 조회:", e)
                    all_years = False
            if not items:
                for y in yrs:
                    items += fetch(api, crno, y)
                if all_years and items:
                    print("연도 없이 조회하면 비어 있음 → 이후 연도별로만 조회")
                    all_years = False
            years = {}
            for it in items:
                y = str(it.get("bizYear") or "")[:4]
                kind = "연결" if str(it.get("fnclDcd")) == "110" else "별도" if str(it.get("fnclDcd")) == "120" else ""
                if not y or not kind:
                    continue
                years.setdefault(y, {})[kind] = [eok(it.get(f)) for f, _ in FIELDS]
            by[code] = {"at": today.isoformat(), "years": dict(sorted(years.items()))}
            done += 1
    except (BudgetExceeded, RuntimeError) as e:
        print("중단:", e)
    finally:
        out.update({"source": "금융위원회_기업 재무정보(공공데이터포털)", "unit": "억원",
                    "url": "https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EA%B8%B0%EC%97%85+%EC%9E%AC%EB%AC%B4%EC%A0%95%EB%B3%B4", "updated": today.isoformat()})
        OUT.write_text(HEAD + json.dumps(out, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + ";\n")
        have = sum(1 for v in by.values() if v["years"])
        print(f"이번에 받은 회사 {done}곳 / 누적 {len(by)}곳(재무 있음 {have}곳)")
        print(" / ".join(g.summary() for g in api.guards.values()))


if __name__ == "__main__":
    main()
