# PRD — SEMI ATLAS (Semiconductor Supply Chain Intelligence Platform)

## 목표
국내외 반도체 소재·부품·장비 기업과 공급망을 하나의 지식 그래프로 묶어, 공정별 설비·구성 부품·공급기업·소재·원자재 관계를 탐색·분석한다. 정적 기업 목록이 아니라 클릭으로 이어지는 공급망 탐색 도구다.

## 사용자와 핵심 질문
- 협력사 관리 담당: "이 부품을 만드는 기업은? 이 기업이 멈추면 어느 설비·공정이 영향을 받나?"
- 구매·기획: "이 소재의 원재료는 어느 나라에 몰려 있나?"
- 분석: "이 기술(HBM, EUV)에 필요한 설비·부품·소재는?"

## 범위 (Track)
- TRACK 01 설비·부품: 공정 → 설비 분류 → 설비 기업 → (확인된) 설비 모델 → 구성 모듈 → 부품 분류 → 부품 기업. 역방향 탐색 지원.
- TRACK 02 원자재·소재: 공정 → 투입 소재 → 세부 소재 → 소재 기업 → 원재료 → 원재료 공급기업 → 원산지.
- 공통: 공정 분류(5단계), 기업 마스터, 시설, 국가, 기술, 출처·근거.

## 메뉴
01 Overview · 02 Equipment & Parts · 03 Materials & Raw Materials · 04 Company Explorer(+기업 상세) · 05 Supply Network · 06 Global Map · 07 Technology Atlas · 08 Risk Intelligence · 09 Data Sources

## 단계
- Phase 1(이번): 분류 체계, 데이터 모델, 공개 데이터 Import(CSET·DART·시설·분류), Overview, Equipment & Parts(트리·그래프·상세·Matrix·표·다운로드), Materials, Company Explorer, Data Sources. 그리고 Supply Network·Global Map·Technology Atlas·Risk의 첫 버전.
- Phase 2: 그래프 고도화, 모델 단위 설비 데이터, 시설-기업 연결 확대, 기술 지도 확장.
- Phase 3: 무역통계(관세청·UN Comtrade) 연결, 국가 집중도, 대체 공급 후보 분석.
- Phase 4: AI 수집·분류·변경 감지(검증 사실과 추론 분리).

## 비기능
- 서버 없이 정적 빌드로 실행(로컬·정적 호스팅). 데이터는 빌드 시 JSON으로 변환. 데이터 접근 계층(`src/services/db.ts`)을 분리해 PostgreSQL·그래프 DB로 바꿀 수 있게 한다.
- 한글·영문·약어 검색(Alias). 반응형. 접근성(키보드·대비).
