#!/usr/bin/env python3
"""SEMI ATLAS 데이터베이스 빌드: data/sources(분류·관계) + data/raw(수집 원본) → public/data/db.json

원칙
- 원본에 없는 값은 만들지 않는다(없으면 null).
- 관계마다 status·source_id·checked 를 붙인다.
- GENERAL(일반 공정 지식) · REPORTED(공개 데이터셋) · VERIFIED(공식 식별) · CANDIDATE(검증 필요) 를 섞지 않는다.
- SAMPLE 데이터는 이 파일에 넣지 않는다(data/sample 별도).
사용: python3 scripts/import/build_db.py
"""
from __future__ import annotations

import csv
import json
import re
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data" / "sources"
RAW = ROOT / "data" / "raw"
OUT = ROOT / "public" / "data" / "db.json"
TODAY = date.today().isoformat()

ISO3 = {
    "USA": "US", "CHN": "CN", "KOR": "KR", "JPN": "JP", "TWN": "TW", "DEU": "DE", "ITA": "IT", "NLD": "NL",
    "MYS": "MY", "SGP": "SG", "CHE": "CH", "AUT": "AT", "SWE": "SE", "GBR": "GB", "FRA": "FR", "ISR": "IL",
    "BLR": "BY", "CZE": "CZ", "CAN": "CA", "LUX": "LU", "HUN": "HU", "EUR": "EU",
}
COUNTRY_KO = {
    "US": "미국", "CN": "중국", "KR": "한국", "JP": "일본", "TW": "대만", "DE": "독일", "IT": "이탈리아", "NL": "네덜란드",
    "MY": "말레이시아", "SG": "싱가포르", "CH": "스위스", "AT": "오스트리아", "SE": "스웨덴", "GB": "영국", "FR": "프랑스",
    "IL": "이스라엘", "BY": "벨라루스", "CZ": "체코", "CA": "캐나다", "LU": "룩셈부르크", "HU": "헝가리", "EU": "유럽(복수)",
    "IE": "아일랜드", "BE": "벨기에", "IN": "인도", "PH": "필리핀", "VN": "베트남", "TH": "태국", "MX": "멕시코",
    "ES": "스페인", "FI": "핀란드", "NO": "노르웨이", "DK": "덴마크", "PL": "폴란드", "PT": "포르투갈", "AU": "호주",
    "RU": "러시아", "BR": "브라질", "CR": "코스타리카", "MT": "몰타", "SK": "슬로바키아", "RO": "루마니아", "HK": "홍콩",
    "ID": "인도네시아", "SI": "슬로베니아", "EE": "에스토니아", "GR": "그리스", "LT": "리투아니아",
}


def rows(path: Path) -> list[dict]:
    with path.open(encoding="utf-8") as f:
        return [{k: (v or "").strip() for k, v in r.items()} for r in csv.DictReader(f)]


def split(v: str) -> list[str]:
    return [x.strip() for x in (v or "").split(";") if x.strip()]


def norm(name: str) -> str:
    s = (name or "").lower()
    s = re.sub(r"\(주\)|㈜|주식회사|co\.,?\s*ltd\.?|inc\.?|corp(oration)?\.?|ltd\.?|limited|holdings?|group|n\.v\.|ag\b|gmbh|plc|,", " ", s)
    return re.sub(r"[\s\.\-·&']", "", s)


def js_object(path: Path, var: str):
    text = path.read_text(encoding="utf-8")
    body = text.split(f"{var} =", 1)[1].strip().rstrip(";")
    return json.loads(body)


# ---------------------------------------------------------------- taxonomy
def load_taxonomy():
    t = SRC / "taxonomy"
    proc = rows(t / "processes.csv")
    for p in proc:
        p["level"] = int(p["level"])
    eq = rows(t / "equipment_categories.csv")
    md = rows(t / "modules.csv")
    pt = rows(t / "part_categories.csv")
    mt = rows(t / "material_categories.csv")
    rm = rows(t / "raw_materials.csv")
    tc = rows(t / "technologies.csv")
    for group in (proc, eq, md, pt, mt, rm, tc):
        for r in group:
            r["aliases"] = split(r.get("aliases", ""))
    for r in eq:
        r["process_ids"] = split(r["process_ids"])
    for r in pt:
        r["module_ids"] = split(r["module_ids"])
        r["consumable"] = {"Y": True, "N": False}.get(r.pop("consumable", ""), None)
    for r in mt:
        r["process_ids"] = split(r["process_ids"])
    return proc, eq, md, pt, mt, rm, tc


