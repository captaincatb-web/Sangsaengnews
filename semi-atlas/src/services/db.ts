// 데이터 접근 계층. 화면은 이 모듈만 사용한다(저장소를 바꿔도 화면 코드는 그대로).
import type { DB, Entity, Kind, Relation, Status } from "../types/db";

export const KIND_BY_PREFIX: Record<string, Kind> = {
  P: "process", EQ: "equipment", EM: "equipment", MD: "module", PT: "part", MT: "material", RM: "raw", TC: "technology", CO: "company", FA: "facility",
};
export const kindOf = (id: string): Kind => KIND_BY_PREFIX[id.split("-")[0]] ?? "country";

export const LINK_LABEL: Record<string, string> = {
  curated: "운영 법인 확인", exact: "이름 완전 일치", legal_suffix: "법인 표기 차이", subsidiary_inferred: "추정: 지역 법인", ambiguous: "동명 기업 — 미연결",
};

export const REL_LABEL: Record<string, string> = {
  PROCESS_USES_EQUIPMENT: "공정 적용 설비",
  EQUIPMENT_CONTAINS_MODULE: "설비 구성 모듈",
  MODULE_CONTAINS_PART: "모듈 구성 부품",
  EQUIPMENT_USES_PART_CATEGORY: "설비 유형 일반 부품",
  EQUIPMENT_MODEL_USES_PART: "모델 적용 확인 부품",
  COMPANY_MANUFACTURES_EQUIPMENT: "설비 생산",
  COMPANY_MANUFACTURES_PART: "부품 생산",
  COMPANY_REPAIRS_PART: "부품 수리",
  COMPANY_REFURBISHES_PART: "부품 재생",
  PROCESS_USES_MATERIAL: "공정 투입 소재",
  COMPANY_MANUFACTURES_MATERIAL: "소재 생산",
  RAW_MATERIAL_FOR_MATERIAL: "원재료 → 소재",
  COMPANY_SUPPLIES_RAW_MATERIAL: "원재료 공급",
  TECHNOLOGY_USES: "기술 연관",
  COMPANY_SUPPLIES_TO_COMPANY: "기업 간 공급(근거 있음)",
  COMPANY_OPERATES_FACILITY: "시설 운영",
};

export const STATUS_INFO: Record<Status | "SAMPLE", { label: string; desc: string }> = {
  VERIFIED: { label: "검증", desc: "공식 자료(공시·기업 공식 문서)로 확인" },
  REPORTED: { label: "보고", desc: "공개 데이터셋·보고서·언론에 근거" },
  GENERAL: { label: "일반", desc: "일반적 공정·설비 지식. 특정 모델·거래 확인 아님" },
  CANDIDATE: { label: "후보", desc: "조사 후보. 공식 자료 검증 필요" },
  UNKNOWN: { label: "미확인", desc: "정보 없음" },
  SAMPLE: { label: "예시", desc: "화면 설명용 예시. 실제 데이터 아님" },
};

export interface Atlas {
  db: DB;
  byId: Map<string, Entity>;
  out: Map<string, Relation[]>;
  inc: Map<string, Relation[]>;
  children: Map<string, string[]>;
  entities: Entity[];
}

function entity(kind: Kind, raw: any, name: string, sub?: string, aliases: string[] = []): Entity {
  return { id: raw.id, kind, name, sub, aliases, raw };
}

const regionKo = (() => { try { return new Intl.DisplayNames(["ko"], { type: "region" }); } catch { return null; } })();
export function countryName(a: { db: DB }, id: string | null | undefined): string {
  if (!id) return "";
  const c = a.db.countries.find((x) => x.id === id);
  if (c?.name_ko) return c.name_ko;
  try { return regionKo?.of(id) ?? id; } catch { return id; }
}

export function companyName(c: { name_ko: string | null; name_en: string | null }) {
  return c.name_ko || c.name_en || "(이름 미상)";
}

export function buildAtlas(db: DB): Atlas {
  const entities: Entity[] = [];
  db.processes.forEach((p) => entities.push(entity("process", p, p.name_ko, p.name_en, p.aliases)));
  db.equipment_categories.forEach((e) => entities.push(entity("equipment", e, e.name_ko, e.name_en, e.aliases)));
  db.equipment_models.forEach((m) => entities.push(entity("equipment", m, m.model_name, `${m.company_name} · 설비 모델`, m.family ? [m.family] : [])));
  db.modules.forEach((m) => entities.push(entity("module", m, m.name_ko, m.name_en, m.aliases)));
  db.part_categories.forEach((p) => entities.push(entity("part", p, p.name_ko, p.name_en, p.aliases)));
  db.material_categories.forEach((m) => entities.push(entity("material", m, m.name_ko, m.name_en, m.aliases)));
  db.raw_materials.forEach((r) => entities.push(entity("raw", r, r.name_ko, r.name_en, r.aliases)));
  db.technologies.forEach((t) => entities.push(entity("technology", t, t.name_ko, t.name, t.aliases)));
  db.companies.forEach((c) =>
    entities.push(entity("company", c, companyName(c), c.name_ko && c.name_en ? c.name_en : undefined, c.aliases)));
  const byId = new Map(entities.map((e) => [e.id, e]));
  db.facilities.forEach((f) => byId.set(f.id, entity("facility", f, f.name || f.owner_name || f.id, f.address || undefined)));
  const out = new Map<string, Relation[]>();
  const inc = new Map<string, Relation[]>();
  for (const r of db.relations) {
    (out.get(r.from) ?? out.set(r.from, []).get(r.from)!).push(r);
    (inc.get(r.to) ?? inc.set(r.to, []).get(r.to)!).push(r);
  }
  const children = new Map<string, string[]>();
  for (const list of [db.processes, db.equipment_categories, db.part_categories, db.material_categories] as { id: string; parent_id: string }[][]) {
    for (const x of list) if (x.parent_id) (children.get(x.parent_id) ?? children.set(x.parent_id, []).get(x.parent_id)!).push(x.id);
  }
  return { db, byId, out, inc, children, entities };
}

