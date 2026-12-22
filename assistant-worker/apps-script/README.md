# 예비 중계 서버 (Google Apps Script)

회사망에서 `*.workers.dev`가 막혀 '질문하기'가 "AI 중계 서버에 연결하지 못했습니다"로 실패할 때 쓰는 예비 경로입니다.
사이트는 기본 주소(Cloudflare Worker)에 연결하지 못하면 자동으로 이 주소로 다시 보냅니다.

## 설정 (한 번만)
1. https://script.google.com → 새 프로젝트 → `Code.gs` 내용을 이 폴더의 `Code.gs`로 바꿉니다.
2. 프로젝트 설정(톱니바퀴) → 스크립트 속성 → `GROQ_API_KEY` 추가(값은 Groq 키). 키를 코드에 넣지 않습니다.
3. 배포 → 새 배포 → 유형 '웹 앱' → 실행 계정: 나 / 액세스 권한: **모든 사용자** → 배포 → 권한 허용.
4. 나온 웹 앱 URL(`https://script.google.com/macros/s/…/exec`)을 `site/data/assistant-fallback.js`의
   `window.ASSISTANT_ENDPOINT_FALLBACK`에 넣고 배포합니다.

## 확인
- 브라우저에서 웹 앱 URL을 열면 `{"ok":true,"providers":["groq"]}`가 보여야 합니다.
- 회사 PC에서도 이 주소가 열리면 회사망에서 '질문하기'가 동작합니다.

## 한도
하루 300건, 분당 20건(Worker와 같은 수준). 질문 원문은 저장하지 않습니다.
