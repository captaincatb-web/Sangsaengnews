# 방문자 집계 서버 (Cloudflare Worker)

`site/visitors.html`(방문자 현황)과 `site/visit.js`(집계 신호)가 부르는 서버입니다. 질문하기 서버와 따로 돌아갑니다.

- 저장: 날짜·화면별 횟수만. IP·쿠키·기기 정보·유입 경로는 저장하지 않음
- 방문자: 하루에 브라우저마다 한 번. 하루 기준은 한국 시간 자정. 검색 로봇 제외
- 배포: `visit-counter/`를 기본 브랜치에 병합하면 `.github/workflows/visit-counter.yml`이 자동 배포(Secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` 사용)
- 시험: `node visit-counter/test.mjs`
- 주소가 바뀌면 `site/visit.js`의 `ENDPOINT`를 고친다
- 한계: `workers.dev`를 막는 회사망에서 온 방문은 집계되지 않음
