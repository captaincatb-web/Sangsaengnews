import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { LayoutDashboard, Cpu, FlaskConical, Building2, Share2, Globe2, Atom, ShieldAlert, Database, Search, List, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAtlas } from "../hooks/useAtlas";

const MENU = [
  ["/", "한눈에 보기", LayoutDashboard],
  ["/equipment", "설비·부품", Cpu],
  ["/materials", "소재·원자재", FlaskConical],
  ["/companies", "기업 탐색", Building2],
  ["/network", "공급망 네트워크", Share2],
  ["/map", "글로벌 지도", Globe2],
  ["/technology", "기술별 공급망", Atom],
  ["/risk", "공급망 위험", ShieldAlert],
  ["/sources", "출처·수집", Database],
] as const;

// 머리글·바닥글은 본 사이트 것을 index.html 에 넣는다(vite.config.ts). 여기서는 SEMI ATLAS 안의 메뉴와 본문만 그린다.
export function AppLayout() {
  const a = useAtlas();
  const nav = useNavigate();
  const loc = useLocation();
  const [q, setQ] = useState("");
  const [folded, setFolded] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [open]);
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`); };
  return (
    <div className={`atlas ${folded ? "folded" : ""} ${open ? "open" : ""}`}>
      <aside className="site-side atlas-side" id="atlas-side">
        {!folded && <p className="atlas-name">SEMI ATLAS</p>}
        <nav aria-label="SEMI ATLAS 메뉴">
          <ul className="db-nav">
            {MENU.map(([to, label, Icon]) => (
              <li key={to}><NavLink to={to} end={to === "/"} title={label} aria-label={label}><Icon size={19} aria-hidden="true" />{!folded && <span>{label}</span>}</NavLink></li>
            ))}
          </ul>
        </nav>
        {!folded && <p className="mx-3.5 mt-auto pt-4 text-xs muted">데이터 기준 {a.db.meta.built}<br />기업 {a.db.meta.counts.companies.toLocaleString()} · 관계 {a.db.meta.counts.relations.toLocaleString()}</p>}
        <button type="button" onClick={() => setFolded(!folded)} aria-label={folded ? "왼쪽 메뉴 펼치기" : "왼쪽 메뉴 접기"} aria-expanded={!folded} aria-controls="atlas-side"
          className={`mt-3 hidden min-h-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 min-[861px]:flex ${folded ? "mt-auto" : ""}`}>
          {folded ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </aside>
      {open && <div className="fixed inset-0 z-[55] bg-black/40 min-[861px]:hidden" onClick={() => setOpen(false)} />}
      <main id="main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-[1600px] flex-1 px-4 py-6 outline-none md:px-8">
        <div className="mb-6 flex items-center gap-2">
          <button type="button" className="btn atlas-open min-h-11 shrink-0" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="atlas-side"><List size={16} aria-hidden="true" />목차</button>
          <form onSubmit={submit} role="search" className="relative w-full max-w-xl">
            <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input min-h-11 w-full !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업·설비·부품·소재 검색 (예: 정전척, NF3)" aria-label="SEMI ATLAS 검색" />
          </form>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
