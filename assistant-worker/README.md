# 질문하기 중계 서버 (Cloudflare Worker)

사이트 오른쪽 '질문하기' 사이드바가 부르는 중계 서버입니다. API 키는 GitHub Actions Secrets와 Worker의 비밀값으로 관리합니다.

## 처음 한 번 설정
1. Cloudflare 무료 계정 → My Profile › API Tokens › "Edit Cloudflare Workers" 템플릿으로 토큰 발급, 대시보드 오른쪽의 Account ID 복사
2. [Groq 콘솔](https://console.groq.com/keys)에서 키를 발급합니다. 기본 모델은 `openai/gpt-oss-20b`이며, 요청·토큰 한도는 [Groq 콘솔](https://console.groq.com/docs/rate-limits)에서 확인합니다.
3. GitHub 저장소 Settings › Secrets and variables › Actions에 `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `GROQ_API_KEY`를 추가합니다.
4. Actions › "Assistant worker deploy"를 기본 브랜치에서 실행합니다. 실제 한국어 질문의 답변을 확인하면 `site/data/assistant-config.js`에 주소를 기록하고 사이트를 배포합니다.

## 공급자와 모델 설정

지원하는 공급자 순서입니다. 한도 초과, 오류, 빈 응답이면 다음으로 넘어갑니다. 모델은 같은 설정 화면의 **Variables**, 키는 **Secrets**에 등록하고 배포 워크플로를 다시 실행합니다.

| 공급자 | Secret | 선택 변수 | 기본 모델 |
| --- | --- | --- | --- |
| Groq | `GROQ_API_KEY` | `GROQ_MODEL` | `openai/gpt-oss-20b` |
| Gemini | `GEMINI_API_KEY` | `GEMINI_MODEL` | `gemini-3.1-flash-lite` |
| NVIDIA NIM | `NVIDIA_NIM_API_KEY` | `NIM_MODEL` | `meta/llama-3.3-70b-instruct` |
| OpenRouter | `OPENROUTER_API_KEY` | `OPENROUTER_MODEL` | `openrouter/free` (사용 가능한 무료 모델을 자동 선택) |
| OpenAI | `OPENAI_API_KEY` | `OPENAI_MODEL` (필수) | 직접 지정 (예 `gpt-5-mini`) |

OpenAI는 키와 모델이 모두 설정된 경우에만 마지막에 시도합니다. 사용량은 OpenAI API 계정에 과금될 수 있습니다. 모델 ID에는 해당 공급자의 텍스트 Chat Completions 모델을 지정하세요.

## 동작

- 허용 Origin은 `https://captaincatb-web.github.io`입니다.
- 사이트 한도는 IP당 10분 8회, Worker 인스턴스당 하루 약 300회입니다. 공급자의 요청과 토큰 한도도 별도로 적용됩니다.
- 방문자가 보는 페이지를 근거로 답하도록 지시합니다. 화면에 응답한 공급자와 모델을 표시합니다.
- 질문 원문은 저장·로그하지 않음

## 시험
`node assistant-worker/test.mjs` (네트워크 없이)

## Vercel로도 배포하기 (회사망에서 workers.dev가 막힐 때)
같은 코드(`src/index.js`)를 Vercel Edge Function(`api/ask.js`, `api/health.js`)으로 감싸 둔다.
1. Vercel → Add New → Project → GitHub 저장소 `Sangsaengnews` 가져오기
2. Root Directory: `assistant-worker` (Framework: Other, 빌드 명령 없음)
3. Environment Variables: `GROQ_API_KEY` (필요하면 `GEMINI_API_KEY` 등) — 키는 여기에만
4. Deploy → `https://<프로젝트>.vercel.app/api/health` 가 `{"ok":true,...}` 이면 정상
5. `site/data/assistant-fallback.js` 의 `ASSISTANT_ENDPOINT_FALLBACK` 에 `https://<프로젝트>.vercel.app/api/ask` 를 넣는다
