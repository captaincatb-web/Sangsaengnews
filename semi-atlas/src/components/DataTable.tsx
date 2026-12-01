import { useMemo, useState, type ReactNode } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { downloadCsv, downloadXlsx, type Col } from "../utils/export";

export interface Column<T> extends Col<T> {
  render?: (r: T) => ReactNode;
  sort?: (r: T) => string | number;
  width?: string;
}

export function DataTable<T>({ rows, columns, name, pageSize = 25, filterText, toolbar, caption }: {
  rows: T[]; columns: Column<T>[]; name: string; pageSize?: number; filterText?: (r: T) => string; toolbar?: ReactNode; caption?: string;
}) {
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [asc, setAsc] = useState(true);
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    let r = n ? rows.filter((x) => (filterText ? filterText(x) : columns.map((c) => c.get(x) ?? "").join(" ")).toLowerCase().includes(n)) : rows;
    if (sortKey) {
      const c = columns.find((x) => x.key === sortKey)!;
      const f = c.sort ?? ((x: T) => c.get(x) ?? "");
      r = [...r].sort((a, b) => {
        const va = f(a), vb = f(b);
        const v = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "ko");
        return asc ? v : -v;
      });
    }
    return r;
  }, [rows, q, sortKey, asc, columns, filterText]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const view = filtered.slice(cur * pageSize, cur * pageSize + pageSize);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input className="input w-56" placeholder="표 안에서 찾기" aria-label={`${caption ?? name} 표 검색`} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        {toolbar}
        <span className="text-xs muted">{filtered.length.toLocaleString()}건</span>
        <span className="flex-1" />
        <button className="btn" type="button" onClick={() => downloadCsv(filtered, columns, name)}><Download size={14} />CSV</button>
        <button className="btn" type="button" onClick={() => downloadXlsx(filtered, columns, name)}><FileSpreadsheet size={14} />Excel</button>
      </div>
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="th" style={{ width: c.width }} aria-sort={sortKey === c.key ? (asc ? "ascending" : "descending") : "none"}>
                  <button type="button" className="hover:underline" onClick={() => { if (sortKey === c.key) setAsc(!asc); else { setSortKey(c.key); setAsc(true); } }}>
                    {c.label}{sortKey === c.key ? (asc ? " ▲" : " ▼") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={i} className="hover:bg-blue-50/40">
                {columns.map((c) => <td key={c.key} className="td">{c.render ? c.render(r) : (c.get(r) ?? <span className="muted">—</span>)}</td>)}
              </tr>
            ))}
            {!view.length && <tr><td className="td py-6 text-center muted" colSpan={columns.length}>자료 없음</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-2 flex items-center justify-end gap-2 text-xs">
          <button className="btn" type="button" disabled={cur === 0} onClick={() => setPage(cur - 1)}>이전</button>
          <span>{cur + 1} / {pages}</span>
          <button className="btn" type="button" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>다음</button>
        </div>
      )}
    </div>
  );
}
