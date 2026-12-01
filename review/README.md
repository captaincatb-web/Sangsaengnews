# 검토 목록

자동으로 지우거나 고치지 않고, 사람이 확인할 목록만 둡니다.

- `listing-review-<그룹>.json/.csv`: `.github/workflows/listing-review.yml`(수동·매주 월)이 만드는 상장 상태 검토 목록
  - 상태: `SKIPPED`(키 없음) · `FAILED`(조회 실패) · `LISTED` · `UNLISTED`(원래 비상장) · `DELISTING_CANDIDATE`(DART 법인구분 E, KIND 미확정) · `DELISTED_CONFIRMED`(KIND 상장폐지 현황과 종목코드 일치)
  - DART 법인구분 E 만으로 상장폐지로 확정하지 않습니다.
  - KIND 상장폐지 현황 Excel의 종목코드 열을 사용합니다. 같은 종목코드가 여러 번 나오면 최근 폐지일과 사유를 남깁니다.
  - DART 법인구분이 E이고 KIND 현재 상장 목록과 상장폐지 이력에 같은 종목코드가 있으면 이력을 남기고 후보로 검토합니다.
  - 상장폐지여도 최근 1년 공시가 있으면 공급망 기업으로 유지(`keep_in_supply_chain`).
  - 조회 일시·DART 호출 수·성공률·실패·재시도 수를 함께 저장합니다. API 키는 남기지 않습니다.
