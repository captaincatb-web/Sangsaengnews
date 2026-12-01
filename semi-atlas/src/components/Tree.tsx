import { useState, type ReactNode } from "react";
import { ChevronRight, ChevronDown } from "lucide-react";

export interface TreeNode { id: string; label: string; sub?: string; count?: number; children?: TreeNode[]; color?: string }

export function Tree({ nodes, selected, onSelect, defaultOpen = 1, label }: {
  nodes: TreeNode[]; selected?: string | null; onSelect: (id: string) => void; defaultOpen?: number; label: string;
}) {
  return <ul role="tree" aria-label={label} className="text-sm">{nodes.map((n) => <Item key={n.id} n={n} depth={0} selected={selected} onSelect={onSelect} defaultOpen={defaultOpen} />)}</ul>;
}

function Item({ n, depth, selected, onSelect, defaultOpen }: { n: TreeNode; depth: number; selected?: string | null; onSelect: (id: string) => void; defaultOpen: number }) {
  const [open, setOpen] = useState(depth < defaultOpen);
  const has = !!n.children?.length;
  const sel = selected === n.id;
  let marker: ReactNode = <span className="inline-block w-4" />;
  if (has) marker = (
    <button type="button" aria-label={open ? "접기" : "펼치기"} onClick={() => setOpen(!open)} className="rounded p-0.5 text-slate-500 hover:bg-slate-200">
      {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
    </button>
  );
  return (
    <li role="treeitem" aria-expanded={has ? open : undefined} aria-selected={sel}>
      <div className={`flex items-center gap-1 rounded px-1 py-0.5 ${sel ? "bg-blue-100" : "hover:bg-slate-100"}`} style={{ paddingLeft: depth * 14 + 4 }}>
        {marker}
        {n.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: n.color }} />}
        <button type="button" onClick={() => onSelect(n.id)} className={`flex-1 truncate text-left ${sel ? "font-semibold text-blue-900" : ""}`}>
          {n.label}{n.sub && <span className="ml-1 text-xs muted">{n.sub}</span>}
        </button>
        {n.count != null && <span className="text-[11px] tabular-nums muted">{n.count}</span>}
      </div>
      {has && open && <ul role="group">{n.children!.map((c) => <Item key={c.id} n={c} depth={depth + 1} selected={selected} onSelect={onSelect} defaultOpen={defaultOpen} />)}</ul>}
    </li>
  );
}

export function buildTree<T extends { id: string; parent_id?: string }>(items: T[], label: (t: T) => string, extra?: (t: T) => Partial<TreeNode>): TreeNode[] {
  const map = new Map<string, TreeNode>();
  items.forEach((t) => map.set(t.id, { id: t.id, label: label(t), children: [], ...extra?.(t) }));
  const roots: TreeNode[] = [];
  items.forEach((t) => {
    const n = map.get(t.id)!;
    if (t.parent_id && map.has(t.parent_id)) map.get(t.parent_id)!.children!.push(n);
    else roots.push(n);
  });
  return roots;
}
