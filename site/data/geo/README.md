# 지역별 소부장 산업지도

- 위치: `site/dashboard.html` → 산업·업종 분석의 독립 지도 카드
- 경계: `site/data/geo/korea-sido.geojson` (17개 시·도). 배경지도 초기화 실패 시 `korea-sido.svg`를 표시합니다.
- 배경지도: Leaflet 1.9.4에서 OpenStreetMap 표준 타일 사용.
- 원본: [StatGarten/maps](https://github.com/statgarten/maps), `json/전국_시도_경계.json` 및 `svg/simple/전국_시도_경계.svg`
- GeoJSON 생성: Mapshaper 0.6.113으로 원본 좌표(EPSG:5179)를 WGS84로 변환 후 `-simplify 1% keep-shapes -o precision=0.00001 format=geojson` 적용.
- 원본 명시 시점: SGIS 2020년 경계. 최신 2026년 행정경계라고 주장하지 않음.
- 원본 저장소 코드 라이선스: MIT (Copyright (c) 2022 StatGarten). 경계의 원자료는 통계청 SGIS이고, 화면에 출처를 표시함.
- 데이터: 기존 DART 본사 주소(`r.ad`)와 같은 시점의 대시보드 필터 결과(`SB.panel` 이후)만 사용.
- **시가총액 지표**: `window.MARKET.list[r.c].cap` (DART 고유번호 키, 단위 억 원)를 그대로 합산합니다. 이 데이터는 기존 '시장·밸류에이션'과 동일하며 별도 API 호출이나 종목코드 추정은 하지 않습니다.
- 시가총액은 상장사(`r.l`)만 합산하며, 비상장·미수집·0/잘못된 시가총액은 합산 제외 및 수집 범위 표시. 전부 결측인 지역은 0원이 아니라 '자료 없음'입니다.
- 재무 기준 연도(`fy`)는 비교 가능 기업 **표본을 선택**할 뿐 시가총액의 과거 기준일이 아닙니다. 시총 수집일 `window.MARKET.updated`를 화면에 별도 표시합니다.
- 본사 주소 미확인 기업은 별도 집계. 공장·사업장 위치나 소재지 생산액으로 해석 금지.
- 지역 표시 이름: 원본 지도에 남은 '강원도','전라북도'는 UI에서 '강원특별자치도','전북특별자치도'로 표기.
- 지도 내 시·도 선택은 현 단계에서 **지역 분석 카드에만 적용**되며, 상단의 6개 권역 필터와 독립.
- URL 필터 및 기존 기업 포트폴리오·신호 분석 코드를 변경하지 않음.

## 파일 및 검증

- `site/dashboard-map.js`: 배경지도·경계 로드/집계/호버/선택/기업 목록/키보드 조작
- `site/dashboard-map.css`: PC·모바일·다크 모드 대응
- `site/dashboard.js`: 렌더링 시 기존 필터 결과만 지도에 전달하는 한 줄 추가
- `site/dashboard.html`: 산업 분석 카드, CSS 및 JS 링크 추가

통합 시험 시 확인할 사항:
1. 지도 17개 경계 표시, 강원/전북 변경명 정규화
2. 전체 필터 변경 후 지도 집계 및 주소 미확인 숫자 변화
3. 지역 선택 후 기업 목록과 `#company` 상세 화면 연결
4. 매출 성장률은 동일 기업의 당기/전기 합산 매출 비교. 샘플이 없으면 미집계 표시
5. 주소 미확인 기업 강제 분류하지 않음
6. 휴대폰(360px), PC(1280px) 및 다크모드에서 시각 확인
7. 기존 CSV, 보고서, 산업 그래프, URL 필터 및 데이터 수집 파이프라인 회귀 시험

후속 단계: 검증된 2026 행정경계로 교체, 정확도 높은 시군구/사업장 지점 매핑, 17개 시도 전역 필터 통합 등.

## 본사 위치와 반도체 산업지도

`company-locations.json`에는 DART 고유번호별 원문 본사 주소, WGS84 위도·경도와 좌표 출처가 있습니다. 본사 주소가 달라진 기업의 이전 좌표는 표시하지 않습니다. 주소나 부지 수준에서 확인된 점만 표시합니다.

`semiconductor-sites.json`에는 사업장 목록과 자료 출처가 있습니다. `country`는 ISO 3166-1 alpha-2 코드입니다. `source`는 사업장 근거이며, `positionSource`는 좌표 근거가 다를 경우 사용합니다. 도시 단위 위치만 확인된 곳은 `address`에 남기고 좌표를 생략합니다.

- 한국산업단지공단 [전국공장등록현황](https://aird.idx.or.kr/data/15106170) AIRD 데이터 팩 1.0.0(공공누리 제1유형)의 대표업종 26111·26112·26121·26129·29271을 사용합니다. [행정안전부 도로명주소 위치정보 요약DB](https://www.data.go.kr/data/15050410/fileData.do)의 [2017년 보관본](https://github.com/openaddresses/openaddresses/blob/master/sources/kr/41/provincewide.json)과 건물번호·도로명·관할 시·군·구를 대조했습니다. 다른 주소 자료와 기업 공식 안내로 추가 확인한 경우 레코드별 출처를 기록했습니다.
- 국내 미확인 좌표는 공장등록 원문의 도로명·지번을 다시 대조했습니다. OpenStreetMap 건물의 도로명·건물번호와 관할 시·군·구를 함께 확인한 지점은 객체 링크를 좌표 출처에 넣었습니다. 관할 확인에는 [SGIS 2020년 시군구 경계](https://github.com/statgarten/maps/tree/main/json)도 사용했습니다. 같은 주소의 입주 사업장은 건물 위치를 공유할 수 있습니다.
- 미국 [EPA Facility Registry Service](https://www.epa.gov/frs/epa-frs-facilities-state-single-file-csv-download)의 NAICS 334413 등록 자료를 사용합니다. 등록 자료에는 현재 가동 상태가 반영되지 않을 수 있습니다.
- Richard Stahl의 [European Semiconductor Atlas](https://github.com/RichardStahl99/european-semiconductor-atlas)([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))에서 이름·역할·지역·출처와 사업장 수준 좌표를 발췌했습니다.
- 국제 목록에는 [Wikipedia의 반도체 제조시설 목록](https://en.wikipedia.org/wiki/List_of_semiconductor_fabrication_plants)에서 추린 회사명·시설명·소재지가 포함됩니다. 이 부분은 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)으로 제공합니다. 삼성전자, TSMC, Micron의 공식 사업장 안내와 [OpenStreetMap](https://www.openstreetmap.org/copyright)(ODbL) 개별 객체도 연결합니다.
