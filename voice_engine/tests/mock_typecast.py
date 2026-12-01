"""테스트 전용 가짜 Typecast 서버(문서의 요청·응답 형식을 흉내 냄). 실제 음성이 아니라 사인파를 돌려준다.
절대 샘플 생성에 쓰지 않는다 — tests/에서만 TYPECAST_API_HOST로 연결한다."""
from __future__ import annotations

import io
import json
import math
import struct
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VOICES = [
    {"voice_id": "tc_mock000000000000000001", "voice_name": {"eng": "Piljae", "kor": "필재"}, "voice_type": "original",
     "models": [{"version": "ssfm-v21", "emotions": ["normal", "happy", "sad", "angry"]},
                {"version": "ssfm-v30", "emotions": ["normal", "happy", "sad", "angry", "whisper", "toneup", "tonedown"]}],
     "gender": "male", "age": "middle_age", "use_cases": ["Audiobook"], "preview_url": None},
    {"voice_id": "tc_mock000000000000000002", "voice_name": {"eng": "Other", "kor": "다른목소리"}, "voice_type": "original",
     "models": [{"version": "ssfm-v31", "emotions": ["normal"]}], "gender": "female", "age": "young_adult",
     "use_cases": [], "preview_url": None},
]


def sine_wav(seconds: float) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(44100)
        n = int(44100 * seconds)
        w.writeframes(b"".join(struct.pack("<h", int(8000 * math.sin(2 * math.pi * 220 * i / 44100))) for i in range(n)))
    return buf.getvalue()


class State:
    def __init__(self):
        self.plan, self.plan_credits, self.used = "free", 15000, 0
        self.force_status: int | None = None
        self.requests: list[dict] = []
        self.user_agents: list[str] = []


def make_server(state: State) -> ThreadingHTTPServer:
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _json(self, code, obj):
            b = json.dumps(obj).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def _auth(self) -> bool:
            state.user_agents.append(self.headers.get("User-Agent", ""))
            if not self.headers.get("X-API-KEY"):
                self._json(401, {"detail": "missing key"})
                return False
            return True

        def do_GET(self):
            if not self._auth():
                return
            if self.path.startswith("/v3/voices/"):
                vid = self.path.rsplit("/", 1)[1]
                v = next((x for x in VOICES if x["voice_id"] == vid), None)
                return self._json(200, v) if v else self._json(404, {"detail": "not found"})
            if self.path.startswith("/v3/voices"):
                return self._json(200, VOICES)
            if self.path == "/v1/users/me/subscription":
                return self._json(200, {"plan": state.plan, "limits": {"concurrency_limit": 2},
                                        "credits": {"plan_credits": state.plan_credits, "used_credits": state.used}})
            self._json(404, {"detail": "no route"})

        def do_POST(self):
            if not self._auth():
                return
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            state.requests.append(body)
            if state.force_status:
                return self._json(state.force_status, {"detail": "forced"})
            if self.path != "/v1/text-to-speech":
                return self._json(404, {"detail": "no route"})
            state.used += len(body["text"])
            b = sine_wav(0.04 * len(body["text"]) / float(body.get("output", {}).get("audio_tempo", 1)))
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)

    return ThreadingHTTPServer(("127.0.0.1", 0), H)


def start(state: State):
    srv = make_server(state)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"
