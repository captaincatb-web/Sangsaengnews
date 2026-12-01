# 데이터 출처 (SOURCES)

원본 목록: `data/sources/sources.csv` · 수집 기록: `data/sources/collection_log.csv`

| ID | 출처 | 이용 조건 | 상태 | 쓰는 곳 |
|---|---|---|---|---|
| SRC-CSET | Georgetown CSET ETO *Semiconductor Supply Chain Dataset* — September 2026 release (GitHub commit 98dcb78) | CC BY-NC 4.0 (비상업) | 확보 | 기관 380·국가 23·품목 126·점유율 1,300행(TechInsights 기반 CSET 분석) |
| SRC-DART | 금융감독원 OpenDART | 공공데이터 이용약관 | 확보(소부장 정보 사이트 경유) | 국내 기업 식별(고유번호·종목코드) |
| SRC-SITES | 소부장 정보 사업장 위치 자료 | 원 출처별(공공누리·CC BY·CC BY-SA·ODbL) | 확보 | 시설 6,529곳(좌표 4,724) |
| SRC-SEGMENTS | 소부장 정보 기업 분류 | 내부 분류 | 확보 | 국내 기업 품목 후보(CANDIDATE) |
| SRC-SPEC | SEMI ATLAS 명세 조사 후보 목록 | — | 확보 | 기업 후보(CANDIDATE) |
| SRC-TAXONOMY | SEMI ATLAS 분류 체계 | — | 작성 | 공정·설비·모듈·부품·소재·원자재 일반 관계(GENERAL) |
| SRC-KCS | 관세청 수출입 무역통계 | API 키 | 예정 | Phase 3 |
| SRC-COMTRADE | UN Comtrade | API 키 | 예정 | Phase 3 |
| SRC-USGS | USGS Mineral Commodity Summaries | 공개 | 예정 | Phase 3 원자재 생산국 |
| SRC-OFFICIAL-WEB | 기업·장비사 공식 홈페이지·제품 페이지·IR | 사실 정보 + 짧은 인용, 관계마다 URL | 확보 | 부품·소재 생산, 설비 모델, 모델별 부품(VERIFIED) |
| SRC-FTC | 공정거래위원회 | 공개 | 차단 | 해외 IP 접속 차단(TLS reset) |

## 주의
- CSET 자료는 **비상업적 이용**만 허용됩니다. 외부 상업 서비스로 배포하려면 라이선스 재확인이 필요합니다.
- 점유율은 CSET이 TechInsights 자료를 분석한 값이며, 원 TechInsights 유료 데이터를 직접 수집하지 않았습니다.
- 위치 자료의 Wikipedia 발췌분은 CC BY-SA 4.0이 적용됩니다.
- 접근 제한·인증 우회, 유료 데이터 무단 수집은 하지 않습니다.

## CSET/ETO 이용 조건 점검 (2026-12-01)
- ETO 이용약관(https://eto.tech/tou/): 기본 CC BY-NC 4.0. **제3자 소유 자료가 포함될 수 있고 그 허락은 이용자 책임**. 웹 스크래퍼 등 자동·반자동 수집 금지. ETO의 승인·제휴를 암시 금지.
- 데이터 문서(https://eto.tech/dataset-docs/chipexplorer/): 대부분 TechInsights 산업 자료를 CSET이 가공. 인용 표기 "Emerging Technology Observatory Semiconductor Supply Chain Dataset (September 2026 release)".
- 수집 방법: 공식 배포처인 GitHub 저장소를 git으로 받음(스크래핑 아님).
- 버전 비교: 2026-09-15 커밋(23058d9) 대비 현재(98dcb78) 차이는 `sequence.csv` 1행(N32 Resist processing tools: 공정 연결 → 'Lithography tools의 하위')뿐. inputs·providers·provision·stages 동일. SEMI ATLAS는 sequence를 쓰지 않아 결과 영향 없음.
- 적용 범위: 점유율뿐 아니라 CSET에서 온 **기업 목록(기관 380), 기업–품목 관계(REPORTED 510), 품목 설명·시장 규모** 모두 같은 조건(비상업)으로 표시(`license_class=noncommercial`, 화면 '비상업' 표시).
- 공개 범위: Sangsaengnews 저장소가 Public이라 `semi-atlas/data/raw/cset/`(원본 CSV)와 `public/data/db.json`(파생)이 이미 공개돼 있음. CC BY-NC는 비상업 재배포를 허용하지만 TechInsights 유래 수치의 제3자 권리는 별도 확인 필요 → 상업적 이용·외부 배포 전 정리 필요(README '사용자 조치').
- 공개용 빌드: `npm run build:public` 은 CSET 파생 데이터 전부 제외.