class Rel:
    def __init__(self):
        self.items: list[dict] = []
        self.keys: set = set()

    def add(self, type_, a, b, status, source_id, note="", **extra):
        key = (type_, a, b, status, source_id)
        if key in self.keys:
            return
        self.keys.add(key)
        r = {"id": f"R-{len(self.items) + 1:05d}", "type": type_, "from": a, "to": b, "status": status,
             "source_id": source_id, "checked": TODAY, "note": note or None}
        r.update({k: v for k, v in extra.items() if v is not None})
        self.items.append(r)


def children_map(items):
    ch = defaultdict(list)
    for r in items:
        if r.get("parent_id"):
            ch[r["parent_id"]].append(r["id"])
    return ch


def descendants(ch, root):
    out, stack = [], [root]
    while stack:
        x = stack.pop()
        out.append(x)
        stack.extend(ch.get(x, []))
    return out


def general_relations(rel: Rel, proc, eq, md, pt, mt, rm, tc):
    R = SRC / "relations"
    S = "SRC-TAXONOMY"
    eq_ids = {e["id"] for e in eq}
    pt_ids = {p["id"] for p in pt}
    ech = children_map(eq)

    for e in eq:
        for p in e["process_ids"]:
            rel.add("PROCESS_USES_EQUIPMENT", p, e["id"], "GENERAL", S)

    eq_modules = defaultdict(set)
    for r in rows(R / "equipment_module_map.csv"):
        targets = descendants(ech, r["equipment_id"]) if r["apply_to_children"] == "Y" else [r["equipment_id"]]
        for t in targets:
            eq_modules[t].update(split(r["module_ids"]))
    for e, mods in eq_modules.items():
        for m in sorted(mods):
            rel.add("EQUIPMENT_CONTAINS_MODULE", e, m, "GENERAL", S)

    mod_parts = defaultdict(set)
    for r in rows(R / "module_part_map.csv"):
        mod_parts[r["module_id"]].update(split(r["part_ids"]))
    for m, parts in mod_parts.items():
        for p in sorted(parts):
            rel.add("MODULE_CONTAINS_PART", m, p, "GENERAL", S)

    rules = defaultdict(lambda: {"add": set(), "exclude": set()})
    for r in rows(R / "equipment_part_rules.csv"):
        targets = descendants(ech, r["equipment_id"]) if r["apply_to_children"] == "Y" else [r["equipment_id"]]
        for t in targets:
            rules[t]["add"].update(split(r["part_ids"]))
            rules[t]["exclude"].update(split(r["exclude_part_ids"]))
    only_added = {r["equipment_id"] for r in rows(R / "equipment_part_rules.csv") if r["part_ids"] and "만" in r["note"]}
    for e in eq_ids:
        parts = set() if e in only_added else {p for m in eq_modules.get(e, ()) for p in mod_parts.get(m, ())}
        parts = (parts | rules[e]["add"]) - rules[e]["exclude"]
        for p in sorted(parts & pt_ids):
            rel.add("EQUIPMENT_USES_PART_CATEGORY", e, p, "GENERAL", S, "설비 유형의 일반 구성(모델·납품 확인 아님)")

    for m in mt:
        for p in m["process_ids"]:
            rel.add("PROCESS_USES_MATERIAL", p, m["id"], "GENERAL", S)
    for r in rows(R / "process_material_map.csv"):
        for m in split(r["material_ids"]):
            rel.add("PROCESS_USES_MATERIAL", r["process_id"], m, "GENERAL", S)
    for r in rows(R / "raw_material_dependency_map.csv"):
        for m in split(r["material_ids"]):
            rel.add("RAW_MATERIAL_FOR_MATERIAL", r["raw_material_id"], m, "GENERAL", S, r["note"], stage=r["stage"] or None)
    for r in rows(R / "technology_map.csv"):
        for x in split(r["target_ids"]):
            rel.add("TECHNOLOGY_USES", r["technology_id"], x, "GENERAL", S)


