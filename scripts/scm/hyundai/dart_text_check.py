"""현대자동차 실명 경로의 각 연결(공급사 → 구매사)을 양쪽 회사의 2025 사업보고서 본문과 대조한다.

- OpenDART list.json으로 2025.12 사업보고서(A001) 접수번호를 찾고 document.xml(ZIP)을 받는다.
- document.xml은 엄격한 XML이 아니어서(dart4.xsd 기반, HTML 엔티티·비표준 태그) XML 파서 대신 태그를 지워 본문 텍스트로 읽는다.
  (api_snapshot.py의 ET.fromstring 판독 실패 원인)
- 공급사 본문에 구매사 이름이 판매 문맥(매출처·고객·납품·판매)으로, 구매사 본문에 공급사 이름이 구매 문맥
  (매입처·구매처·원재료·공급처)으로 나오는지 각각 기록한다. 문맥은 이름 앞뒤 120자 안의 가장 가까운 단서로 판정한다.
- 결과는 판정 보조 자료다. 품목·최종 차량 투입·현대자동차 귀속 매출은 이 검사로 입증하지 않는다.
- API 키는 환경변수 DART_API_KEY 로만 받고 결과에 남기지 않는다.
사용: DART_API_KEY=... python scripts/scm/hyundai/dart_text_check.py --pilot site/data/scm-pilot.json --output data/scm/hyundai-dart-text-check.csv
"""
import argparse
import csv
import io
import json
import os
import re
import time
import zipfile
from datetime import date
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

API = "https://opendart.fss.or.kr/api/"
VIEWER = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
YEAR = "2025"
CACHE = Path(os.environ.get("DART_TEXT_CACHE", "/tmp/dart-text-cache"))
# 공시에서 쓰이는 다른 표기(약칭·영문·옛 사명)
ALIASES = {
    "현대자동차": ["현대자동차", "현대차"],
    "현대모비스": ["현대모비스"],
    "현대위아": ["현대위아", "현대WIA", "위아"],
    "HL만도": ["HL만도", "에이치엘만도", "만도"],
    "한온시스템": ["한온시스템"],
    "KCC": ["KCC", "케이씨씨"],
    "HDC현대EP": ["HDC현대EP", "에이치디씨현대이피", "현대EP"],
    "에스제이지세종": ["에스제이지세종", "SJG세종", "세종공업"],
    "에스제이엠": ["에스제이엠", "SJM"],
    "화신": ["화신"],
    "화신정공": ["화신정공"],
    "한국무브넥스": ["한국무브넥스", "무브넥스"],
    "한주라이트메탈": ["한주라이트메탈", "한주라이트"],
    "성우하이텍": ["성우하이텍"],
    "현대제철": ["현대제철"],
}
SALES = ["매출처", "고객", "납품", "판매", "수주", "매출"]  # "거래처"는 원재료 절에도 쓰여 제외
PURCHASE = ["매입처", "구매처", "원재료", "원부자재", "부재료", "매입", "공급처", "공급업체", "공급사", "구입", "사급"]


# 기계 판정 뒤 원문을 사람이 읽고 고친 결과(2026-12-07). 키: (공급사, 구매사)
REVIEW = {
    ("아진전자부품", "HL만도"): ("공급사 공시 판매처", "사업의 내용: 완성차 2차 공급업체로서 국내 주요거래처에 한온시스템·에이치엘만도·현대모비스를 기재. '공급업체' 단어 때문에 기계 판정이 구매로 기움."),
    ("아진전자부품", "한온시스템"): ("공급사 공시 판매처", "위와 같은 문장."),
    ("아진전자부품", "현대모비스"): ("공급사 공시 판매처", "위와 같은 문장."),
    ("한국무브넥스", "현대모비스"): ("공급사 공시 판매처", "연결 법인(한국무브넥스·서한 계열 해외법인 등)을 합친 차부품 고객표에 현대자동차·기아·현대모비스를 기재. 납품 법인별 구분은 없음."),
    ("화신", "현대자동차"): ("공급사 공시 판매처", "개발품목 표가 차종별 매출처로 현대자동차㈜를 기재(예: 2024.12 LX3 팰리세이드, 2025.10 인도 베뉴). 사업의 내용의 현대자동차 언급은 원재료 철판 매입처(사급)."),
    ("화신정공", "화신"): ("공급사 공시 판매처", "감사보고서 영업부문 주석: 10% 이상 고객 ㈜화신 1,634억 원(2025). 사업의 내용 원재료 표에는 반대 방향인 화신의 COIL 공급도 기재."),
    ("대동기어", "현대자동차"): ("2025 사업보고서에 상대 회사명 없음", "사업보고서 매출처는 '현대계열 25.57%(현대트랜시스 외)'만 기재. 2026-05 증권신고서의 고객별 매출표 근거를 유지."),
    ("대동기어", "현대위아"): ("2025 사업보고서에 상대 회사명 없음", "위와 같음. 증권신고서 고객별 매출표 근거를 유지."),
}


