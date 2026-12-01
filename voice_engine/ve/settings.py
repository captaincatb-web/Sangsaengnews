"""공통 음성 설정과 프리셋. 엔진별 단위 변환은 각 엔진 모듈이 맡는다."""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field, replace
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "config" / "presets.json"
DATA = ROOT / "data"
SAMPLES = ROOT / "samples"


def load_config() -> dict:
    return json.loads(CONFIG.read_text(encoding="utf-8"))


@dataclass(frozen=True)
class VoiceSettings:
    """엔진에 상관없는 공통 단위: 속도(배), 피치(반음), 감정 이름, 감정 강도(0~2)."""
    speed: float = 1.05
    pitch: int = 0
    emotion: str = "normal"
    intensity: float = 0.8

    def validate(self) -> "VoiceSettings":
        if not 0.5 <= self.speed <= 2.0:
            raise ValueError(f"속도는 0.5~2.0배: {self.speed}")
        if not -12 <= int(self.pitch) <= 12 or int(self.pitch) != self.pitch:
            raise ValueError(f"피치는 -12~12 반음(정수): {self.pitch}")
        if not 0.0 <= self.intensity <= 2.0:
            raise ValueError(f"감정 강도는 0.0~2.0: {self.intensity}")
        return self

    def with_(self, **kw) -> "VoiceSettings":
        return replace(self, **{k: v for k, v in kw.items() if v is not None}).validate()

    def as_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class Pauses:
    sentence_ms: int = 200
    scene_ms: int = 350
    twist_ms: int = 500


@dataclass
class Line:
    """대본 한 줄. scene이 바뀌면 장면 간 무음, twist면 그 앞에 반전 무음을 넣는다.
    speed·pitch·emotion·intensity·pause_before_ms가 있으면 이 줄만 덮어쓴다."""
    text: str
    scene: int = 1
    twist: bool = False
    speed: float | None = None
    pitch: int | None = None
    emotion: str | None = None
    intensity: float | None = None
    pause_before_ms: int | None = None
    extra: dict = field(default_factory=dict)

    @classmethod
    def from_dict(cls, d: dict) -> "Line":
        known = {k: d[k] for k in ("text", "scene", "twist", "speed", "pitch", "emotion", "intensity",
                                   "pause_before_ms") if k in d}
        return cls(**known, extra={k: v for k, v in d.items() if k not in known})


def default_settings(cfg: dict | None = None) -> tuple[VoiceSettings, Pauses]:
    d = (cfg or load_config())["default"]
    return (VoiceSettings(d["speed"], d["pitch"], d["emotion"], d["intensity"]).validate(),
            Pauses(d["pause_sentence_ms"], d["pause_scene_ms"], d["pause_twist_ms"]))


def pause_before(lines: list[Line], i: int, p: Pauses) -> int:
    if i == 0:
        return 0
    if lines[i].pause_before_ms is not None:
        return int(lines[i].pause_before_ms)
    if lines[i].twist:
        return p.twist_ms
    return p.scene_ms if lines[i].scene != lines[i - 1].scene else p.sentence_ms


def load_script(path: Path) -> tuple[dict, list[Line]]:
    s = json.loads(Path(path).read_text(encoding="utf-8"))
    return s, [Line.from_dict(x) for x in s["lines"]]
