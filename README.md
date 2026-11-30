# 소부장 분석

반도체 소재·부품·장비(소부장) 기업을 DART 공시 기반으로 비교·분석하는 정적 사이트입니다.  
사이트: https://captaincatb-web.github.io/Sangsaengnews/

## 메뉴
| 메뉴 | 화면 | 내용 |
|---|---|---|
| 프로필 | `companies.html`, `profile.html` | 기업 프로필·공시·재무 |
| 책장 | 실리콘 서재 (별도 저장소) | 기업·공정을 책처럼 읽는 서재 |
| 경영분석 | `dashboard.html` 외 | 경영 정보·성장 분석·국내 소부장·해외 비교·업체 비교·종목 리포트 |
| 지도 | `semiconductor-map.html` | 세계·한국 반도체 사업장 지도, 한국 선택 시 **인력 이동 흐름** |
| 뉴스레터 | sobujang-news (별도 저장소) | 협력사 주간 뉴스 |

## 인력 이동 흐름 (한국 산업지도)
`semiconductor-map.html?country=KR`에서 수집한 회사의 임직원 수가 1년 사이 얼마나 늘고 줄었는지 보여 줍니다.

- **자료**: DART 사업보고서·반기보고서 '직원 현황' 합계 (`scripts/build_financials.py`가 배포 때 `data/financials.js`의 `e`(연간)·`qe`(반기·연말)로 저장)
- **1년 증감**: 같은 분기(2Q·4Q)끼리 1년 전과 비교, 반기보고서가 없으면 사업보고서 두 해 비교
- **시·도 단계구분도**: 본사 주소 기준 시·도 순증감률을 7단계 발산 색(감소 파랑 ↔ 회색 ↔ 증가 빨강)으로
- **혜성 흐름**: 순감소 시·도 → 순증가 시·도로 순증감을 비례 배분한 **추정** 흐름(실제 이직 경로가 아님). 점 하나 = N명, 같은 속력·긴 꼬리. 점은 각 시·도 안에서 실제로 인원이 줄어든 회사 본사에서 떠서 늘어난 회사 본사에 내립니다(증감 인원 비중)
- **상호작용**: 시·도 클릭 → 확대·그 시·도의 흐름과 회사만, 순위 목록 연동, ▶ 재생으로 반기마다 1년 증감 넘기기, 움직임 줄이기 설정 시 정지된 곡선
- 코드: `site/workforce-flow-utils.js`(계산), `site/workforce-flow.js`(화면), 테스트 `tests/workforce-flow.test.cjs`
- 표현 방식은 [숫자 너머](https://stats.euiyun.com/map/)의 이사 흐름 지도를 참고해 새로 구현했습니다(코드 복사 없음).

## 개발
- 변경 기록: `docs/CHANGELOG.md`, 화면 개선 기록: `docs/ui-improvements-2026-11.md`
- 머리글·바닥글 동기화: `scripts/sync_header.py`
- 테스트: `node --test tests/*.cjs`, `python -m pytest tests`
