import { useMemo, useState } from "react";
import { useAtlas } from "../hooks/useAtlas";
import { Card, EntityLink, PageHead, KIND_LABEL, Planned } from "../components/ui";
import { Graph } from "../components/Graph";
import { Legend } from "./EquipmentParts";
import { makersOf } from "../services/db";

export default function TechnologyAtlas() {
  const a = useAtlas();
  const [sel, setSel] = useState("TC-HBM");
  const t = a.db.technologies.find((x) => x.id === sel)!;
  const targets = useMemo(() => (a.out.get(sel) ?? []).filter((r) => r.type === "TECHNOLOGY_USES").map((r) => r.to), [a, sel]);
  const byKind = useMemo(() => {
    const m = new Map<string, string[]>();
    targets.forEach((id) => { const k = a.byId.get(id)?.kind ?? "other"; (m.get(k) ?? m.set(k, []).get(k)!).push(id); });
    return m;
  }, [a, targets]);
  const companies = useMemo(() => {
    const m = new Map<string, Set<string>>();
    targets.filter((x) => !x.startsWith("P-")).forEach((x) => makersOf(a, x, false).forEach((r) => { (m.get(r.from) ?? m.set(r.from, new Set()).get(r.from)!).add(x); }));
    return [...m.entries()].sort((x, y) => y[1].size - x[1].size);
  }, [a, targets]);
  const g = useMemo(() => {
    const nodes = [{ id: sel, label: t.name, kind: "technology" as const, root: true }, ...targets.map((x) => ({ id: x, label: a.byId.get(x)!.name, kind: a.byId.get(x)!.kind }))];
    const edges = targets.map((x) => ({ id: `${sel}-${x}`, source: sel, target: x, status: "GENERAL" }));
    return { nodes, edges };
  }, [a, sel, t, targets]);
  return (
    <div>
      <PageHead no="07 TECHNOLOGY ATLAS" title="기술별 공급망" desc="HBM·EUV·GAA 같은 기술을 고르면 필요한 공정·설비·부품·소재·원자재와 관련 기업을 모아 봅니다. 기술 연관은 일반 지식(GENERAL)입니다." />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="기술 선택">
        {a.db.technologies.map((x) => (
          <button key={x.id} role="tab" aria-selected={sel === x.id} type="button" onClick={() => setSel(x.id)} className={`btn ${sel === x.id ? "btn-on" : ""}`}>{x.name}<span>{x.name_ko}</span></button>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card title={`${t.name} · ${t.name_ko}`}>
          <p className="mb-2 text-sm">{t.description}</p>
          <Graph nodes={g.nodes} edges={g.edges} height={460} layout="concentric" label={`${t.name} 기술 연관 그래프`} />
          <Legend />
        </Card>
        <div className="min-w-0 space-y-4">
          <Card title="구성 요소">
            {[...byKind.entries()].map(([k, ids]) => (
              <div key={k} className="mb-2">
                <div className="text-xs font-semibold text-slate-600">{KIND_LABEL[k as keyof typeof KIND_LABEL] ?? k} ({ids.length})</div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm">{ids.map((x) => <EntityLink key={x} id={x} />)}</div>
              </div>
            ))}
          </Card>
          <Card title={`관련 기업 (${companies.length})`}>
            <ol tabIndex={0} aria-label="관련 기업 목록" className="max-h-80 space-y-0.5 overflow-y-auto text-sm">
              {companies.slice(0, 60).map(([c, s]) => <li key={c}><EntityLink id={c} /> <span className="text-xs muted">{s.size}개 품목</span></li>)}
            </ol>
            <p className="mt-2 text-[11px] muted">품목 생산 관계(보고·후보)에서 유도. 해당 기술 제품 공급 확인은 아님.</p>
          </Card>
          <Planned>기술 로드맵(세대별 적용 시점)·기술별 설비 모델은 공식 자료 확보 후 추가합니다.</Planned>
        </div>
      </div>
    </div>
  );
}
