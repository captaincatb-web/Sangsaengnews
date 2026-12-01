import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { Card, PageHead, StatusBadge } from "../components/ui";

function BarFilter({ title, items, value, onChange, label }: { title: string; items: [string, number][]; value: string; onChange: (v: string) => void; label: (k: string) => string }) {
  const max = Math.max(1, ...items.map((x) => x[1]));
  return (
    <Card title={`${title}별 기업 수`} right={value ? <button type="button" className="btn" onClick={() => onChange("")}>선택 해제</button> : <span className="text-[11px] muted">막대를 누르면 필터</span>}>
      <ul className="space-y-1" aria-label={`${title} 교차 필터`}>
        {items.map(([k, n]) => (
          <li key={k}>
            <button type="button" aria-pressed={value === k} onClick={() => onChange(value === k ? "" : k)} className={`group flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-xs ${value === k ? "bg-blue-50 font-semibold" : "hover:bg-slate-50"}`}>
              <span className="w-24 shrink-0 truncate">{label(k)}</span>
              <span className="relative h-3 flex-1 rounded bg-slate-100"><span className={`absolute inset-y-0 left-0 rounded ${value === k ? "bg-blue-600" : "bg-slate-400 group-hover:bg-blue-400"}`} style={{ width: `${(n / max) * 100}%` }} /></span>
              <span className="w-10 text-right tabular-nums">{n}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
import { DataTable, type Column } from "../components/DataTable";
import { companyName, countryName } from "../services/db";
import type { Company } from "../types/db";

const TRACK: Record<string, string> = { equipment: "설비", part: "부품", material: "소재", raw_material: "원자재" };

export default function Companies() {
  const a = useAtlas();
  const [country, setCountry] = useState("");
  const [track, setTrack] = useState("");
  const [status, setStatus] = useState("");
  const stats = useMemo(() => {
    const m = new Map<string, { n: number; rep: number; cand: number; fac: number }>();
    a.db.relations.forEach((r) => {
      if (r.type === "COMPANY_OPERATES_FACILITY") { const s = m.get(r.from) ?? m.set(r.from, { n: 0, rep: 0, cand: 0, fac: 0 }).get(r.from)!; s.fac++; return; }
      if (!r.type.startsWith("COMPANY_")) return;
      const s = m.get(r.from) ?? m.set(r.from, { n: 0, rep: 0, cand: 0, fac: 0 }).get(r.from)!;
      s.n++; if (r.status === "CANDIDATE") s.cand++; else s.rep++;
    });
    return m;
  }, [a]);
  const countries = useMemo(() => [...new Set(a.db.companies.map((c) => c.country).filter(Boolean))].sort() as string[], [a]);
  const pass = (c: Company, skip?: string) => (skip === "country" || !country || c.country === country) && (skip === "track" || !track || c.tracks.includes(track)) && (skip === "status" || !status || c.identity_status === status);
  const rows = a.db.companies.filter((c) => pass(c));
  // 교차 필터: 각 막대 목록은 '자기 자신을 뺀' 나머지 필터를 반영한 개수를 보여 준다
  const countBy = (skip: string, key: (c: Company) => string[]) => {
    const m = new Map<string, number>();
    a.db.companies.filter((c) => pass(c, skip)).forEach((c) => key(c).forEach((k) => m.set(k, (m.get(k) ?? 0) + 1)));
    return [...m.entries()].sort((x, y) => y[1] - x[1]);
  };
  const byCountry = countBy("country", (c) => (c.country ? [c.country] : []));
  const byTrack = countBy("track", (c) => c.tracks);
  const byStatus = countBy("status", (c) => [c.identity_status]);
  const cn = (id: string | null) => (id ? countryName(a, id) : "");
  const cols: Column<Company>[] = [
    { key: "name", label: "기업", get: (c) => companyName(c), render: (c) => <Link to={`/companies/${c.id}`}>{companyName(c)}</Link> },
    { key: "en", label: "영문명", get: (c) => (c.name_ko ? c.name_en : "") ?? "" },
    { key: "country", label: "국가", get: (c) => cn(c.country) },
    { key: "tracks", label: "분야", get: (c) => c.tracks.map((t) => TRACK[t] ?? t).join(" · ") },
    { key: "seg", label: "세부 분류", get: (c) => c.segment_detail ?? "" },
    { key: "listed", label: "상장", get: (c) => (c.listed == null ? "" : c.listed ? `${c.market ?? "상장"} ${c.ticker ?? ""}` : "비상장") },
    { key: "rel", label: "품목 관계(보고/후보)", get: (c) => { const s = stats.get(c.id); return s ? `${s.rep}/${s.cand}` : "0/0"; }, sort: (c) => stats.get(c.id)?.n ?? 0 },
    { key: "fac", label: "시설", get: (c) => stats.get(c.id)?.fac ?? 0 },
    { key: "status", label: "식별 상태", get: (c) => c.identity_status, render: (c) => <StatusBadge s={c.identity_status} /> },
    { key: "src", label: "출처", get: (c) => c.source_ids.join("; ") },
  ];
  const sel = (label: string, v: string, set: (s: string) => void, opts: [string, string][]) => (
    <select aria-label={label} className="input" value={v} onChange={(e) => set(e.target.value)}>
      <option value="">{label}: 전체</option>
      {opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
  return (
    <div>
      <PageHead no="04 COMPANY EXPLORER" title="기업 탐색"
        desc="설비·부품·소재 기업을 하나의 기업 마스터로 관리합니다. 한 기업이 여러 분야에 걸칠 수 있습니다. 식별 상태: VERIFIED = DART 고유번호로 법인 확인, REPORTED = CSET 데이터셋 등재, CANDIDATE = 조사 후보." />
      <div className="mb-4 grid gap-4 md:grid-cols-3">
        <BarFilter title="국가" items={byCountry.slice(0, 10)} value={country} onChange={setCountry} label={(k) => cn(k)} />
        <BarFilter title="분야" items={byTrack} value={track} onChange={setTrack} label={(k) => TRACK[k] ?? k} />
        <BarFilter title="식별 상태" items={byStatus} value={status} onChange={setStatus} label={(k) => k} />
      </div>
      <Card>
        <DataTable name="semi-atlas_companies" caption="기업 목록" rows={rows} columns={cols}
          toolbar={<>
            {sel("국가", country, setCountry, countries.map((c) => [c, cn(c)]))}
            {sel("분야", track, setTrack, Object.entries(TRACK))}
            {sel("식별 상태", status, setStatus, [["VERIFIED", "VERIFIED"], ["REPORTED", "REPORTED"], ["CANDIDATE", "CANDIDATE"]])}
          </>}
          filterText={(c) => [c.name_ko, c.name_en, ...c.aliases, c.ticker, c.segment_detail].join(" ")} />
      </Card>
    </div>
  );
}
