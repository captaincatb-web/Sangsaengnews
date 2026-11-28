"""Add DART company overviews and standalone annual figures to new profiles.

The snapshot is keyed by DART company code. The stock code must also match
the roster. Complete profiles and cached financials take precedence.
"""
import argparse
import json
import os
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from build_company_profiles import (
    ANNUAL, COMPANIES_PATH, PROFILES_PATH, ROOT_DIR, DartUnreachable,
    annual_by_year, financial_sections, published_data, statement_rows, write_profiles,
)

SOURCE = ROOT_DIR / "scripts" / "data" / "listed-profile-overviews.json"


def enrich_annual(profile, corp, api_key):
    year = date.today().year - 1
    try:
        years = annual_by_year(statement_rows(api_key, corp, year, ANNUAL), year)
        if not years.get(year, {}).get("매출액"):
            year -= 1
            years = annual_by_year(statement_rows(api_key, corp, year, ANNUAL), year)
    except DartUnreachable:
        return False
    if not years.get(year, {}).get("매출액"):
        return False
    profile.update(fin_source="annual", report_year=year)
    financial_sections(profile, years, year)
    return True


def main(collect):
    profiles = published_data(PROFILES_PATH, "COMPANY_PROFILES") or {}
    updated = published_data(PROFILES_PATH, "COMPANY_PROFILES_UPDATED") or ""
    roster = dict(re.findall(r'\[\s*"[^"]+"\s*,\s*"(\d{8})"\s*,\s*"([0-9A-Z]{6})"', COMPANIES_PATH.read_text(encoding="utf-8")))
    snapshot = json.loads(SOURCE.read_text(encoding="utf-8"))
    new = {}
    for corp, overview in snapshot.items():
        if roster.get(corp) != overview["stock_code"]:
            continue
        old = profiles.get(corp, {})
        profile = {**overview, **old}
        profiles[corp] = profile
        if not profile.get("financials"):
            new[corp] = profile

    api_key = os.environ.get("DART_API_KEY") if collect else None
    count = 0
    if api_key and new:
        with ThreadPoolExecutor(max_workers=4) as pool:
            count = sum(pool.map(lambda item: enrich_annual(item[1], item[0], api_key), new.items()))
    write_profiles(profiles, date.today().isoformat() if count else updated)
    print(f"DART 기업개황 {len(snapshot)}곳 대조, 연간 재무 {count}곳 추가, 전체 프로필 {len(profiles)}곳")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--collect", action="store_true", help="이번에 추가된 기업의 연간 재무제표를 OpenDART에서 수집")
    main(parser.parse_args().collect)
