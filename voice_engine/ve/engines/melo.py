"""Engine C: MeloTTS(MIT, myshell-ai) 한국어 로컬 합성. 외부 API 없이 CPU에서 실행.

설치는 공식 저장소에서 한다(README). 처음 실행할 때 Hugging Face에서
myshell-ai/MeloTTS-Korean 모델과 kykim/bert-kor-base를 내려받는다.
피치는 MeloTTS가 지원하지 않아 ffmpeg 후처리로 옮기고, 감정은 지원하지 않는다.
"""
from __future__ import annotations

import tempfile
import threading
from pathlib import Path

from .. import audio
from ..settings import load_config
from .base import Engine, EngineUnavailable, Status, SynthResult

_LOAD = threading.Lock()


class MeloEngine(Engine):
    key = "melo"
    label = "MeloTTS"
    license_note = "MIT(코드·모델). 의존 모델 kykim/bert-kor-base 라이선스는 Hugging Face 모델 카드에서 별도 확인."
    commercial_ok = True

    def __init__(self, cfg: dict | None = None):
        self.cfg = (cfg or load_config())["melo"]
        self._tts = None

    def model(self):
        with _LOAD:
            if self._tts is None:
                try:
                    from melo.api import TTS
                except ImportError as e:
                    raise EngineUnavailable("MeloTTS 미설치(README의 설치 방법 참고)") from e
                try:
                    self._tts = TTS(language=self.cfg["language"], device=self.cfg["device"])
                except Exception as e:  # 모델 다운로드 실패 등
                    raise EngineUnavailable(f"MeloTTS 모델 준비 실패({type(e).__name__}): huggingface.co 허용 필요") from e
        return self._tts

    def check(self) -> Status:
        try:
            spk = list(self.model().hps.data.spk2id.keys())
        except EngineUnavailable as e:
            return Status(False, str(e))
        return Status(True, "사용 가능", {"speakers": spk})

    def list_voices(self) -> list[dict]:
        return [{"voice_id": k} for k in self.model().hps.data.spk2id.keys()]

    def synth(self, text, voice, s, out_wav, context=None):
        s = s.validate()
        tts = self.model()
        spk = tts.hps.data.spk2id.get(voice)
        if spk is None:
            raise EngineUnavailable(f"MeloTTS에 '{voice}' 화자가 없음: {list(tts.hps.data.spk2id)}")
        with tempfile.TemporaryDirectory() as d:
            raw = Path(d) / "melo.wav"
            tts.tts_to_file(text, spk, str(raw), speed=float(s.speed), quiet=True)
            pcm = audio.to_pcm_wav(raw, Path(d) / "pcm.wav")
            audio.pitch_shift(pcm, out_wav, int(s.pitch))
        applied = {"speaker": voice, "speed": float(s.speed), "pitch_postprocess_semitones": int(s.pitch)}
        return SynthResult(out_wav, applied, [f"emotion={s.emotion}", f"intensity={s.intensity}"])