export const outRel = (a: Atlas, id: string, type?: string) => (a.out.get(id) ?? []).filter((r) => !type || r.type === type);
export const inRel = (a: Atlas, id: string, type?: string) => (a.inc.get(id) ?? []).filter((r) => !type || r.type === type);

export function descendants(a: Atlas, id: string): string[] {
  const res: string[] = [];
  const stack = [id];
  while (stack.length) {
    const x = stack.pop()!;
    res.push(x);
    stack.push(...(a.children.get(x) ?? []));
  }
  return res;
}

export function ancestors(a: Atlas, id: string): string[] {
  const res: string[] = [];
  let cur = a.byId.get(id)?.raw?.parent_id as string | undefined;
  while (cur) {
    res.unshift(cur);
    cur = a.byId.get(cur)?.raw?.parent_id;
  }
  return res;
}

/** 기업이 생산하는 품목 관계 + 해당 품목이 상위 분류에 걸린 경우 하위 품목 조회용 */
export function makersOf(a: Atlas, itemId: string, includeDesc = true) {
  const ids = includeDesc ? descendants(a, itemId) : [itemId];
  const types = ["COMPANY_MANUFACTURES_EQUIPMENT", "COMPANY_MANUFACTURES_PART", "COMPANY_MANUFACTURES_MATERIAL", "COMPANY_REPAIRS_PART", "COMPANY_REFURBISHES_PART", "COMPANY_SUPPLIES_RAW_MATERIAL"];
  return ids.flatMap((i) => inRel(a, i).filter((r) => types.includes(r.type)));
}

// ---- 검색 (한글·영문·약어 Alias)
export function normalize(s: string) {
  return s.toLowerCase().replace(/[\s\-·_.()/]/g, "");
}

export function search(a: Atlas, q: string, limit = 30): Entity[] {
  const n = normalize(q);
  if (!n) return [];
  const scored: [number, Entity][] = [];
  for (const e of a.entities) {
    const names = [e.name, e.sub ?? "", ...e.aliases, e.id];
    let best = 0;
    for (const nm of names) {
      const v = normalize(nm);
      if (!v) continue;
      if (v === n) best = Math.max(best, 100);
      else if (v.startsWith(n)) best = Math.max(best, 70);
      else if (v.includes(n)) best = Math.max(best, 40);
    }
    if (best) scored.push([best + (e.kind === "company" ? 0 : 5), e]);
  }
  return scored.sort((x, y) => y[0] - x[0] || x[1].name.localeCompare(y[1].name)).slice(0, limit).map((x) => x[1]);
}

// ---- 위험 지표 (CSET 점유율 근거)
export interface Concentration {
  csetId: string; name: string; itemId: string | null; year: number | null;
  topCountry: { id: string; share: number } | null; countrySum: number;
  companyShares: { id: string; share: number }[]; companySum: number; otherShare: number; hhi: number | null; krShare: number | null;
}

export function concentration(a: Atlas): Concentration[] {
  const res: Concentration[] = [];
  for (const it of a.db.cset_items) {
    const ms = a.db.market_statistics.filter((m) => m.cset_id === it.id && m.share != null);
    if (!ms.length) continue;
    const latest = Math.max(...ms.map((m) => m.year ?? 0));
    const cur = ms.filter((m) => (m.year ?? 0) === latest);
    const countries = cur.filter((m) => m.holder_type === "country").map((m) => ({ id: m.holder_id, share: m.share! }));
    const companies = cur.filter((m) => m.holder_type === "company").map((m) => ({ id: m.holder_id, share: m.share! }));
    const companySum = companies.reduce((s, x) => s + x.share, 0);
    const otherShare = cur.filter((m) => m.holder_type === "other").reduce((s, m) => s + m.share!, 0);
    const countrySum = countries.reduce((s, x) => s + x.share, 0);
    countries.sort((x, y) => y.share - x.share);
    companies.sort((x, y) => y.share - x.share);
    // 이름이 확인된 기업 점유율 합계가 95% 이상일 때만 HHI 계산("기타 기업" 묶음은 제외)
    const hhi = companySum >= 95 ? Math.round(companies.reduce((s, x) => s + x.share * x.share, 0)) : null;
    const kr = countries.find((c) => c.id === "KR");
    res.push({ csetId: it.id, name: it.name, itemId: it.target_id, year: latest || null, topCountry: countries[0] ?? null, countrySum, companyShares: companies, companySum, otherShare, hhi, krShare: countries.length ? kr?.share ?? 0 : null });
  }
  return res;
}

let cache: Promise<Atlas> | null = null;
export function loadAtlas(): Promise<Atlas> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/db.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`db.json ${r.status}`);
      return r.json();
    })
    .then((db: DB) => buildAtlas(db));
  return cache;
}
