"""비교 샘플 6종(A01~C01)을 만든다. 실패한 샘플은 이유와 함께 manifest.json에 failed로 남는다.

  python generate_samples.py              # 6종 전부
  python generate_samples.py A01 B01      # 일부만
  python generate_samples.py --estimate   # 생성 없이 Typecast 예상 크레딧만
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from ve.pipeline import Job, estimate, render, update_manifest
from ve.settings import ROOT, default_settings, load_config, load_script


def jobs(cfg: dict) -> list[Job]:
    base, _ = default_settings(cfg)
    pj = cfg["typecast"]["voice_name"]
    hyunsu, injoon = cfg["edge"]["voices"]
    return [
        Job("A01", "필재 기본 설정", "typecast", pj, base),
        Job("A02", "필재 장면별 감정", "typecast", pj, base, per_line_emotion=True),
        Job("A03", "필재 빠른 템포", "typecast", pj, base.with_(speed=1.2)),
        Job("B01", "Edge TTS 현수", "edge", hyunsu, base),
        Job("B02", "Edge TTS 인준", "edge", injoon, base),
        Job("C01", "MeloTTS 한국어", "melo", cfg["melo"]["speaker"], base),
    ]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--script", default=str(ROOT / "scripts" / "semiconductor.json"))
    ap.add_argument("--estimate", action="store_true")
    a = ap.parse_args()
    cfg = load_config()
    _, lines = load_script(Path(a.script))
    todo = [j for j in jobs(cfg) if not a.ids or j.id in a.ids]
    tc = [j for j in todo if j.engine == "typecast"]
    if tc:
        from ve.engines.typecast import TypecastEngine

        need = sum(estimate(j, lines, TypecastEngine(cfg)) for j in tc)
        print(f"Typecast 예상 크레딧: {need}자 ({len(tc)}개 × {need // len(tc)}) / 월 한도 {cfg['typecast']['monthly_credit_limit']:,}")
    if a.estimate:
        return 0
    bad = 0
    for j in todo:
        rec = render(j, lines)
        update_manifest(rec)
        if rec["status"] == "ok":
            print(f"OK   {j.id} {j.label}: {rec['seconds']}초, {rec['lufs']} LUFS → samples/{rec['wav']}, {rec['mp3']}")
        else:
            bad += 1
            print(f"FAIL {j.id} {j.label}: {rec['error']}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
