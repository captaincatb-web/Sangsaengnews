"""Engine B: Edge TTS(edge-tts, GPL-3.0). Microsoft가 상업적 이용 권한을 확인하지 않아 비교 테스트 전용.

단위 변환: 속도 1.05배 → rate "+5%", 피치(반음) → "+NHz"(기준 음높이에서 Hz로 근사).
감정은 지원하지 않는다(edge-tts는 SSML 스타일을 보낼 수 없음) → ignored로 기록.
"""
from __future__ import annotations

import asyncio
import os
import tempfile
from pathlib import Path

from .. import audio
from ..settings import load_config
from .base import Engine, EngineUnavailable, Status, SynthResult


def rate_str(speed: float) -> str:
    return f"{round((speed - 1) * 100):+d}%"


def pitch_hz(semitones: int, base_hz: float) -> str:
    return f"{round(base_hz * (2 ** (semitones / 12) - 1)):+d}Hz"


class EdgeEngine(Engine):
    key = "edge"
    label = "Edge TTS"
    license_note = "비교 테스트 전용: Microsoft가 edge-tts 결과물의 상업적 이용 권한을 공식 확인하지 않음. 상업용은 Azure AI Speech."
    commercial_ok = None

    def __init__(self, cfg: dict | None = None):
        self.cfg = (cfg or load_config())["edge"]
        self.proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or None
        self._voices = None

    def _run(self, coro):
        try:
            return asyncio.run(asyncio.wait_for(coro, timeout=60))
        except ImportError as e:
            raise EngineUnavailable("edge-tts 미설치(pip install edge-tts)") from e
        except Exception as e:  # aiohttp 오류, 시간 초과 등
            raise EngineUnavailable(f"Edge TTS 접속 실패({type(e).__name__}): speech.platform.bing.com 허용 필요") from e

    def list_voices(self) -> list[dict]:
        if self._voices is None:
            import edge_tts

            vs = self._run(edge_tts.list_voices(proxy=self.proxy))
            self._voices = [{"voice_id": v["ShortName"], "gender": v.get("Gender"), "locale": v.get("Locale")}
                            for v in vs if v.get("Locale", "").startswith("ko-")]
        return self._voices

    def check(self) -> Status:
        try:
            have = {v["voice_id"] for v in self.list_voices()}
        except EngineUnavailable as e:
            return Status(False, str(e))
        missing = [v for v in self.cfg["voices"] if v not in have]
        return Status(not missing, f"없는 음성: {missing}" if missing else "사용 가능",
                      {"korean_voices": sorted(have)})

    def synth(self, text, voice, s, out_wav, context=None):
        import edge_tts

        s = s.validate()
        if voice not in {v["voice_id"] for v in self.list_voices()}:
            raise EngineUnavailable(f"Edge TTS에 '{voice}' 음성이 없음(실행 시 목록 기준)")
        applied = {"voice": voice, "rate": rate_str(s.speed), "pitch": pitch_hz(int(s.pitch), self.cfg["pitch_base_hz"])}
        with tempfile.TemporaryDirectory() as d:
            mp3 = Path(d) / "edge.mp3"
            c = edge_tts.Communicate(text, voice, rate=applied["rate"], pitch=applied["pitch"], proxy=self.proxy)
            self._run(c.save(str(mp3)))
            if not mp3.exists() or mp3.stat().st_size == 0:
                raise EngineUnavailable("Edge TTS가 오디오를 돌려주지 않음")
            audio.to_pcm_wav(mp3, out_wav)
        ignored = [f"emotion={s.emotion}", f"intensity={s.intensity}"]
        return SynthResult(out_wav, applied, ignored)
