# REQUIREMENTS — Semiconductor Shorts Voice Engine

반도체·공학 지식 쇼츠('신비한 건축사전' 같은 정보 전달 방식)에 쓸 내레이션 음성을
엔진별로 생성하고 비교하는 도구. 무료 사용을 우선하고 Python으로 자동화한다.

## 1. 검증한 공식 자료 (2026-12-01 확인)

| 항목 | 확인 내용 | 출처 |
|---|---|---|
| Typecast 기본 | Base URL `https://api.typecast.ai`, 인증 헤더 `X-API-KEY` | typecast.ai/docs/llms.txt |
| Typecast 음성 목록 | `GET /v3/voices` (필터: model, gender, age, use_cases, voice_type), `GET /v3/voices/{voice_id}` — 음성별 지원 모델·감정 포함 | 〃, api-reference/voices/list-voices |
| Typecast 음성 생성 | `POST /v1/text-to-speech`, 응답은 오디오 바이너리(WAV 16bit mono 44.1kHz / MP3 320kbps) | api-reference/text-to-speech |
| Typecast 모델 | `ssfm-v31`(2026.10, 권장), `ssfm-v30`(2026.01), `ssfm-v21`(2025.07) | llms.txt |
| Typecast 감정 | v30·v31 프리셋: normal, happy, sad, angry, whisper, toneup, tonedown (v31은 음성별 확인 필요). `emotion_intensity` 0.0~2.0. `emotion_type`: `preset` 또는 `smart` | 〃 |
| Typecast 출력 | `audio_tempo` 0.5~2.0(배속), `audio_pitch` -12~12(반음, 정수), `audio_format` wav/mp3, `target_lufs` -70~0(`volume`과 함께 쓸 수 없음) | 〃 |
| Typecast 언어 | 한국어 `kor` (ISO 639-3) | 〃 |
| Typecast 사용량 | `GET /v1/users/me/subscription` → `plan`(free/lite/plus/custom), `credits.plan_credits`, `credits.used_credits` | api-reference/subscription |
| Typecast 요금 | Free: 월 15k 크레딧, 동시 2건, **1글자 = 1크레딧**. **무료 플랜 음성은 상업적 이용 불가 + 출처 표기 필수.** 유료 플랜은 한도 초과 시 자동 추가 과금 | typecast.ai/pricing/api |
| Typecast 오류 | 401 키 오류, 402 크레딧 부족, 404, 422, 429 요청 제한 | llms.txt |
| Edge TTS | `edge-tts`(GPL-3.0)는 Edge '소리 내어 읽기' 서비스를 쓰는 비공식 클라이언트. Microsoft는 상업적 이용 권한을 공식 확인하지 않음(Q&A 2026-06, 2026-11). 상업용은 Azure AI Speech 안내 | learn.microsoft.com Q&A |
| MeloTTS | 코드·모델 MIT(상업적 이용 가능). 한국어 모델 `myshell-ai/MeloTTS-Korean`, 한국어 BERT `kykim/bert-kor-base`(Hugging Face). CPU 실시간 추론 지원. 공식 설치는 GitHub 소스 설치 | github.com/myshell-ai/MeloTTS, HF 모델 카드 |

추측 금지 항목: 필재의 `voice_id`, 필재가 지원하는 모델·감정은 실행 시 `GET /v3/voices`로만 확인한다.
확인 결과는 `data/typecast_voices.json`에 저장한다.

## 2. 기능 요구사항

### 2.1 엔진 (교체 가능한 모듈, `engines/`)
공통 인터페이스: `check()`(사용 가능 여부와 이유), `list_voices()`, `estimate_credits(text)`, `synth(text, settings, out_wav)`.

| 엔진 | 음성 | 비고 |
|---|---|---|
| A Typecast | 필재 | 모델은 ssfm-v30을 먼저 검토하고, 필재가 지원하지 않으면 v31 → v21 순서. 감정은 필재가 지원하는 목록에 있을 때만 사용 |
| B Edge TTS | ko-KR-HyunsuMultilingualNeural, ko-KR-InJoonNeural | 실행 시 음성 목록 확인. **비교 테스트 전용**(상업적 이용 권한 미확인) |
| C MeloTTS | KR | 로컬 CPU, 외부 API 없음(최초 모델 다운로드만 필요) |

### 2.2 음성 설정 (`config/presets.json`)
기본: 속도 1.05, 피치 0, 감정 normal, 강도 0.8, 문장 간 200ms, 장면 간 350ms, 반전 직전 500ms, 최종 -14 LUFS, WAV+MP3.
장면(문장)별로 속도·피치·감정·강도·앞쪽 무음을 덮어쓸 수 있다.

엔진별 단위 변환:

| 공통 설정 | Typecast | Edge TTS | MeloTTS |
|---|---|---|---|
| 속도(배) | `audio_tempo` (0.5~2.0) | `rate` "+5%" | `speed` (배) |
| 피치(반음) | `audio_pitch` 정수 (-12~12) | `pitch` "+NHz" (기준 120Hz에서 반음을 Hz로 근사) | 지원 안 함 → 후처리(ffmpeg) 피치 이동 |
| 감정·강도 | `prompt.emotion_preset`, `emotion_intensity` | 지원 안 함(무시하고 기록) | 지원 안 함(무시하고 기록) |

### 2.3 크레딧 관리 (Typecast)
- 한 달 한도 15,000 크레딧(설정 가능). 요청 전 `글자 수`를 더해 한도를 넘으면 **요청하지 않는다**.
- 가능하면 `GET /v1/users/me/subscription`으로 실제 사용량을 확인해 로컬 기록보다 큰 값을 쓴다.
- 플랜이 `free`가 아니면(자동 추가 과금 위험) 생성을 막는다. 사용자가 명시적으로 허용해도 `plan_credits`를 넘는 요청은 막는다.
- 사용 기록: `data/typecast_usage.json` (월별).

### 2.4 샘플 6종 (`samples/`)
A01 필재 기본 / A02 필재 장면별 감정 / A03 필재 빠른 템포(1.2) / B01 Edge 현수 / B02 Edge 인준 / C01 MeloTTS.
결과는 `samples/manifest.json`에 상태(`ok` / `failed` + 이유)로 남긴다. 파일이 없으면 `ok`로 표시하지 않는다.

### 2.5 비교 대시보드 (로컬)
`server.py`(127.0.0.1 전용) + `dashboard.html`: 재생, 엔진·음성 선택, 속도·피치, 생성 요청, 다운로드, 길이, 예상 크레딧·사용량,
자연스러움·전달력·발음 정확성 평가(1~5), 최종 프리셋 저장. API 키는 백엔드 환경변수에서만 읽고 브라우저로 보내지 않는다.

## 3. 제약
- 실제 사람 음성 복제 금지(Typecast 클로닝 엔드포인트를 쓰지 않는다). 공식 TTS 음성만 사용.
- 자동 결제 방지(2.3). 키는 `TYPECAST_API_KEY` 환경변수, `.env`는 git에서 제외.
- 사내 기밀·공정 조건·협력사 정보를 외부 API로 보내지 않는다. 공개 기술 정보만 대본에 쓴다.
- 상업적 이용이 허용되지 않은 음성(무료 플랜 Typecast, Edge TTS)은 수익 창출 영상에 쓰지 않는다. 결과물 메타데이터에 이용 조건을 기록한다.
