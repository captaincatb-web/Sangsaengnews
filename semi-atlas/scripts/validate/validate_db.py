#!/usr/bin/env python3
"""public/data/db.json 무결성 검사. 오류가 있으면 종료 코드 1 (빌드 중단).
사용: python3 scripts/validate/validate_db.py
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DB = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public" / "data" / "db.json"
STATUSES = {"VERIFIED", "REPORTED", "GENERAL", "CANDIDATE", "UNKNOWN"}
PREFIX = {"processes": "P-", "equipment_categories": "EQ-", "modules": "MD-", "part_categories": "PT-",
          "material_categories": "MT-", "raw_materials": "RM-", "technologies": "TC-", "companies": "CO-",
          "facilities": "FA-", "sources": "SRC-", "relations": "R-", "equipment_models": "EM-"}
ENDPOINTS = {
    "PROCESS_USES_EQUIPMENT": ("P-", "EQ-"), "EQUIPMENT_CONTAINS_MODULE": ("EQ-", "MD-"),
    "MODULE_CONTAINS_PART": ("MD-", "PT-"), "EQUIPMENT_USES_PART_CATEGORY": ("EQ-", "PT-"),
    "EQUIPMENT_MODEL_USES_PART": ("EM-", "PT-"), "COMPANY_MANUFACTURES_EQUIPMENT": ("CO-", "EQ-"),
    "COMPANY_MANUFACTURES_PART": ("CO-", "PT-"), "COMPANY_REPAIRS_PART": ("CO-", "PT-"),
    "COMPANY_REFURBISHES_PART": ("CO-", "PT-"), "PROCESS_USES_MATERIAL": ("P-", "MT-"),
    "COMPANY_MANUFACTURES_MATERIAL": ("CO-", "MT-"), "RAW_MATERIAL_FOR_MATERIAL": ("RM-", "MT-"),
    "COMPANY_SUPPLIES_RAW_MATERIAL": ("CO-", "RM-"), "TECHNOLOGY_USES": ("TC-", None),
    "COMPANY_SUPPLIES_TO_COMPANY": ("CO-", "CO-"), "COMPANY_OPERATES_FACILITY": ("CO-", "FA-"),
}
# 일반 지식(GENERAL)으로만 만들 수 있는 관계와, GENERAL 이면 안 되는 관계
NEVER_GENERAL = {"COMPANY_SUPPLIES_TO_COMPANY", "EQUIPMENT_MODEL_USES_PART", "COMPANY_MANUFACTURES_EQUIPMENT",
                 "COMPANY_MANUFACTURES_PART", "COMPANY_MANUFACTURES_MATERIAL"}


def validate_public(db: dict, sources: set[str]) -> list[str]:
    errors = []
    excluded = {"SRC-CSET", "SRC-SEGMENTS", "SRC-SPEC"}
    nonpublic = {s["id"] for s in db["sources"] if s.get("public_ok") != "Y" or s.get("license_class") in ("noncommercial", "internal")}
    entries = db["relations"] + db["facilities"] + db["equipment_models"] + db["collection_log"]
    companies = db["companies"]
    used = {r["source_id"] for r in entries} | {s for c in companies for s in c["source_ids"]}
    if nonpublic or sources & excluded or used - sources:
        errors.append("공개용 빌드에 비공개 출처나 출처를 확인할 수 없는 자료가 남아 있음")
    linked_taxonomy = db["processes"] + db["equipment_categories"] + db["material_categories"]
    if db["market_statistics"] or db["cset_items"] or any(r.get("cset_id") for r in entries + companies + linked_taxonomy):
        errors.append("공개용 빌드에 CSET 데이터가 남아 있음")
    if any(c.get("segment") or c.get("segment_detail") or c["identity_status"] == "CANDIDATE" for c in companies):
        errors.append("공개용 빌드에 내부 분류나 미확인 기업이 남아 있음")
    counts = db["meta"]["counts"]
    actual = {key: len(db[key]) for key in ("companies", "facilities", "equipment_models", "relations", "market_statistics")}
    actual["facilities_linked"] = sum(bool(f["company_id"]) for f in db["facilities"])
    actual["relations_verified"] = sum(r["status"] == "VERIFIED" for r in db["relations"])
    if any(counts.get(key) != value for key, value in actual.items()):
        errors.append("공개용 빌드의 집계와 실제 데이터가 일치하지 않음")
    errors.extend(counts.get("link_errors", []))
    return errors


def main() -> int:
    db = json.loads(DB.read_text(encoding="utf-8"))
    errors, warns = [], []
    ids = {}
    for table, prefix in PREFIX.items():
        seen = Counter(r["id"] for r in db[table])
        for i, n in seen.items():
            if n > 1:
                errors.append(f"{table}: 중복 ID {i}")
            if not i.startswith(prefix):
                errors.append(f"{table}: 접두 오류 {i}")
            ids[i] = table
    src = {s["id"] for s in db["sources"]}

    for table in ("processes", "equipment_categories", "part_categories", "material_categories"):
        own = {r["id"] for r in db[table]}
        for r in db[table]:
            if r.get("parent_id") and r["parent_id"] not in own:
                errors.append(f"{table}: {r['id']} 상위 {r['parent_id']} 없음")
    lvl = {p["id"]: p["level"] for p in db["processes"]}
    for p in db["processes"]:
        if p["parent_id"] and lvl[p["parent_id"]] != p["level"] - 1:
            errors.append(f"processes: {p['id']} 단계 불일치")
        if not 1 <= p["level"] <= 5:
            errors.append(f"processes: {p['id']} 단계 범위 밖")
    for e in db["equipment_categories"]:
        for p in e["process_ids"]:
            if ids.get(p) != "processes":
                errors.append(f"equipment {e['id']}: 공정 {p} 없음")

    for r in db["relations"]:
        t = r["type"]
        if t not in ENDPOINTS:
            errors.append(f"{r['id']}: 알 수 없는 관계 {t}")
            continue
        if r["status"] not in STATUSES:
            errors.append(f"{r['id']}: status {r['status']}")
        if r["source_id"] not in src:
            errors.append(f"{r['id']}: 출처 {r['source_id']} 없음")
        if not r.get("checked"):
            errors.append(f"{r['id']}: 확인일 없음")
        a, b = ENDPOINTS[t]
        if not r["from"].startswith(a) or (b and not r["to"].startswith(b)):
            errors.append(f"{r['id']}: {t} 끝점 형식 {r['from']}→{r['to']}")
        for end in (r["from"], r["to"]):
            if end not in ids:
                errors.append(f"{r['id']}: 없는 ID {end}")
        if t in NEVER_GENERAL and r["status"] == "GENERAL":
            errors.append(f"{r['id']}: {t} 는 GENERAL 로 만들 수 없음")
        if t == "COMPANY_SUPPLIES_TO_COMPANY" and r["status"] not in ("VERIFIED", "REPORTED"):
            errors.append(f"{r['id']}: 기업 간 거래는 VERIFIED/REPORTED 근거 필요")
        if r.get("share") is not None and not 0 <= r["share"] <= 100:
            errors.append(f"{r['id']}: 점유율 범위 밖")

    for m in db["market_statistics"]:
        if m["share"] is not None and not 0 <= m["share"] <= 100:
            errors.append(f"{m['id']}: 점유율 범위 밖 {m['share']}")
        if m["source_id"] not in src:
            errors.append(f"{m['id']}: 출처 없음")
    for c in db["companies"]:
        if not (c["name_ko"] or c["name_en"]):
            errors.append(f"{c['id']}: 기업명 없음")
        if c["identity_status"] not in STATUSES:
            errors.append(f"{c['id']}: identity_status")
        if not c["source_ids"]:
            errors.append(f"{c['id']}: 출처 없음")
        for s in c["source_ids"]:
            if s not in src:
                errors.append(f"{c['id']}: 출처 {s} 없음")
    for f in db["facilities"]:
        if not (-90 <= f["lat"] <= 90 and -180 <= f["lng"] <= 180):
            errors.append(f"{f['id']}: 좌표 범위 밖")
        if f["company_id"] and ids.get(f["company_id"]) != "companies":
            errors.append(f"{f['id']}: 기업 {f['company_id']} 없음")
    for m in db["equipment_models"]:
        if not m.get("source_url"):
            errors.append(f"{m['id']}: 모델은 공식 출처 URL 필수")
        if ids.get(m["equipment_category_id"]) != "equipment_categories":
            errors.append(f"{m['id']}: 설비 분류 {m['equipment_category_id']} 없음")
        if not m.get("company_id") or ids.get(m["company_id"]) != "companies":
            errors.append(f"{m['id']}: 제조사 연결 실패({m.get('company_name')})")
    for r in db["relations"]:
        if r["status"] == "VERIFIED" and r["source_id"] == "SRC-OFFICIAL-WEB" and not (r.get("evidence_url") and r.get("verified_at")):
            errors.append(f"{r['id']}: VERIFIED 공식 근거 관계는 근거 URL·검증일 필수")
        if r["type"] == "COMPANY_OPERATES_FACILITY" and r.get("link_type") == "subsidiary_inferred" and r["status"] != "CANDIDATE":
            errors.append(f"{r['id']}: 지역 법인 추정 연결은 CANDIDATE 여야 함")
        if r["type"] == "COMPANY_SUPPLIES_TO_COMPANY" and not r.get("evidence_url"):
            errors.append(f"{r['id']}: 기업 간 거래는 근거 URL 필수")
    owners = {}
    for c in db["companies"]:  # 같은 이름·별칭이 서로 다른 기업에 붙으면 중복 기업 의심
        for n in {c["name_ko"], c["name_en"], *c["aliases"]} - {None, ""}:
            k = re.sub(r"[\s\.\-·()㈜,]|주식회사", "", n.lower())
            if len(k) >= 2 and owners.setdefault(k, c["id"]) != c["id"]:
                errors.append(f"기업 중복 의심: '{n}' → {owners[k]} · {c['id']}")
    for f in db["facilities"]:
        if f.get("link_type") == "ambiguous" and f.get("company_id"):
            errors.append(f"{f['id']}: 동명 기업이 여럿인데 자동 연결됨")
    if db["meta"].get("profile") == "public":
        errors.extend(validate_public(db, src))
    text = DB.read_text(encoding="utf-8")
    if '"SAMPLE"' in text:
        errors.append("SAMPLE 데이터가 실제 DB에 섞임")
    if not any("ESC" in p["aliases"] for p in db["part_categories"]):
        warns.append("정전척 별칭(ESC) 없음")

    for w in warns:
        print("경고:", w)
    for e in errors[:50]:
        print("오류:", e)
    print(f"검사 완료[{db['meta'].get('profile', 'full')}]: 오류 {len(errors)} · 경고 {len(warns)} · 관계 {len(db['relations'])} · 기업 {len(db['companies'])}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
