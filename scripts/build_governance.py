"""협력사 프로필의 '지분·지배구조' 자료(site/data/governance.js)를 만든다.

- 손으로 정리한 계통도·가족관계도·표: data/governance/<고유번호>.json
- 그 밖의 54개사: data/governance/auto.json + site/data/gov-report/<고유번호>.png·pdf (비상장=감사보고서 주석, 상장=정기보고서)
- 그 안의 {r:회사:주주} 같은 자리표시는 DART 정기보고서 '최대주주 및 특수관계인' 값으로 채운다.
  {r:C:이름} 지분율  {q:C:이름} 주식 수  {sr:C} / {sr:C:이름+이름} 합계 지분율  {sq:C} 합계 주식 수
  {issued:C} 발행 보통주  {rpt:C} 보고서 이름  {url:C} 공시 원문 주소  {period:C} 기준일
- DART_API_KEY 가 있으면 최신 정기보고서를 받아 data/governance/dart_cache.json 을 갱신하고,
  없으면 저장된 값으로만 만든다. 값을 만들어 내지 않는다(못 찾은 자리는 '-').

사용법: python scripts/build_governance.py
"""
import json
import os
import re
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "governance"
CACHE = SRC / "dart_cache.json"
OUT = ROOT / "site" / "data" / "governance.js"
KST = timezone(timedelta(hours=9))
REPORT_NAMES = {"11013": "1분기보고서", "11012": "반기보고서", "11014": "3분기보고서", "11011": "사업보고서"}
PERIOD_END = {"11013": "3. 31.", "11012": "6. 30.", "11014": "9. 30.", "11011": "12. 31."}
PLACEHOLDER = {"", "-", "계", "합계"}


def norm(name: str) -> str:
    s = re.sub(r"\(주\)|㈜|주식회사|\(재\)|재단법인|사회복지법인|\(사\)", "", name or "")
    return re.sub(r"[\s()·.,]", "", s)


def candidates(today: datetime):
    """최신 정기보고서부터 거꾸로: 올해 3Q·반기·1Q, 작년 사업보고서·3Q …"""
    out = []
    for y in (today.year, today.year - 1):
        out += [(y, "11014"), (y, "11012"), (y, "11013")] if y == today.year else [(y, "11011"), (y, "11014"), (y, "11012")]
    return out


def order(year, code):
    return year * 10 + {"11013": 1, "11012": 2, "11014": 3, "11011": 4}[code]


def to_int(v):
    s = re.sub(r"[^\d-]", "", str(v or ""))
    return int(s) if s not in ("", "-") else None


def to_float(v):
    m = re.search(r"-?\d+(\.\d+)?", str(v or "").replace(",", ""))
    return float(m.group()) if m else None


def fetch(key: str, corp: str) -> dict | None:
    sys.path.insert(0, str(ROOT / "scripts"))
    import build_company_profiles as bcp  # 요청 한도·재시도 처리를 같이 쓴다

    for year, code in candidates(datetime.now(KST)):
        d = bcp.call(key, "hyslrSttus", corp_code=corp, bsns_year=str(year), reprt_code=code)
        rows = [r for r in (d or {}).get("list", []) if (r.get("nm") or "").strip() not in PLACEHOLDER]
        rows = [r for r in rows if "우선" not in (r.get("stock_knd") or "")]
        if not rows:
            continue
        holders = {}
        for r in rows:
            q, p = to_int(r.get("trmend_posesn_stock_co")), to_float(r.get("trmend_posesn_stock_qota_rt"))
            if q is None and p is None:
                continue
            holders[norm(r["nm"])] = [q, p]
        # 발행 보통주: 같은 보고서부터 거꾸로 찾되, 주주 합계(계) 지분율과 맞는 값만 쓴다(소각·증자 뒤 옛 값 방지)
        tot = next((r for r in (d or {}).get("list", []) if (r.get("nm") or "").strip() == "계" and "보통" in (r.get("stock_knd") or "")), None)
        tq, tr = (to_int(tot.get("trmend_posesn_stock_co")), to_float(tot.get("trmend_posesn_stock_qota_rt"))) if tot else (None, None)
        issued = None
        for y2, c2 in [(year, code)] + [x for x in candidates(datetime.now(KST)) if order(*x) < order(year, code)]:
            s = bcp.call(key, "stockTotqySttus", corp_code=corp, bsns_year=str(y2), reprt_code=c2)
            n = next((to_int(r.get("istc_totqy")) for r in (s or {}).get("list", []) if (r.get("se") or "").strip() == "보통주"), None)
            if n and (not (tq and tr) or abs(tq / n * 100 - tr) < 0.015):
                issued = n
                break
        return {"report": REPORT_NAMES[code], "period": f"{year}. {PERIOD_END[code]}", "order": order(year, code),
                "rcept_no": (rows[0].get("rcept_no") or "").strip(), "issued": issued, "holders": holders}
    return None


def pct(v):
    return "-" if v is None else f"{v:.2f}"


