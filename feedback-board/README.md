# 의견 게시판 서버 (Cloudflare Worker)

`site/board.html`(의견 게시판)이 부르는 서버입니다. 방문자 집계·질문하기 서버와 따로 돌아갑니다.

- 저장: 분류, 별명, 내용, 작성 시각, 답변. IP·이메일·기기 정보는 저장하지 않음
- 공개: 기본은 **관리자가 확인한 글만 공개**(`wrangler.toml`의 `REVIEW_FIRST = "1"`). 바로 공개하려면 `"0"`
- 거절: 주민등록번호·사업자번호·휴대폰·이메일로 보이는 내용, 링크, 관리자 사칭 별명, 반복 글
- 관리: `site/board.html#admin` 에서 관리자 키로 들어가 공개·숨김·답변·삭제
- 준비: 저장소 Secrets 에 `BOARD_ADMIN_KEY`(12자 이상)를 넣는다. 없으면 배포가 멈추고 글쓰기도 열리지 않는다
- 배포: `feedback-board/`를 기본 브랜치에 병합하면 `.github/workflows/feedback-board.yml`이 자동 배포
- 시험: `node feedback-board/test.mjs`
