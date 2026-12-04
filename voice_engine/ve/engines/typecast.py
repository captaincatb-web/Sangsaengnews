"""Engine A: Typecast 공식 Python SDK(typecast-python).

- 음성은 GET /v3/voices 결과에서 한국어 이름이 정확히 일치하는 것만 쓴다(voice_id를 추측하지 않음).
- 모델은 설정의 우선순위(ssfm-v30 → v31 → v21) 중 그 음성이 지원하는 첫 모델.
- 감정은 그 음성·모델의 emotions 목록에 있을 때만 보낸다. "smart"는 앞뒤 문장을 넣는 Smart Emotion.
- 요청 전 크레딧 한도·플랜을 확인하고, 문제가 있으면 요청하지 않는다.
"""
from __future__ import annotations

import json
import os
import tempfile
import threading
from pathlib import Path

from .. import audio
from ..credits import CreditLedger
from ..settings import DATA, VoiceSettings, load_config
from .base import Engine, EngineUnavailable, GenerationBlocked, Status, SynthResult

ERRORS = {
    400: "요청 형식 오류", 401: "API 키가 없거나 잘못됨", 402: "크레딧 부족",
    403: "접근 거부(구형 Starter 키, 휴면 계정, 키 복사 시 공백 등 확인)",
    404: "음성 또는 모델을 찾을 수 없음", 422: "입력값 검증 실패", 429: "요청 한도 초과(잠시 후 다시)", 500: "Typecast 서버 오류",
}
_ONE_AT_A_TIME = threading.Semaphore(1)  # 무료 플랜 동시 2건보다 낮게 유지


