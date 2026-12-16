# SEMI ATLAS — Semiconductor Supply Chain Intelligence Platform

반도체 **설비·부품**(TRACK 01)과 **원자재·소재**(TRACK 02) 공급망을 하나의 지식 그래프로 연결한 탐색 도구입니다.
공정 → 설비 → 모듈 → 부품 → 기업, 공정 → 소재 → 원재료 → 원산지를 클릭으로 따라갈 수 있고, 모든 관계에 **상태(status)와 출처**가 붙어 있습니다.

> 기본 빌드는 내부 검토용입니다. GitHub Pages에는 공개용 빌드를 배포합니다. [공개 SEMI ATLAS](https://captaincatb-web.github.io/Sangsaengnews/semi-atlas/)

## 실행
```bash
cd semi-atlas
npm install
npm run data       # data/sources + data/raw → public/data/db.json
npm run validate   # 무결성 검사(오류 시 중단)
npm run dev        # http://localhost:5173
npm run build && npm run preview
npm run build:public  # 공개용(비상업 CSET·내부 분류 제외) → dist-public
npm test           # 데이터·서비스 단위 테스트
npx playwright install chromium
npm run test:ui    # 화면 점검(Playwright, build 후)
```

## 구현 완료 (Phase 1)
| 메뉴 | 기능 |
|---|---|
| 01 Overview | 분류·기업·관계·시설 수, 관계 유형×상태 차트, 국가 분포, 데이터 한계 |
| 02 Equipment & Parts | 설비/부품(역방향) 기준 트리, 공정·모듈·부품 그룹·기업 그래프, **Equipment–Part Matrix**, 표(CSV/Excel) |
| 03 Materials & Raw Materials | 소재·원자재 트리, 원재료→소재→공정 그래프, 관계 표 |
| 04 Company Explorer | 기업 마스터 표, 국가·분야·상태 **교차 필터**, 기업 상세(품목·점유율·시설·공급망 위치) |
| 05 Supply Network | 임의 항목 중심 1~2단계 네트워크, 상태 필터, 노드 탐색 |
| 06 Global Map | 시설 위치 지도(유형·기업 연결 필터), 품목별 국가 점유율 단계구분도 |
| 07 Technology Atlas | HBM·EUV·GAA 등 12개 기술 → 공정·설비·부품·소재·기업 |
| 08 Risk Intelligence | CSET 기반 국가·기업 집중도, HHI(조건부), 데이터 부족 표 |
| 09 Data Sources | 확보 vs 검증 수, 출처·라이선스, 수집 성공·실패 기록 |
| 공통 | 통합 검색(한글·영문·약어 별칭: ESC=Electrostatic Chuck=정전척), 상태 배지, 출처 링크, 반응형 |

## 실제 데이터 현황 (2026-12-01 빌드, 0.2.1)
| 항목 | 0.1.1 | 0.2.0 | 근거 수준 |
|---|---|---|---|
| 설비 모델 | 0 | **99** (ASML 19 · Lam Research 31 · TEL 14 · KLA 35) | 제조사 공식 제품 페이지 |
| 모델별 적용 부품 | 0 | **18** | 제조사 공식 페이지 명시분만(VERIFIED) |
| 검증(VERIFIED) 관계 | 0 | **83** | 공식 홈페이지·제품 페이지 58 + DART 사업보고서 25(발췌문 수작업 검토), 근거 URL·검증일 |
| ㄴ 부품 생산 | 0 | 29 (15개사) | 원익QnC·미코세라믹스·TCK·하나머티리얼즈·뉴파워프라즈마 등 |
| ㄴ 부품 재생·수리 | 0 | 7 | 코미코·원익QnC·엘오티베큠 |
| ㄴ 원재료 공급 | 0 | 3 | 미코(세라믹 분말) |
| ㄴ 소재 생산 | 0 | 1 | Soitec(SOI 웨이퍼) |
| 기업 간 거래 | 0 | 3 (REPORTED) | 공급사 공식 홈페이지 자기 기재(원익QnC → Lam Research·삼성전자·SK하이닉스) |
| 기업 | 691 | 698 | 중복 2건 정리(원익QnC=원익큐엔씨, Merck Group≠EMD Electronics) |
| 기업–품목 관계(CSET·후보) | 605 | 580 | REPORTED 510 · CANDIDATE 70 (후보 25건은 DART로 검증 전환) |
| 일반 관계(GENERAL) | 4,024 | 4,024 | 일반 공정 지식 |
| 시설 기업 연결 | 416 | 499 | 완전 일치 398 · 법인 표기 차이 80 · **지역 법인 추정 21(CANDIDATE)** |
| 점유율 통계 | 1,224 | 1,224 | CSET 2026년 9월 릴리스(비상업) |

- 공개용 빌드(`npm run build:public`): 기업 791(소부장 분석 기업 프로필 전체 포함) · 관계 4,522 · 시설 연결 412 — CSET·내부 분류·조사 후보 제외.

## 데이터 출처
CSET Semiconductor Supply Chain Dataset(CC BY-NC 4.0) · OpenDART · 소부장 정보 사업장 위치 자료(AIRD 공장등록·EPA FRS·European Semiconductor Atlas·Wikipedia·기업 공식 사업장) · 소부장 정보 기업 분류 · 명세 조사 후보 목록. 상세: [docs/SOURCES.md](docs/SOURCES.md)

## 테스트 결과
- `npm run validate`: 전체·공개용 빌드 모두 오류 0
- `npm test`: 35/35 통과 (별칭 검색, 분류, 데이터 원칙, HHI 조건, 모델·근거 URL, 시설 매칭 규칙, 공개 빌드 제외)
- `npm run test:ui`: 36/36 통과 (설비 모델·근거 링크·검증 부품 화면 포함, axe AA 위반 0, 네트워크 렌더 약 0.7초)
- 완료 기준 22개: [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)

## 미구현
- ASML·Lam Research·TEL·KLA 외 장비사(AMAT·국내 장비사) 설비 모델
- 고객사 쪽에서 확인된 기업 간 공급 관계(현재는 공급사 자기 기재 3건뿐)
- 후보 70건: 사업보고서가 없는 비상장·외국계 한국법인 39건 등은 공식 홈페이지 확인 필요(`data/review/dart-product-check.csv`)
- 무역통계(관세청·UN Comtrade), 원재료 생산국(USGS), 대체 공급사 분석, 종합 위험 점수
- 기업 본사 주소·홈페이지·재무 등 상세 속성

## 수집 제한
- 공정거래위원회·korea.kr: 해외 IP 접속 차단, data.go.kr: 네트워크 허용 목록 밖 → 수집 못함(기록: `data/sources/collection_log.csv`)
- 유료 데이터(TechInsights 원본 등)는 수집하지 않음. CSET 공개 분석값만 사용
- 시설–기업 연결은 이름 일치만. 법인 형태 표기 차이는 연결, 지역 법인 명의는 CANDIDATE, Holdings·Group·Technology 등을 지워야 맞는 이름과 동명 기업은 연결하지 않음
- 검토 목록: `data/review/facility-match-review-v011.csv`(0.1.1 신규 73건 재검토), `data/review/facility-match-review.csv`(현재 추정 연결)

## 향후 계획
1. 부품 기업 검증: 국내 후보 기업 제품 카탈로그·사업보고서로 CANDIDATE → VERIFIED
2. 설비 모델: 장비사 공식 제품 페이지 확인분만 등록
3. 시설–기업 별칭 매칭 확대, 기업 상세(DART 기업개황) 연결
4. Phase 3: 관세청·Comtrade·USGS API(키는 환경변수) → 수입 의존도·원산지 집중도
5. Phase 4: AI 보조 수집·분류(검증 사실과 추론 분리)

## 구조
```
semi-atlas/
  CLAUDE.md  README.md  docs/
  data/raw/          수집 원본(CSET, 소부장 정보 사이트 데이터)
  data/sources/      사람이 관리하는 분류(taxonomy)·관계 규칙(relations)·기업 후보·출처·수집 기록
  data/processed/    빌드 집계(counts.json)
  data/sample/       예시 데이터 전용(실제 DB와 분리)
  scripts/import/    build_db.py, build_geo.mjs
  scripts/validate/  validate_db.py
  src/               React + TS (services/db.ts = 데이터 접근 계층)
  tests/             vitest, ui/smoke.mjs
```