# ---------------------------------------------------------------- companies
class Companies:
    def __init__(self):
        self.items: dict[str, dict] = {}
        self.index: dict[str, str] = {}
        self.by_cset: dict[str, str] = {}
        self.by_corp: dict[str, str] = {}
        self.seq = 0

    def new(self, **kw) -> dict:
        self.seq += 1
        cid = f"CO-{self.seq:04d}"
        c = {"id": cid, "name_ko": None, "name_en": None, "aliases": [], "country": None, "listed": None,
             "market": None, "ticker": None, "dart_corp": None, "cset_id": None, "tracks": [], "segment": None,
             "segment_detail": None, "identity_status": "CANDIDATE", "source_ids": []}
        c.update({k: v for k, v in kw.items() if v not in (None, "", [])})
        self.items[cid] = c
        self.reindex(c)
        return c

    def reindex(self, c):
        for n in [c["name_ko"], c["name_en"], *c["aliases"]]:
            if n and norm(n):
                self.index.setdefault(norm(n), c["id"])
        if c.get("cset_id"):
            self.by_cset[c["cset_id"]] = c["id"]
        if c.get("dart_corp"):
            self.by_corp[c["dart_corp"]] = c["id"]

    def find(self, *names) -> dict | None:
        for n in names:
            if n and norm(n) in self.index:
                return self.items[self.index[norm(n)]]
        return None

    @staticmethod
    def add_unique(lst, *vals):
        for v in vals:
            if v and v not in lst:
                lst.append(v)

    def merge(self, c, **kw):
        for k, v in kw.items():
            if v in (None, "", []):
                continue
            if k in ("aliases", "tracks", "source_ids"):
                self.add_unique(c[k], *v)
            elif c.get(k) in (None, "", []):
                c[k] = v
        self.reindex(c)


# CSET 의 합계용 가상 공급자(기업 아님): 점유율은 holder_type "other" 로만 보관
AGGREGATE_PROVIDERS = {"P370"}

STATUS_RANK = {"VERIFIED": 4, "REPORTED": 3, "GENERAL": 2, "CANDIDATE": 1, "UNKNOWN": 0}


def build_companies(cos: Companies):
    cset = RAW / "cset"
    provider_rows = rows(cset / "providers.csv")
    orgs = {}
    for r in provider_rows:
        if r["provider_type"] != "organization" or r["provider_id"] in AGGREGATE_PROVIDERS:
            continue
        o = orgs.setdefault(r["provider_id"], {"name": r["provider_name"], "aliases": [], "country": r["country"]})
        if r["alias"]:
            o["aliases"].append(r["alias"])
    ko = {r["cset_provider_id"]: r for r in rows(SRC / "companies" / "cset_kr_names.csv")}
    glob = {r["cset_provider_id"]: r for r in rows(SRC / "companies" / "global_aliases.csv")}
    for pid, o in orgs.items():
        iso = ISO3.get(o["country"]) if o["country"] else None
        extra = glob.get(pid, {})
        cos.new(name_en=o["name"], name_ko=(ko.get(pid, {}).get("name_ko") or extra.get("name_ko") or None),
                aliases=o["aliases"] + split(extra.get("aliases", "")), country=iso, cset_id=pid,
                identity_status="REPORTED", source_ids=["SRC-CSET"])

    # 조사 후보(명세)
    for r in rows(SRC / "companies" / "candidates.csv"):
        names = [r["name_ko"], r["name_en"], *split(r["aliases"])]
        c = cos.items.get(cos.by_cset.get(r["cset_provider_id"], "")) if r["cset_provider_id"] else None
        c = c or cos.find(*names)
        tracks = [{"EQ": "equipment", "PT": "part", "MT": "material"}[t] for t in split(r["tracks"])]
        kw = dict(name_ko=r["name_ko"] or None, name_en=r["name_en"] or None, aliases=split(r["aliases"]),
                  country=r["country"] or None, tracks=tracks, source_ids=["SRC-SPEC"])
        if c:
            cos.merge(c, **kw)
        else:
            cos.new(**kw)

    # DART(소부장 정보 사이트 목록)
    sn = RAW / "sangsaengnews"
    text = (sn / "companies.js").read_text(encoding="utf-8")
    dart = re.findall(r'\[\s*"([^"]+)",\s*"(\d{8})",\s*"([0-9A-Z]*)"(?:,\s*"([^"]*)")?', text)
    master = js_object(sn / "master.js", "window.SEMI_MASTER")
    mrows = {r["corp"]: r for r in master["rows"] if r.get("corp")}
    seg = dict((code, (a, b)) for code, a, b in re.findall(
        r'"(\d{8})":\s*\["([^"]*)",\s*"([^"]*)"', (sn / "segments.js").read_text(encoding="utf-8")))
    entries = {corp: (name, stock) for name, corp, stock, _ in dart}
    for corp, r in mrows.items():
        entries.setdefault(corp, (r["n"], r["c"]))
    for corp, (name, stock) in entries.items():
        m = mrows.get(corp, {})
        c = cos.items.get(cos.by_corp.get(corp, "")) or cos.find(name)
        segment, detail = seg.get(corp, (None, None))
        kind = m.get("k") if m.get("k") in ("장비", "소재", "부품") else None
        kw = dict(name_ko=name, country="KR", dart_corp=corp, ticker=stock or None, listed=bool(stock),
                  market=m.get("m") or None, segment=segment or kind, segment_detail=detail,
                  source_ids=["SRC-DART"] + (["SRC-SEGMENTS"] if segment else []))
        if c:
            cos.merge(c, **kw)
        else:
            c = cos.new(**kw)
        c["identity_status"] = "VERIFIED"  # DART 고유번호로 법인 식별
    for c in cos.items.values():
        trk = {"장비": "equipment", "부품": "part", "소재": "material"}.get(c["segment"] or "")
        if trk:
            cos.add_unique(c["tracks"], trk)
    return orgs


