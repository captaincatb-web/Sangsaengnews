import { Link } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { REL_LABEL, ancestors, inRel, kindOf, makersOf, outRel, companyName } from "../services/db";
import { EntityLink, KindTag, SourceRef, StatusBadge, fmt, hrefOf, Planned } from "./ui";
import type { Relation } from "../types/db";

const STATUS_ORDER = ["VERIFIED", "REPORTED", "CANDIDATE", "GENERAL", "UNKNOWN"];

function RelGroup({ title, rels, side, limit = 40 }: { title: string; rels: Relation[]; side: "from" | "to"; limit?: number }) {
  if (!rels.length) return null;
  const sorted = [...rels].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (b.share ?? -1) - (a.share ?? -1));
  return (
    <div className="mb-3">
      <div className="mb-1 text-xs font-semibold text-slate-600">{title} <span className="muted">({rels.length})</span></div>
      <ul className="space-y-0.5">
        {sorted.slice(0, limit).map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-1.5 text-sm">
            <EntityLink id={r[side]} />
            <StatusBadge s={r.status} />
            {r.share != null && <span className="text-xs tabular-nums text-slate-700">점유율 {fmt(r.share, 1)}%{r.year ? ` (${r.year})` : ""}</span>}
            {r.stage && <span className="text-xs muted">{r.stage}</span>}
            <SourceRef id={r.source_id} />
          </li>
        ))}
      </ul>
      {sorted.length > limit && <div className="mt-1 text-xs muted">외 {sorted.length - limit}건 — 표 보기에서 전체 확인</div>}
    </div>
  );
}

export function EntityPanel({ id, compact = false }: { id: string; compact?: boolean }) {
  const a = useAtlas();
  const e = a.byId.get(id);
  if (!e) return <div className="muted">항목을 찾을 수 없습니다: {id}</div>;
  const r = e.raw;
  const outs = outRel(a, id);
  const ins = inRel(a, id);
  const groups = new Map<string, Relation[]>();
  outs.forEach((x) => { const k = `out:${x.type}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(x); });
  ins.forEach((x) => { const k = `in:${x.type}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(x); });
  const path = ancestors(a, id);
  const kids = a.children.get(id) ?? [];
  const makersDesc = ["equipment", "part", "material"].includes(e.kind) && kids.length ? makersOf(a, id).filter((x) => x.to !== id) : [];
  const cset = r.cset_id ? a.db.cset_items.find((c) => c.target_id === id || c.id === r.cset_id) : null;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <KindTag k={e.kind} />
        <h2 className="text-lg font-bold text-slate-900">{e.name}</h2>
        {e.sub && <span className="muted">{e.sub}</span>}
        <span className="text-xs muted">{id}</span>
      </div>
      {path.length > 0 && (
        <nav aria-label="상위 분류" className="mt-1 text-xs muted">
          {path.map((p, i) => <span key={p}>{i > 0 && " › "}<Link to={hrefOf(p)}>{a.byId.get(p)?.name}</Link></span>)}
        </nav>
      )}
      {e.aliases.length > 0 && <div className="mt-2 text-xs"><span className="muted">별칭 </span>{e.aliases.join(" · ")}</div>}
      {r.function && <p className="mt-2 text-sm">{r.function}</p>}
      {r.description && <p className="mt-2 text-sm">{r.description}</p>}
      {r.group && <div className="mt-1 text-xs muted">분류 그룹: {r.group}</div>}
      {r.consumable != null && <div className="mt-1 text-xs muted">{r.consumable ? "소모성 부품" : "비소모성 부품"}</div>}
      {r.cross_ref && <div className="mt-1 text-xs">교차 참조: <EntityLink id={r.cross_ref} showKind /></div>}
      {cset && (
        <div className="mt-2 rounded bg-slate-50 px-2 py-1.5 text-xs">
          CSET 품목 <b>{cset.name}</b>{cset.market_size ? ` · 시장 규모 ${cset.market_size}` : ""} · <SourceRef id="SRC-CSET" />
        </div>
      )}
      {kids.length > 0 && !compact && (
        <div className="mt-3">
          <div className="mb-1 text-xs font-semibold text-slate-600">하위 분류 ({kids.length})</div>
          <div className="flex flex-wrap gap-1.5">{kids.map((k) => <Link key={k} className="rounded border border-slate-200 px-1.5 py-0.5 text-xs" to={hrefOf(k)}>{a.byId.get(k)?.name}</Link>)}</div>
        </div>
      )}
      <div className="mt-4">
        {[...groups.entries()].sort().map(([k, rels]) => {
          const [dir, type] = k.split(":");
          const other = dir === "out" ? "to" : "from";
          const lbl = REL_LABEL[type] ?? type;
          const title = dir === "out" ? lbl : `${lbl} (역방향)`;
          return <RelGroup key={k} title={title} rels={rels} side={other} limit={compact ? 12 : 40} />;
        })}
        {makersDesc.length > 0 && <RelGroup title="하위 분류의 생산 기업" rels={makersDesc} side="from" limit={compact ? 12 : 40} />}
        {e.kind === "equipment" && (
          <Planned>설비 모델 단위 정보: 공식 자료로 확인된 모델 {a.db.equipment_models.filter((m) => m.equipment_category_id === id).length}건. 모델명은 공식 출처 확인 후에만 등록합니다.</Planned>
        )}
        {!groups.size && !makersDesc.length && <div className="text-sm muted">연결된 관계가 없습니다(데이터 미확보).</div>}
      </div>
    </div>
  );
}

export function CompanyHeader({ id }: { id: string }) {
  const a = useAtlas();
  const c = a.db.companies.find((x) => x.id === id)!;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <KindTag k="company" />
      <h2 className="text-lg font-bold">{companyName(c)}</h2>
      {c.name_ko && c.name_en && <span className="muted">{c.name_en}</span>}
      <StatusBadge s={c.identity_status} />
      <span className="text-xs muted">{kindOf(id) === "company" ? id : ""}</span>
    </div>
  );
}
