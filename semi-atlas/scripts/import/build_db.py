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

import argparse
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
        self.seq = 0

    def add(self, type_, a, b, status, source_id, note="", **extra):
        key = (type_, a, b, status, source_id)
        if key in self.keys:
            return
        self.keys.add(key)
        self.seq += 1
        r = {"id": f"R-{self.seq:05d}", "type": type_, "from": a, "to": b, "status": status,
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


def load_cset_and_candidate_companies(cos: Companies):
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


def build_companies(cos: Companies, public: bool):
    if not public:
        load_cset_and_candidate_companies(cos)
    # DART(소부장 정보 사이트 목록)
    sn = RAW / "sangsaengnews"
    # 기업 프로필 사이트의 현재 명단(site/data/companies.js)을 그대로 쓴다. 저장소 밖에서 돌릴 때만 원천 사본을 쓴다
    live = ROOT.parent / "site" / "data" / "companies.js"
    text = (live if live.exists() else sn / "companies.js").read_text(encoding="utf-8")
    dart = re.findall(r'\[\s*"([^"]+)",\s*"(\d{8})",\s*"([0-9A-Z]*)"(?:,\s*"([^"]*)")?', text)
    master = js_object(sn / "master.js", "window.SEMI_MASTER")
    mrows = {r["corp"]: r for r in master["rows"] if r.get("corp")}
    seg = {} if public else dict((code, (a, b)) for code, a, b in re.findall(
        r'"(\d{8})":\s*\["([^"]*)",\s*"([^"]*)"', (sn / "segments.js").read_text(encoding="utf-8")))
    entries = {corp: (name, stock) for name, corp, stock, _ in dart}
    for corp, r in mrows.items():
        entries.setdefault(corp, (r["n"], r["c"]))
    for corp, (name, stock) in entries.items():
        m = mrows.get(corp, {})
        c = cos.items.get(cos.by_corp.get(corp, "")) or cos.find(name)
        segment, detail = seg.get(corp, (None, None))
        kind = m.get("k") if not public and m.get("k") in ("장비", "소재", "부품") else None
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


# 시설 운영 법인 → 기업 연결. 위험 단어(Holdings·Group·Technology 등)는 지우지 않는다.
LEGAL = re.compile(r"\b(incorporated|inc|corporation|corp|company|co|llc|l\.?l\.?c|ltd|limited|plc|ag|gmbh|s\.?a|n\.?v|b\.?v|kk|k\.?k)\b")
REGION = re.compile(r"\b(america|americas|usa|us|u s|north america|korea|japan|europe|asia|taiwan|china|germany|singapore|malaysia)\b")
RISKY = re.compile(r"\b(holdings?|group|technolog(y|ies)|tech|international|semiconductors?|solutions?|systems?|electronics?)\b", re.I)
KO_PREFIX = [("에스케이", "sk"), ("엘지", "lg")]


def strict(name: str) -> str:
    """대소문자·공백·문장부호만 무시한 완전 일치용 키"""
    return re.sub(r"[\s,\.\-&'()㈜]", "", (name or "").lower()).replace("주식회사", "")


def legal_key(name: str, region: bool = False) -> str:
    s = (name or "").lower()
    for a, b in KO_PREFIX:
        s = s.replace(a, b)
    s = re.sub(r"\(주\)|㈜|주식회사", " ", s)
    s = re.sub(r"[,&'()]", " ", s).replace(".", "")
    s = LEGAL.sub(" ", s.replace("-", " "))
    if region:
        s = REGION.sub(" ", s)
    return re.sub(r"\s+", "", s)


def old_loose(name: str, region: bool = False) -> str:
    """이전 버전(0.1.1) 규칙 — 검토 목록 비교용"""
    s = (name or "").lower()
    for a, b in KO_PREFIX + [("케이씨", "kc")]:
        s = s.replace(a, b)
    s = re.sub(r"\(주\)|㈜|주식회사|[,\.\-&']", " ", s)
    s = re.sub(r"\b(incorporated|inc|corporation|corp|company|co|llc|ltd|limited|plc|ag|gmbh|sa|nv|bv|kk|holdings?|group|technologies|technology|tech|international)\b", " ", s)
    if region:
        s = REGION.sub(" ", s)
    return re.sub(r"\s+", "", s)


def facility_matcher(cos: Companies):
    names = lambda c: [c["name_ko"], c["name_en"], *c["aliases"]]
    idx_strict, idx_legal = defaultdict(set), defaultdict(set)
    for c in cos.items.values():
        for n in names(c):
            if n and len(strict(n)) >= 2:
                idx_strict[strict(n)].add(c["id"])
            k = legal_key(n or "")
            if len(k) >= 3:
                idx_legal[k].add(c["id"])
    curated = {strict(r["operator_name"]): r for r in rows(SRC / "companies" / "facility_operators.csv")}

    def match(owner: str):
        """(company_id, link_type, 후보 목록). link_type: curated·exact·legal_suffix·subsidiary_inferred·ambiguous·None"""
        k = strict(owner)
        if k in curated:
            c = cos.find(curated[k]["company"])
            if c:
                return c["id"], "curated", [c["id"]]
        for key, idx, kind in ((k, idx_strict, "exact"), (legal_key(owner), idx_legal, "legal_suffix"),
                               (legal_key(owner, True), idx_legal, "subsidiary_inferred")):
            if kind == "subsidiary_inferred" and len(key) < 4:
                continue
            ids = idx.get(key, set())
            if len(ids) == 1:
                return next(iter(ids)), kind, list(ids)
            if len(ids) > 1:
                return None, "ambiguous", sorted(ids)
        return None, None, []
    return match


LINK_STATUS = {"curated": "REPORTED", "exact": "REPORTED", "legal_suffix": "REPORTED", "subsidiary_inferred": "CANDIDATE"}
LINK_NOTE = {"curated": "운영 법인 확인 목록", "exact": "이름 완전 일치", "legal_suffix": "법인 형태 표기(Inc·Corp·㈜ 등)만 다름",
             "subsidiary_inferred": "지역 법인 명의 추정(모회사 확인 필요)"}


def build_facilities(rel: Rel, cos: Companies):
    data = json.loads((RAW / "sangsaengnews" / "semiconductor-sites.json").read_text(encoding="utf-8"))
    out, review = [], {}
    match = facility_matcher(cos)
    old_idx = {}
    for c in cos.items.values():
        for n in [c["name_ko"], c["name_en"], *c["aliases"]]:
            k = old_loose(n or "")
            if len(k) >= 3:
                old_idx.setdefault(k, c["id"])
    for s in data["sites"]:
        if s.get("lat") is None or s.get("lng") is None:
            continue
        owner = s.get("company") or ""
        cid, how, cands = match(owner)
        c = cos.items[cid] if cid else None
        src = s.get("source") or ""
        label = next((v for k, v in SITE_SOURCES.items() if k in src), None)
        fa = {"id": f"FA-{len(out) + 1:05d}", "company_id": c["id"] if c else None, "operator_name": owner or None,
              "owner_name": owner or None, "name": s.get("name") or None, "type": s.get("type") or "other",
              "country": s.get("country") or None, "address": s.get("address") or None,
              "lat": round(float(s["lat"]), 5), "lng": round(float(s["lng"]), 5),
              "status": "REPORTED", "source_id": "SRC-SITES", "source_url": src or None, "source_label": label,
              "link_type": how if c else ("ambiguous" if how == "ambiguous" else None),
              "link_status": LINK_STATUS.get(how) if c else None,
              "link_candidates": cands if how == "ambiguous" else None}
        out.append(fa)
        if c:
            rel.add("COMPANY_OPERATES_FACILITY", c["id"], fa["id"], LINK_STATUS[how], "SRC-SITES", LINK_NOTE[how], link_type=how)
        # 검토 목록: 이전 규칙과 비교
        old = None
        if not cos.find(owner):
            k = old_loose(owner)
            old = ("normalized", old_idx[k]) if k in old_idx else (("subsidiary", old_idx[old_loose(owner, True)]) if len(old_loose(owner, True)) >= 4 and old_loose(owner, True) in old_idx else None)
        else:
            old = ("exact", cos.find(owner)["id"])
        if (old and old[0] != "exact") or how in ("legal_suffix", "subsidiary_inferred", "ambiguous", "curated"):
            r = review.setdefault(owner, {"operator_name": owner, "facilities": 0, "old_type": old[0] if old else "",
                                          "old_company": old[1] if old else "", "new_type": how or "", "new_company": cid or "",
                                          "candidates": ";".join(cands) if how == "ambiguous" else "",
                                          "risky_words": ";".join(sorted({m.group(0).lower() for m in RISKY.finditer(owner)}))})
            r["facilities"] += 1
    return out, len(data["sites"]), review


# ---------------------------------------------------------------- 공식 근거(홈페이지·제품 페이지)
def official_companies(cos: Companies):
    for r in rows(SRC / "companies" / "official_companies.csv"):
        c = cos.items.get(cos.by_cset.get(r["cset_provider_id"], "")) if r["cset_provider_id"] else None
        c = c or cos.find(r["name_en"], r["name_ko"], r["legal_name"], *split(r["aliases"]))
        kw = dict(name_ko=r["name_ko"] or None, name_en=r["name_en"] or None,
                  aliases=[x for x in [r["legal_name"], *split(r["aliases"])] if x],
                  country=r["country"] or None, source_ids=["SRC-OFFICIAL-WEB"])
        if c:
            cos.merge(c, **kw)
        else:
            c = cos.new(**kw)
            c["identity_status"] = "VERIFIED"  # 공식 홈페이지로 존재·사업 확인
        c["website"] = c.get("website") or r["website"] or None
        c["hq"] = c.get("hq") or r["hq"] or None
        c.setdefault("evidence", []).append({"url": r["source_url"], "checked": r["checked"], "what": "기업 공식 소개"})


def official_relations(rel: Rel, cos: Companies, models: list[dict]) -> list[str]:
    errors, model_ids = [], {m["id"] for m in models}
    for r in rows(SRC / "relations" / "verified_relations.csv"):
        t = r["type"]
        if t == "EQUIPMENT_MODEL_USES_PART":
            a = r["subject"] if r["subject"] in model_ids else None
        else:
            c = cos.find(r["subject"])
            a = c["id"] if c else None
        if t == "COMPANY_SUPPLIES_TO_COMPANY":
            o = cos.find(r["object"])
            b = o["id"] if o else None
        else:
            b = r["object"]
        if not a or not b:
            errors.append(f"근거 관계 연결 실패: {r['subject']} → {r['object']} ({t})")
            continue
        rel.add(t, a, b, r["status"], "SRC-OFFICIAL-WEB", r["note"], evidence_url=r["evidence_url"],
                evidence_text=r["evidence_text"], evidence_kind=r["evidence_kind"], verified_at=r["checked"])
        if t.startswith("COMPANY_") and t != "COMPANY_SUPPLIES_TO_COMPANY":
            cos.add_unique(cos.items[a]["tracks"], track_of(b))
        if a.startswith("CO-"):  # 공식 근거가 있는 기업은 그 근거도 출처로 남긴다
            cos.add_unique(cos.items[a]["source_ids"], "SRC-OFFICIAL-WEB")
            ev = cos.items[a].setdefault("evidence", [])
            if not any(e["url"] == r["evidence_url"] for e in ev):
                ev.append({"url": r["evidence_url"], "checked": r["checked"], "what": "제품·사업 근거"})
            if cos.items[a]["identity_status"] == "CANDIDATE":  # 공식 홈페이지로 회사·사업 존재 확인
                cos.items[a]["identity_status"] = "VERIFIED"
    return errors


def dart_relations(rel: Rel, cos: Companies) -> list[str]:
    """DART 사업보고서 'II. 사업의 내용'에서 확인(발췌문 수작업 검토)한 생산 관계 — 같은 후보 관계를 VERIFIED 로 바꾼다"""
    path = SRC / "relations" / "dart_verified_relations.csv"
    errors = []
    if not path.exists():
        return errors
    for r in rows(path):
        cid = cos.by_corp.get(r["dart_corp"])
        if not cid:
            errors.append(f"DART 근거 연결 실패: {r['dart_corp']} → {r['object']}")
            continue
        drop = [x for x in rel.items if x["type"] == r["type"] and x["from"] == cid and x["to"] == r["object"] and x["status"] == "CANDIDATE"]
        for x in drop:
            rel.items.remove(x)
            rel.keys.discard((x["type"], x["from"], x["to"], x["status"], x["source_id"]))
        rel.add(r["type"], cid, r["object"], r["status"], "SRC-DART", r["note"], evidence_url=r["evidence_url"],
                evidence_text=r["evidence_text"], evidence_kind=r["evidence_kind"], verified_at=r["checked"])
        cos.add_unique(cos.items[cid]["tracks"], track_of(r["object"]))
    return errors


def load_models(cos: Companies, public: bool) -> list[dict]:
    out = []
    for r in rows(SRC / "equipment_models.csv"):
        c = cos.find(r["company"])
        if not c and public and r["company"] and r["source_id"] == "SRC-OFFICIAL-WEB" and r["source_url"]:
            c = cos.new(name_en=r["company"], identity_status="VERIFIED", tracks=["equipment"])
        if c:
            cos.add_unique(c["source_ids"], "SRC-OFFICIAL-WEB")
            if not any(e["url"] == r["source_url"] for e in c.setdefault("evidence", [])):
                c["evidence"].append({"url": r["source_url"], "checked": r["checked"], "what": "설비 제품 페이지"})
        out.append({"id": r["id"], "equipment_category_id": r["equipment_category_id"], "company_id": c["id"] if c else None,
                    "company_name": r["company"], "model_name": r["model_name"], "family": r["family"] or None,
                    "status": r["status"], "source_id": r["source_id"], "source_url": r["source_url"], "checked": r["checked"],
                    "note": r["note"] or None})
    return out


# ---------------------------------------------------------------- main
def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--profile", choices=["full", "public"], default="full", help="public: 비상업·내부 자료 제외")
    ap.add_argument("--out", type=Path, default=OUT)
    args = ap.parse_args()
    public = args.profile == "public"
    proc, eq, md, pt, mt, rm, tc = load_taxonomy()
    if public:
        for group in (proc, eq, md, pt, mt, rm, tc):
            for item in group:
                if "cset_id" in item:
                    item["cset_id"] = ""
    rel = Rel()
    general_relations(rel, proc, eq, md, pt, mt, rm, tc)
    cos = Companies()
    build_companies(cos, public)
    official_companies(cos)
    market, cset_items = [], []
    if not public:
        market, cset_items = cset_relations(rel, cos)
        segment_relations(rel, cos)
    models = load_models(cos, public)
    link_errors = official_relations(rel, cos, models)
    link_errors += dart_relations(rel, cos)
    facilities, sites_total, review = build_facilities(rel, cos)

    companies = sorted(cos.items.values(), key=lambda c: c["id"])
    for c in companies:
        c["source_ids"] = sorted(set(c["source_ids"]))
        c.setdefault("website", None); c.setdefault("hq", None); c.setdefault("evidence", [])
    countries = sorted({c["country"] for c in companies if c["country"]} | {f["country"] for f in facilities if f["country"]}
                       | {m["holder_id"] for m in market if m["holder_type"] == "country" and len(m["holder_id"]) == 2})
    countries = [{"id": c, "name_ko": COUNTRY_KO.get(c)} for c in countries]
    sources = rows(SRC / "sources.csv")
    excluded_sources = sorted(s["id"] for s in sources if public and s["public_ok"] != "Y")
    sources = [s for s in sources if s["id"] not in excluded_sources]
    srcmap = {s["id"]: s for s in sources}
    for r in rel.items:  # 관계마다 라이선스·공개 가능 여부
        s = srcmap.get(r["source_id"], {})
        r["license_class"] = s.get("license_class")
        r["public_ok"] = s.get("public_ok") == "Y"
    log = [r for r in rows(SRC / "collection_log.csv") if r["source_id"] not in excluded_sources]

    by_type = defaultdict(lambda: defaultdict(int))
    for r in rel.items:
        by_type[r["type"]][r["status"]] += 1
    link = defaultdict(int)
    for f in facilities:
        link[f["link_type"] or "none"] += 1
    counts = {
        "processes": len(proc), "equipment_categories": len(eq), "equipment_models": len(models), "modules": len(md),
        "part_categories": len(pt), "material_categories": len(mt), "raw_materials": len(rm), "technologies": len(tc),
        "companies": len(companies), "companies_verified": sum(c["identity_status"] == "VERIFIED" for c in companies),
        "companies_reported": sum(c["identity_status"] == "REPORTED" for c in companies),
        "companies_candidate": sum(c["identity_status"] == "CANDIDATE" for c in companies),
        "facilities": len(facilities), "facilities_linked": sum(1 for f in facilities if f["company_id"]),
        "facility_link_types": dict(link), "sites_total": sites_total, "relations": len(rel.items),
        "relations_verified": sum(r["status"] == "VERIFIED" for r in rel.items),
        "market_statistics": len(market), "relations_by_type": {k: dict(v) for k, v in sorted(by_type.items())},
        "link_errors": link_errors,
    }
    src_records = defaultdict(int)
    for r in rel.items:
        src_records[r["source_id"]] += 1
    src_records["SRC-CSET"] += len(market)
    src_records["SRC-SITES"] = len(facilities)
    src_records["SRC-OFFICIAL-WEB"] += len(models)
    for s in sources:
        s["records"] = src_records.get(s["id"]) or (sum(s["id"] in c["source_ids"] for c in companies) or None)
    db = {
        "meta": {"name": "SEMI ATLAS", "built": TODAY, "version": 2, "profile": args.profile, "counts": counts,
                 "statuses": ["VERIFIED", "REPORTED", "GENERAL", "CANDIDATE", "UNKNOWN"]},
        "sources": sources, "collection_log": log,
        "processes": proc, "equipment_categories": eq, "equipment_models": models, "modules": md,
        "part_categories": pt, "material_categories": mt, "raw_materials": rm, "technologies": tc,
        "countries": countries, "companies": companies, "facilities": facilities, "relations": rel.items,
        "market_statistics": market, "cset_items": cset_items,
    }
    if public:
        db["meta"]["excluded_sources"] = excluded_sources
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(db, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    if args.profile == "full":
        (ROOT / "data" / "processed" / "counts.json").write_text(json.dumps(counts, ensure_ascii=False, indent=2), encoding="utf-8")
        rv = ROOT / "data" / "review"
        rv.mkdir(exist_ok=True)
        cols = ["operator_name", "facilities", "old_type", "old_company", "new_type", "new_company", "candidates", "risky_words", "decision"]
        name = {c["id"]: (c["name_ko"] or c["name_en"]) for c in companies}
        with (rv / "facility-match-review.csv").open("w", newline="", encoding="utf-8-sig") as fh:
            w = csv.DictWriter(fh, fieldnames=cols + ["old_company_name", "new_company_name"])
            w.writeheader()
            for r in sorted(review.values(), key=lambda x: (-x["facilities"], x["operator_name"])):
                d = ("유지" if r["old_company"] == r["new_company"] and r["new_company"] else
                     "연결 해제(근거 부족)" if r["old_company"] and not r["new_company"] else
                     "변경" if r["old_company"] and r["new_company"] else "신규")
                w.writerow({**r, "decision": d, "old_company_name": name.get(r["old_company"], ""), "new_company_name": name.get(r["new_company"], "")})
    print(json.dumps({k: v for k, v in counts.items() if k != "relations_by_type"}, ensure_ascii=False, indent=1))
    print(f"저장: {args.out} ({args.out.stat().st_size / 1024:.0f} KB) · profile={args.profile}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
