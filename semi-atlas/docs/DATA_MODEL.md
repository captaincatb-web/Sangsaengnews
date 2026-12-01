# 데이터 모델 (DATA_MODEL)

정적 정규화 JSON(`public/data/db.json`). 테이블은 배열, 행은 고유 ID를 가진다. `scripts/import/build_db.py`가 만든다.

## 공통
| 테이블 | 키 | 주요 칸 |
|---|---|---|
| companies | CO-* | name_ko, name_en, aliases[], country, hq, listed, ticker, dart_corp, website, tracks[], sources[] |
| facilities | FA-* | company_id?, owner_name, name, type(fab/equipment/packaging/materials/research/hq/other), country, address, lat, lng, status, source_id |
| processes | P-* | parent_id, level, name_ko, name_en, aliases[] |
| technologies | TC-* | name, description |
| countries | ISO2 | name_ko, name_en |
| sources | SRC-* | org, title, url, published, collected, base_year, license, records, status, note |
| market_statistics | MS-* | item_type, item_id, provider(company/country), share, year, unit, scope, source_id |

## TRACK 01
equipment_categories(EQ-*: group, parent_id, name_ko/en, cset_id, function) · equipment_models(EM-*: 공식 자료로 확인된 것만) · equipment_modules(MD-*) · part_categories(PT-*: group, parent_id)

## TRACK 02
material_categories(MT-*: group, parent_id, spec) · raw_materials(RM-*)

## 관계 (relations) — 한 테이블, type으로 구분
| type | from → to | 의미 |
|---|---|---|
| PROCESS_USES_EQUIPMENT | P → EQ | 공정 적용 |
| EQUIPMENT_CONTAINS_MODULE | EQ → MD | 설비 유형 구성 |
| MODULE_CONTAINS_PART | MD → PT | 모듈 구성 |
| EQUIPMENT_USES_PART_CATEGORY | EQ → PT | 설비 유형에 일반적으로 쓰는 부품 |
| EQUIPMENT_MODEL_USES_PART | EM → PT | 특정 모델 적용 확인(공식 자료 필요) |
| COMPANY_MANUFACTURES_EQUIPMENT | CO → EQ | 기업 생산 |
| COMPANY_MANUFACTURES_PART | CO → PT | 기업 생산 |
| COMPANY_REPAIRS_PART / COMPANY_REFURBISHES_PART | CO → PT | 서비스 |
| PROCESS_USES_MATERIAL | P → MT | 공정 투입 |
| COMPANY_MANUFACTURES_MATERIAL | CO → MT | 소재 생산 |
| RAW_MATERIAL_FOR_MATERIAL | RM → MT | 정제·합성·가공(stage 칸) |
| COMPANY_SUPPLIES_RAW_MATERIAL | CO → RM | 원재료 공급 |
| COUNTRY_PRODUCES_RAW_MATERIAL | 국가 → RM | 원산지 |
| TECHNOLOGY_USES | TC → P/EQ/PT/MT/RM | 기술 연관 |
| COMPANY_SUPPLIES_TO_COMPANY | CO → CO | **실제 거래 확인 시에만** |
| COMPANY_OPERATES_FACILITY | CO → FA | 시설 |

모든 관계 행: `id, type, from, to, status, source_id, checked, note, share?, year?`.
status ∈ VERIFIED · REPORTED · GENERAL · CANDIDATE · UNKNOWN (SAMPLE은 별도 파일).

## 데이터 접근 계층
`src/services/db.ts`가 JSON을 읽어 인덱스(이웃·역방향·검색 Alias)를 만든다. 화면은 이 계층만 쓴다 → 저장소를 SQLite/PostgreSQL/그래프 DB로 바꿔도 화면은 그대로.
