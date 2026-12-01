import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { Card, KindTag, PageHead, hrefOf, KIND_LABEL } from "../components/ui";
import { search } from "../services/db";

export default function SearchPage() {
  const a = useAtlas();
  const [sp] = useSearchParams();
  const q = sp.get("q") ?? "";
  const hits = useMemo(() => search(a, q, 200), [a, q]);
  const groups = useMemo(() => {
    const m = new Map<string, typeof hits>();
    hits.forEach((h) => (m.get(h.kind) ?? m.set(h.kind, []).get(h.kind)!).push(h));
    return [...m.entries()];
  }, [hits]);
  return (
    <div>
      <PageHead title={`'${q}' 검색 결과`} desc={`${hits.length}건 · 한글·영문·약어 별칭을 함께 찾습니다.`} />
      {!hits.length && <Card><div className="text-sm muted">결과가 없습니다. 다른 이름이나 약어로 찾아 보세요.</div></Card>}
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map(([k, list]) => (
          <Card key={k} title={`${KIND_LABEL[k as keyof typeof KIND_LABEL]} (${list.length})`}>
            <ul className="space-y-1">
              {list.slice(0, 40).map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <KindTag k={h.kind} /><Link to={hrefOf(h.id)}>{h.name}</Link>
                  {h.sub && <span className="text-xs muted">{h.sub}</span>}
                  {h.aliases.length > 0 && <span className="text-xs muted">· {h.aliases.slice(0, 4).join(", ")}</span>}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
