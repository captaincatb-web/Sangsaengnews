import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { Card, EntityLink, PageHead, Seg, StatusBadge, SourceRef, fmt } from "../components/ui";
import { Tree, buildTree } from "../components/Tree";
import { EntityPanel } from "../components/EntityPanel";
import { Graph } from "../components/Graph";
import { Chart } from "../components/Chart";
import { DataTable, type Column } from "../components/DataTable";
import { equipmentChain } from "../services/graph";
import { REL_LABEL, descendants, makersOf } from "../services/db";
import type { Relation } from "../types/db";

type View = "tree" | "graph" | "matrix" | "table";
type Axis = "equipment" | "part";

export default function EquipmentParts() {
  const a = useAtlas();
  const [sp, setSp] = useSearchParams();
  const view = (sp.get("view") as View) || "tree";
  const axis = (sp.get("axis") as Axis) || "equipment";
  const sel = sp.get("id") || (axis === "equipment" ? "EQ-ETCH" : "PT-CH-ESC");
  const set = useCallback((k: string, v: string) => { const n = new URLSearchParams(sp); n.set(k, v); if (k === "axis") n.delete("id"); setSp(n, { replace: true }); }, [sp, setSp]);
  const select = useCallback((id: string) => set("id", id), [set]);

  const eqTree = useMemo(() => buildTree(a.db.equipment_categories, (e) => e.name_ko, (e) => ({ sub: e.name_en, count: makersOf(a, e.id).length || undefined, color: "#2563eb" })), [a]);
  const ptTree = useMemo(() => buildTree(a.db.part_categories, (p) => p.name_ko, (p) => ({ sub: p.name_en, count: makersOf(a, p.id).length || undefined, color: "#0f766e" })), [a]);

  return (
    <div>
      <PageHead no="02 EQUIPMENT & PARTS" title="설비·부품 공급망"
        desc="설비 유형을 고르면 구성 모듈 → 부품 분류 → 생산 기업까지 이어집니다. 부품을 기준으로 거꾸로(어느 설비·공정에 쓰이는지) 볼 수도 있습니다. 점선 = 일반 구성(GENERAL), 점점선 = 후보(CANDIDATE)."
        right={<div className="flex flex-wrap gap-2">
          <Seg label="탐색 기준" value={axis} onChange={(v) => set("axis", v)} options={[["equipment", "설비 기준"], ["part", "부품 기준(역방향)"]]} />
          <Seg label="보기 방식" value={view} onChange={(v) => set("view", v)} options={[["tree", "트리"], ["graph", "그래프"], ["matrix", "Matrix"], ["table", "표"]]} />
        </div>} />
      {view === "matrix" ? <Matrix onPick={(e) => { const n = new URLSearchParams(sp); n.set("axis", "equipment"); n.set("id", e); n.set("view", "tree"); setSp(n); }} />
        : view === "table" ? <Tables />
        : (
          <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
            <Card title={axis === "equipment" ? "설비 분류" : "부품 분류"} className="lg:sticky lg:top-16 lg:self-start">
              <div className="max-h-[70vh] overflow-y-auto pr-1">
                <Tree label={axis === "equipment" ? "설비 분류 트리" : "부품 분류 트리"} nodes={axis === "equipment" ? eqTree : ptTree} selected={sel} onSelect={select} defaultOpen={1} />
              </div>
              <p className="mt-2 text-[11px] muted">오른쪽 숫자 = 연결된 생산 기업 관계 수(하위 포함)</p>
            </Card>
            <div className="min-w-0 space-y-4">
              {view === "graph" && axis === "equipment" && <EqGraph id={sel} onSelect={select} />}
              {view === "graph" && axis === "part" && <PartGraph id={sel} />}
              <Card title="상세"><EntityPanel id={sel} /></Card>
              {axis === "part" && <PartUsage id={sel} />}
            </div>
          </div>
        )}
    </div>
  );
}

function EqGraph({ id, onSelect }: { id: string; onSelect: (id: string) => void }) {
  const a = useAtlas();
  const [makers, setMakers] = useState(true);
  const g = useMemo(() => equipmentChain(a, id, makers), [a, id, makers]);
  const pick = useCallback((x: string) => { if (x.startsWith("EQ-")) onSelect(x); }, [onSelect]);
  return (
    <Card title={`${a.byId.get(id)?.name} — 공정·모듈·부품·기업`} right={<label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={makers} onChange={(e) => setMakers(e.target.checked)} />기업 표시</label>}>
      <Graph nodes={g.nodes} edges={g.edges} onSelect={pick} label="설비 구성 네트워크 그래프" />
      <Legend />
    </Card>
  );
}

