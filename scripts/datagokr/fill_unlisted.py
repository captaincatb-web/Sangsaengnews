"""site/data/lookup-more.json 의 값을 DART 감사보고서 원문에서 읽어 채운다(원문 값이 금융위원회 값보다 우선).

- DART 하루 한도(20,000번)를 다 쓰지 않도록 요청을 --calls 번까지만 보낸다. 나머지는 낮 정기 작업과 급한 조회 몫이다. 늘리기 전에 사용자에게 묻는다.
- --limit 곳까지만 하고, 다음 실행이 이어서 한다. 값이 없는 회사부터 한다.
- 받기에 실패한 보고서는 표시를 남기지 않아 다음에 다시 받는다. 원문에서 읽지 못한 보고서만 '읽지 못함(1)'으로 적는다.
"""
from __future__ import annotations

import argparse
import datetime as dt
import io
import json
import os
import sys
import threading
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from read_audit import consolidated, read  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "site/data/lookup-more.json"
STOP: list[str] = []
CALLS = {"used": 0, "max": 0}
LOCK = threading.Lock()


def spend() -> bool:
    """요청 한 번을 쓴다. 정해 둔 횟수를 다 썼으면 멈춘다."""
    with LOCK:
        if CALLS["used"] >= CALLS["max"]:
            if not STOP:
                STOP.append("정해 둔 사용량")
            return False
        CALLS["used"] += 1
        return True


def document(rcp: str):
    """보고서 원문. 한도 초과면 모두 멈추고, 원문 파일이 없는 보고서는 빈 문자열, 받기 실패는 None"""
    if STOP:
        return None
    url = f"https://opendart.fss.or.kr/api/document.xml?crtfc_key={os.environ['DART_API_KEY']}&rcept_no={rcp}"
    for i in range(3):
        if STOP or not spend():
            return None
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                raw = r.read()
        except Exception:  # noqa: BLE001 - 주소에 키가 있어 오류 내용은 적지 않는다
            time.sleep(2 * (i + 1))
            continue
        if raw[:2] != b"PK":
            t = raw[:400].decode("utf-8", "replace")
            if "<status>014" in t or "<status>013" in t:
                return ""
            if any(f"<status>{c}" in t for c in ("020", "010", "011", "012", "800", "901")):
                STOP.append(t[t.find("<status>") + 8:][:3])
                return None
            time.sleep(2)
            continue
        try:
            z = zipfile.ZipFile(io.BytesIO(raw))
            big = max(z.infolist(), key=lambda x: x.file_size)
            data = z.read(big)
        except (zipfile.BadZipFile, ValueError):
            continue
        for enc in ("utf-8", "cp949"):
            try:
                return data.decode(enc)
            except UnicodeDecodeError:
                pass
        return data.decode("cp949", "replace")
    return None


def apply(row: list, years: list, end: int, got: dict, cons: bool, clear: bool = False) -> None:
    """당기 = 결산일이 속한 해(end), 전기 = 그 전해. clear = 다시 읽은 회사: 새 규칙이 비운 칸은 옛값도 지운다"""
    i, n = (3 if cons else 2), len(years)
    v = list(row[i] or [None] * (2 * n))
    for k, key in enumerate(("sale", "op")):
        for y, x in ((end, got[key][0]), (end - 1, got[key][1])):
            if y in years and (x is not None or clear):
                v[k * n + years.index(y)] = x
    row[i] = v if any(x is not None for x in v) else 0


def work(row: list):
    out = []
    for rcp in filter(None, (row[5], row[7])):
        doc = document(rcp)
        if doc is None:
            return row, None
        got = read(doc) if doc else None
        if got:
            out.append((got, consolidated(doc)))
    return row, out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=13000)
    ap.add_argument("--calls", type=int, default=7000)
    ap.add_argument("--minutes", type=float, default=140)
    ap.add_argument("--first", help="먼저 채울 법인등록번호 목록 파일(저장소에 넣지 않는다)")
    a = ap.parse_args()
    CALLS["max"] = a.calls
    d = json.loads(OUT.read_text(encoding="utf-8"))
    years, t0 = d["years"], time.time()
    first = set(Path(a.first).read_text().split()) if a.first else set()
    again = set(d.get("again") or [])
    todo = sorted((r for r in d["rows"] if r[6] < 0), key=lambda r: (r[1] not in first, bool(r[2] and r[2][len(years) - 1] is not None), bool(r[2]), r[5]))
    todo = todo[:a.limit]
    print("이번에 읽을 회사", len(todo), "곳", flush=True)
    ok = bad = fail = 0
    with ThreadPoolExecutor(12) as pool:
        for i in range(0, len(todo), 240):
            if STOP or time.time() - t0 > a.minutes * 60:
                break
            for row, got in pool.map(work, todo[i:i + 240]):
                if got is None:
                    fail += 1
                elif got:
                    for g, cons in got:
                        apply(row, years, -row[6], g, cons, row[5] in again)
                    again.discard(row[5])
                    row[6], ok = -row[6], ok + 1
                else:
                    row[6], bad = 1, bad + 1
            if i % 2400 == 0:
                print(f"{i + 240}곳째, 읽음 {ok} · 원문에 표 없음 {bad} · 받기 실패 {fail}, {time.time() - t0:.0f}초", flush=True)
    print(f"읽음 {ok} · 원문에 표 없음 {bad} · 받기 실패 {fail}{' · ' + STOP[0] + '(으)로 멈춤' if STOP else ''}, DART 요청 {CALLS['used']}번, 남은 회사 {sum(r[6] < 0 for r in d['rows'])}")
    if ok + bad:
        d["updated"] = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date().isoformat()
        if "again" in d:
            d["again"] = sorted(again)
        OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print("값 있음", sum(bool(r[2] or r[3]) for r in d["rows"]), "/", len(d["rows"]))
    return 1 if todo and not ok + bad else 0


if __name__ == "__main__":
    sys.exit(main())
