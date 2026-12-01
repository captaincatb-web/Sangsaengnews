# 데이터 품질 (DATA_QUALITY)

## 상태(status)
| 상태 | 뜻 | 이번 버전에서 쓰는 곳 |
|---|---|---|
| VERIFIED | 공식 자료로 확인 | 국내 기업 **식별**(DART 고유번호). 제품·거래 검증 아님 |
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
- 시설–기업 연결은 이름 완전 일치 기준(343곳). 별칭 보강 필요.
- 국문 법인명을 확인하지 못한 CSET 국내 기업 4곳(SSP·BLUE Engineering·STATEC·SAEJONG IND)은 영문명만 표시.
- CSET 'Samsung'·'LG'는 계열사 구분 없이 하나의 기업으로 연결.