def track_of(target: str) -> str | None:
    return {"EQ": "equipment", "PT": "part", "MT": "material", "RM": "raw_material"}.get(target.split("-")[0])


def cset_relations(rel: Rel, cos: Companies):
    cset = RAW / "cset"
    cmap = {r["cset_id"]: r for r in rows(SRC / "relations" / "cset_map.csv")}
    inputs = {r["input_id"]: r for r in rows(cset / "inputs.csv")}
    prov_type = {r["provider_id"]: r["provider_type"] for r in rows(cset / "providers.csv")}
    country_name = {r["provider_id"]: r["provider_name"] for r in rows(cset / "providers.csv") if r["provider_type"] == "country"}
    market, items = [], []
    for nid, r in cmap.items():
        i = inputs[nid]
        items.append({"id": nid, "name": i["input_name"], "type": i["type"], "target_id": r["target_id"] or None,
                      "description": i["description"] or None, "market_size": i["market_share_chart_global_market_size_info"] or None,
                      "year": i["year"] or None, "note": r["note"] or None})
    for r in rows(cset / "provision.csv"):
        nid = r["provided_id"]
        if nid not in cmap:
            continue
        share = float(r["share_provided"]) if r["share_provided"] else None
        year = int(r["year"]) if r["year"] else None
        target = cmap[nid]["target_id"]
        if prov_type.get(r["provider_id"]) == "country":
            iso = ISO3.get(country_name[r["provider_id"]])
            market.append({"cset_id": nid, "item_id": target or None, "holder_type": "country",
                           "holder_id": iso or ("OTHER" if r["provider_id"] in ("P5",) else country_name[r["provider_id"]]),
                           "share": share, "year": year, "source_id": "SRC-CSET"})
            continue
        if r["provider_id"] in AGGREGATE_PROVIDERS:
            market.append({"cset_id": nid, "item_id": target or None, "holder_type": "other", "holder_id": "OTHER_COMPANIES",
                           "share": share, "year": year, "source_id": "SRC-CSET"})
            continue
        cid = cos.by_cset.get(r["provider_id"])
        if not cid:
            continue
        market.append({"cset_id": nid, "item_id": target or None, "holder_type": "company", "holder_id": cid,
                       "share": share, "year": year, "source_id": "SRC-CSET"})
        if target:
            kind = "COMPANY_MANUFACTURES_EQUIPMENT" if target.startswith("EQ") else "COMPANY_MANUFACTURES_MATERIAL"
            rel.add(kind, cid, target, "REPORTED", "SRC-CSET", f"CSET 품목 '{inputs[nid]['input_name']}'",
                    share=share, year=year, cset_id=nid)
            cos.add_unique(cos.items[cid]["tracks"], track_of(target))
    for i, m in enumerate(market):
        m["id"] = f"MS-{i + 1:05d}"
    return market, items


