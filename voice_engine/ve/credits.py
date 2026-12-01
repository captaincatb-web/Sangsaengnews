"""Typecast 월별 크레딧 기록과 한도 검사. 한도를 넘는 요청은 보내기 전에 막는다."""
from __future__ import annotations

import datetime as dt
import json
import threading
from pathlib import Path

from .settings import DATA

_LOCK = threading.Lock()


class CreditLedger:
    def __init__(self, path: Path | None = None, monthly_limit: int = 15000):
        self.path = path or DATA / "typecast_usage.json"
        self.monthly_limit = monthly_limit

    @staticmethod
    def month() -> str:
        return dt.date.today().strftime("%Y-%m")

    def _load(self) -> dict:
        return json.loads(self.path.read_text(encoding="utf-8")) if self.path.exists() else {}

    def used(self) -> int:
        return int(self._load().get(self.month(), {}).get("used", 0))

    def record(self, credits: int, note: str) -> None:
        with _LOCK:
            d = self._load()
            m = d.setdefault(self.month(), {"used": 0, "log": []})
            m["used"] += credits
            m["log"].append({"at": dt.datetime.now().isoformat(timespec="seconds"), "credits": credits, "note": note})
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.path.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")

    def guard(self, need: int, remote: dict | None) -> dict:
        """요청 가능 여부. remote는 GET /v1/users/me/subscription 응답(없으면 None).
        반환: {"allowed": bool, "reason": str, "used": int, "limit": int, "need": int}"""
        used, limit = self.used(), self.monthly_limit
        reason = ""
        if remote:
            plan = remote.get("plan")
            cr = remote.get("credits") or {}
            used = max(used, int(cr.get("used_credits", 0)))
            if cr.get("plan_credits") is not None:
                limit = min(limit, int(cr["plan_credits"]))
            if plan != "free":
                reason = (f"Typecast 플랜이 '{plan}'입니다. 유료 플랜은 한도를 넘으면 자동 추가 과금되므로 "
                          f"이 도구는 생성을 막습니다(무료 플랜 전용).")
        if not reason and used + need > limit:
            reason = f"월 한도 초과: 사용 {used:,} + 이번 {need:,} > 한도 {limit:,} 크레딧"
        return {"allowed": not reason, "reason": reason, "used": used, "limit": limit, "need": need}
