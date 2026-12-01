# SEMI ATLAS — Semiconductor Supply Chain Intelligence Platform

반도체 **설비·부품**(TRACK 01)과 **원자재·소재**(TRACK 02) 공급망을 하나의 지식 그래프로 연결한 탐색 도구입니다.
공정 → 설비 → 모듈 → 부품 → 기업, 공정 → 소재 → 원재료 → 원산지를 클릭으로 따라갈 수 있고, 모든 관계에 **상태(status)와 출처**가 붙어 있습니다.

> 내부 검토용. 외부 배포는 승인 후 진행합니다(CSET 자료는 비상업 라이선스).

## 실행
```bash
cd semi-atlas
npm install
npm run data       # data/sources + data/raw → public/data/db.json
npm run validate   # 무결성 검사(오류 시 중단)
npm run dev        # http://localhost:5173
npm run build && npm run preview
npm test           # 데이터·서비스 단위 테스트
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

## 실제 데이터 현황 (2026-12-01 빌드)
| 항목 | 확보 | 근거 수준 |
|---|---|---|
| 공정 분류 | 86 (5단계) | 분류 체계 |
| 설비 분류 / 모델 | 82 / **0** | 모델은 공식 자료 확인 전 미등록 |
| 구성 모듈 / 부품 분류 | 13 / 120 (하위 105) | 분류 체계 |
| 소재 분류 / 원자재 | 81 / 45 | 분류 체계 |
| 기업 | 691 | 식별 VERIFIED 327(DART) · REPORTED 341(CSET) · CANDIDATE 23 |
| 기업–품목 관계 | 605 | REPORTED 510(CSET, 점유율 포함) · CANDIDATE 95 |
| 일반 관계(GENERAL) | 4,024 | 공정–설비·설비–모듈–부품·공정–소재·원재료–소재·기술 |
| 시설 | 4,724 (원자료 6,529 중 좌표 보유) | REPORTED · 기업 연결 416 |
| 점유율 통계 | 1,224 | CSET(TechInsights 기반) |
| 기업 간 거래 | **0** | 공식 근거 확보 시에만 등록 |

검증(VERIFIED) 관계는 아직 0건입니다. VERIFIED 327은 기업 **식별**(법인 확인)이며 제품·거래 검증이 아닙니다.

## 데이터 출처
CSET Semiconductor Supply Chain Dataset(CC BY-NC 4.0) · OpenDART · 소부장 정보 사업장 위치 자료(AIRD 공장등록·EPA FRS·European Semiconductor Atlas·Wikipedia·기업 공식 사업장) · 소부장 정보 기업 분류 · 명세 조사 후보 목록. 상세: [docs/SOURCES.md](docs/SOURCES.md)

## 테스트 결과
- `npm run validate`: 오류 0 · 경고 0
- `npm test`: 26/26 통과 (별칭 검색, 분류, 데이터 원칙, HHI 조건, 역방향, CSV)
- `npm run test:ui`: 32/32 통과 (9개 메뉴·검색·모바일 5화면·교차 필터·드릴다운·노드 탭·빈 상태·출처 링크·CSV/Excel, axe AA 위반 0, 네트워크 렌더 약 0.9초)
- 22개 완료 기준별 결과: [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) — 21 통과 · 1 부분(부품 제조기업 데이터가 후보뿐)

## 미구현
- 설비 모델 단위 정보·모델별 적용 부품(EQUIPMENT_MODEL_USES_PART)
- 기업 간 공급 관계, 부품 수리·재생 기업 관계
- 무역통계(관세청·UN Comtrade), 원재료 생산국(USGS), 대체 공급사 분석, 종합 위험 점수
- 기업 본사 주소·홈페이지·재무 등 상세 속성

## 수집 제한
- 공정거래위원회·korea.kr: 해외 IP 접속 차단, data.go.kr: 네트워크 허용 목록 밖 → 수집 못함(기록: `data/sources/collection_log.csv`)
- 유료 데이터(TechInsights 원본 등)는 수집하지 않음. CSET 공개 분석값만 사용
- 시설–기업 연결은 이름 일치만(법인 접미어·지역 법인명 차이 허용, 오연결 방지)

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