def segment_relations(rel: Rel, cos: Companies):
    smap = {(r["segment"], r["detail"]): split(r["target_ids"]) for r in rows(SRC / "relations" / "segment_map.csv")}
    for c in cos.items.values():
        if "SRC-SEGMENTS" not in c["source_ids"]:
            continue
        for t in smap.get((c["segment"], c["segment_detail"]), []):
            kind = {"EQ": "COMPANY_MANUFACTURES_EQUIPMENT", "PT": "COMPANY_MANUFACTURES_PART",
                    "MT": "COMPANY_MANUFACTURES_MATERIAL"}[t.split("-")[0]]
            rel.add(kind, c["id"], t, "CANDIDATE", "SRC-SEGMENTS", f"기업 분류 '{c['segment_detail']}' 기준 — 제품 확인 필요")
            cos.add_unique(c["tracks"], track_of(t))


# ---------------------------------------------------------------- facilities
SITE_SOURCES = {
    "epa.gov": "미국 EPA FRS", "european-semiconductor-atlas": "European Semiconductor Atlas", "wikipedia.org": "Wikipedia",
    "dart.fss.or.kr": "OpenDART", "aird.idx.or.kr": "AIRD 공장등록", "samsung.com": "삼성전자", "tsmc.com": "TSMC",
    "micron.com": "Micron", "openstreetmap.org": "OpenStreetMap",
}


SUFFIX = re.compile(r"\b(incorporated|inc|corporation|corp|company|co|llc|ltd|limited|plc|ag|gmbh|sa|nv|bv|kk|holdings?|group|technologies|technology|tech|international)\b")
REGION = re.compile(r"\b(america|americas|usa|us|north america|korea|japan|europe|asia|taiwan|china|germany|singapore|malaysia)\b")
KO_PREFIX = [("에스케이", "sk"), ("엘지", "lg"), ("케이씨", "kc")]


def loose(name: str, region: bool = False) -> str:
    s = (name or "").lower()
    for a, b in KO_PREFIX:
        s = s.replace(a, b)
    s = re.sub(r"\(주\)|㈜|주식회사|[,\.\-&']", " ", s)
    s = SUFFIX.sub(" ", s)
    if region:
        s = REGION.sub(" ", s)
    return re.sub(r"\s+", "", s)


def facility_matcher(cos: Companies):
    idx = {}
    for c in cos.items.values():
        for n in [c["name_ko"], c["name_en"], *c["aliases"]]:
            k = loose(n or "")
            if len(k) >= 3:
                idx.setdefault(k, c["id"])

    def match(owner: str):
        c = cos.find(owner)
        if c:
            return c["id"], "exact"
        k = loose(owner)
        if k in idx:
            return idx[k], "normalized"
        k = loose(owner, region=True)
        if len(k) >= 4 and k in idx:
            return idx[k], "subsidiary"
        return None, None
    return match


def build_facilities(rel: Rel, cos: Companies):
    data = json.loads((RAW / "sangsaengnews" / "semiconductor-sites.json").read_text(encoding="utf-8"))
    out = []
    match = facility_matcher(cos)
    for s in data["sites"]:
        if s.get("lat") is None or s.get("lng") is None:
            continue
        cid, how = match(s.get("company") or "")
        c = cos.items[cid] if cid else None
        src = s.get("source") or ""
        label = next((v for k, v in SITE_SOURCES.items() if k in src), None)
        fa = {"id": f"FA-{len(out) + 1:05d}", "company_id": c["id"] if c else None, "owner_name": s.get("company") or None,
              "name": s.get("name") or None, "type": s.get("type") or "other", "country": s.get("country") or None,
              "address": s.get("address") or None, "lat": round(float(s["lat"]), 5), "lng": round(float(s["lng"]), 5),
              "status": "REPORTED", "source_id": "SRC-SITES", "source_url": src or None, "source_label": label,
              "match": how}
        out.append(fa)
        if c:
            note = {"normalized": "법인 접미어 제외 이름 일치", "subsidiary": "지역 법인(자회사) 명의 — 이름 일치"}.get(how)
            rel.add("COMPANY_OPERATES_FACILITY", c["id"], fa["id"], "REPORTED", "SRC-SITES", note)
    return out, len(data["sites"])


