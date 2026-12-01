# 질문하기 중계 서버 (Cloudflare Worker)

사이트 오른쪽 '질문하기' 사이드바가 부르는 중계 서버입니다. 무료 LLM 키는 여기에만 둡니다(사이트·저장소에 넣지 않음).

## 처음 한 번 설정
1. Cloudflare 무료 계정 → My Profile › API Tokens › "Edit Cloudflare Workers" 템플릿으로 토큰 발급, 대시보드 오른쪽의 Account ID 복사
2. 무료 LLM 키 하나 이상: NVIDIA NIM(https://build.nvidia.com, 분당 40회 · 한국어 가장 나음) / OpenRouter(https://openrouter.ai/keys, 하루 50회)
3. GitHub 저장소 Settings › Secrets and variables › Actions 에 추가:
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `NVIDIA_NIM_API_KEY` 및/또는 `OPENROUTER_API_KEY`
4. Actions › "Assistant worker deploy" › Run workflow
   → 배포·상태 확인 후 `site/data/assistant-config.js` 에 주소가 자동 기록되고 사이트가 다시 배포됩니다.

## 동작
- 허용 사이트(Origin)만 받음: `https://captaincatb-web.github.io`
- 한도: IP당 10분 8회, 하루 300회(Worker 인스턴스 기준 근사)
- 공급자 순서: NIM → OpenRouter, 오류·빈 응답이면 다음으로
- 답은 방문자가 보는 페이지 내용을 근거로, 모르면 모른다고 답하게 지시. 화면에 'AI 참고 답변 · 틀릴 수 있음' 표시
- 질문 원문은 저장·로그하지 않음

## 시험
`node assistant-worker/test.mjs` (네트워크 없이)
