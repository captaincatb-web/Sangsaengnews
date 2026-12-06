# Semiconductor Shorts Voice Engine

반도체·공학 쇼츠 내레이션을 **Typecast(필재) · Edge TTS(현수, 인준) · MeloTTS(한국어)** 로 같은 대본으로 만들어 비교한다.
요구사항과 공식 문서 검증 결과는 [REQUIREMENTS.md](REQUIREMENTS.md)에 있다.

## 바로 쓰기: 필재 내레이션 만들기

```bash
python make_voice.py scripts/예시_노광공정.txt --estimate   # 크레딧만 계산
python make_voice.py scripts/예시_노광공정.txt              # → output/예시_노광공정.wav, .mp3
```
대본은 UTF-8 텍스트로 쓴다. 한 줄 = 한 문장(200ms), 빈 줄 = 장면 전환(350ms), `[반전]` = 앞에 500ms,
`[toneup]` `[tonedown]` `[whisper]` 등 = 그 줄만 감정 변경. 옵션: `--speed 1.1`, `--pitch -1`, `--emotion smart`, `--name 파일이름`.

```
voice_engine/
├ make_voice.py            필재 내레이션 만들기(대본 txt → WAV/MP3)
├ ve/engines/typecast.py   Engine A — 공식 SDK typecast-python
├ ve/engines/edge.py       Engine B — edge-tts (비교 테스트 전용)
├ ve/engines/melo.py       Engine C — MeloTTS 로컬
├ ve/pipeline.py           문장별 합성 → 무음 → -14 LUFS → WAV/MP3
├ ve/credits.py            Typecast 월 한도·유료 플랜 차단
├ config/presets.json      기본 프리셋(속도 1.05, 피치 0, normal 0.8, 무음 200/350/500ms)
├ scripts/semiconductor.json  비교용 대본(장면·감정·반전 표시)
├ generate_samples.py      A01~C01 샘플 6종 생성
├ server.py + dashboard.html  로컬 비교 대시보드
└ tests/                   가짜 Typecast 서버로 하는 자동 테스트
```

## 1. 설치

Python 3.10 이상과 ffmpeg가 필요하다.

```bash
cd voice_engine
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt                         # typecast-python, edge-tts, requests
```

### MeloTTS (선택, 약 2GB)
공식 저장소에서 설치한다(Ubuntu·Python 3.9 기준으로 개발됨, Windows는 Docker 권장).
```bash
git clone https://github.com/myshell-ai/MeloTTS.git
pip install -e ./MeloTTS
python -m unidic download
```
처음 실행할 때 Hugging Face에서 `myshell-ai/MeloTTS-Korean`, `kykim/bert-kor-base`를 내려받는다.

## 2. Typecast API 키

1. https://studio.typecast.ai/developers/api 에서 **API 플랜(Free)** 으로 키를 만든다(웹 Studio 요금제와 별개).
2. 키는 환경변수로만 넣는다. 코드·깃에는 절대 넣지 않는다.
```bash
export TYPECAST_API_KEY="발급받은 키"            # Windows PowerShell: $env:TYPECAST_API_KEY="..."
```

### 과금 안전장치
- 1글자 = 1크레딧. 대본 1회(5문장) ≈ 149크레딧, 샘플 A01~A03 합계 ≈ 447크레딧.
- 요청 전에 `GET /v1/users/me/subscription`으로 플랜과 사용량을 확인한다.
  - 플랜이 `free`가 아니면 **생성을 막는다**(유료 플랜은 한도 초과 시 자동 과금되기 때문).
  - `사용량 + 이번 요청 > 한도(15,000과 플랜 한도 중 작은 값)` 이면 요청하지 않는다.
- 로컬 기록: `data/typecast_usage.json`. 한도는 `config/presets.json`의 `monthly_credit_limit`.
- 무료 플랜 음성은 **상업적 이용 불가, 출처 표기 필수**. 수익 창출 영상에 쓰려면 유료 플랜과 약관을 먼저 확인한다.

