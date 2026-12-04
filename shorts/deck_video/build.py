"""HTML 발표자료를 장면별로 녹화해 세로 쇼츠를 만든다(내레이션·자막 포함).

  cd ~/MoneyPrinterTurbo && uv run python <repo>/shorts/deck_video/build.py SPEC --deck DECK.html [옵션]

  음성: 기본은 로컬 Supertonic. 다른 곳(예: Typecast 필재, voice_engine/make_voice.py)에서 만든
        음성을 쓰려면 --audio 음성.wav --timing 음성.json (make_voice.py가 함께 만드는 문장별 길이 파일)
  --credit "목소리: Typecast …"  화면 왼쪽 아래에 출처 표기

SPEC(json): {"topic", "voice", "speed", "lines": [{"text", "say"?, "scene"}]}
scene 이름은 wrap.html의 SCENES에 정의한다.
"""
import argparse
import bisect
import functools
import http.server
import json
import shutil
import subprocess
import sys
import threading
import wave
from pathlib import Path
from urllib.parse import quote

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import make_short as m  # noqa: E402

FONT_DIR = m.ASSETS / "fonts"
FONTS = ["Pretendard-SemiBold.otf", "Pretendard-Bold.otf", "Pretendard-ExtraBold.otf", "Pretendard-Black.otf"]


def tts_supertonic(spec, texts, says, work):
    tts = m.LocalTTS(int(spec["voice"]))
    asr = m.ASR.load()
    clips = []
    for i, s in enumerate(says):
        best, best_sc = None, -1
        for _ in range(4):
            c = tts.synth(s, float(spec["speed"]), work, i)
            sc = asr.score(c, s) if asr else 1.0
            if sc > best_sc:
                best, best_sc = c, sc
            if sc >= 0.9:
                break
        clips.append(best)
        print(f"{i + 1:2d} {best_sc:.2f} {len(best) / m.SR:5.2f}s {texts[i]}", flush=True)
    m.LEAD, m.GAP, m.TAIL = 0.3, 0.32, 1.2
    starts, bounds, total, voice = m.build_timeline(clips)
    m.write_wav(work / "voice.wav", voice)
    durs = [len(c) / m.SR for c in clips]
    return starts, durs, bounds, total


