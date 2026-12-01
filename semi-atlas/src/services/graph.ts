// 엔티티 주변 관계로 네트워크 그래프 요소를 만든다(화면 공통).
import type { Atlas } from "./db";
import { REL_LABEL, kindOf } from "./db";
import type { GEdge, GNode } from "../components/Graph";

export interface GraphOpts { depth?: number; types?: string[]; statuses?: string[]; maxNodes?: number }

export function neighborhood(a: Atlas, root: string, opts: GraphOpts = {}) {
  const { depth = 1, types, statuses, maxNodes = 160 } = opts;
  const nodes = new Map<string, GNode>();
  const edges = new Map<string, GEdge>();
  const add = (id: string, isRoot = false) => {
    if (nodes.has(id)) return true;
    if (nodes.size >= maxNodes) return false;
    const e = a.byId.get(id);
    if (!e) return false;
    nodes.set(id, { id, label: e.name, kind: kindOf(id) === "country" ? "country" : e.kind, root: isRoot });
    return true;
  };
  add(root, true);
  const model = a.db.equipment_models.find((m) => m.id === root);
  if (model) {  // 모델 → 설비 분류·제조사(관계 표가 아니라 모델 속성)
    for (const [id, label] of [[model.equipment_category_id, "설비 분류"], [model.company_id, "제조사"]] as const) {
      if (id && add(id)) edges.set(`${root}>${id}`, { id: `${root}>${id}`, source: id, target: root, label, status: model.status });
    }
  }
  let frontier = [root];
  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      const rels = [...(a.out.get(id) ?? []), ...(a.inc.get(id) ?? [])].filter(
        (r) => (!types || types.includes(r.type)) && (!statuses || statuses.includes(r.status)) && r.type !== "COMPANY_OPERATES_FACILITY",
      );
      for (const r of rels) {
        const other = r.from === id ? r.to : r.from;
        const had = nodes.has(other);
        if (!add(other)) continue;
        edges.set(r.id, { id: r.id, source: r.from, target: r.to, label: REL_LABEL[r.type], status: r.status });
        if (!had) next.push(other);
      }
    }
    frontier = next;
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()], truncated: nodes.size >= maxNodes };
}

/** 설비 → 모듈 → 부품 그룹 → 부품 기업 (TRACK 01 체인). 부품은 그룹으로 묶어 읽기 쉽게 표시 */
export function equipmentChain(a: Atlas, eqId: string, withMakers = true) {
  const nodes = new Map<string, GNode>();
  const edges = new Map<string, GEdge>();
  const node = (id: string, root = false, label?: string) => { const e = a.byId.get(id); if (e && !nodes.has(id)) nodes.set(id, { id, label: label ?? e.name, kind: e.kind, root }); };
  const edge = (id: string, source: string, target: string, status: string) => { if (!edges.has(id)) edges.set(id, { id, source, target, status }); };
  const groupOf = (p: string) => (a.byId.get(p)?.raw.parent_id as string) || p;
  node(eqId, true);
  const parts = new Set((a.out.get(eqId) ?? []).filter((r) => r.type === "EQUIPMENT_USES_PART_CATEGORY").map((r) => r.to));
  const groupCount = new Map<string, number>();
  parts.forEach((p) => groupCount.set(groupOf(p), (groupCount.get(groupOf(p)) ?? 0) + 1));
  for (const r of (a.out.get(eqId) ?? []).filter((r) => r.type === "EQUIPMENT_CONTAINS_MODULE")) {
    node(r.to);
    edge(r.id, eqId, r.to, r.status);
    for (const m of (a.out.get(r.to) ?? []).filter((x) => x.type === "MODULE_CONTAINS_PART" && parts.has(x.to))) {
      const g = groupOf(m.to);
      node(g, false, `${a.byId.get(g)?.name} (${groupCount.get(g)})`);
      edge(`${r.to}>${g}`, r.to, g, m.status);
    }
  }
  for (const r of (a.inc.get(eqId) ?? []).filter((x) => x.type === "PROCESS_USES_EQUIPMENT")) {
    node(r.from);
    edge(r.id, r.from, eqId, r.status);
  }
  if (withMakers) {
    for (const r of (a.inc.get(eqId) ?? []).filter((x) => x.type.startsWith("COMPANY_MANUFACTURES")).slice(0, 25)) {
      node(r.from);
      edge(r.id, r.from, eqId, r.status);
    }
    for (const p of parts) {
      for (const r of (a.inc.get(p) ?? []).filter((x) => x.type.startsWith("COMPANY_")).slice(0, 6)) {
        const g = groupOf(p);
        node(r.from);
        edge(`${r.from}>${g}`, r.from, g, r.status);
      }
    }
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}