function PartGraph({ id }: { id: string }) {
  const a = useAtlas();
  const g = useMemo(() => {
    const nodes = new Map<string, any>();
    const edges: any[] = [];
    const node = (x: string, root = false) => { const e = a.byId.get(x); if (e && !nodes.has(x)) nodes.set(x, { id: x, label: e.name, kind: e.kind, root }); };
    node(id, true);
    (a.inc.get(id) ?? []).forEach((r) => {
      if (r.type === "EQUIPMENT_USES_PART_CATEGORY" && a.byId.get(r.from)?.raw.parent_id) return; // 하위 설비는 생략(상위만)
      node(r.from); edges.push({ id: r.id, source: r.from, target: id, status: r.status });
    });
    return { nodes: [...nodes.values()], edges };
  }, [a, id]);
  return <Card title={`${a.byId.get(id)?.name} — 사용 설비·모듈·생산 기업`}><Graph nodes={g.nodes} edges={g.edges} layout="concentric" label="부품 역방향 그래프" /><Legend /></Card>;
}

function PartUsage({ id }: { id: string }) {
  const a = useAtlas();
  const eqs = (a.inc.get(id) ?? []).filter((r) => r.type === "EQUIPMENT_USES_PART_CATEGORY").map((r) => r.from);
  const procs = new Set<string>();
  eqs.forEach((e) => (a.inc.get(e) ?? []).filter((r) => r.type === "PROCESS_USES_EQUIPMENT").forEach((r) => procs.add(r.from)));
  return (
    <Card title="이 부품이 쓰이는 공정(설비 경유 · 일반 구성 기준)">
      <div className="flex flex-wrap gap-1.5 text-sm">{[...procs].map((p) => <EntityLink key={p} id={p} />)}{!procs.size && <span className="muted">없음</span>}</div>
      <p className="mt-2 text-xs muted">설비 {eqs.length}종의 일반 구성에서 유도했습니다. 특정 설비 모델 장착 여부는 확인되지 않았습니다.</p>
    </Card>
  );
}

export function Legend() {
  return (
    <div className="mt-2 flex flex-wrap gap-3 text-[11px] muted">
      {[["공정", "#334155"], ["설비", "#2563eb"], ["모듈", "#6366f1"], ["부품", "#0f766e"], ["소재", "#15803d"], ["원자재", "#b45309"], ["기업", "#475569"], ["기술", "#7c3aed"]].map(([l, c]) => (
        <span key={l} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{l}</span>
      ))}
      <span>실선 보고/검증 · 점선 일반 · 점점선 후보</span>
    </div>
  );
}

function Matrix({ onPick }: { onPick: (eq: string) => void }) {
  const a = useAtlas();
  const [level, setLevel] = useState<"top" | "all">("top");
  const data = useMemo(() => {
    const eqs = a.db.equipment_categories.filter((e) => (level === "top" ? !e.parent_id : true));
    const groups = a.db.part_categories.filter((p) => !p.parent_id);
    const groupOf = new Map<string, string>();
    a.db.part_categories.forEach((p) => groupOf.set(p.id, p.parent_id || p.id));
    const cells: [number, number, number][] = [];
    eqs.forEach((e, i) => {
      const ids = level === "top" ? descendants(a, e.id) : [e.id];
      const parts = new Set<string>();
      ids.forEach((x) => (a.out.get(x) ?? []).filter((r) => r.type === "EQUIPMENT_USES_PART_CATEGORY").forEach((r) => parts.add(r.to)));
      groups.forEach((g, j) => {
        const n = [...parts].filter((p) => groupOf.get(p) === g.id).length;
        if (n) cells.push([j, i, n]);
      });
    });
    return { eqs, groups, cells };
  }, [a, level]);
  const option = useMemo(() => ({
    tooltip: { formatter: (p: any) => `${data.eqs[p.value[1]].name_ko} × ${data.groups[p.value[0]].name_ko}<br/>부품 분류 ${p.value[2]}종 (일반 구성)` },
    grid: { left: 170, right: 20, top: 90, bottom: 10 },
    xAxis: { type: "category", position: "top", data: data.groups.map((g) => g.name_ko), axisLabel: { rotate: 40, fontSize: 11, interval: 0 } },
    yAxis: { type: "category", inverse: true, data: data.eqs.map((e) => e.name_ko), axisLabel: { fontSize: 11, interval: 0 } },
    visualMap: { min: 0, max: Math.max(...data.cells.map((c) => c[2]), 1), show: false, inRange: { color: ["#ccfbf1", "#0f766e"] } },
    series: [{ type: "heatmap", data: data.cells, label: { show: true, fontSize: 10 } }],
  }) as any, [data]);
  const click = useCallback((p: any) => onPick(data.eqs[p.value[1]].id), [data, onPick]);
  return (
    <Card title="Equipment–Part Matrix" right={<Seg label="설비 단계" value={level} onChange={setLevel} options={[["top", "대분류"], ["all", "전체 분류"]]} />}>
      <p className="mb-2 text-xs muted">칸의 숫자 = 해당 설비 유형의 일반 구성(GENERAL)에 포함된 부품 분류 수. 칸을 누르면 그 설비로 이동합니다. 특정 모델 장착·납품 확인 아님.</p>
      <Chart option={option} height={Math.max(360, data.eqs.length * 22 + 110)} label="설비와 부품 그룹 매트릭스 히트맵" onClick={click} />
    </Card>
  );
}

