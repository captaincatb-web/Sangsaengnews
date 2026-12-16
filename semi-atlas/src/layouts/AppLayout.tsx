import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { LayoutDashboard, Cpu, FlaskConical, Building2, Share2, Globe2, Atom, ShieldAlert, Database, Search, PanelLeftClose, PanelLeftOpen, Home } from "lucide-react";
import { useAtlas } from "../hooks/useAtlas";

const MENU = [
  ["/", "01", "Overview", LayoutDashboard],
  ["/equipment", "02", "Equipment & Parts", Cpu],
  ["/materials", "03", "Materials & Raw Materials", FlaskConical],
  ["/companies", "04", "Company Explorer", Building2],
  ["/network", "05", "Supply Network", Share2],
  ["/map", "06", "Global Map", Globe2],
  ["/technology", "07", "Technology Atlas", Atom],
  ["/risk", "08", "Risk Intelligence", ShieldAlert],
  ["/sources", "09", "Data Sources", Database],
] as const;

export function AppLayout() {
  const a = useAtlas();
  const nav = useNavigate();
  const loc = useLocation();
  const [q, setQ] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { setMobileOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`); };
  return (
    <div className="flex min-h-full">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-2">본문 바로가기</a>
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-navy-900 text-slate-200 transition-all md:sticky md:top-0 md:h-screen ${collapsed ? "md:w-16" : "md:w-60"} ${mobileOpen ? "w-64" : "w-0 md:w-auto"} overflow-hidden`}>
        <div className="flex items-center gap-2 px-4 py-4">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-blue-600 font-black text-white">S</div>
          {!collapsed && <div><div className="text-sm font-extrabold tracking-wide text-white">SEMI ATLAS</div><div className="text-[10px] text-slate-400">Semiconductor Supply Chain Intelligence</div></div>}
        </div>
        {/* 상위 사이트(소부장 분석)로 돌아가기: SEMI ATLAS 는 사이트 안의 한 메뉴다 */}
        <a href="../" title="소부장 분석 홈으로" className="mx-2 mb-2 flex items-center gap-3 rounded-md border border-navy-700 px-3 py-2 text-[13px] text-slate-200 no-underline hover:bg-navy-700 hover:text-white hover:no-underline">
          <Home size={17} className="shrink-0" />
          {!collapsed && <span className="truncate">소부장 분석 홈으로</span>}
        </a>
        <nav aria-label="주 메뉴" className="flex-1 overflow-y-auto px-2">
          {MENU.map(([to, no, label, Icon]) => (
            <NavLink key={to} to={to} end={to === "/"} title={label}
              className={({ isActive }) => `mb-0.5 flex items-center gap-3 rounded-md px-3 py-2 text-[13px] no-underline hover:no-underline ${isActive ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-navy-700 hover:text-white"}`}>
              <Icon size={17} className="shrink-0" />
              {!collapsed && <span className="truncate"><span className="mr-1.5 text-[10px]">{no}</span>{label}</span>}
            </NavLink>
          ))}
        </nav>
        {!collapsed && <div className="border-t border-navy-700 px-4 py-3 text-[11px] text-slate-400">데이터 기준 {a.db.meta.built}<br />기업 {a.db.meta.counts.companies.toLocaleString()} · 관계 {a.db.meta.counts.relations.toLocaleString()}</div>}
        <button type="button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "메뉴 펼치기" : "메뉴 접기"}
          className="hidden items-center justify-center border-t border-navy-700 py-2.5 text-slate-300 hover:bg-navy-700 md:flex">
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </aside>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={() => setMobileOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur">
          <button type="button" className="btn md:hidden" onClick={() => setMobileOpen(true)} aria-label="메뉴 열기">☰</button>
          <form onSubmit={submit} role="search" className="flex flex-1 items-center gap-2">
            <Search size={16} className="text-slate-400" />
            <input className="input w-full max-w-xl" value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업·설비·부품·소재·원자재 검색 (예: ESC, 정전척, Lam Research, NF3)" aria-label="통합 검색" />
          </form>
          <span className="hidden rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-900 lg:inline">내부 검토용 · 외부 배포 전</span>
          <a href="../" className="btn shrink-0 no-underline hover:no-underline" aria-label="소부장 분석 홈으로"><Home size={15} className="mr-1 inline" /><span className="hidden sm:inline">홈으로</span></a>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 md:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