# ---------------------------------------------------------------- main
def main() -> int:
    proc, eq, md, pt, mt, rm, tc = load_taxonomy()
    rel = Rel()
    general_relations(rel, proc, eq, md, pt, mt, rm, tc)
    cos = Companies()
    build_companies(cos)
    market, cset_items = cset_relations(rel, cos)
    segment_relations(rel, cos)
    facilities, sites_total = build_facilities(rel, cos)

    companies = sorted(cos.items.values(), key=lambda c: c["id"])
    for c in companies:
        c["source_ids"] = sorted(set(c["source_ids"]))
    countries = sorted({c["country"] for c in companies if c["country"]} | {f["country"] for f in facilities if f["country"]}
                       | {m["holder_id"] for m in market if m["holder_type"] == "country" and len(m["holder_id"]) == 2})
    countries = [{"id": c, "name_ko": COUNTRY_KO.get(c)} for c in countries]
    sources = rows(SRC / "sources.csv")
    for s in sources:
        s["records"] = None
    log = rows(SRC / "collection_log.csv")
    models = rows(SRC / "equipment_models.csv") if (SRC / "equipment_models.csv").exists() else []

    by_type = defaultdict(lambda: defaultdict(int))
    for r in rel.items:
        by_type[r["type"]][r["status"]] += 1
    counts = {
        "processes": len(proc), "equipment_categories": len(eq), "equipment_models": len(models), "modules": len(md),
        "part_categories": len(pt), "material_categories": len(mt), "raw_materials": len(rm), "technologies": len(tc),
        "companies": len(companies), "companies_verified": sum(c["identity_status"] == "VERIFIED" for c in companies),
        "companies_reported": sum(c["identity_status"] == "REPORTED" for c in companies),
        "companies_candidate": sum(c["identity_status"] == "CANDIDATE" for c in companies),
        "facilities": len(facilities), "facilities_linked": sum(1 for f in facilities if f["company_id"]),
        "sites_total": sites_total, "relations": len(rel.items), "market_statistics": len(market),
        "relations_by_type": {k: dict(v) for k, v in sorted(by_type.items())},
    }
    src_records = {"SRC-CSET": len(market), "SRC-TAXONOMY": sum(1 for r in rel.items if r["source_id"] == "SRC-TAXONOMY"),
                   "SRC-SITES": len(facilities), "SRC-DART": sum("SRC-DART" in c["source_ids"] for c in companies),
                   "SRC-SEGMENTS": sum(1 for r in rel.items if r["source_id"] == "SRC-SEGMENTS"),
                   "SRC-SPEC": sum("SRC-SPEC" in c["source_ids"] for c in companies)}
    for s in sources:
        s["records"] = src_records.get(s["id"])
    db = {
        "meta": {"name": "SEMI ATLAS", "built": TODAY, "version": 1, "counts": counts,
                 "statuses": ["VERIFIED", "REPORTED", "GENERAL", "CANDIDATE", "UNKNOWN"]},
        "sources": sources, "collection_log": log,
        "processes": proc, "equipment_categories": eq, "equipment_models": models, "modules": md,
        "part_categories": pt, "material_categories": mt, "raw_materials": rm, "technologies": tc,
        "countries": countries, "companies": companies, "facilities": facilities, "relations": rel.items,
        "market_statistics": market, "cset_items": cset_items,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(db, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (ROOT / "data" / "processed" / "counts.json").write_text(json.dumps(counts, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(counts, ensure_ascii=False, indent=1))
    print(f"저장: {OUT.relative_to(ROOT)} ({OUT.stat().st_size / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
