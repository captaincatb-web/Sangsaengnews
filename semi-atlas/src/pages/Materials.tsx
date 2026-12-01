import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { Card, EntityLink, PageHead, Seg, StatusBadge, SourceRef, Planned } from "../components/ui";
import { Tree, buildTree, type TreeNode } from "../components/Tree";
import { EntityPanel } from "../components/EntityPanel";
import { Graph } from "../components/Graph";
import { DataTable, type Column } from "../components/DataTable";
import { Legend } from "./EquipmentParts";
import { makersOf } from "../services/db";
import type { Relation } from "../types/db";

type View = "tree" | "graph" | "table";

export default function Materials() {
  const a = useAtlas();
  const [sp, setSp] = useSearchParams();
  const view = (sp.get("view") as View) || "tree";
  const sel = sp.get("id") || "MT-GS-NF3";
  const set = useCallback((k: string, v: string) => { const n = new URLSearchParams(sp); n.set(k, v); setSp(n, { replace: true }); }, [sp, setSp]);
  const select = useCallback((id: string) => set("id", id), [set]);
  const tree = useMemo<TreeNode[]>(() => {
    const mt = buildTree(a.db.material_categories, (m) => m.name_ko, (m) => ({ sub: m.name_en, color: "#15803d", count: makersOf(a, m.id).length || undefined }));
    const groups = new Map<string, TreeNode[]>();
    a.db.raw_materials.forEach((r) => {
      const g = groups.get(r.category) ?? groups.set(r.category, []).get(r.category)!;
      g.push({ id: r.id, label: r.name_ko, sub: r.name_en, color: "#b45309" });
    });
    return [
      { id: "__mt", label: "소재", children: mt },
      { id: "__rm", label: "원자재", children: [...groups.entries()].map(([g, c]) => ({ id: `__rm_${g}`, label: g, children: c })) },
    ];
  }, [a]);
  const onSelect = useCallback((id: string) => { if (!id.startsWith("__")) select(id); }, [select]);
  return (
    <div>
      <PageHead no="03 MATERIALS & RAW MATERIALS" title="소재·원자재 공급망"
        desc="공정에 투입되는 소재와, 그 소재를 만드는 원재료(정제·합성·가공)를 연결합니다. 설비 부품과 섞지 않도록 별도 Track으로 관리하고, CMP 패드·쿼츠처럼 경계 품목은 교차 참조로 잇습니다."
        right={<Seg label="보기 방식" value={view} onChange={(v) => set("view", v)} options={[["tree", "트리"], ["graph", "그래프"], ["table", "표"]]} />} />
      {view === "table" ? <MatTables /> : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <Card title="소재·원자재 분류" className="lg:sticky lg:top-16 lg:self-start">
            <div className="max-h-[70vh] overflow-y-auto pr-1"><Tree label="소재 원자재 트리" nodes={tree} selected={sel} onSelect={onSelect} defaultOpen={2} /></div>
          </Card>
          <div className="min-w-0 space-y-4">
            {view === "graph" && <MatGraph id={sel} onSelect={select} />}
            <Card title="상세"><EntityPanel id={sel} /></Card>
            <Planned>원재료 생산국 비중(USGS)·국가별 수입 의존도(관세청·UN Comtrade)는 API 키 확보 후 Phase 3에서 연결합니다. 지금은 원재료–소재 일반 관계만 표시합니다.</Planned>
          </div>
        </div>
      )}
    </div>
  );
}

function MatGraph({ id, onSelect }: { id: string; onSelect: (id: string) => void }) {
  const a = useAtlas();
  const g = useMemo(() => {
    const nodes = new Map<string, any>();
    const edges: any[] = [];
    const node = (x: string, root = false) => { const e = a.byId.get(x); if (e && !nodes.has(x)) nodes.set(x, { id: x, label: e.name, kind: e.kind, root }); };
    node(id, true);
    const links = [...(a.inc.get(id) ?? []), ...(a.out.get(id) ?? [])].filter((r) => r.type !== "TECHNOLOGY_USES");
    links.slice(0, 120).forEach((r) => { node(r.from); node(r.to); edges.push({ id: r.id, source: r.from, target: r.to, status: r.status }); });
    // 원자재를 고르면 → 소재 → 공정까지 한 단계 더
    if (id.startsWith("RM-")) {
      (a.out.get(id) ?? []).forEach((r) => (a.inc.get(r.to) ?? []).filter((x) => x.type === "PROCESS_USES_MATERIAL").slice(0, 4).forEach((x) => { node(x.from); edges.push({ id: x.id, source: x.from, target: x.to, status: x.status }); }));
    }
    return { nodes: [...nodes.values()], edges };
  }, [a, id]);
  const pick = useCallback((x: string) => { if (x.startsWith("MT-") || x.startsWith("RM-")) onSelect(x); }, [onSelect]);
  return <Card title={`${a.byId.get(id)?.name} — 공정·원재료·기업`}><Graph nodes={g.nodes} edges={g.edges} onSelect={pick} layout="concentric" label="소재 원자재 관계 그래프" /><Legend /></Card>;
}

function MatTables() {
  const a = useAtlas();
  const rows = useMemo(() => a.db.relations.filter((r) => ["RAW_MATERIAL_FOR_MATERIAL", "COMPANY_MANUFACTURES_MATERIAL", "PROCESS_USES_MATERIAL", "COMPANY_SUPPLIES_RAW_MATERIAL"].includes(r.type)), [a]);
  const name = (id: string) => a.byId.get(id)?.name ?? id;
  const label: Record<string, string> = { RAW_MATERIAL_FOR_MATERIAL: "원재료→소재", COMPANY_MANUFACTURES_MATERIAL: "기업→소재", PROCESS_USES_MATERIAL: "공정→소재", COMPANY_SUPPLIES_RAW_MATERIAL: "기업→원재료" };
  const cols: Column<Relation>[] = [
    { key: "type", label: "관계", get: (r) => label[r.type] },
    { key: "from", label: "출발", get: (r) => name(r.from), render: (r) => <EntityLink id={r.from} showKind /> },
    { key: "to", label: "도착", get: (r) => name(r.to), render: (r) => <EntityLink id={r.to} showKind /> },
    { key: "stage", label: "단계", get: (r) => r.stage ?? "" },
    { key: "share", label: "점유율(%)", get: (r) => r.share ?? null, sort: (r) => r.share ?? -1 },
    { key: "status", label: "상태", get: (r) => r.status, render: (r) => <StatusBadge s={r.status} /> },
    { key: "src", label: "출처", get: (r) => r.source_id, render: (r) => <SourceRef id={r.source_id} /> },
    { key: "note", label: "비고", get: (r) => r.note ?? "" },
  ];
  return <Card title="소재·원자재 관계 표"><DataTable name="semi-atlas_materials_relations" caption="소재 원자재 관계" rows={rows} columns={cols} /></Card>;
}
