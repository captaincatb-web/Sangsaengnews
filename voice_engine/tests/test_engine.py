"""python -m pytest tests -q   (실제 Typecast·Edge·MeloTTS 접속 없이 실행)"""
from __future__ import annotations

import json
import wave
from pathlib import Path

import pytest

from ve import audio
from ve.credits import CreditLedger
from ve.engines.edge import pitch_hz, rate_str
from ve.engines.typecast import TypecastEngine
from ve.pipeline import Job, render
from ve.settings import Line, Pauses, VoiceSettings, load_config, pause_before

from .mock_typecast import State, sine_wav, start

LINES = [Line("여기 칩이 있습니다.", 1, emotion="normal"), Line("그런데 작습니다.", 1, emotion="toneup"),
         Line("직접 그릴 수 없죠.", 2, emotion="tonedown"), Line("이것이 노광입니다.", 3, twist=True, emotion="toneup")]


@pytest.fixture
def mock(tmp_path, monkeypatch):
    st = State()
    srv, url = start(st)
    monkeypatch.setenv("TYPECAST_API_KEY", "test-key-not-real")
    cfg = load_config()
    eng = TypecastEngine(cfg, host=url)
    eng.ledger = CreditLedger(tmp_path / "usage.json", monthly_limit=15000)
    eng.cache = tmp_path / "voices.json"
    yield st, eng, cfg, tmp_path
    srv.shutdown()


def test_units():
    assert rate_str(1.05) == "+5%" and rate_str(0.9) == "-10%"
    assert pitch_hz(0, 120) == "+0Hz" and pitch_hz(12, 120) == "+120Hz" and pitch_hz(-12, 120) == "-60Hz"
    with pytest.raises(ValueError):
        VoiceSettings(speed=2.5).validate()
    with pytest.raises(ValueError):
        VoiceSettings(pitch=1.5).validate()


def test_pauses():
    p = Pauses(200, 350, 500)
    assert [pause_before(LINES, i, p) for i in range(4)] == [0, 200, 350, 500]


def test_resolve_voice_and_model(mock):
    st, eng, cfg, _ = mock
    v = eng.resolve("필재")
    assert v["voice_id"] == "tc_mock000000000000000001"
    assert eng.pick_model(v)[0] == "ssfm-v30"           # v30 우선
    with pytest.raises(Exception, match="정확히 1개"):
        eng.resolve("없는이름")


def test_render_and_request_format(mock):
    st, eng, cfg, tmp = mock
    job = Job("T02", "감정", "typecast", "필재", VoiceSettings(1.05, 0, "normal", 0.8), per_line_emotion=True)
    rec = render(job, LINES, tmp / "out", Pauses(200, 350, 500), engine=eng, cfg=cfg)
    assert rec["status"] == "ok", rec.get("error")
    body = st.requests[1]
    assert body["model"] == "ssfm-v30" and body["language"] == "kor" and body["voice_id"].startswith("tc_")
    assert body["prompt"] == {"emotion_type": "preset", "emotion_preset": "toneup", "emotion_intensity": 0.8}
    assert body["output"]["audio_tempo"] == 1.05 and body["output"]["audio_pitch"] == 0
    assert all("source=api-page; generated_by=claude-code" in ua for ua in st.user_agents)
    wav = tmp / "out" / "T02.wav"
    assert wav.exists() and (tmp / "out" / "T02.mp3").exists()
    assert abs(rec["lufs"] - (-14)) < 1.0
    assert rec["credits"] == sum(len(l.text) for l in LINES)
    assert eng.ledger.used() == rec["credits"]


def test_unsupported_emotion_blocked_before_request(mock):
    st, eng, cfg, tmp = mock
    job = Job("T03", "x", "typecast", "필재", VoiceSettings(emotion="excited"))
    rec = render(job, LINES[:1], tmp / "out", engine=eng, cfg=cfg)
    assert rec["status"] == "failed" and "지원하지 않음" in rec["error"]
    assert st.requests == [] and not (tmp / "out" / "T03.wav").exists()


def test_credit_limit_blocks(mock):
    st, eng, cfg, tmp = mock
    st.used = 14995  # 원격 사용량이 한도 근처
    rec = render(Job("T04", "x", "typecast", "필재", VoiceSettings()), LINES[:1], tmp / "out", engine=eng, cfg=cfg)
    assert rec["status"] == "failed" and "월 한도 초과" in rec["error"] and st.requests == []


def test_paid_plan_blocks(mock):
    st, eng, cfg, tmp = mock
    st.plan = "lite"
    rec = render(Job("T05", "x", "typecast", "필재", VoiceSettings()), LINES[:1], tmp / "out", engine=eng, cfg=cfg)
    assert rec["status"] == "failed" and "자동 추가 과금" in rec["error"] and st.requests == []


@pytest.mark.parametrize("code,word", [(402, "크레딧 부족"), (429, "요청 한도"), (401, "API 키")])
def test_api_errors(mock, code, word):
    st, eng, cfg, tmp = mock
    st.force_status = code
    rec = render(Job("T06", "x", "typecast", "필재", VoiceSettings()), LINES[:1], tmp / "out", engine=eng, cfg=cfg)
    assert rec["status"] == "failed" and word in rec["error"]
    assert eng.ledger.used() == 0 and not (tmp / "out" / "T06.wav").exists()


def test_pitch_shift_keeps_length(tmp_path):
    src = tmp_path / "s.wav"
    src.write_bytes(sine_wav(1.0))
    out = audio.pitch_shift(src, tmp_path / "p.wav", 3)
    assert abs(audio.duration(out) - 1.0) < 0.05


def test_make_voice_parse():
    from make_voice import parse

    ls = parse(Path(__file__).resolve().parent.parent.joinpath("scripts", "예시_노광공정.txt").read_text(encoding="utf-8"))
    assert [l.scene for l in ls] == [1, 1, 2, 2, 3]
    assert [l.emotion for l in ls] == [None, "toneup", "tonedown", None, "toneup"]
    assert ls[4].twist and ls[4].text.startswith("이것이")
    assert [pause_before(ls, i, Pauses()) for i in range(5)] == [0, 200, 350, 200, 500]


def test_make_voice_cli(mock, monkeypatch):
    import sys

    import make_voice
    st, eng, cfg, tmp = mock
    monkeypatch.setenv("TYPECAST_API_HOST", eng.host)
    monkeypatch.setattr(make_voice, "TypecastEngine", lambda c: eng)
    script = tmp / "s.txt"
    script.write_text("첫 문장입니다.\n\n[반전][toneup] 마지막입니다.\n", encoding="utf-8")
    monkeypatch.setattr(sys, "argv", ["make_voice.py", str(script), "--out", str(tmp / "o")])
    assert make_voice.main() == 0
    assert (tmp / "o" / "s.wav").exists() and (tmp / "o" / "s.mp3").exists()
    assert [b["prompt"]["emotion_preset"] for b in st.requests] == ["normal", "toneup"]


def test_line_cache_avoids_second_charge(mock):
    st, eng, cfg, tmp = mock
    job = Job("T07", "x", "typecast", "필재", VoiceSettings())
    assert render(job, LINES[:2], tmp / "out", engine=eng, cfg=cfg)["status"] == "ok"
    n = len(st.requests)
    rec = render(job, LINES[:2], tmp / "out", engine=eng, cfg=cfg)
    assert rec["status"] == "ok" and len(st.requests) == n and rec["credits"] == 0