### 필재 음성·모델 확인 방식
`voice_id`는 추측하지 않는다. `GET /v3/voices` 목록에서 한국어 이름이 정확히 `필재`인 음성 1개를 찾고,
`GET /v3/voices/{voice_id}`로 다시 확인한다. 모델은 `ssfm-v30 → ssfm-v31 → ssfm-v21` 중 필재가 지원하는 첫 모델을 쓰고,
감정은 그 모델의 `emotions` 목록에 있을 때만 보낸다(없으면 요청 전에 실패 처리). 조회 결과는 `data/typecast_voices.json`에 저장된다.
참고: Typecast 문서는 ssfm-v31을 권장한다. v31로 바꾸려면 `model_preference` 순서를 바꾸면 된다.

## 3. 샘플 6종 만들기

```bash
python generate_samples.py --estimate   # 크레딧만 계산(요청 안 함)
python generate_samples.py              # A01 A02 A03 B01 B02 C01
python generate_samples.py A01 B01      # 일부만
```

| ID | 내용 | 설정 |
|---|---|---|
| A01 | 필재 기본 | 1.05배, 피치 0, normal 0.8 |
| A02 | 필재 장면별 감정 | 대본의 줄별 감정(normal/toneup/tonedown) |
| A03 | 필재 빠른 템포 | 1.2배 |
| B01 | Edge 현수 | ko-KR-HyunsuMultilingualNeural |
| B02 | Edge 인준 | ko-KR-InJoonNeural |
| C01 | MeloTTS | KR 화자 |

결과: `samples/<ID>.wav`, `samples/<ID>.mp3`, `samples/manifest.json`.
실패한 샘플은 `failed`와 이유가 기록되고 파일은 남기지 않는다.

## 4. 비교 대시보드

```bash
python server.py            # http://127.0.0.1:8770
```
- 엔진별 연결 확인(Typecast는 플랜·사용량 표시), 샘플 재생·WAV/MP3 다운로드, 길이·LUFS·크레딧 표시
- 엔진·음성·속도·피치·감정·강도 선택 후 생성(Typecast는 예상 크레딧 확인 창)
- 자연스러움·전달력·발음 1~5점 평가와 메모 → `samples/manifest.json`
- "이 설정을 프리셋으로" → `config/selected_preset.json`
- 서버는 127.0.0.1에서만 열리고, 키는 서버 환경변수에서만 읽는다(브라우저로 보내지 않음).

## 5. 장면별 설정

`scripts/*.json`의 각 줄에 다음을 넣을 수 있다.
```json
{"scene": 2, "text": "…", "emotion": "toneup", "intensity": 1.0, "speed": 1.1, "pitch": -1,
 "twist": true, "pause_before_ms": 600}
```
무음은 `pause_before_ms` → `twist`(500ms) → 장면이 바뀜(350ms) → 같은 장면(200ms) 순서로 정한다.
`emotion: "smart"`는 Typecast Smart Emotion(앞뒤 문장을 문맥으로 전달)이다.

| 공통 설정 | Typecast | Edge TTS | MeloTTS |
|---|---|---|---|
| 속도(배) | `audio_tempo` | `rate` "+5%" | `speed` |
| 피치(반음) | `audio_pitch` | `pitch` "+NHz"(120Hz 기준 근사) | ffmpeg 후처리 |
| 감정·강도 | `emotion_preset`·`emotion_intensity` | 미지원(기록만) | 미지원(기록만) |

## 6. 테스트

```bash
python -m pytest tests -q
```
`tests/mock_typecast.py`는 문서 형식을 흉내 낸 **테스트 전용 가짜 서버**(사인파 반환)다. 요청 형식, 출처 표기,
v30 우선 선택, 미지원 감정 차단, 월 한도·유료 플랜 차단, 401/402/429 처리, -14 LUFS를 확인한다. 샘플 생성에는 쓰지 않는다.

## 7. 접속해야 하는 주소

| 엔진 | 호스트 |
|---|---|
| Typecast | api.typecast.ai |
| Edge TTS | speech.platform.bing.com |
| MeloTTS(최초 1회) | huggingface.co 와 다운로드용 CDN |

## 8. 지켜야 할 것
- 다른 사람의 목소리를 복제하지 않는다(Typecast 클로닝 API는 쓰지 않음).
- 대본에는 공개된 반도체 기술 정보만 쓴다. 사내 공정 조건·협력사 정보는 외부 API로 보내지 않는다.
- Edge TTS 결과물은 비교 테스트에만 쓴다.
- Typecast 요청에는 SDK 출처 표기(`source=api-page`, `generated_by=claude-code`)가 붙는다(`config/presets.json`).
