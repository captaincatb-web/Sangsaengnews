"""필재(Typecast) 내레이션 만들기: 대본 텍스트 → WAV + MP3 (-14 LUFS).

  python make_voice.py 대본.txt                 # 기본: 1.05배, normal 0.8
  python make_voice.py 대본.txt --speed 1.1 --emotion smart
  python make_voice.py 대본.txt --estimate      # 요청 없이 크레딧만 계산

대본 형식(UTF-8 텍스트):
  - 한 줄 = 한 문장(문장 사이 200ms)
  - 빈 줄 = 장면 전환(350ms)
  - 줄 앞에 [반전] = 그 앞에 500ms
  - 줄 앞에 [toneup] / [tonedown] / [happy] / [sad] / [whisper] … = 그 줄만 감정 변경
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from ve.engines.typecast import TypecastEngine
from ve.pipeline import Job, render
from ve.settings import ROOT, Line, default_settings, load_config

TAG = re.compile(r"^\s*\[([^\]]+)\]\s*")


def parse(text: str) -> list[Line]:
    lines, scene = [], 1
    for raw in text.splitlines():
        if not raw.strip():
            if lines and lines[-1].scene == scene:
                scene += 1
            continue
        twist, emotion, s = False, None, raw.strip()
        while (m := TAG.match(s)):
            tag = m.group(1).strip()
            if tag == "반전":
                twist = True
            else:
                emotion = tag.lower()
            s = s[m.end():]
        lines.append(Line(s, scene, twist=twist, emotion=emotion))
    return lines


def main() -> int:
    ap = argparse.ArgumentParser(description="필재 내레이션 만들기")
    ap.add_argument("script", help="대본 텍스트 파일(UTF-8)")
    ap.add_argument("--out", default=str(ROOT / "output"), help="저장 폴더(기본 voice_engine/output)")
    ap.add_argument("--name", help="파일 이름(기본: 대본 파일 이름)")
    ap.add_argument("--speed", type=float)
    ap.add_argument("--pitch", type=int)
    ap.add_argument("--emotion", help="normal, toneup, tonedown, happy, sad, angry, whisper, smart")
    ap.add_argument("--intensity", type=float)
    ap.add_argument("--estimate", action="store_true", help="요청하지 않고 크레딧만 계산")
    a = ap.parse_args()

    cfg = load_config()
    base, _ = default_settings(cfg)
    s = base.with_(speed=a.speed, pitch=a.pitch, emotion=a.emotion, intensity=a.intensity)
    lines = parse(Path(a.script).read_text(encoding="utf-8-sig"))
    for l in lines:  # 줄 태그가 없으면 전체 감정 사용
        l.emotion = l.emotion or s.emotion
    if not lines:
        print("대본이 비어 있습니다")
        return 1
    need = sum(len(l.text) for l in lines)
    print(f"{len(lines)}문장, 장면 {lines[-1].scene}개, 예상 {need} 크레딧(1글자=1크레딧)")
    if a.estimate:
        return 0

    eng = TypecastEngine(cfg)
    name = a.name or Path(a.script).stem
    job = Job(name, f"필재 {name}", "typecast", cfg["typecast"]["voice_name"], s, per_line_emotion=True)
    rec = render(job, lines, Path(a.out), engine=eng, cfg=cfg)
    if rec["status"] != "ok":
        print(f"실패: {rec['error']}")
        if "UNUSUAL_ACTIVITY" in rec["error"]:
            print("→ 재시도하지 마세요. Typecast 지원팀에 문의하세요.")
        return 1
    timing = Path(a.out) / f"{name}.json"  # 문장별 길이·무음(영상 자막·장면 맞춤용)
    timing.write_text(json.dumps({"seconds": rec["seconds"], "lines": [
        {"text": l["text"], "pause_before_ms": l["pause_before_ms"], "seconds": l["seconds"]} for l in rec["lines"]]},
        ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"완료: {Path(a.out) / rec['wav']} / {rec['mp3']} / {timing.name}  ({rec['seconds']}초, {rec['lufs']} LUFS, {rec['credits']} 크레딧)")
    print("※ 무료 플랜 음성은 상업적 이용 불가, 출처 표기 필수(typecast.ai/guideline)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