def resolve(text: str, cache: dict) -> str:
    def holder(c, name):
        h = (cache.get(c) or {}).get("holders", {})
        n = norm(name)
        if n in h:
            return h[n]
        hit = [v for k, v in h.items() if n and (n in k or k in n)]
        return hit[0] if len(hit) == 1 else None

    def total(c, names):
        info = cache.get(c) or {}
        rows = [holder(c, n) for n in names] if names else list(info.get("holders", {}).values())
        rows = [r for r in rows if r]
        q = sum(r[0] or 0 for r in rows) if rows else None
        return q, info.get("issued")

    def sub(m):
        kind, c, rest = m.group(1), m.group(2), m.group(3)
        info = cache.get(c) or {}
        if kind in ("r", "q"):
            h = holder(c, rest or "")
            if not h:
                return "—"
            return pct(h[1]) if kind == "r" else f"{h[0]:,}"
        if kind in ("sr", "sq"):
            q, issued = total(c, rest.split("+") if rest else [])
            if q is None:
                return "-"
            if kind == "sq":
                return f"{q:,}"
            return pct(q / issued * 100) if issued else "-"
        if kind == "issued":
            return f"{info['issued']:,}" if info.get("issued") else "-"
        if kind == "rpt":
            return f"{info['report']}({info['period']})" if info.get("report") else ""
        if kind == "url":
            return f"https://dart.fss.or.kr/dsaf001/main.do?rcpNo={info['rcept_no']}" if info.get("rcept_no") else ""
        if kind == "period":
            return info.get("period", "")
        return m.group(0)

    return re.sub(r"\{(r|q|sr|sq|issued|rpt|url|period):(\d{8})(?::([^}]*))?\}", sub, text)


def walk(x, cache):
    if isinstance(x, str):
        return resolve(x, cache)
    if isinstance(x, list):
        return [walk(v, cache) for v in x]
    if isinstance(x, dict):
        return {k: walk(v, cache) for k, v in x.items()}
    return x


def main():
    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
    files = sorted(p for p in SRC.glob("*.json") if re.fullmatch(r"\d{8}\.json", p.name))
    key = os.environ.get("DART_API_KEY")
    if key:
        corps = sorted({c for p in files for c in json.loads(p.read_text(encoding="utf-8")).get("dart", [])})
        for c in corps:
            got = fetch(key, c)
            old = cache.get(c) or {}
            if got and old.get("order", 0) > got["order"]:
                # API 가 아직 최신 보고서 값을 주지 않으면(대시만 오는 경우 등) 더 최신인 저장값을 지킨다
                print(f"[governance] {c} API 최신값 {got['report']} {got['period']} < 저장값 {old.get('report')} {old.get('period')}: 저장값 유지")
                continue
            if got and not got["issued"] and old.get("order") == got["order"]:
                got["issued"] = old.get("issued")
            if got:
                got["name"] = (cache.get(c) or {}).get("name", "")
                changed = got != cache.get(c)
                cache[c] = got
                print(f"[governance] {c} {got['report']} {got['period']} 주주 {len(got['holders'])}명{' (변경)' if changed else ''}")
            else:
                print(f"[governance] {c} 정기보고서 주주 현황 없음, 저장값 유지")
        CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    else:
        print("[governance] DART_API_KEY 없음: 저장된 값으로 만듭니다.")

    data = {}
    for p in files:
        d = json.loads(p.read_text(encoding="utf-8"))
        main_corp = d["corp_code"] if d["corp_code"] in d.get("dart", []) else d["dart"][-1]
        d["asof"] = (cache.get(main_corp) or {}).get("period", "")
        d["basis"] = {c: f"{(cache.get(c) or {}).get('report', '')} {(cache.get(c) or {}).get('period', '')}".strip() for c in d.get("dart", [])}
        data[d["corp_code"]] = walk(d, cache)
    # 수작업 10개사 외 54개사: 보고서형 카드만 보여 준다(scripts/gov3/profile_unlisted.py, 사내 저장소)
    # 비상장 = DART 감사보고서 주석, 상장 = DART 정기보고서 최대주주·임원·타법인출자 현황
    auto = SRC / "auto.json"
    for c, u in (json.loads(auto.read_text(encoding="utf-8")) if auto.exists() else {}).items():
        if c in data:
            continue
        audit = u.get("kind") == "audit"
        url = f"https://dart.fss.or.kr/dsaf001/main.do?rcpNo={u['rcept']}" if u.get("rcept") else f"https://dart.fss.or.kr/dsab007/main.do?textCrpNm={u['company']}"
        data[c] = {"company": u["company"], "corp_code": c, "market": u.get("market", ""), "stock_code": u.get("stock_code", ""),
                   "report_only": True, "audit": audit, "asof": u["basis"],
                   "owner_line": f"최대주주 {u['top']} ({'감사보고서 주석' if audit else '정기보고서'} 기준)",
                   "sources": {"공시": [{"label": f"DART {u['company']} {u['basis']}", "url": url}]}}
    OUT.write_text("// 자동 생성: scripts/build_governance.py (data/governance/*.json + DART 최대주주 현황)\n"
                   f"window.GOVERNANCE = {json.dumps(data, ensure_ascii=False)};\n", encoding="utf-8")
    print(f"[governance] {len(data)}개사 → {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