def external_audio(audio: Path, timing: Path, n: int, work: Path, lead=0.3, tail=1.2):
    """다른 엔진으로 만든 음성(문장 사이 무음 포함)과 문장별 길이를 받아 타임라인을 만든다."""
    t = json.loads(timing.read_text(encoding="utf-8"))
    lines = t["lines"]
    if len(lines) != n:
        raise SystemExit(f"문장 수가 다름: 음성 {len(lines)}개, 대본 {n}개")
    src = work / "ext.wav"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(audio), "-ac", "1", "-ar", str(m.SR), "-sample_fmt", "s16",
                    str(src)], check=True)
    with wave.open(str(src)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    real = len(x) / m.SR
    est = sum(l["pause_before_ms"] / 1000 + l["seconds"] for l in lines)
    if abs(real - est) > 0.3:
        raise SystemExit(f"음성 길이({real:.2f}s)와 타이밍 파일({est:.2f}s)이 맞지 않음")
    starts, durs, t0 = [], [], lead
    for l in lines:
        t0 += l["pause_before_ms"] / 1000
        starts.append(t0)
        durs.append(l["seconds"])
        t0 += l["seconds"]
    total = lead + real + tail
    voice = np.concatenate([np.zeros(int(lead * m.SR), np.float32), x, np.zeros(int(tail * m.SR), np.float32)])
    m.write_wav(work / "voice.wav", voice)
    bounds = [0.0] + [(starts[i - 1] + durs[i - 1] + starts[i]) / 2 for i in range(1, n)] + [total]
    return starts, durs, bounds, total


class _Clips:  # write_srt는 길이만 쓰므로 문장 길이만큼의 가짜 배열을 넘긴다
    def __init__(self, sec):
        self.n = int(sec * m.SR)

    def __len__(self):
        return self.n


def serve(web: Path) -> tuple[http.server.ThreadingHTTPServer, str]:
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    h = functools.partial(Quiet, directory=str(web))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("spec")
    ap.add_argument("--deck", required=True, help="녹화할 발표자료 HTML")
    ap.add_argument("--out", help="출력 폴더(기본: spec 옆 <spec 이름>)")
    ap.add_argument("--audio")
    ap.add_argument("--timing")
    ap.add_argument("--credit", default="")
    ap.add_argument("--name")
    a = ap.parse_args()

    spec_path = Path(a.spec)
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    out = Path(a.out) if a.out else spec_path.parent / spec_path.stem
    work = out / "work"
    work.mkdir(parents=True, exist_ok=True)
    lines = spec["lines"]
    texts = [x["text"] for x in lines]
    says = [x.get("say", x["text"]) for x in lines]

    if a.audio:
        starts, durs, bounds, total = external_audio(Path(a.audio), Path(a.timing), len(lines), work)
    else:
        starts, durs, bounds, total = tts_supertonic(spec, texts, says, work)
    m.SUB["max_chars"] = 14
    m.write_srt(work / "subtitle.srt", texts, starts, [_Clips(d) for d in durs])
    tl = [{"scene": x["scene"], "t0": round(bounds[i], 3), "t1": round(bounds[i + 1], 3)} for i, x in enumerate(lines)]
    (work / "timeline.json").write_text(json.dumps(tl), encoding="utf-8")
    print(f"총 길이 {total:.1f}s", flush=True)

    # 화면: 발표자료를 실시간 녹화
    web = work / "web"
    web.mkdir(exist_ok=True)
    shutil.copy(HERE / "wrap.html", web / "wrap.html")
    shutil.copy(a.deck, web / "deck.html")
    for f in FONTS:
        shutil.copy(FONT_DIR / f, web / f)
    srv, url = serve(web)
    frames_dir = work / "frames"
    shutil.rmtree(frames_dir, ignore_errors=True)
    env = {**__import__("os").environ, "WRAP_URL": f"{url}/wrap.html?credit={quote(a.credit)}",
           "NO_PROXY": "127.0.0.1,localhost", "no_proxy": "127.0.0.1,localhost"}
    subprocess.run(["node", str(HERE / "record.js"), str(work / "timeline.json"), str(frames_dir)], check=True, env=env)
    srv.shutdown()
    meta = json.loads((frames_dir / "frames.json").read_text())
    ts = [t - meta["start"] for t, _ in meta["frames"]]
    names = [n for _, n in meta["frames"]]
    fps, nfr = 30, int(np.ceil(total * 30))
    lst = []
    for k in range(nfr):
        n = names[max(0, bisect.bisect_right(ts, k / fps) - 1)]
        if lst and lst[-1][0] == n:
            lst[-1][1] += 1
        else:
            lst.append([n, 1])
    concat = frames_dir / "list.txt"
    concat.write_text("".join(f"file '{n}'\nduration {c / fps:.5f}\n" for n, c in lst) + f"file '{lst[-1][0]}'\n")
    visual = work / "visual.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat), "-vf",
                    f"fps={fps},format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "medium", str(visual)], check=True)

    final = out / f"{a.name or m.slugify(spec['topic'])}.mp4"
    m.compose(visual, work / "voice.wav", work / "subtitle.srt", final, spec["topic"],
              style={"font": "Pretendard-ExtraBold.otf", "font_size": 64, "stroke_width": 4, "custom_position": 66.5})
    m.contact_sheet(final, out / "sheet.jpg", interval=4.0, cols=6, font=str(m.MPT_DIR / "resource/fonts/Pretendard-ExtraBold.otf"))
    print("영상:", final, m.probe(final))


if __name__ == "__main__":
    main()
