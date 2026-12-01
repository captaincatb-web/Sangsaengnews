# 데이터 출처 (SOURCES)

원본 목록: `data/sources/sources.csv` · 수집 기록: `data/sources/collection_log.csv`

| ID | 출처 | 이용 조건 | 상태 | 쓰는 곳 |
|---|---|---|---|---|
| SRC-CSET | Georgetown CSET ETO *Semiconductor Supply Chain Dataset* (GitHub, commit 98dcb78, 2026-10-30) | CC BY-NC 4.0 (비상업) | 확보 | 기관 380·국가 23·품목 126·점유율 1,300행(TechInsights 기반 CSET 분석) |
| SRC-DART | 금융감독원 OpenDART | 공공데이터 이용약관 | 확보(소부장 정보 사이트 경유) | 국내 기업 식별(고유번호·종목코드) |
| SRC-SITES | 소부장 정보 사업장 위치 자료 | 원 출처별(공공누리·CC BY·CC BY-SA·ODbL) | 확보 | 시설 6,529곳(좌표 4,724) |
| SRC-SEGMENTS | 소부장 정보 기업 분류 | 내부 분류 | 확보 | 국내 기업 품목 후보(CANDIDATE) |
| SRC-SPEC | SEMI ATLAS 명세 조사 후보 목록 | — | 확보 | 기업 후보(CANDIDATE) |
| SRC-TAXONOMY | SEMI ATLAS 분류 체계 | — | 작성 | 공정·설비·모듈·부품·소재·원자재 일반 관계(GENERAL) |
| SRC-KCS | 관세청 수출입 무역통계 | API 키 | 예정 | Phase 3 |
| SRC-COMTRADE | UN Comtrade | API 키 | 예정 | Phase 3 |
| SRC-USGS | USGS Mineral Commodity Summaries | 공개 | 예정 | Phase 3 원자재 생산국 |
| SRC-FTC | 공정거래위원회 | 공개 | 차단 | 해외 IP 접속 차단(TLS reset) |

## 주의
- CSET 자료는 **비상업적 이용**만 허용됩니다. 외부 상업 서비스로 배포하려면 라이선스 재확인이 필요합니다.
- 점유율은 CSET이 TechInsights 자료를 분석한 값이며, 원 TechInsights 유료 데이터를 직접 수집하지 않았습니다.
- 위치 자료의 Wikipedia 발췌분은 CC BY-SA 4.0이 적용됩니다.
- 접근 제한·인증 우회, 유료 데이터 무단 수집은 하지 않습니다.
