"""Collect end-of-day price and investor flow for the stock report from Naver Finance."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
import time
from urllib.error import URLError
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "site/data"
ENDPOINT = "https://m.stock.naver.com/api/stock"
KST = timezone(timedelta(hours=9))
SYMBOL = re.compile(r"[0-9A-Z]{6}")
DAY = re.compile(r"\d{4}-\d{2}-\d{2}")


def load_assignment(path: Path, variable: str):
    text = path.read_text(encoding="utf-8")
    match = re.search(rf"window\.{variable}\s*=\s*", text)
    return json.JSONDecoder().raw_decode(text[match.end():])[0]


def symbols() -> list[str]:
    companies = (DATA / "companies.js").read_text(encoding="utf-8")
    caps = load_assignment(DATA / "semi_caps.js", "SEMI_CAPS")
    codes = {"005930", "000660"}
    codes.update(re.findall(r'\[\s*"[^"]+"\s*,\s*"\d{8}"\s*,\s*"([0-9A-Z]{6})"', companies))
    codes.update(row["c"] for row in caps["rows"])
    return sorted(code for code in codes if SYMBOL.fullmatch(code))


def integer(value):
    text = str(value).strip().replace(",", "")
    return int(text) if re.fullmatch(r"[+-]?\d+", text) else None


def get_rows(code: str, kind: str) -> list:
    url = f"{ENDPOINT}/{code}/{kind}?pageSize=40&page=1"
    req = Request(url, headers={
        "User-Agent": "Mozilla/5.0",
        "Referer": "https://m.stock.naver.com/",
        "Accept": "application/json",
    })
    for attempt in range(2):
        try:
            with urlopen(req, timeout=7) as response:
                rows = json.load(response)
            return rows if isinstance(rows, list) else []
        except (URLError, TimeoutError, ValueError):
            if attempt == 0:
                time.sleep(1)
    return []


def prices(rows, maximum: str) -> list:
    records = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        day = row.get("localTradedAt", "")
        if not isinstance(day, str) or not DAY.fullmatch(day) or day > maximum:
            continue
        values = {name: integer(row.get(field)) for name, field in {
            "o": "openPrice", "h": "highPrice", "l": "lowPrice", "c": "closePrice",
            "v": "accumulatedTradingVolume",
        }.items()}
        if any(value is None for value in values.values()):
            continue
        if not (0 < values["l"] <= min(values["o"], values["c"])
                <= max(values["o"], values["c"]) <= values["h"] and values["v"] > 0):
            continue
        records[day] = {"d": day, **values}
    return [records[day] for day in sorted(records)]


def flows(rows, code: str, maximum: str) -> list:
    records = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("itemCode") != code:
            continue
        raw = str(row.get("bizdate", ""))
        if not re.fullmatch(r"\d{8}", raw):
            continue
        day = f"{raw[:4]}-{raw[4:6]}-{raw[6:]}"
        if day > maximum:
            continue
        values = {name: integer(row.get(field)) for name, field in {
            "indiv": "individualPureBuyQuant", "foreign": "foreignerPureBuyQuant",
            "inst": "organPureBuyQuant", "close": "closePrice",
        }.items()}
        if values["close"] is None or all(values[key] is None for key in ("indiv", "foreign", "inst")):
            continue
        records[day] = {"date": day, **values}
    return [records[day] for day in sorted(records)]


def merge_rows(old: list, new: list, key: str) -> list:
    by_date = {row[key]: row for row in [*old, *new]}
    return [by_date[day] for day in sorted(by_date)[-40:]]


def collect(code: str, maximum: str, old: dict) -> tuple[str, dict]:
    candles = merge_rows(old.get("candles", []), prices(get_rows(code, "price"), maximum), "d")
    flow = merge_rows(old.get("flow", []), flows(get_rows(code, "trend"), code, maximum), "date")
    closes = {row["d"]: row["c"] for row in candles}
    aligned = []
    for item in flow:
        if closes.get(item["date"]) == item["close"]:
            aligned.append(item)
    return code, {"candles": candles, "flow": aligned}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DATA / "stock-report-market.json")
    parser.add_argument("--code", action="append", default=[], help="Update only specified symbols")
    args = parser.parse_args()
    codes = symbols()
    if args.code:
        if any(code not in codes for code in args.code):
            parser.error("unknown stock-report code")
        codes = sorted(set(args.code))

    out = args.output
    previous = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {}
    stocks = previous.get("stocks", {})
    now = datetime.now(KST)
    # Before 20:00 KST, the current session's investor figures may not be final.
    maximum = (now.date() - timedelta(days=int(now.hour < 20))).isoformat()
    with ThreadPoolExecutor(max_workers=3) as pool:
        for code, entry in pool.map(lambda code: collect(code, maximum, stocks.get(code, {})), codes):
            if entry["candles"]:
                stocks[code] = entry
    if not stocks:
        raise SystemExit("No valid price history; kept the previous file.")
    payload = {"version": 1, "generatedAt": now.isoformat(timespec="seconds"), "stocks": stocks}
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    tmp.replace(out)
    current = max((row["candles"][-1]["d"] for row in stocks.values()))
    print(f"Price: {len(stocks)} codes; investor flow: {sum(bool(x['flow']) for x in stocks.values())}; latest session: {current}")


if __name__ == "__main__":
    main()