function Tables() {
  const a = useAtlas();
  const [kind, setKind] = useState<"maker" | "eq" | "part">("maker");
  const makerRows = useMemo(() => a.db.relations.filter((r) => ["COMPANY_MANUFACTURES_EQUIPMENT", "COMPANY_MANUFACTURES_PART", "COMPANY_REPAIRS_PART", "COMPANY_REFURBISHES_PART"].includes(r.type)), [a]);
  const name = (id: string) => a.byId.get(id)?.name ?? id;
  const country = (id: string) => a.db.companies.find((c) => c.id === id)?.country ?? "";
  const makerCols: Column<Relation>[] = [
    { key: "co", label: "기업", get: (r) => name(r.from), render: (r) => <EntityLink id={r.from} /> },
    { key: "cn", label: "국가", get: (r) => country(r.from) },
    { key: "rel", label: "관계", get: (r) => REL_LABEL[r.type] },
    { key: "item", label: "품목", get: (r) => name(r.to), render: (r) => <EntityLink id={r.to} /> },
    { key: "share", label: "점유율(%)", get: (r) => r.share ?? null, sort: (r) => r.share ?? -1 },
    { key: "year", label: "기준연도", get: (r) => r.year ?? null },
    { key: "status", label: "상태", get: (r) => r.status, render: (r) => <StatusBadge s={r.status} /> },
    { key: "src", label: "출처", get: (r) => r.source_id, render: (r) => <SourceRef id={r.source_id} /> },
    { key: "note", label: "비고", get: (r) => r.note ?? "" },
  ];
  const eqRows = a.db.equipment_categories;
  const eqCols: Column<(typeof eqRows)[number]>[] = [
    { key: "id", label: "ID", get: (r) => r.id },
    { key: "group", label: "그룹", get: (r) => r.group },
    { key: "ko", label: "설비", get: (r) => r.name_ko, render: (r) => <EntityLink id={r.id} /> },
    { key: "en", label: "영문", get: (r) => r.name_en },
    { key: "alias", label: "별칭", get: (r) => r.aliases.join("; ") },
    { key: "proc", label: "적용 공정", get: (r) => r.process_ids.map(name).join("; ") },
    { key: "mods", label: "모듈 수", get: (r) => (a.out.get(r.id) ?? []).filter((x) => x.type === "EQUIPMENT_CONTAINS_MODULE").length },
    { key: "parts", label: "일반 부품 수", get: (r) => (a.out.get(r.id) ?? []).filter((x) => x.type === "EQUIPMENT_USES_PART_CATEGORY").length },
    { key: "makers", label: "생산 기업 수", get: (r) => new Set(makersOf(a, r.id).map((x) => x.from)).size },
  ];
  const ptRows = a.db.part_categories;
  const ptCols: Column<(typeof ptRows)[number]>[] = [
    { key: "id", label: "ID", get: (r) => r.id },
    { key: "group", label: "그룹", get: (r) => r.group },
    { key: "ko", label: "부품", get: (r) => r.name_ko, render: (r) => <EntityLink id={r.id} /> },
    { key: "en", label: "영문", get: (r) => r.name_en },
    { key: "alias", label: "별칭", get: (r) => r.aliases.join("; ") },
    { key: "cons", label: "소모성", get: (r) => (r.consumable == null ? "" : r.consumable ? "Y" : "N") },
    { key: "eq", label: "사용 설비 유형 수", get: (r) => (a.inc.get(r.id) ?? []).filter((x) => x.type === "EQUIPMENT_USES_PART_CATEGORY").length },
    { key: "mk", label: "생산 기업(후보 포함)", get: (r) => new Set(makersOf(a, r.id).map((x) => x.from)).size },
  ];
  return (
    <Card title="표 보기" right={<Seg label="표 종류" value={kind} onChange={setKind} options={[["maker", "기업–품목 관계"], ["eq", "설비 분류"], ["part", "부품 분류"]]} />}>
      {kind === "maker" && <DataTable name="semi-atlas_equipment_part_makers" caption="기업–설비·부품 관계" rows={makerRows} columns={makerCols} />}
      {kind === "eq" && <DataTable name="semi-atlas_equipment_categories" caption="설비 분류" rows={eqRows} columns={eqCols} />}
      {kind === "part" && <DataTable name="semi-atlas_part_categories" caption="부품 분류" rows={ptRows} columns={ptCols} />}
      <p className="mt-2 text-xs muted">총 {fmt(makerRows.length)}건 중 후보(CANDIDATE) {fmt(makerRows.filter((r) => r.status === "CANDIDATE").length)}건 · 국내 기업 {fmt(new Set(makerRows.filter((r) => country(r.from) === "KR").map((r) => r.from)).size)}곳</p>
    </Card>
  );
}