class TypecastEngine(Engine):
    key = "typecast"
    label = "Typecast"
    license_note = "무료 플랜: 상업적 이용 불가, 출처 표기 필수(typecast.ai/guideline). 유료 플랜은 요금제 조건 확인."
    commercial_ok = False

    def __init__(self, cfg: dict | None = None, host: str | None = None):
        self.cfg = (cfg or load_config())["typecast"]
        self.host = host or os.environ.get("TYPECAST_API_HOST")  # 테스트용 대체 서버
        self.ledger = CreditLedger(monthly_limit=int(self.cfg["monthly_credit_limit"]))
        self.cache = DATA / "typecast_voices.json"
        self._client = None
        self._resolved: dict[str, dict] = {}

    # ------------------------------------------------------------ 연결
    def client(self):
        if self._client is None:
            if not os.environ.get("TYPECAST_API_KEY"):
                raise EngineUnavailable("환경변수 TYPECAST_API_KEY가 없습니다")
            try:
                from typecast import Typecast
            except ImportError as e:
                raise EngineUnavailable("typecast-python 미설치(pip install typecast-python)") from e
            a = self.cfg.get("attribution", {})
            self._client = Typecast(host=self.host, source=a.get("source"), generated_by=a.get("generated_by"))
        return self._client

    def _call(self, fn, *args):
        from typecast.exceptions import TypecastError
        import requests

        try:
            return fn(*args)
        except TypecastError as e:
            msg = ERRORS.get(e.status_code or 0, "API 오류")
            raw = str(e.message)
            body = raw[raw.find("{"):] if "{" in raw else ""
            try:
                j = json.loads(body)
                code = j.get("error_code")
                if code == "UNUSUAL_ACTIVITY_DETECTED":
                    msg = "무료 계정 이상 사용 감지로 차단됨(재시도 중지, Typecast 지원팀 문의 또는 다른 네트워크에서 실행)"
                raw = f"{code}: {j.get('message', '')}" if code else raw
            except ValueError:
                pass
            raise EngineUnavailable(f"Typecast {e.status_code} {msg}: {raw[:300]}") from e
        except requests.RequestException as e:
            raise EngineUnavailable(f"Typecast 접속 실패({type(e).__name__}): 네트워크에서 api.typecast.ai 허용 필요") from e

    def subscription(self) -> dict:
        r = self._call(self.client().get_my_subscription)
        return r.model_dump(mode="json")

    def check(self) -> Status:
        try:
            sub = self.subscription()
        except EngineUnavailable as e:
            return Status(False, str(e))
        g = self.ledger.guard(0, sub)
        return Status(g["allowed"], g["reason"] or "사용 가능", {"subscription": sub, "credits": g})

    # ------------------------------------------------------------ 음성
    def list_voices(self, refresh: bool = False) -> list[dict]:
        if self.cache.exists() and not refresh:
            return json.loads(self.cache.read_text(encoding="utf-8"))["voices"]
        voices = [v.model_dump(mode="json") for v in self._call(self.client().voices_v3)]
        self.cache.parent.mkdir(parents=True, exist_ok=True)
        self.cache.write_text(json.dumps({"voices": voices}, ensure_ascii=False, indent=1), encoding="utf-8")
        return voices

    def resolve(self, name: str) -> dict:
        """한국어 표시 이름이 정확히 같은 음성 하나를 찾고, 상세 API로 다시 확인한다."""
        if name in self._resolved:
            return self._resolved[name]
        hits = [v for v in self.list_voices() if (v.get("voice_name") or {}).get("kor") == name]
        if not hits:
            hits = [v for v in self.list_voices(refresh=True) if (v.get("voice_name") or {}).get("kor") == name]
        if len(hits) != 1:
            near = [v["voice_name"] for v in self.list_voices() if name in json.dumps(v.get("voice_name"), ensure_ascii=False)]
            raise EngineUnavailable(f"'{name}' 음성이 {len(hits)}개 검색됨(정확히 1개여야 함). 비슷한 이름: {near[:5]}")
        detail = self._call(self.client().voice_v3, hits[0]["voice_id"]).model_dump(mode="json")
        self._resolved[name] = detail
        return detail

    def pick_model(self, voice: dict) -> tuple[str, list[str]]:
        supported = {m["version"]: m.get("emotions", []) for m in voice.get("models", [])}
        for m in self.cfg["model_preference"]:
            if m in supported:
                return m, supported[m]
        raise EngineUnavailable(f"{voice['voice_name']} 음성이 설정한 모델을 지원하지 않음: {list(supported)}")

    def estimate_credits(self, text: str) -> int:
        return len(text)  # 요금 페이지: 1글자 = 1크레딧

    # ------------------------------------------------------------ 생성
    def build_request(self, text: str, voice: dict, s: VoiceSettings, context: dict | None = None):
        from typecast.models import Output, PresetPrompt, SmartPrompt, TTSRequest

        model, emotions = self.pick_model(voice)
        if s.emotion == "smart":
            if model == "ssfm-v21":
                raise GenerationBlocked("Smart Emotion은 ssfm-v30/v31 전용")
            prompt = SmartPrompt(previous_text=(context or {}).get("previous_text"),
                                 next_text=(context or {}).get("next_text"))
        else:
            if s.emotion not in emotions:
                raise GenerationBlocked(f"'{s.emotion}' 감정은 이 음성의 {model}에서 지원하지 않음. 지원: {emotions}")
            prompt = PresetPrompt(emotion_preset=s.emotion, emotion_intensity=float(s.intensity))
        return TTSRequest(voice_id=voice["voice_id"], text=text, model=model, language=self.cfg["language"],
                          prompt=prompt, output=Output(audio_pitch=int(s.pitch), audio_tempo=float(s.speed),
                                                       audio_format="wav"))

    def synth(self, text, voice, s, out_wav, context=None):
        s = s.validate()
        v = self.resolve(voice)
        req = self.build_request(text, v, s, context)
        need = self.estimate_credits(text)
        with _ONE_AT_A_TIME:
            g = self.ledger.guard(need, self.subscription())
            if not g["allowed"]:
                raise GenerationBlocked(g["reason"])
            resp = self._call(self.client().text_to_speech, req)
            if not resp.audio_data:
                raise EngineUnavailable("Typecast 응답에 오디오가 없음")
            self.ledger.record(need, f"{v['voice_id']} {req.model.value if hasattr(req.model, 'value') else req.model}: {text[:20]}")
        with tempfile.NamedTemporaryFile(suffix="." + resp.format, delete=False) as f:
            f.write(resp.audio_data)
        try:
            audio.to_pcm_wav(Path(f.name), out_wav)
        finally:
            os.unlink(f.name)
        applied = req.model_dump(mode="json", exclude_none=True)
        applied.pop("text", None)
        return SynthResult(out_wav, applied, credits=need)
