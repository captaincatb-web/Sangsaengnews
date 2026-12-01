import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { Card, PageHead } from "../components/ui";
import { EntityPanel } from "../components/EntityPanel";
import { Graph } from "../components/Graph";
import { Legend } from "./EquipmentParts";
import { neighborhood } from "../services/graph";

export default function ItemDetail() {
  const { id = "" } = useParams();
  const a = useAtlas();
  const g = useMemo(() => neighborhood(a, id, { depth: 1, maxNodes: 80 }), [a, id]);
  const e = a.byId.get(id);
  const browse = id.startsWith("EQ-") ? `/equipment?id=${id}` : id.startsWith("PT-") ? `/equipment?axis=part&id=${id}` : id.startsWith("MT-") || id.startsWith("RM-") ? `/materials?id=${id}` : null;
  return (
    <div>
      <PageHead title={e?.name ?? id} right={<div className="flex gap-2">{browse && <Link className="btn" to={browse}>분류에서 보기</Link>}<Link className="btn" to={`/network?id=${id}`}>네트워크로 보기</Link></div>} />
      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Card title="상세"><EntityPanel id={id} /></Card>
        <Card title="직접 연결된 관계"><Graph nodes={g.nodes} edges={g.edges} height={480} layout="concentric" label="항목 관계 그래프" /><Legend /></Card>
      </div>
    </div>
  );
}
