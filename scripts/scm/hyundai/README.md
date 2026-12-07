# 현대자동차 SCM 수집기

Sangsaengnews의 기존 SCM CSV를 읽고, 2025년 현대자동차 조사 데이터를 별도 SQLite에 누적한다. 작업 경로에 인계 문서, 공시 원본, 데이터베이스, 검토 CSV와 보고서를 보관한다. 실행 경로와 다운로드 자료는 저장소 밖에 둔다.

## 처음 실행

Python 3.11 이상에서 아래 명령을 저장소 루트에서 실행한다. `--work`에는 쓰기 가능한 조사 폴더, `--handoff`에는 받은 인계 문서 경로를 넣는다.

```sh
python -m pip install -r scripts/scm/hyundai/requirements.txt
python scripts/scm/hyundai/collect.py doctor --work ../hyundai-scm-run
python scripts/scm/hyundai/collect.py init --work ../hyundai-scm-run --handoff /path/to/SCM_CODEX_HANDOFF.md
python scripts/scm/hyundai/collect.py collect-universe --work ../hyundai-scm-run
```

`init`은 인계서에서 후보 54곳과 잠정 비중 10곳을 확인한다. 잠정값은 `legacy_unverified`로 기록한다. `collect-universe`는 공식 KAICA 검색 목록과 회원 목록을 페이지 단위로 보관하고 현재 KIND 상장목록과 이름을 대조한다. 현재 목록으로 과거 상장 여부를 확정하지 않는다. 기관 상세 링크의 식별자로 두 KAICA 목록을 중복 제거할 수 있다.

## OpenDART 연결

발급받은 무료 OpenDART 키를 작업 환경의 `DART_API_KEY` 환경변수에 설정한다. Codex 환경의 비밀값 설정이나 로컬에서 입력이 화면에 표시되지 않는 방법을 사용한다. `doctor`는 키 포함 여부와 API 응답 상태만 표시한다. 키가 없는 경우에도 공개 목록 수집, 기존 공시 원문 검토 결과 반입, 분석 및 Excel 내보내기를 이용할 수 있다.

GitHub Actions에 `DART_API_KEY`가 이미 있으면 기본 브랜치에 추가된 **SCM OpenDART connection** 워크플로에서 **Run workflow**로 연결을 확인할 수 있다. 워크플로는 현대자동차 기업개황 요청의 성공 여부만 기록한다. 이어서 로컬 또는 Codex에서 수집하려면 해당 실행 환경에 별도로 같은 이름의 비밀값 바인딩이 필요하다.

```sh
python scripts/scm/hyundai/collect.py doctor --work ../hyundai-scm-run
python scripts/scm/hyundai/collect.py match-identities --work ../hyundai-scm-run
python scripts/scm/hyundai/collect.py run --work ../hyundai-scm-run --year 2025 --priority P0 --batch-size 10 --resume
python scripts/scm/hyundai/collect.py run --work ../hyundai-scm-run --year 2025 --batch-size 20 --max-batches 5 --resume
```

- `match-identities`는 OpenDART 고유번호 ZIP을 내려받아 종목코드로 연결한다. 인증이 어려울 때는 `--corp-code-csv`로 `stock_code,corp_code`를 포함하는 검토된 매핑을 반입하고 `--corp-code-source`에 출처를 기록할 수 있다.
- `run`은 OFS·CFS 2025년 연간 손익계정, 접수번호와 원문 ZIP을 수집한다. 완료 항목은 건너뛰고 보류·실패 항목은 다음 실행에서 다시 검토할 수 있다. `--as-of`는 DART 검색의 마지막 접수일, `--max-calls`는 한 실행의 요청 제한이다.
- 원문 키워드 검출 결과는 `review_queue.csv`에 검토 후보로 기록한다. 회계 기준, 공급자와 구매자 법인, 기간, 단위, 분모가 원문에서 확인된 자료만 확정한다. 공시 본문이 없는 경우와 API 실패는 진행률 및 오류 표에서 확인한다.

## 공시 검토 반입과 결과 내보내기

```sh
python scripts/scm/hyundai/collect.py review-export --work ../hyundai-scm-run
python scripts/scm/hyundai/collect.py review-import --work ../hyundai-scm-run --file /path/to/review.csv
python scripts/scm/hyundai/collect.py attribution --work ../hyundai-scm-run
```

검토 입력 CSV의 열은 [review-template.csv](review-template.csv)를 따른다. 하나의 행은 재무표 검토, 단일 거래, 합산 고객 관측 중 하나다. 동일 보고서의 다른 거래나 재무 기준은 행을 나눈다. 금액은 원 단위, `customer_pct`는 0~100, 미공개 값은 빈 셀로 넣는다. `source_url`은 공시 원문, `relation_url`은 거래 근거의 별도 링크다.

- 현대자동차 법인 단독은 `HMC_LEGAL`이다. 법인명이 적혀 있어도 합산 범위가 확인되지 않으면 `HMC_NAMED_UNCLEAR`로 남긴다. 그룹 및 합산 관측값은 `HMC_SUBS`, `HMC_KIA`, `HMG_GROUP`으로 보관한다.
- Attribution에는 2025년 OFS 전체 매출을 분모로 하는 두 확정 거래만 사용한다. 양쪽 행의 `relation_status`에 `verified_ofs_full_year_total_sales`가 필요하며, 중간사의 법인 식별자가 같아야 한다. 두 비중을 곱한 귀속 추정치와 원문을 기록한다. 분모가 없거나 범위가 겹치면 보류한다.
- 각 실행과 배치가 `outputs/hyundai_scm_2025.xlsx`, CSV, 진행률과 오류 표를 갱신한다. DB는 작업 폴더의 `hyundai_scm.sqlite`다. 비중이나 원문이 미공개인 셀은 Excel·CSV에서 N/A로 표시한다.

```sh
python -m unittest discover -s scripts/scm/hyundai -p 'test_*.py'
```

## 현대자동차 공개 페이지용 OpenDART 확인 표

**SCM OpenDART connection** 워크플로를 `snapshot=true`로 실행하면 현대자동차와 검토 표본의 OpenDART 고유번호, 2025 사업보고서 원문 접근 여부, 공시의 연결 매출 계정을 확인한다. 워크플로는 검토용 CSV만 내보낸다. API 키와 원문 ZIP, 키워드 검출 결과는 공개 사이트 산출물에 포함하지 않는다.

동일한 검토 CSV를 로컬에서 생성하는 명령은 아래와 같다.

```sh
python scripts/scm/hyundai/api_snapshot.py --output ../hyundai-scm-run/hyundai-dart-2025.csv
```

검토를 마친 CSV를 `data/scm/hyundai-dart-2025.csv`로 반영하면 `python scripts/scm/build_public.py`가 현대자동차 거래 의존도 화면에서 읽는 자료를 생성한다. **연결 매출 계정의 범위와 현대자동차향 매출을 별도로 확인한다.** 접수번호나 원문이 확보됐다는 사실만으로 신규 공급 관계나 현대자동차향 의존도를 확정할 수 없다.
