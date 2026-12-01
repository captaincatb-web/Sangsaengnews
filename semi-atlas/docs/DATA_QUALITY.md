# 데이터 품질 (DATA_QUALITY)

## 상태(status)
| 상태 | 뜻 | 이번 버전에서 쓰는 곳 |
|---|---|---|
| VERIFIED | 공식 자료로 확인 | 국내 기업 식별(DART 고유번호), 기업·장비사 공식 홈페이지·제품 페이지로 확인한 제품·모델(근거 URL·검증일 필수) |
| REPORTED | 공개 데이터셋·보고서 근거 | CSET 기업–품목·점유율, 시설 위치 |
| GENERAL | 일반 공정·설비 지식 | 공정–설비, 설비–모듈–부품, 공정–소재, 원재료–소재, 기술 연관 |
| CANDIDATE | 검증 필요 후보 | 명세 조사 후보 기업, 사이트 분류 기반 국내 기업–품목 |
| UNKNOWN | 정보 없음 | (null 로 표시) |
| SAMPLE | 예시 | 실제 DB에 넣지 않음(검증 스크립트가 차단) |

## 자동 검사 (`npm run validate`)
- ID 중복·접두 규칙, 상위 분류 존재, 공정 단계(1~5) 일관성
- 관계 끝점 존재·형식(관계 종류별 From/To 접두)
- 모든 관계에 status·source_id·확인일
- 기업 생산 관계는 GENERAL 금지, 기업 간 거래는 VERIFIED/REPORTED만
- 점유율 0~100, 좌표 범위, 설비 모델은 공식 URL 필수, SAMPLE 혼입 금지

## 판단 규칙
- 기업 점유율 합계(이름 확인된 기업) 95% 미만이면 HHI 계산 안 함. CSET의 "Various companies"는 기업이 아닌 '기타' 묶음으로 분리.
- 등록 기업 1곳 ≠ 단일 공급. '데이터 부족' 표는 위험 점수와 분리.
- 제품 생산 사실로 고객 납품 관계를 만들지 않음.
- CSET 세부 품목이 SEMI ATLAS 분류보다 세분/포괄적일 때는 `cset_map.csv`에서 **상위 분류**로 연결(예: Other interconnect tools → 조립 장비). 하위 설비로 확정하지 않음.

## 알려진 한계
- 시설–기업 연결(0.2.0): 완전 일치 398 · 법인 형태 표기 차이 80 · 지역 법인 추정 21(CANDIDATE). 
  - 0.1.1의 신규 73건 = 정규화 56 · 지역 법인 8 · AMD 별칭 추가 9 (0.1.1 문서의 '접미어 64 · 지역 법인 9'는 잘못 적은 수치)
  - 0.2.0 재검토: 유지 62 · 추정(CANDIDATE)으로 낮춤 7 · 연결 해제 4(Amkor Technology, Kyocera International, Tokyo Electron U.S. Holdings, ULVAC Technologies — 위험 단어를 지워야만 일치)
  - 같은 이름이 여러 기업에 맞으면 연결하지 않음(ambiguous). 운영 법인은 시설의 `operator_name`, 연결 기업은 `company_id`, 방식은 `link_type`으로 따로 둠
  - 운영 법인 ↔ 모회사 확인 목록: `data/sources/companies/facility_operators.csv`(공식 근거가 있을 때만 추가)
- 국문 법인명을 확인하지 못한 CSET 국내 기업 4곳(SSP·BLUE Engineering·STATEC·SAEJONG IND)은 영문명만 표시.
- CSET 'Samsung'·'LG'는 계열사 구분 없이 하나의 기업으로 연결.

## 출처·라이선스 메타데이터(0.2.0)
- 출처(`sources.csv`): URL · 기준연도 · 수집일 · 라이선스 · `license_class`(noncommercial·open·mixed_open·internal·own·official_fact) · `public_ok`
- 관계: `source_id` · `checked` · `status` · `license_class` · `public_ok`, 공식 근거는 `evidence_url` · `evidence_text`(짧은 인용) · `evidence_kind` · `verified_at`
- 공개용 빌드는 `public_ok=Y` 출처만 남긴다(CSET·내부 분류·조사 후보 제외). 검증 스크립트가 공개 빌드에 제외 출처가 남으면 실패시킨다.