def call(endpoint, key, **params):
    for attempt in range(6):
        try:
            req = Request(API + endpoint + "?" + urlencode({"crtfc_key": key, **params}), headers={"User-Agent": "scm-research"})
            with urlopen(req, timeout=90) as resp:
                return resp.read()
        except Exception:  # 재시도(키가 메시지에 섞이지 않게 예외 문자열은 버린다)
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"OpenDART {endpoint} unavailable")


def corp_codes(key):
    cache = CACHE / "corp-codes.json"
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    raw = zipfile.ZipFile(io.BytesIO(call("corpCode.xml", key))).read("CORPCODE.xml").decode("utf-8")
    out = {}
    for block in re.findall(r"<list>(.*?)</list>", raw, re.S):  # 회사 단위로 잘라 다른 회사 코드가 섞이지 않게
        corp = re.search(r"<corp_code>(\d{8})</corp_code>", block)
        stock = re.search(r"<stock_code>\s*(\d{6})\s*</stock_code>", block)
        if corp and stock:
            out[stock.group(1)] = corp.group(1)
    CACHE.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(out), encoding="utf-8")
    return out


def annual_receipt(key, corp):
    cache = CACHE / f"list-{corp}.json"
    if cache.exists():
        return tuple(json.loads(cache.read_text(encoding="utf-8")))
    data = json.loads(call("list.json", key, corp_code=corp, bgn_de="20260101", end_de="20261231",
                           pblntf_ty="A", pblntf_detail_ty="A001", page_count="20"))
    # [첨부정정]은 첨부서류만 바뀐 접수라 본문 파일이 없을 수 있다(document.xml 014).
    # 본문 접수를 먼저 고르고, 목록에 [첨부…] 접수만 남은 경우에만 그것을 쓴다.
    rows = [r for r in data.get("list", []) if f"({YEAR}.12)" in r.get("report_nm", "")]
    rows.sort(key=lambda r: (not r["report_nm"].strip().startswith("[첨부"), r["rcept_no"]), reverse=True)
    found = (rows[0]["rcept_no"], rows[0]["report_nm"].strip()) if rows else (None, None)
    if data.get("status") in ("000", "013"):  # 정상 응답(013=자료 없음)만 캐시
        CACHE.mkdir(parents=True, exist_ok=True)
        cache.write_text(json.dumps(found, ensure_ascii=False), encoding="utf-8")
    return found


def full_text(key, receipt):
    """사업보고서 접수 전체(본문·상세표·감사보고서)를 태그를 지운 평문으로 받는다.

    document.xml은 엄격한 XML이 아니어서 XML 파서로 읽으면 실패한다. 정규식으로 태그만 지운다.
    """
    cache = CACHE / f"{receipt}.full.txt"
    if cache.exists():
        return cache.read_text(encoding="utf-8")
    raw = call("document.xml", key, rcept_no=receipt)
    if not raw.startswith(b"PK"):  # 오류 응답(XML). 예: 014 파일 없음
        raise RuntimeError("OpenDART document.xml returned no file")
    parts = []
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        for name in sorted(z.namelist()):
            blob = z.read(name)
            for enc in ("utf-8", "euc-kr", "cp949"):
                try:
                    parts.append(blob.decode(enc))
                    break
                except UnicodeDecodeError:
                    continue
    text = re.sub(r"<[^>]+>", " ", " ".join(parts))
    text = re.sub(r"&(nbsp|#160);", " ", text)
    text = re.sub(r"&amp;", "&", text)
    text = re.sub(r"\s+", " ", text)
    CACHE.mkdir(parents=True, exist_ok=True)
    cache.write_text(text, encoding="utf-8")
    return text


def report_text(key, receipt):
    """II. 사업의 내용 본문. 목차에도 같은 제목이 있으므로 가장 긴 구간을 고른다."""
    text = full_text(key, receipt)
    spans = [m.group(1) for m in re.finditer(r"II\.\s*사업의\s*내용(?=(.*?)III\.\s*재무에\s*관한\s*사항)", text)]
    return max(spans, key=len) if spans else ""


def context(text, names):
    """이름이 나오는 모든 위치에서 가장 가까운 판매·구매 단서를 찾는다."""
    hits = []
    for name in names:
        pat = re.escape(name) if re.search(r"[가-힣]", name) else r"(?<![A-Za-z])" + re.escape(name) + r"(?![A-Za-z])"
        for m in re.finditer(pat, text):
            # '현대차' 가 '현대차그룹'처럼 다른 회사명 일부인 경우만 뺀다
            if name == "현대차" and text[m.end():m.end() + 2] == "그룹":
                continue
            if name == "화신" and text[m.end():m.end() + 2] in ("정공", "테크"):
                continue
            if name == "만도" and text[max(0, m.start() - 2):m.start()] in ("HL", "엘"):
                continue
            lo, hi = max(0, m.start() - 120), min(len(text), m.end() + 120)
            win = text[lo:hi]
            pos = m.start() - lo

            def nearest(words):
                ds = [abs(i - pos) for w in words for i in [k.start() for k in re.finditer(re.escape(w), win)]]
                return min(ds) if ds else 999
            s, p = nearest(SALES), nearest(PURCHASE)
            kind = "판매" if s < p else "구매" if p < s else "불명"
            hits.append((kind, win.strip()))
    return hits


