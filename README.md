# 소부장 분석

반도체 소재·부품·장비(소부장) 기업을 DART 공시 기반으로 비교·분석하는 정적 사이트입니다.  
사이트: https://captaincatb-web.github.io/Sangsaengnews/

## 메뉴
| 메뉴 | 화면 | 내용 |
|---|---|---|
| 프로필 | `companies.html`, `profile.html` | 기업 프로필·공시·재무 |
| 책장 | 실리콘 서재 (별도 저장소) | 기업·공정을 책처럼 읽는 서재 |
| 경영분석 | `dashboard.html` 외 | 경영 정보·성장 분석·국내 소부장·해외 비교·업체 비교·종목 리포트 |
| 지도 | `semiconductor-map.html`, `workforce.html` | 세계·한국 반도체 사업장 지도, **인력 이동 흐름** |
| 뉴스레터 | sobujang-news (별도 저장소) | 협력사 주간 뉴스 |
| 쉼터 | `games.html`, `moon-rabbit.html`, `snow-camp.html`, `blue-watch.html`, `blue-barrel.html`, `ride/` | 게임 고르는 화면(카드로 선택), 달토끼 떡 대작전·눈보라 기지·푸른 망루 (three.js 0.160, 기록은 브라우저에 저장), 서핑 게임(라이브러리 없이 WebGL2로 만든 3D 서핑), 세계 도시 라이딩(50개 도시 배달 게임, 자료: OpenStreetMap·Overture·NYC Open Data) |

## 반도체 공급망 지도 (`supply-chain.html`)
공정 → 장비·부품·소재 → 원재료 → 공급기업 → 국가까지 연결합니다.
- 공정별 국내·해외 공급기업(13개 공정), 장비 핵심 부품(16개), HBM·첨단 패키징 흐름, 국가별 경쟁력: OECD·EY한영·증권사 분석 기반 초기 분류(근거 등급 C, 납품 관계 아님)
- 글로벌 점유율: CSET Semiconductor Supply Chain Dataset(CC BY-NC 4.0) 126개 품목·380개 기업 — 1위·상위 3사·HHI로 독점/과점/분산 표시
- 공급 중단 영향: 기업을 고르면 공급 품목·점유율·대체 공급기업·투입 공정
- 데이터: `python scripts/build_supply_chain.py --cset <eto-supply-chain/data>` → `site/data/supply-chain.js`

## 인력 이동 흐름 (`workforce.html`)
임직원 수가 최근 5년 동안 시·도별로 얼마나 늘고 줄었는지 보여 줍니다. 대상은 **협력사(수집 대상, companies.js 1~6그룹)** 와 **반도체 회사(국내 상장사 중 업종코드 반도체 제조업 261·반도체 제조용 기계 29271 + 반도체 소부장 마스터)** 중에서 고릅니다(`scripts/build_workforce.py` → `data/workforce.js`, 배포 때 수집·캐시). 해마다 1년 증감을 ▶로 넘겨 보거나 5년 누적으로 봅니다.

- **자료**: DART 사업보고서·반기보고서 '직원 현황' 합계 (`scripts/build_financials.py`가 배포 때 `data/financials.js`의 `e`(최근 3년)·`eh`(최근 6개년)·`qe`(반기·연말)로 저장)
- **1년 증감**: 해마다 사업보고서끼리, 가장 최근은 반기보고서끼리 비교 · **5년 누적**: 5년 전 값이 있는 회사만 · **연도별 합계**: 모든 해에 값이 있는 같은 회사끼리 합계
- **시·도 단계구분도**: 본사 주소 기준 시·도 순증감률을 7단계 발산 색(감소 파랑 ↔ 회색 ↔ 증가 빨강)으로
- **혜성 흐름**: 순감소 시·도 → 순증가 시·도로 순증감을 비례 배분한 **추정** 흐름(실제 이직 경로가 아님). 점 하나 = N명, 같은 속력·긴 꼬리. 점은 각 시·도 안에서 실제로 인원이 줄어든 회사 본사에서 떠서 늘어난 회사 본사에 내립니다(증감 인원 비중)
- **상호작용**: 시·도 클릭 → 확대·그 시·도의 흐름과 회사만, 순위 목록 연동, ▶ 재생으로 반기마다 1년 증감 넘기기, 움직임 줄이기 설정 시 정지된 곡선
- 코드: `site/workforce-flow-utils.js`(계산), `site/workforce-flow.js`(화면), 테스트 `tests/workforce-flow.test.cjs`
- 표현 방식은 [숫자 너머](https://stats.euiyun.com/map/)의 이사 흐름 지도를 참고해 새로 구현했습니다(코드 복사 없음).

## 개발
- 변경 기록: `docs/CHANGELOG.md`, 화면 개선 기록: `docs/ui-improvements-2026-11.md`
- 머리글·바닥글 동기화: `scripts/sync_header.py`
- 테스트: `node --test tests/*.cjs`, `python -m pytest tests`
