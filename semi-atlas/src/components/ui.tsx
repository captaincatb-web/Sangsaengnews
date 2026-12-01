import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import type { Kind, Status } from "../types/db";
import { STATUS_INFO, kindOf } from "../services/db";
import { useAtlas } from "../hooks/useAtlas";

export const KIND_LABEL: Record<Kind, string> = {
  process: "공정", equipment: "설비", module: "모듈", part: "부품", material: "소재", raw: "원자재", technology: "기술", company: "기업", facility: "시설", country: "국가",
};
export const KIND_COLOR: Record<Kind, string> = {
  process: "#334155", equipment: "#2563eb", module: "#6366f1", part: "#0f766e", material: "#15803d", raw: "#b45309", technology: "#7c3aed", company: "#475569", facility: "#0e7490", country: "#64748b",
};
const STATUS_CLS: Record<string, string> = {
  VERIFIED: "bg-blue-50 text-blue-800 border-blue-200",
  REPORTED: "bg-teal-50 text-teal-800 border-teal-200",
  GENERAL: "bg-slate-100 text-slate-700 border-slate-300",
  CANDIDATE: "bg-amber-50 text-amber-900 border-amber-300",
  UNKNOWN: "bg-gray-100 text-gray-600 border-gray-300",
  SAMPLE: "bg-fuchsia-50 text-fuchsia-800 border-fuchsia-300",
};

export function StatusBadge({ s }: { s: Status | "SAMPLE" }) {
  return (
    <span title={STATUS_INFO[s]?.desc} className={`inline-flex items-center rounded border px-1.5 py-px text-[11px] font-semibold ${STATUS_CLS[s]}`}>
      {s} · {STATUS_INFO[s]?.label}
    </span>
  );
}

export function KindTag({ k }: { k: Kind }) {
  return (
    <span className="inline-block rounded px-1.5 py-px text-[11px] font-semibold text-white" style={{ background: KIND_COLOR[k] }}>
      {KIND_LABEL[k]}
    </span>
  );
}

export function hrefOf(id: string) {
  const k = kindOf(id);
  if (k === "company") return `/companies/${id}`;
  return `/item/${id}`;
}

export function EntityLink({ id, showKind = false }: { id: string; showKind?: boolean }) {
  const a = useAtlas();
  const e = a.byId.get(id);
  if (!e) return <span className="muted">{id}</span>;
  return (
    <span className="inline-flex items-center gap-1">
      {showKind && <KindTag k={e.kind} />}
      <Link to={hrefOf(id)}>{e.name}</Link>
    </span>
  );
}

export function SourceRef({ id }: { id: string }) {
  const a = useAtlas();
  const s = a.db.sources.find((x) => x.id === id);
  return <Link to={`/sources#${id}`} title={s?.title} className="text-xs">{s ? s.org : id}</Link>;
}

export function Card({ title, right, children, className = "" }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
          <h2 className="h2">{title}</h2>
          <div className="flex items-center gap-2">{right}</div>
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, color }: { label: string; value: ReactNode; sub?: ReactNode; color?: string }) {
  return (
    <div className="card px-4 py-3">
      <div className="text-xs muted">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums" style={{ color }}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] muted">{sub}</div>}
    </div>
  );
}

export function Planned({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600">
      <span className="mr-1 rounded bg-slate-200 px-1.5 py-px font-semibold">구현 예정</span>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-3 py-6 text-center text-sm muted">{children}</div>;
}

export function PageHead({ no, title, desc, right }: { no?: string; title: string; desc?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {no && <div className="text-[11px] font-semibold tracking-widest text-blue-700">{no}</div>}
        <h1 className="h1">{title}</h1>
        {desc && <p className="mt-1 max-w-3xl text-sm muted">{desc}</p>}
      </div>
      {right}
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-md border border-slate-300">
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={`px-2.5 py-1.5 text-xs font-medium ${value === v ? "bg-navy-900 text-white" : "bg-white text-slate-700 hover:bg-slate-100"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

export const fmt = (n: number | null | undefined, d = 0) => (n == null ? "—" : n.toLocaleString("ko-KR", { maximumFractionDigits: d }));