def personal(snippet):
    """임원·주주 표 같은 개인 정보 구간은 근거 문장으로 남기지 않는다."""
    return re.search(r"출생|주주명|등기임원|성별", snippet) is not None


def summarize(hits, want):
    if not hits:
        return "N", "", ""
    hits = [h for h in hits if not personal(h[1])]
    if not hits:
        return "N", "", ""
    good = [h for h in hits if h[0] == want]
    pick = good[0] if good else hits[0]
    kinds = sorted({h[0] for h in hits})
    return ("Y" if good else "언급만"), "/".join(kinds), pick[1][:240]


def side(key, receipt, body, names, want):
    """사업의 내용 본문을 먼저 보고, 없으면 보고서 전체(상세표·주석 포함)를 본다."""
    ok, kinds, snip = summarize(context(body, names), want)
    if ok != "N" or not receipt:
        return ok, kinds, snip, "사업의 내용" if ok != "N" else ""
    ok, kinds, snip = summarize(context(full_text(key, receipt), names), want)
    return ok, kinds, snip, "보고서 기타 절" if ok != "N" else ""


def edges_from(pilot):
    d = json.loads(Path(pilot).read_text(encoding="utf-8"))
    tickers, edges = {}, {}
    for t in d["hyundaiDirectory"]:
        for c in t["companies"]:
            tickers[c["name"]] = c["ticker"]
            for path in c["paths"]:
                for e in path:
                    k = (e["from"], e["to"])
                    edges.setdefault(k, {"product": e["product"], "tiers": set()})["tiers"].add(t["tier"])
    tickers.setdefault("현대자동차", "005380")
    return tickers, edges


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--pilot", type=Path, required=True)
    ap.add_argument("--output", type=Path, required=True)
    args = ap.parse_args()
    key = os.environ.get("DART_API_KEY")
    if not key:
        raise SystemExit("DART_API_KEY 없음")
    tickers, edges = edges_from(args.pilot)
    codes = corp_codes(key)
    reports, failed = {}, []
    for name, ticker in sorted(tickers.items()):
        corp = codes.get(ticker)
        try:
            receipt, title = annual_receipt(key, corp) if corp else (None, None)
            reports[name] = (receipt, title, report_text(key, receipt) if receipt else "")
        except RuntimeError:  # 응답 지연: 이번 실행에서는 미확보로 두고 다음 실행에서 캐시로 이어간다
            failed.append(name)
            reports[name] = (None, "조회 실패", "")
        print(f"{name} {ticker} {receipt} {title} 본문 {len(reports[name][2]):,}자")
        time.sleep(0.3)
    rows = []
    for (sup, buy), info in sorted(edges.items(), key=lambda kv: (min(kv[1]["tiers"]), kv[0])):
        s_rec, _, s_txt = reports[sup]
        b_rec, _, b_txt = reports[buy]
        s_ok, s_kinds, s_snip, s_where = side(key, s_rec, s_txt, ALIASES.get(buy, [buy]), "판매")
        b_ok, b_kinds, b_snip, b_where = side(key, b_rec, b_txt, ALIASES.get(sup, [sup]), "구매")
        result = ("양측 공시 확인" if s_ok == "Y" and b_ok == "Y" else "공급사 공시 판매처" if s_ok == "Y"
                  else "구매사 공시 매입처" if b_ok == "Y" else "공시 언급(문맥 불명)" if "언급만" in (s_ok, b_ok)
                  else "2025 사업보고서에 상대 회사명 없음")
        rows.append({
            "supplier": sup, "supplier_ticker": tickers[sup], "buyer": buy, "buyer_ticker": tickers[buy],
            "tiers": "|".join(str(t) for t in sorted(info["tiers"])), "product": info["product"],
            "supplier_receipt": s_rec or "N/A", "supplier_names_buyer": s_ok, "supplier_where": s_where, "supplier_context": s_kinds, "supplier_snippet": s_snip,
            "buyer_receipt": b_rec or "N/A", "buyer_names_supplier": b_ok, "buyer_where": b_where, "buyer_context": b_kinds, "buyer_snippet": b_snip,
            "machine_result": result, "result": REVIEW.get((sup, buy), (result, ""))[0],
            "review_note": REVIEW.get((sup, buy), (result, ""))[1], "checked_on": date.today().isoformat(),
        })
    text = "".join(json.dumps(r, ensure_ascii=False) for r in rows)
    assert key not in text
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    from collections import Counter
    print(Counter(r["result"] for r in rows))
    if failed:
        raise SystemExit("조회 실패(재실행 필요): " + ", ".join(failed))


if __name__ == "__main__":
    main()
