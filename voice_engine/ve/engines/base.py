"""엔진 공통 인터페이스."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from ..settings import VoiceSettings


class EngineUnavailable(RuntimeError):
    """설치·네트워크·키 문제로 엔진을 쓸 수 없음."""


class GenerationBlocked(RuntimeError):
    """크레딧 한도·과금 위험 등 정책 때문에 생성을 막음(요청을 보내지 않음)."""


@dataclass
class Status:
    ok: bool
    reason: str = ""
    detail: dict = field(default_factory=dict)


@dataclass
class SynthResult:
    path: Path                      # 44.1kHz 16bit 모노 WAV
    applied: dict                   # 엔진에 실제로 보낸 값(단위 변환 후)
    ignored: list[str] = field(default_factory=list)   # 엔진이 지원하지 않아 반영하지 못한 설정
    credits: int = 0


class Engine:
    key = ""          # "typecast" / "edge" / "melo"
    label = ""
    license_note = ""  # 결과물 이용 조건(매니페스트에 기록)
    commercial_ok: bool | None = None  # True/False/None(미확인)

    def check(self) -> Status:
        raise NotImplementedError

    def list_voices(self) -> list[dict]:
        raise NotImplementedError

    def estimate_credits(self, text: str) -> int:
        return 0

    def synth(self, text: str, voice: str, s: VoiceSettings, out_wav: Path, context: dict | None = None) -> SynthResult:
        raise NotImplementedError
