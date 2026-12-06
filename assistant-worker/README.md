# 질문하기 중계 서버 (Cloudflare Worker)

사이트 오른쪽 '질문하기' 사이드바가 부르는 중계 서버입니다. 무료 LLM 키는 여기에만 둡니다(사이트·저장소에 넣지 않음).

## 처음 한 번 설정
1. Cloudflare 무료 계정 → My Profile › API Tokens › "Edit Cloudflare Workers" 템플릿으로 토큰 발급, 대시보드 오른쪽의 Account ID 복사
2. [Groq 콘솔](https://console.groq.com/keys)에서 키를 발급합니다. 기본 모델은 `openai/gpt-oss-20b`이며, 요청·토큰 한도는 [Groq 콘솔](https://console.groq.com/docs/rate-limits)에서 확인합니다.
3. GitHub 저장소 Settings › Secrets and variables › Actions에 `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `GROQ_API_KEY`를 추가합니다. `NVIDIA_NIM_API_KEY`와 `OPENROUTER_API_KEY`는 필요할 때 등록합니다.
4. Actions › "Assistant worker deploy"를 기본 브랜치에서 실행합니다. 실제 한국어 질문의 답변을 확인하면 `site/data/assistant-config.js`에 주소를 기록하고 사이트를 배포합니다.

## 동작
- 허용 사이트(Origin)만 받음: `https://captaincatb-web.github.io`
- 한도: IP당 10분 8회, 하루 300회(Worker 인스턴스 기준 근사)
- 공급자 순서: Groq → NVIDIA NIM → OpenRouter. 한도 초과, 오류, 빈 응답이면 키가 설정된 다음 공급자를 호출합니다.
- 답은 방문자가 보는 페이지 내용을 근거로, 모르면 모른다고 답하게 지시. 화면에 'AI 참고 답변 · 틀릴 수 있음' 표시
- 질문 원문은 저장·로그하지 않음

## 시험
`node assistant-worker/test.mjs` (네트워크 없이)
