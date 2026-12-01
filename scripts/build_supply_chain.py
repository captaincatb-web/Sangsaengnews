#!/usr/bin/env python3
"""반도체 공급망 지도(supply-chain.html)용 데이터 → site/data/supply-chain.js

두 갈래를 합친다.
1) 글로벌: CSET Semiconductor Supply Chain Dataset (georgetown-cset/eto-supply-chain, CC BY-NC 4.0)
   inputs(공정·장비·소재) · providers(기업·국가) · provision(공급 점유율) · sequence(투입 → 산출, 상하위 분류)
   사용: python scripts/build_supply_chain.py --cset <eto-supply-chain/data 폴더>
   (폴더를 주지 않으면 이미 만들어 둔 파일의 글로벌 부분을 그대로 둔다)
2) 국내: 공정별 국내·해외 공급기업, 장비 핵심 부품, HBM·첨단 패키징, 국가별 경쟁력
   (OECD·EY한영·증권사 산업 분석 기반 초기 분류, 근거 등급 C — 실제 납품 관계가 아님)
국내 기업 이름이 companies.js(1~7그룹)에 있으면 기업 프로필로 연결한다.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "site" / "data"
OUT = DATA / "supply-chain.js"

# ── CSET 품목 한국어 이름 ─────────────────────────────────────────────
KO = {
    "Chip design": "칩 설계", "Logic chip design": "로직 칩 설계", "Advanced CPUs": "첨단 CPU", "Discrete GPUs": "GPU",
    "FPGAs": "FPGA", "AI ASICs": "AI ASIC", "Memory chip design": "메모리 칩 설계", "DAO chip design": "아날로그·개별소자 설계",
    "EDA and Core IP": "EDA·코어 IP", "Crystal growing furnaces": "단결정 성장로", "Crystal machining tools": "잉곳 가공 장비",
    "Wafer bonding and aligning tools": "웨이퍼 본딩·정렬 장비", "Wafer handlers": "웨이퍼 핸들러", "Photomask handlers": "포토마스크 핸들러",
    "Ion implantation": "이온주입", "Ion implanters": "이온주입 장비", "Lithography tools": "노광 장비", "Imprint lithography": "임프린트 노광",
    "EUV lithography tools": "EUV 노광 장비", "ArF dry (DUV) lithography tools": "ArF 건식 노광 장비", "ArF immersion (DUV) lithography tools": "ArF 액침 노광 장비",
    "KrF (DUV) lithography tools": "KrF 노광 장비", "i-line lithography tools": "i-line 노광 장비", "Photolithography": "포토(노광)",
    "Wafer": "웨이퍼", "Maskless lithography tools": "마스크리스 노광 장비", "Mask exposure systems - e-beam": "마스크 노광(전자빔)",
    "Mask exposure systems - laser beam": "마스크 노광(레이저)", "Direct write systems": "직접 묘화 장비", "Photoresists": "포토레지스트",
    "Resist processing tools": "트랙(도포·현상) 장비", "Photomasks": "포토마스크", "Deposition": "증착", "Deposition tools": "증착 장비",
    "Other deposition tools (non-IC)": "기타 증착 장비(비IC)", "Plasma CVD tools": "플라즈마 CVD 장비", "Low-pressure CVD tools": "저압 CVD 장비",
    "High-temperature CVD tools": "고온 CVD 장비", "Atomic layer deposition tools": "ALD 장비", "Physical vapor deposition tools": "PVD 장비",
    "Rapid thermal processing tools": "RTP(급속열처리) 장비", "Tube-based diffusion and deposition tools": "튜브형 확산·증착 장비(퍼니스)",
    "Electrochemical plating tools": "전기도금 장비", "Plasma modification tools": "플라즈마 표면처리 장비", "Etch and clean": "식각·세정",
    "Etch and clean tools": "식각·세정 장비", "Chemical vapor deposition tools": "CVD 장비", "Dry etching and cleaning tools": "건식 식각·세정 장비",
    "Wet etching and cleaning tools": "습식 식각·세정 장비", "Dry etch tools": "건식 식각 장비", "Conductor etching tools": "도체 식각 장비",
    "Insulator etching tools": "절연막 식각 장비", "Misc. dry etch tools": "기타 건식 식각 장비", "Ion milling tools": "이온 밀링 장비",
    "Dry stripping tools": "건식 스트립(애싱) 장비", "Dry clean tools": "건식 세정 장비", "Chemical mechanical planarization": "CMP(평탄화)",
    "Wafer and photomask handlers": "웨이퍼·마스크 핸들러", "Process control tools": "계측·검사 장비", "Wafer inspection tools": "웨이퍼 검사 장비",
    "Photomask inspection and repair tools": "마스크 검사·수리 장비", "Inspection tools (adv. pkg.)": "검사 장비(첨단 패키징)",
    "Process monitoring tools": "공정 모니터링 장비", "Film, stack, and shape metrology tools": "박막·형상 계측 장비",
    "Critical dimensions metrology tools": "CD 계측 장비", "Defect inspection tools": "결함 검사 장비", "Overlay metrology tools": "오버레이 계측 장비",
    "E-beam metrology tools": "전자빔 계측 장비", "Defect review stations": "결함 리뷰 장비", "Assembly and packaging": "조립·패키징",
    "Assembly inspection tools": "조립 검사 장비", "Dicing tools": "다이싱 장비", "Bonding tools": "본딩 장비", "Die attaching tools": "다이 어태치 장비",
    "Die attaching tools for IC": "다이 어태치(IC)", "Die attaching tools for non-IC": "다이 어태치(비IC)", "Wire bonding tools": "와이어 본딩 장비",
    "Manual wire bonders": "수동 와이어 본더", "Auto ball bonders for IC": "자동 볼 본더(IC)", "Auto ball bonders for non-IC": "자동 볼 본더(비IC)",
    "Automatic wedge bonders": "자동 웨지 본더", "Wafer level stud bonders": "웨이퍼 레벨 스터드 본더", "Other interconnect tools": "기타 접속 장비",
    "Packaging tools": "패키징 장비", "Integrated assembly tools": "통합 조립 장비", "Testing": "테스트", "Memory test tools": "메모리 테스터",
    "SoC test tools": "SoC 테스터", "Burn-in test tools": "번인 테스터", "Linear and discrete testing tools": "아날로그·개별소자 테스터",
    "Handlers and probers": "핸들러·프로버", "Electronic design automation software": "EDA 소프트웨어", "Core intellectual property": "코어 IP",
    "CMP tools": "CMP 장비", "Deposition materials": "증착 소재(전구체·타깃)", "CMP materials": "CMP 소재(슬러리·패드)",
    "Electronic gases": "특수가스", "Wet chemicals": "습식 케미칼", "Lead frames": "리드프레임", "Bond wires": "본딩 와이어",
    "Ceramic packages": "세라믹 패키지", "Substrates": "패키지 기판", "Encapsulation resins": "봉지재(EMC)", "Die attach materials": "다이 어태치 소재",
    "Finished logic chip": "완성 로직 칩", "Packaging materials": "패키징 소재", "Fabrication tools (for advanced packaging)": "첨단 패키징용 전공정 장비",
    "Dry etching tools (adv. pkg.)": "건식 식각(첨단 패키징)", "CVD tools (adv. pkg.)": "CVD(첨단 패키징)", "PVD tools (adv. pkg.)": "PVD(첨단 패키징)",
    "Spin-on deposition tools (adv. pkg.)": "스핀 코팅(첨단 패키징)", "ECP tools (adv. pkg.)": "전기도금(첨단 패키징)",
    "Resist processing tools (adv. pkg.)": "트랙(첨단 패키징)", "Fabrication materials": "전공정 소재", "Process control and handling": "계측·이송",
    "Assembly tools": "조립 장비", "Test tools": "테스트 장비", "ATP materials": "후공정 소재", "Mask aligners": "마스크 얼라이너",
    "CMP tools (adv. pkg.)": "CMP(첨단 패키징)", "Single wafer spin & spray systems (adv. pkg.)": "매엽 스핀·스프레이(첨단 패키징)",
    "Process-specific fabrication materials": "공정별 전공정 소재", "Lithography tools (adv. pkg.)": "노광(첨단 패키징)",
    "Deposition tools (adv. pkg.)": "증착(첨단 패키징)", "Etch and clean tools (adv. pkg.)": "식각·세정(첨단 패키징)",
    "Direct write systems (adv. pkg.)": "직접 묘화(첨단 패키징)",
}
STAGE_KO = {"Design": "설계", "Fabrication": "전공정(제조)", "Assembly, testing, and packaging (ATP)": "후공정(조립·테스트·패키징)"}
COUNTRY_KO = {"USA": "미국", "CHN": "중국", "KOR": "한국", "JPN": "일본", "TWN": "대만", "NLD": "네덜란드", "DEU": "독일", "GBR": "영국",
              "FRA": "프랑스", "SGP": "싱가포르", "ISR": "이스라엘", "CHE": "스위스", "AUT": "오스트리아", "BEL": "벨기에", "CAN": "캐나다",
              "IND": "인도", "MYS": "말레이시아", "ITA": "이탈리아", "IRL": "아일랜드", "SWE": "스웨덴", "FIN": "핀란드", "DNK": "덴마크",
              "RUS": "러시아", "EUR": "유럽", "ROW": "기타"}
# CSET 한국 기업 → 국내 표기
KR_PROVIDER = {
    "Samsung": "삼성전자", "SK Hynix": "SK하이닉스", "SEMES": "세메스", "AP Systems": "AP시스템", "GigaLane": "기가레인",
    "Charm Engineering": "참엔지니어링", "KCTech": "케이씨텍", "Top Engineering": "탑엔지니어링", "Koh Young Tech": "고영테크놀러지",
    "MIRTEC": "미르텍", "PROTEC": "프로텍", "SSP": "에스에스피", "KOSES": "코세스", "HANMI": "한미반도체", "UniTest": "유니테스트",
    "DI": "디아이", "Dongjin": "동진쎄미켐", "SK Siltron": "SK실트론", "Wonik": "원익IPS", "SK Materials": "SK스페셜티", "LG": "LG",
    "EO Technics": "이오테크닉스", "Eugene Technology": "유진테크", "Exicon": "엑시콘", "Hanwha Semitech": "한화세미텍", "JT Corp.": "제이티",
    "Jusung Engineering": "주성엔지니어링", "PSK": "피에스케이", "Semics": "세믹스", "TechWing": "테크윙", "YEST": "예스티", "YIKC": "와이씨",
    "BLUE Engineering": "블루엔지니어링", "Intekplus": "인텍플러스", "STATEC": "스테코", "TES": "테스", "SAEJONG IND": "세종산업",
    "Genesem": "제너셈", "Mirae": "미래산업", "Auros Technology": "오로스테크놀로지", "Nextin": "넥스틴", "Park Systems": "파크시스템스",
}

# ── 국내 초기 분류 (근거 등급 C: 산업 보고서·증권사 분석 기반, 납품 관계 아님) ─────────────
PROCESSES = [
    {"id": "wafer", "name": "웨이퍼", "items": "Polished Wafer, Epi Wafer, SOI", "layer": "소재", "kr": ["SK실트론"], "global": ["Shin-Etsu", "SUMCO", "GlobalWafers", "Siltronic"], "cset": ["N26"]},
    {"id": "oxid", "name": "산화·열처리", "items": "Furnace, RTP, Annealing", "layer": "장비", "kr": ["HPSP", "원익IPS", "AP시스템", "예스티"], "global": ["TEL", "Applied Materials", "Kokusai Electric"], "cset": ["N43", "N44"]},
    {"id": "litho", "name": "노광", "items": "EUV, ArF, KrF Scanner · 트랙", "layer": "장비", "kr": ["세메스(도포·현상)"], "global": ["ASML", "Nikon", "Canon", "TEL(도포·현상)"], "cset": ["N19", "N32"]},
    {"id": "photo-mat", "name": "포토 소재", "items": "PR, BARC, Mask Blank, Pellicle", "layer": "소재", "kr": ["동진쎄미켐", "에스앤에스텍", "에프에스티", "와이씨켐"], "global": ["TOK", "JSR", "Shin-Etsu", "HOYA", "AGC"], "cset": ["N31", "N33"]},
    {"id": "etch", "name": "식각", "items": "Dry Etcher, Wet Etcher, Etch Gas", "layer": "장비", "kr": ["브이엠", "세메스", "솔브레인", "SK스페셜티"], "global": ["Lam Research", "TEL", "Applied Materials"], "cset": ["N103", "N49"]},
    {"id": "depo", "name": "증착", "items": "CVD, PVD, ALD, Epitaxy", "layer": "장비", "kr": ["원익IPS", "유진테크", "테스", "주성엔지니어링"], "global": ["Applied Materials", "ASM", "TEL", "Lam Research"], "cset": ["N36"]},
    {"id": "depo-mat", "name": "증착 소재", "items": "Precursor, Target, Process Gas", "layer": "소재", "kr": ["디엔에프", "덕산테코피아", "한솔케미칼", "솔브레인"], "global": ["Merck", "Air Liquide", "Entegris", "Linde"], "cset": ["N88", "N91"]},
    {"id": "implant", "name": "이온주입", "items": "Ion Implanter, Dopant", "layer": "장비", "kr": [], "global": ["Applied Materials", "Axcelis", "Nissin Ion"], "cset": ["N17"], "note": "국내 공급사 추가 조사 필요"},
    {"id": "clean", "name": "세정", "items": "Single Wafer Cleaner, Wet Bench, Chemical", "layer": "장비", "kr": ["세메스", "제우스", "케이씨텍", "솔브레인"], "global": ["SCREEN", "TEL", "Lam Research", "ACM Research"], "cset": ["N49", "N102"]},
    {"id": "cmp", "name": "CMP", "items": "Polisher, Slurry, Pad", "layer": "장비·소재", "kr": ["케이씨텍", "동진쎄미켐", "솔브레인", "와이씨켐"], "global": ["Applied Materials", "Ebara", "Fujimi", "Entegris"], "cset": ["N86", "N90"]},
    {"id": "metro", "name": "계측·검사", "items": "CD-SEM, Defect Inspection, Overlay", "layer": "장비", "kr": ["오로스테크놀로지", "파크시스템스", "넥스틴"], "global": ["KLA", "Hitachi High-Tech", "ASML", "Onto Innovation"], "cset": ["N60"]},
    {"id": "pkg", "name": "패키징", "items": "Dicing, Bonding, Molding", "layer": "장비", "kr": ["한미반도체", "프로텍", "이오테크닉스"], "global": ["DISCO", "BESI", "ASMPT", "TOWA"], "cset": ["N119"]},
    {"id": "test", "name": "테스트", "items": "ATE, Handler, Probe Card, Socket", "layer": "장비·부품", "kr": ["와이씨", "유니테스트", "엑시콘", "리노공업", "ISC", "티에스이"], "global": ["Advantest", "Teradyne", "FormFactor", "Cohu"], "cset": ["N120"]},
]
PARTS = [
    ("Chamber", "Chamber Body, Lid, Liner", ["한솔아이원스"], ["UCT"]),
    ("Quartz", "Tube, Ring, Boat", ["원익큐엔씨", "금강쿼츠", "영신쿼츠"], []),
    ("Silicon", "Electrode, Focus Ring", ["하나머티리얼즈", "월덱스"], []),
    ("SiC", "SiC Ring, Susceptor", ["티씨케이", "하나머티리얼즈"], []),
    ("Ceramic", "ESC, Heater, Ceramic Parts", ["미코세라믹스"], ["NGK", "Kyocera"]),
    ("RF Power", "Generator, Matcher", [], ["Advanced Energy", "MKS"]),
    ("Gas Control", "MFC, Flow Controller", [], ["HORIBA", "MKS", "Brooks"]),
    ("Vacuum Pump", "Dry Pump, Turbo Pump", ["엘오티베큠"], ["Edwards", "Ebara"]),
    ("Vacuum Valve", "Gate Valve, Throttle Valve", [], ["VAT", "SMC"]),
    ("Wafer Handling", "Robot, Aligner, EFEM", ["로체시스템즈"], ["RORZE", "Brooks Automation"]),
    ("Thermal Control", "Chiller, 온도 제어", ["GST", "유니셈"], ["SMC"]),
    ("Abatement", "Scrubber", ["GST", "유니셈"], []),
    ("Gas Delivery", "Gas Cabinet, VMB", ["에스티아이", "한양이엔지"], []),
    ("Filtration", "Gas Filter, Chemical Filter", [], ["Entegris", "Pall"]),
    ("광학계", "Mirror, Lens, Optical Module", [], ["ZEISS"]),
    ("부품 재생", "Cleaning, Coating, Refurbishment", ["코미코", "한솔아이원스"], []),
]
HBM_STEPS = [
    ("DRAM Wafer 제조", "기존 반도체 전공정 소부장"),
    ("TSV 형성", "Deep Si Etch · CVD · PVD · Cu Plating · CMP"),
    ("Wafer Thinning & Dicing", "Grinding · Dicing · Temporary Bonding"),
    ("Die Stacking & Bonding", "TC Bonder · Hybrid Bonding · Underfill"),
    ("Molding & Test", "Molding Compound · Inspection · Test Socket"),
    ("2.5D / 3D Advanced Packaging", "Interposer · RDL · Substrate · Logic Integration"),
]
HBM = [
    ("TC Bonder", ["한미반도체", "한화세미텍"], ["ASMPT", "BESI"], ""),
    ("Hybrid Bonding", [], ["BESI", "Applied Materials", "SUSS"], "국내 개발기업 추가 조사"),
    ("Grinding·Dicing", ["이오테크닉스", "한미반도체"], ["DISCO", "Accretech"], ""),
    ("Die Attach", ["프로텍"], ["BESI", "ASMPT"], ""),
    ("Molding", [], ["TOWA", "ASMPT"], "국내 공급기업 추가 조사"),
    ("패키지 기판", ["삼성전기", "심텍", "대덕전자"], ["Ibiden", "Shinko", "Unimicron"], ""),
    ("검사·테스트", ["인텍플러스", "고영테크놀러지", "ISC", "리노공업", "티에스이"], ["Advantest", "Teradyne"], ""),
]
COUNTRIES = [
    ("미국", "EDA, 팹리스, 증착·식각, 계측·검사"), ("한국", "DRAM, NAND, HBM, 일부 공정 장비·소재·부품"),
    ("일본", "웨이퍼, 포토 소재, 화학약품, 세정·노광·다이싱 장비"), ("네덜란드", "EUV 노광, ALD, 본딩 장비"),
    ("독일", "광학계, 레이저, 웨이퍼, 화학소재"), ("대만", "파운드리, 첨단 패키징, 기판"),
    ("중국", "원재료, 범용 반도체, 후공정, 자국 장비·소재"), ("싱가포르", "웨이퍼 제조, 반도체 생산 및 장비 산업"),
    ("말레이시아", "패키징·테스트, 전자부품 제조"), ("영국", "반도체 IP, 화합물 반도체"),
]
LAYERS = [
    ("수요 산업", "AI · 데이터센터 · 자동차 · 모바일 · 산업기기"),
    ("반도체 제품", "메모리 · 시스템 반도체 · 전력·화합물"),
    ("반도체 제조기업", "삼성전자 · SK하이닉스 · TSMC · Micron · Intel"),
    ("제조 공정", "설계(EDA·IP) · 전공정(FEOL·MOL·BEOL) · 후공정(Packaging·Test)"),
    ("소재 · 부품 · 장비", "소재: Wafer·Chemical·Specialty Gas·Precursor·Photoresist·Slurry / 부품: Quartz·SiC Ring·ESC·RF Power·MFC·Vacuum Valve / 장비: Lithography·Etch·Deposition·CMP·Cleaning·Inspection"),
    ("핵심 원재료", "Silicon · Quartz · Tungsten · Copper · Tantalum · Fluorine · Rare Gas"),
    ("공통 인프라", "전력 · 초순수 · 가스 공급 · 클린룸 · 진공 · 물류 · 환경안전"),
]
SOURCES = [
    ("CSET Semiconductor Supply Chain Dataset (CC BY-NC 4.0)", "https://github.com/georgetown-cset/eto-supply-chain", "글로벌 공정·기업·점유율"),
    ("CSET Chip Explorer 데이터 설명", "https://eto.tech/dataset-docs/chipexplorer/", "데이터 구조"),
    ("OECD, Mapping the Semiconductor Value Chain (2025)", "https://www.oecd.org/en/publications/mapping-the-semiconductor-value-chain_4154cdbf-en.html", "가치사슬 분류"),
    ("EY한영, 반도체 황금기 한국 소부장의 성장 기회 (2026.11)", "https://www.ey.com/ko_kr", "국내 기업 분류"),
    ("SIA·McKinsey, Understanding Dependencies in the U.S. Semiconductor Supply Chain (2026.10)", "https://www.semiconductors.org/understanding-dependencies-in-the-u-s-semiconductor-supply-chain/", "다계층 공급망 위험"),
    ("한국은행, 우리나라 주요 제조업 생산 및 공급망 지도 (2026.7)", "https://www.bok.or.kr/portal/bbs/B0000347/view.do?menuNo=201106&nttId=11063183", "국가별 수입 의존도"),
    ("KEIT 소부장 GVC 공급망 지도 (공공데이터포털)", "https://www.data.go.kr/data/15162206/fileData.do", "국내 공급망 자료"),
    ("소부장넷", "https://www.sobujang.net/", "전문·으뜸기업"),
    ("SEDEX 참가기업 디렉토리", "https://www.sedex.org/public_html/information/information_directory.asp", "비상장 중소·중견 기업"),
    ("SEMICON Korea 전시기업", "https://expo.semi.org/korea2026/", "장비·소재·부품 기업"),
]
REFS = [("CSET Supply Chain Explorer", "https://chipexplorer.eto.tech/"), ("VLSI Korea Map", "https://map.vlsi.kr/"),
        ("Global Semiconductor Universe Map", "https://jjo-0.github.io/assets/interactive/semiconductor-universe/index.html"), ("NODIUM", "https://nodium.kr/")]


def profiles() -> dict:
    """companies.js 이름 → DART 고유번호 (공백 제거 비교)"""
    text = (DATA / "companies.js").read_text(encoding="utf-8")
    out = {}
    for name, corp in re.findall(r'\[\s*"([^"]+)",\s*"(\d{8})"', text):
        out[re.sub(r"\s", "", name)] = corp
    alias = {"SK실트론": "에스케이실트론", "SK스페셜티": "에스케이스페셜티", "ISC": "아이에스시", "GST": "글로벌스탠다드테크놀로지",
             "미코세라믹스": "미코세라믹스", "와이씨켐": "와이씨켐", "동진쎄미켐": "동진쎄미켐", "삼성전기": "삼성전기", "원익큐엔씨": "원익큐엔씨"}
    for k, v in alias.items():
        if re.sub(r"\s", "", v) in out:
            out[k] = out[re.sub(r"\s", "", v)]
    return out


ATLAS_DB = ROOT / "semi-atlas" / "public" / "data" / "db.json"


def atlas() -> dict | None:
    """SEMI ATLAS 분류(일반 구성·GENERAL): 장비 → 모듈 → 부품, 원재료 → 소재. semi-atlas 에서 npm run data 로 만든 db.json 을 읽는다"""
    if not ATLAS_DB.exists():
        return None
    db = json.loads(ATLAS_DB.read_text(encoding="utf-8"))
    name = {x["id"]: x.get("name_ko") or x.get("name") for t in ("processes", "equipment_categories", "modules", "part_categories",
            "material_categories", "raw_materials") for x in db[t]}
    parts = {p["id"]: p for p in db["part_categories"]}
    out_rel = {}
    for r in db["relations"]:
        out_rel.setdefault(r["from"], []).append(r)
    kids = {}
    for e in db["equipment_categories"]:
        if e["parent_id"]:
            kids.setdefault(e["parent_id"], []).append(e)

    def desc(eid):
        res, stack = [], [eid]
        while stack:
            x = stack.pop(); res.append(x); stack += [k["id"] for k in kids.get(x, [])]
        return res

    eq = []
    for e in db["equipment_categories"]:
        if e["parent_id"]:
            continue
        ids = desc(e["id"])
        mods, pts, procs = [], set(), []
        for i in ids:
            for r in out_rel.get(i, []):
                if r["type"] == "EQUIPMENT_CONTAINS_MODULE" and name[r["to"]] not in mods:
                    mods.append(name[r["to"]])
                elif r["type"] == "EQUIPMENT_USES_PART_CATEGORY":
                    pts.add(r["to"])
        for i in ids:
            for p in next(x for x in db["equipment_categories"] if x["id"] == i)["process_ids"]:
                if name[p] not in procs:
                    procs.append(name[p])
        groups = {}
        for p in sorted(pts):
            g = parts[p]["parent_id"] or p
            groups.setdefault(g, []).append({"n": name[p], "a": parts[p]["aliases"]})
        eq.append({"id": e["id"], "ko": e["name_ko"], "en": e["name_en"], "group": e["group"], "fn": e["function"],
                   "procs": procs[:8], "kids": [k["name_ko"] for k in kids.get(e["id"], [])], "mods": mods,
                   "parts": [{"g": name[g], "items": v} for g, v in groups.items()]})
    raw = []
    for r in db["raw_materials"]:
        rels = [x for x in out_rel.get(r["id"], []) if x["type"] == "RAW_MATERIAL_FOR_MATERIAL"]
        if rels:
            raw.append({"ko": r["name_ko"], "en": r["name_en"], "cat": r["category"], "stage": rels[0].get("stage") or "",
                        "mats": [name[x["to"]] for x in rels], "note": rels[0].get("note") or ""})
    c = db["meta"]["counts"]
    return {"eq": eq, "raw": raw, "counts": {k: c[k] for k in ("processes", "equipment_categories", "modules", "part_categories", "material_categories", "raw_materials")}}


def read_cset(folder: Path) -> dict:
    rd = lambda n: list(csv.DictReader(open(folder / f"{n}.csv", encoding="utf-8")))
    inputs = [{"id": r["input_id"], "en": r["input_name"], "ko": KO.get(r["input_name"], r["input_name"]), "type": r["type"],
               "stage": r["stage_id"], "desc": r["description"], "year": r["year"],
               "market": r.get("market_share_chart_global_market_size_info", "")} for r in rd("inputs")]
    providers = [{"id": r["provider_id"], "en": r["provider_name"], "ko": KR_PROVIDER.get(r["provider_name"]) or COUNTRY_KO.get(r["provider_name"], ""),
                  "type": r["provider_type"], "country": r["country"]} for r in rd("providers")]
    provision = [[r["provider_id"], r["provided_id"], float(r["share_provided"]) if r["share_provided"] else None, r["year"]] for r in rd("provision")]
    sequence = [[r["input_id"], r["goes_into_id"] or "", r["is_type_of_id"] or ""] for r in rd("sequence")]
    stages = [{"id": r["stage_id"], "en": r["stage_name"], "ko": STAGE_KO.get(r["stage_name"], r["stage_name"]), "desc": r["description"],
               "market": r["market_share_chart_global_market_size_info"]} for r in rd("stages")]
    return {"inputs": inputs, "providers": providers, "provision": provision, "sequence": sequence, "stages": stages}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cset", type=Path, help="eto-supply-chain/data 폴더")
    args = ap.parse_args()
    if args.cset:
        cset = read_cset(args.cset)
    else:
        old = OUT.read_text(encoding="utf-8")
        cset = json.loads(old[old.index("{"): old.rindex("}") + 1])["cset"]
    prof = profiles()
    link = lambda names: [{"n": n, "corp": prof.get(re.sub(r"\(.*\)|\s", "", n), "")} for n in names]
    data = {
        "built": date.today().isoformat(),
        "layers": [{"name": a, "desc": b} for a, b in LAYERS],
        "processes": [{**p, "kr": link(p["kr"])} for p in PROCESSES],
        "parts": [{"cat": c, "items": i, "kr": link(kr), "global": gl} for c, i, kr, gl in PARTS],
        "hbmSteps": [{"name": a, "desc": b} for a, b in HBM_STEPS],
        "hbm": [{"field": f, "kr": link(kr), "global": gl, "note": n} for f, kr, gl, n in HBM],
        "countries": [{"name": a, "desc": b} for a, b in COUNTRIES],
        "sources": [{"name": a, "url": b, "use": c} for a, b, c in SOURCES],
        "refs": [{"name": a, "url": b} for a, b in REFS],
        "atlas": atlas(),
        "cset": {**cset, "providers": [{**p, "corp": prof.get(re.sub(r"\s", "", p["ko"] or ""), "")} for p in cset["providers"]]},
    }
    OUT.write_text("// scripts/build_supply_chain.py 가 만듭니다. 글로벌 부분: CSET Semiconductor Supply Chain Dataset (CC BY-NC 4.0)\n"
                   "window.SUPPLY_CHAIN = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    linked = sum(1 for p in data["cset"]["providers"] if p["corp"])
    print(f"저장 {OUT} · CSET 품목 {len(cset['inputs'])} · 공급자 {len(cset['providers'])} (프로필 연결 {linked}) · 공급 관계 {len(cset['provision'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
