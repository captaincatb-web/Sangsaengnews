"""오디오 후처리: 무음 이어 붙이기, 피치 이동, -14 LUFS 정규화, WAV/MP3 저장 (ffmpeg 사용)."""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import wave
from pathlib import Path

SR = 44100


def _ff(*args: str) -> subprocess.CompletedProcess:
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg가 없습니다(apt install ffmpeg)")
    # ffmpeg 출력은 UTF-8(윈도우 기본 cp949로 읽으면 한글 경로에서 깨짐)
    return subprocess.run(["ffmpeg", "-hide_banner", "-y", *args], capture_output=True, text=True,
                          encoding="utf-8", errors="replace", check=False)


def to_pcm_wav(src: Path, dst: Path) -> Path:
    """어떤 입력이든 44.1kHz 16bit 모노 WAV로 맞춘다."""
    r = _ff("-v", "error", "-i", str(src), "-ac", "1", "-ar", str(SR), "-sample_fmt", "s16", str(dst))
    if r.returncode or not dst.exists():
        raise RuntimeError(f"오디오 변환 실패: {src.name}: {r.stderr.strip()[:300]}")
    return dst


def duration(path: Path) -> float:
    with wave.open(str(path)) as w:
        return w.getnframes() / w.getframerate()


def pitch_shift(src: Path, dst: Path, semitones: int) -> Path:
    """길이를 유지한 채 반음 단위로 피치를 옮긴다(엔진이 피치를 지원하지 않을 때만 사용)."""
    if not semitones:
        shutil.copy(src, dst)
        return dst
    ratio = 2 ** (semitones / 12)
    tempo, chain = 1 / ratio, []
    while tempo < 0.5 or tempo > 2.0:  # atempo는 0.5~2.0만 받는다
        step = 0.5 if tempo < 0.5 else 2.0
        chain.append(f"atempo={step}")
        tempo /= step
    chain.append(f"atempo={tempo:.6f}")
    af = f"asetrate={SR}*{ratio:.6f},aresample={SR}," + ",".join(chain)
    r = _ff("-v", "error", "-i", str(src), "-af", af, "-ac", "1", "-ar", str(SR), "-sample_fmt", "s16", str(dst))
    if r.returncode:
        raise RuntimeError(f"피치 이동 실패: {r.stderr.strip()[:300]}")
    return dst


def concat_with_pauses(clips: list[Path], pauses_ms: list[int], dst: Path) -> Path:
    """clips[i] 앞에 pauses_ms[i]만큼 무음을 넣고 이어 붙인다(모두 같은 포맷 WAV)."""
    frames = b""
    for clip, ms in zip(clips, pauses_ms):
        with wave.open(str(clip)) as w:
            if (w.getframerate(), w.getnchannels(), w.getsampwidth()) != (SR, 1, 2):
                raise RuntimeError(f"포맷이 다름: {clip.name}")
            frames += b"\x00\x00" * int(SR * ms / 1000) + w.readframes(w.getnframes())
    with wave.open(str(dst), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(frames)
    return dst


def measure_lufs(path: Path) -> float | None:
    r = _ff("-i", str(path), "-af", "loudnorm=print_format=json", "-f", "null", "-")
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S)
    return float(json.loads(m.group(0))["input_i"]) if m else None


def loudnorm(src: Path, dst: Path, target: float = -14.0) -> Path:
    """EBU R128 2-pass 정규화."""
    r = _ff("-i", str(src), "-af", f"loudnorm=I={target}:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-")
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S)
    if not m:
        raise RuntimeError(f"음량 측정 실패: {r.stderr.strip()[-300:]}")
    j = json.loads(m.group(0))
    af = (f"loudnorm=I={target}:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
          f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
    r = _ff("-v", "error", "-i", str(src), "-af", af, "-ar", str(SR), "-ac", "1", "-sample_fmt", "s16", str(dst))
    if r.returncode or not dst.exists():
        raise RuntimeError(f"음량 정규화 실패: {r.stderr.strip()[:300]}")
    return dst


def to_mp3(src: Path, dst: Path) -> Path:
    r = _ff("-v", "error", "-i", str(src), "-codec:a", "libmp3lame", "-b:a", "192k", str(dst))
    if r.returncode or not dst.exists():
        raise RuntimeError(f"MP3 변환 실패: {r.stderr.strip()[:300]}")
    return dst
