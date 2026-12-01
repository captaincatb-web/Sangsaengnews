# SEMI ATLAS — Claude Code 작업 규칙

반도체 소부장 공급망 지식 그래프(Supply Chain Knowledge Graph) 웹앱. 이 파일의 규칙은 모든 세션에서 지킨다.

## 핵심 원칙
1. **두 Track 분리**: TRACK 01 설비·부품(공정→설비→모듈→부품→부품 기업), TRACK 02 원자재·소재(공정→소재→원재료→원재료 기업/국가). 공정 분류와 기업 마스터만 공유한다. 원자재를 설비 부품 하위로 넣지 않는다.
2. **관계 종류를 섞지 않는다**: 설비 구성(EQUIPMENT_CONTAINS_MODULE·MODULE_CONTAINS_PART), 공정 적용(PROCESS_USES_*), 기업 생산(COMPANY_MANUFACTURES_*), 기업 간 거래(COMPANY_SUPPLIES_TO_COMPANY)는 별도 관계다.
3. **지어내지 않는다**: 모델명·매출·점유율·좌표·거래 관계는 출처가 있을 때만. 없으면 null/미확인. 목표 숫자를 채우려고 데이터를 늘리지 않는다.
4. **모든 관계에 status + source_id + 확인일**. status: VERIFIED / REPORTED / GENERAL / CANDIDATE / UNKNOWN / SAMPLE.
   - 홈페이지에서 제품 생산을 확인해도 특정 고객 납품 관계를 만들지 않는다.
   - 일반적 설비 구성 부품(GENERAL)을 특정 모델 장착 부품으로 확정하지 않는다.
   - SAMPLE은 `data/sample/`에만 두고 실제 DB와 합치지 않는다.
5. **위험 분석**: 시장 전체 점유율 자료가 없으면 HHI·점유율을 계산하지 않는다. 등록 기업 1곳 ≠ 단일 공급. 유사 제품 기업 ≠ 검증된 대체 공급사. 데이터 부족은 위험 점수와 따로 표시.
6. **수집**: 공식 API 우선, 이용조건 준수, 인증·차단 우회 금지, 유료 데이터 무단 수집 금지. 실패는 `data/sources/collection_log.csv`에 사유와 함께 기록. 원본은 `data/raw/`에 보존.
7. **하드코딩 금지**: 화면 코드에 데이터를 넣지 않는다. 데이터는 `data/sources/*.csv`(사람이 관리하는 분류·관계) + `data/raw/`(원천) → `scripts/import/build_db.py` → `public/data/db.json`.
8. ID로 연결한다(이름 문자열 연결 금지). ID 접두: P(공정) EQ(설비) MD(모듈) PT(부품) MT(소재) RM(원자재) TC(기술) CO(기업) FA(시설) SRC(출처) R(관계).

## 개발
- 스택: React 18 + TypeScript + Vite 5 + Tailwind 3, 차트 ECharts, 그래프 Cytoscape.js(하나만), 지도 ECharts geo(world-atlas GeoJSON).
- 데이터: `npm run data` → `npm run validate` → `npm run build`. 검증 실패 시 빌드하지 않는다.
- 테스트: `npm test`(데이터 무결성·서비스 단위), `npm run test:ui`(Playwright 화면 점검). 기능을 바꾸면 테스트도 고친다.
- 미구현 기능은 화면에 "구현 예정"으로 표시한다. 완료처럼 보이게 하지 않는다.
- 보고: 실제 확보 수와 검증 수를 나눠 말한다(README '데이터 현황' 갱신).
- API 키는 환경변수로만. 외부 배포·유료 결제·사내 시스템 접근은 사용자 승인 후.
