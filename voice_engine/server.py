"""로컬 음성 비교 대시보드 백엔드. 127.0.0.1에서만 열리고, API 키는 이 프로세스의 환경변수에서만 읽는다.

  TYPECAST_API_KEY=... python server.py      → http://127.0.0.1:8770
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import mimetypes
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

from generate_samples import jobs as default_jobs
from ve.credits import CreditLedger
from ve.engines import ENGINES, get_engine
from ve.pipeline import Job, estimate, render, update_manifest
from ve.settings import ROOT, SAMPLES, VoiceSettings, default_settings, load_config, load_script

SCRIPT = ROOT / "scripts" / "semiconductor.json"
PRESET_OUT = ROOT / "config" / "selected_preset.json"
_GEN = threading.Lock()  # 생성은 한 번에 하나


def manifest() -> dict:
    p = SAMPLES / "manifest.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"samples": {}}


def save_manifest(m: dict) -> None:
    (SAMPLES / "manifest.json").write_text(json.dumps(m, ensure_ascii=False, indent=2), encoding="utf-8")


class App:
    def __init__(self, cfg: dict):
        self.cfg = cfg
        self.engines = {k: get_engine(k, cfg) for k in ENGINES}

    def state(self) -> dict:
        _, lines = load_script(SCRIPT)
        led = CreditLedger(monthly_limit=int(self.cfg["typecast"]["monthly_credit_limit"]))
        base, pauses = default_settings(self.cfg)
        return {
            "engines": {k: {"label": e.label, "license": e.license_note, "commercial_ok": e.commercial_ok,
                            "voices": self.default_voices(k)} for k, e in self.engines.items()},
            "script": [l.__dict__ | {"extra": None} for l in lines],
            "defaults": base.as_dict() | {"pauses": pauses.__dict__, "target_lufs": self.cfg["default"]["target_lufs"]},
            "typecast_emotions": ["normal", "happy", "sad", "angry", "whisper", "toneup", "tonedown", "smart"],
            "credits": {"local_used": led.used(), "limit": led.monthly_limit,
                        "per_sample": sum(len(l.text) for l in lines)},
            "samples": manifest()["samples"],
            "selected_preset": json.loads(PRESET_OUT.read_text(encoding="utf-8")) if PRESET_OUT.exists() else None,
        }

    def default_voices(self, k: str) -> list[str]:
        return {"typecast": [self.cfg["typecast"]["voice_name"]], "edge": self.cfg["edge"]["voices"],
                "melo": [self.cfg["melo"]["speaker"]]}[k]

    def check(self, body: dict) -> dict:
        st = self.engines[body["engine"]].check()
        return {"ok": st.ok, "reason": st.reason, "detail": st.detail}

    def job_from(self, body: dict) -> Job:
        eng = body["engine"]
        if eng not in self.engines:
            raise ValueError(f"엔진 없음: {eng}")
        voice = body.get("voice") or self.default_voices(eng)[0]
        if voice not in self.default_voices(eng):
            raise ValueError(f"허용되지 않은 음성: {voice}")
        base, _ = default_settings(self.cfg)
        s = base.with_(speed=float(body.get("speed", base.speed)), pitch=int(body.get("pitch", base.pitch)),
                       emotion=body.get("emotion") or base.emotion, intensity=float(body.get("intensity", base.intensity)))
        jid = body.get("id") or f"U{dt.datetime.now():%m%d%H%M%S}"
        if not jid.replace("-", "").isalnum():
            raise ValueError("id는 영문·숫자만")
        emo = "장면별 감정" if body.get("per_line_emotion") else s.emotion
        label = body.get("label") or f"{self.engines[eng].label} {voice} ×{s.speed} {s.pitch:+d}st {emo}"
        return Job(jid, label, eng, voice, s, per_line_emotion=bool(body.get("per_line_emotion")))

    def estimate(self, body: dict) -> dict:
        _, lines = load_script(SCRIPT)
        return {"credits": estimate(self.job_from(body), lines, self.engines[body["engine"]])}

    def generate(self, body: dict) -> dict:
        if body.get("id") in {j.id for j in default_jobs(self.cfg)}:
            job = next(j for j in default_jobs(self.cfg) if j.id == body["id"])
        else:
            job = self.job_from(body)
        _, lines = load_script(SCRIPT)
        if not _GEN.acquire(blocking=False):
            raise ValueError("다른 생성 작업이 진행 중입니다")
        try:
            rec = render(job, lines, engine=self.engines[job.engine], cfg=self.cfg)
        finally:
            _GEN.release()
        update_manifest(rec)
        return rec

    def rate(self, body: dict) -> dict:
        m = manifest()
        s = m["samples"].get(body["id"])
        if not s:
            raise ValueError("샘플 없음")
        r = {k: int(body[k]) for k in ("naturalness", "delivery", "pronunciation") if body.get(k)}
        if any(not 1 <= v <= 5 for v in r.values()):
            raise ValueError("평가는 1~5")
        s["ratings"] = r | {"memo": str(body.get("memo", ""))[:500]}
        save_manifest(m)
        return s

    def preset(self, body: dict) -> dict:
        s = manifest()["samples"].get(body["id"])
        if not s or s.get("status") != "ok":
            raise ValueError("성공한 샘플만 프리셋으로 저장할 수 있습니다")
        p = {"saved": dt.datetime.now().isoformat(timespec="seconds"), "from_sample": s["id"], "engine": s["engine"],
             "voice": s["voice"], "settings": s["settings"], "per_line": [l["settings"] for l in s["lines"]],
             "ratings": s.get("ratings"), "license": s["license"], "commercial_ok": s["commercial_ok"]}
        PRESET_OUT.write_text(json.dumps(p, ensure_ascii=False, indent=2), encoding="utf-8")
        return p


def handler(app: App):
    routes = {"/api/check": app.check, "/api/estimate": app.estimate, "/api/generate": app.generate,
              "/api/rate": app.rate, "/api/preset": app.preset}

    class H(BaseHTTPRequestHandler):
        def log_message(self, fmt, *a):
            print("[http]", fmt % a)

        def _send(self, code: int, body: bytes, ctype: str, extra: dict | None = None):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def _json(self, code: int, obj):
            self._send(code, json.dumps(obj, ensure_ascii=False).encode(), "application/json; charset=utf-8")

        def do_GET(self):
            u = urlparse(self.path)
            if u.path in ("/", "/index.html"):
                return self._send(200, (ROOT / "dashboard.html").read_bytes(), "text/html; charset=utf-8")
            if u.path == "/api/state":
                return self._json(200, app.state())
            if u.path.startswith("/samples/"):
                f = (SAMPLES / unquote(u.path[len("/samples/"):])).resolve()
                if f.parent != SAMPLES.resolve() or f.suffix not in (".wav", ".mp3") or not f.exists():
                    return self._json(404, {"error": "파일 없음"})
                extra = {"Content-Disposition": f'attachment; filename="{f.name}"'} if "dl=1" in u.query else None
                return self._send(200, f.read_bytes(), mimetypes.guess_type(f.name)[0] or "audio/wav", extra)
            self._json(404, {"error": "없는 경로"})

        def do_POST(self):
            fn = routes.get(urlparse(self.path).path)
            if not fn:
                return self._json(404, {"error": "없는 경로"})
            if self.headers.get("Origin") not in (None, f"http://{self.headers.get('Host')}"):
                return self._json(403, {"error": "다른 사이트에서 온 요청"})
            try:
                body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
                self._json(200, fn(body))
            except (ValueError, KeyError) as e:
                self._json(400, {"error": str(e)})
            except Exception as e:  # 예기치 못한 오류도 화면에 이유를 보여준다
                self._json(500, {"error": f"{type(e).__name__}: {e}"})

    return H


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8770)
    a = ap.parse_args()
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), handler(App(load_config())))
    print(f"음성 비교 대시보드: http://127.0.0.1:{a.port}  (종료: Ctrl+C)")
    srv.serve_forever()


if __name__ == "__main__":
    main()
