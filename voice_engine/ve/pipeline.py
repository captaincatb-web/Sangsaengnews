"""대본 → 문장별 합성 → 무음 삽입 → -14 LUFS → WAV/MP3. 결과가 실제로 없으면 실패로 기록한다."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import shutil
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

from . import audio
from .engines import EngineUnavailable, GenerationBlocked, SynthResult, get_engine
from .settings import SAMPLES, Line, Pauses, VoiceSettings, default_settings, load_config, pause_before


@dataclass
class Job:
    id: str
    label: str
    engine: str
    voice: str
    settings: VoiceSettings
    per_line_emotion: bool = False   # 대본의 줄별 emotion 사용 여부
    overrides: dict = field(default_factory=dict)  # 모든 줄에 덮어쓸 값


def line_settings(job: Job, line: Line) -> VoiceSettings:
    s = job.settings
    kw = {k: getattr(line, k) for k in ("speed", "pitch", "intensity")}
    if job.per_line_emotion:
        kw["emotion"] = line.emotion
    kw.update(job.overrides)
    return s.with_(**kw)


def estimate(job: Job, lines: list[Line], engine=None) -> int:
    eng = engine or get_engine(job.engine)
    return sum(eng.estimate_credits(l.text) for l in lines)


def render(job: Job, lines: list[Line], out_dir: Path = SAMPLES, pauses: Pauses | None = None,
           engine=None, cfg: dict | None = None) -> dict:
    cfg = cfg or load_config()
    pauses = pauses or default_settings(cfg)[1]
    target = float(cfg["default"]["target_lufs"])
    eng = engine or get_engine(job.engine, cfg)
    rec = {"id": job.id, "label": job.label, "engine": job.engine, "voice": job.voice,
           "settings": job.settings.as_dict(), "license": eng.license_note, "commercial_ok": eng.commercial_ok,
           "created": dt.datetime.now().isoformat(timespec="seconds"), "status": "failed", "lines": []}
    out_dir.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix=f"{job.id}_"))
    try:
        clips, gaps = [], []
        for i, line in enumerate(lines):
            s = line_settings(job, line)
            ctx = {"previous_text": lines[i - 1].text if i else None,
                   "next_text": lines[i + 1].text if i + 1 < len(lines) else None}
            # 문장 단위 캐시: 뒤 단계에서 실패해도 같은 문장을 다시 요청(과금)하지 않는다
            key = hashlib.sha1(json.dumps([job.engine, job.voice, line.text, s.as_dict(),
                                           ctx if s.emotion == "smart" else None],
                                          ensure_ascii=False).encode()).hexdigest()[:16]
            cached = out_dir / ".cache" / f"{key}.wav"
            if cached.exists():
                shutil.copy(cached, work / f"{i:02d}.wav")
                r = SynthResult(work / f"{i:02d}.wav", {"cached": cached.name})
            else:
                r = eng.synth(line.text, job.voice, s, work / f"{i:02d}.wav", ctx)
                if not r.path.exists() or audio.duration(r.path) <= 0.05:
                    raise EngineUnavailable(f"{i + 1}번 문장 오디오가 비어 있음")
                cached.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(r.path, cached)
            clips.append(r.path)
            gaps.append(pause_before(lines, i, pauses))
            rec["lines"].append({"text": line.text, "settings": s.as_dict(), "applied": r.applied,
                                 "ignored": r.ignored, "credits": r.credits, "pause_before_ms": gaps[-1],
                                 "seconds": round(audio.duration(r.path), 2)})
        raw = audio.concat_with_pauses(clips, gaps, work / "joined.wav")
        wav = audio.loudnorm(raw, out_dir / f"{job.id}.wav", target)
        mp3 = audio.to_mp3(wav, out_dir / f"{job.id}.mp3")
        rec.update(status="ok", wav=wav.name, mp3=mp3.name, seconds=round(audio.duration(wav), 2),
                   lufs=audio.measure_lufs(wav), credits=sum(l["credits"] for l in rec["lines"]))
    except (EngineUnavailable, GenerationBlocked, ValueError, RuntimeError) as e:
        rec["error"] = str(e)
        for ext in ("wav", "mp3"):  # 실패했는데 예전 파일이 남아 성공처럼 보이지 않게
            (out_dir / f"{job.id}.{ext}").unlink(missing_ok=True)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return rec


def update_manifest(rec: dict, out_dir: Path = SAMPLES) -> dict:
    p = out_dir / "manifest.json"
    m = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"samples": {}}
    old = m["samples"].get(rec["id"], {})
    rec["ratings"] = old.get("ratings", {})
    m["samples"][rec["id"]] = rec
    p.write_text(json.dumps(m, ensure_ascii=False, indent=2), encoding="utf-8")
    return m
