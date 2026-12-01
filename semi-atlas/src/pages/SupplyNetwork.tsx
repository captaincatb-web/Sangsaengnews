import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { Card, PageHead, Seg, KindTag } from "../components/ui";
import { Graph } from "../components/Graph";
import { EntityPanel } from "../components/EntityPanel";
import { Legend } from "./EquipmentParts";
import { neighborhood } from "../services/graph";
import { search } from "../services/db";

const STATUS_SETS: Record<string, string[] | undefined> = {
  all: undefined, evidence: ["VERIFIED", "REPORTED"], general: ["GENERAL"], candidate: ["CANDIDATE"],
};

export default function SupplyNetwork() {
  const a = useAtlas();
  const [sp, setSp] = useSearchParams();
  const center = sp.get("id") || "PT-CH-ESC";
  const [depth, setDepth] = useState<"1" | "2">("1");
  const [st, setSt] = useState<"all" | "evidence" | "general" | "candidate">("all");
  const [layout, setLayout] = useState<"concentric" | "cose" | "breadthfirst">("concentric");
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState<string | null>(null);
  const hits = useMemo(() => (q ? search(a, q, 8) : []), [a, q]);
  const g = useMemo(() => neighborhood(a, center, { depth: Number(depth), statuses: STATUS_SETS[st], maxNodes: 140 }), [a, center, depth, st]);
  const go = useCallback((id: string) => { setSp({ id }, { replace: true }); setQ(""); setFocus(null); }, [setSp]);
  const onSelect = useCallback((id: string) => setFocus(id), []);
  return (
    <div>
      <PageHead no="05 SUPPLY NETWORK" title="공급망 네트워크"
        desc="아무 항목(기업·설비·부품·소재·원자재·기술)을 중심에 두고 연결된 관계를 펼쳐 봅니다. 노드를 누르면 오른쪽에 상세가 나오고, '중심으로'를 누르면 그 항목으로 옮겨 갑니다." />
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <input className="input w-72" placeholder="중심 항목 검색 (예: Lam Research, NF3)" aria-label="네트워크 중심 항목 검색" value={q} onChange={(e) => setQ(e.target.value)} />
            {hits.length > 0 && (
              <ul className="absolute z-10 mt-1 w-80 rounded-md border border-slate-200 bg-white shadow-lg">
                {hits.map((h) => <li key={h.id}><button type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-slate-100" onClick={() => go(h.id)}><KindTag k={h.kind} />{h.name}<span className="text-xs muted">{h.sub}</span></button></li>)}
              </ul>
            )}
          </div>
          <Seg label="깊이" value={depth} onChange={setDepth} options={[["1", "1단계"], ["2", "2단계"]]} />
          <Seg label="관계 상태" value={st} onChange={setSt} options={[["all", "전체"], ["evidence", "근거(검증·보고)"], ["general", "일반"], ["candidate", "후보"]]} />
          <Seg label="배치" value={layout} onChange={setLayout} options={[["concentric", "동심원"], ["cose", "힘 배치"], ["breadthfirst", "계층"]]} />
          <span className="text-xs muted">노드 {g.nodes.length} · 관계 {g.edges.length}{g.truncated ? " (140개에서 잘림)" : ""}</span>
        </div>
      </Card>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card title={`중심: ${a.byId.get(center)?.name ?? center}`}>
          <Graph nodes={g.nodes} edges={g.edges} height={600} layout={layout} onSelect={onSelect} label="공급망 네트워크 그래프" />
          <Legend />
        </Card>
        <Card title="선택 항목" right={focus && focus !== center ? <button type="button" className="btn" onClick={() => go(focus)}>중심으로</button> : null}>
          {focus ? <EntityPanel id={focus} compact /> : <div className="text-sm muted">그래프에서 노드를 누르세요.</div>}
        </Card>
      </div>
    </div>
  );
}
