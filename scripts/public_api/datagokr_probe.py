"""공공데이터포털 API 응답 형식 확인(소량 호출). 키·개인정보는 출력하지 않는다."""
import json, re, sys, urllib.request
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from public_api.clients import DataGoKr  # noqa: E402

d = DataGoKr()
def show(label, body):
    print(f"\n## {label}\n{re.sub(r'serviceKey=[^&\"<]+', 'serviceKey=***', body[:1500])}")

show("아파트 매매 실거래가 (강남구 11680, 2025-11)", d.raw("molit_apt_trade", "/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade", LAWD_CD="11680", DEAL_YMD="202511", pageNo=1, numOfRows=3))

# 법인등록번호는 배포된 공개 프로필에서 읽는다
txt = urllib.request.urlopen("https://captaincatb-web.github.io/Sangsaengnews/data/profiles.js", timeout=60).read().decode()
prof = json.loads(txt[txt.index("{"):txt.index(";\nwindow.COMPANY_PROFILES_UPDATED")])
for code in ("00216805", "01203808"):
    p = prof.get(code, {})
    crno = re.sub(r"\D", "", p.get("jurir_no", ""))
    print(f"\n# {code} {p.get('corp_name')} crno={'있음' if crno else '없음'}")
    if crno:
        for y in ("2024", "2023"):
            show(f"요약재무 {y}", d.raw("fsc_fin", "/1160100/service/GetFinaStatInfoService_V2/getSummFinaStat_V2", resultType="json", crno=crno, bizYear=y, pageNo=1, numOfRows=5))
print("\\n" + " / ".join(g.summary() for g in d.guards.values()))
print("profiles with jurir_no:", sum(1 for v in prof.values() if re.sub(r"\D", "", v.get("jurir_no", ""))), "/", len(prof))
