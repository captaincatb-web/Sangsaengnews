import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import * as echarts from "echarts";
import { useAtlas } from "../hooks/useAtlas";
import { Card, PageHead, Seg, fmt } from "../components/ui";
import { token, useTheme } from "../hooks/useTheme";
import { Chart } from "../components/Chart";
import { LINK_LABEL, companyName, countryName } from "../services/db";

const TYPE_LABEL: Record<string, string> = { fab: "팹", equipment: "장비", packaging: "패키징", materials: "소재", research: "연구", hq: "본사", other: "기타" };
const TYPE_COLOR: Record<string, string> = { fab: "#2563eb", equipment: "#0f766e", packaging: "#7c3aed", materials: "#15803d", research: "#b45309", hq: "#be185d", other: "#6b7280" };

export default function GlobalMap() {
  const a = useAtlas();
  const theme = useTheme();
  const [sp] = useSearchParams();
  const company = sp.get("company");
  const [ready, setReady] = useState(false);
  const [types, setTypes] = useState<string[]>(Object.keys(TYPE_LABEL));
  const [linked, setLinked] = useState<"all" | "linked">(company ? "linked" : "all");
  const [mode, setMode] = useState<"sites" | "share">("sites");
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/geo/world.json`).then((r) => r.json()).then((g) => { echarts.registerMap("world", g); setReady(true); });
  }, []);
  const sites = useMemo(() => a.db.facilities.filter((f) => types.includes(f.type) && (linked === "all" || f.company_id) && (!company || f.company_id === company)), [a, types, linked, company]);
  const byCountry = useMemo(() => {
    const m: Record<string, number> = {};
    sites.forEach((f) => { if (f.country) m[f.country] = (m[f.country] ?? 0) + 1; });
    return Object.entries(m).sort((x, y) => y[1] - x[1]);
  }, [sites]);
  const option = useMemo(() => ({
    tooltip: { trigger: "item", formatter: (p: any) => p.data?.f ? `<b>${p.data.f.name ?? ""}</b><br/>${p.data.f.owner ?? ""}<br/>${TYPE_LABEL[p.data.f.type]} · ${p.data.f.country ?? ""}<br/><span style="color:${token("text-3")}">${p.data.f.src ?? ""}${p.data.f.link ? " · 기업 연결: " + p.data.f.link : ""}</span>` : p.name },
    geo: { map: "world", roam: true, zoom: 1.15, itemStyle: { areaColor: token("subtle-2"), borderColor: token("surface") }, emphasis: { disabled: true }, label: { show: false } },
    legend: { bottom: 0, data: Object.keys(TYPE_LABEL).filter((t) => types.includes(t)).map((t) => TYPE_LABEL[t]) },
    series: Object.keys(TYPE_LABEL).filter((t) => types.includes(t)).map((t) => ({
      name: TYPE_LABEL[t], type: "scatter", coordinateSystem: "geo", symbolSize: 5, itemStyle: { color: TYPE_COLOR[t], opacity: 0.75 },
      data: sites.filter((f) => f.type === t).map((f) => ({ value: [f.lng, f.lat], f: { name: f.name, owner: f.company_id ? companyName(a.db.companies.find((c) => c.id === f.company_id)!) : f.owner_name, type: f.type, country: f.country, src: f.source_label, link: f.link_type ? LINK_LABEL[f.link_type] : "" } })),
    })),
  }) as any, [a, sites, types, theme]);
  // 국가별 점유율(CSET) — 선택한 품목의 국가 점유율을 지도 색으로
  const [item, setItem] = useState("N55");
  const shareOption = useMemo(() => {
    const iso2name: Record<string, string> = { US: "United States of America", CN: "China", KR: "South Korea", JP: "Japan", TW: "Taiwan", DE: "Germany", NL: "Netherlands", IT: "Italy", MY: "Malaysia", SG: "Singapore", CH: "Switzerland", AT: "Austria", SE: "Sweden", GB: "United Kingdom", FR: "France", IL: "Israel", BY: "Belarus", CZ: "Czechia", CA: "Canada", LU: "Luxembourg", HU: "Hungary" };
    const ms = a.db.market_statistics.filter((m) => m.cset_id === item && m.holder_type === "country" && m.share != null);
    const year = Math.max(...ms.map((m) => m.year ?? 0));
    const data = ms.filter((m) => m.year === year).map((m) => ({ name: iso2name[m.holder_id] ?? m.holder_id, value: m.share }));
    return {
      title: { text: `${a.db.cset_items.find((i) => i.id === item)?.name} · 국가별 점유율 ${year || ""}`, left: 8, top: 4, textStyle: { fontSize: 13 } },
      tooltip: { formatter: (p: any) => `${p.name}: ${p.value == null || isNaN(p.value) ? "자료 없음" : p.value + "%"}` },
      visualMap: { min: 0, max: 100, left: 8, bottom: 8, text: ["100%", "0"], inRange: { color: [token("primary-20"), token("primary-text")] }, calculable: true },
      series: [{ type: "map", map: "world", roam: true, zoom: 1.15, data, itemStyle: { areaColor: token("subtle-2"), borderColor: token("surface") }, emphasis: { label: { show: false } } }],
    } as any;
  }, [a, item, theme]);
  const items = a.db.cset_items.filter((i) => a.db.market_statistics.some((m) => m.cset_id === i.id && m.holder_type === "country"));
  return (
    <div>
      <PageHead title="글로벌 공급망 지도"
        desc="시설 위치(공개 등록 자료)와 품목별 국가 점유율(CSET)을 지도에 표시합니다. 시설은 좌표가 있는 자료만, 기업 연결은 이름이 일치한 경우만 표시합니다."
        right={<Seg label="지도 종류" value={mode} onChange={setMode} options={[["sites", "시설 위치"], ["share", "국가 점유율"]]} />} />
      {mode === "sites" ? (
        <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
          <Card title={`시설 ${fmt(sites.length)}곳${company ? ` · ${companyName(a.db.companies.find((c) => c.id === company)!)}` : ""}`}
            right={<Seg label="기업 연결" value={linked} onChange={setLinked} options={[["all", "전체 시설"], ["linked", "기업 연결된 시설"]]} />}>
            <div className="mb-2 flex flex-wrap gap-2">
              {Object.entries(TYPE_LABEL).map(([t, l]) => (
                <label key={t} className="inline-flex items-center gap-1 text-xs">
                  <input type="checkbox" checked={types.includes(t)} onChange={(e) => setTypes(e.target.checked ? [...types, t] : types.filter((x) => x !== t))} />
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: TYPE_COLOR[t] }} />{l}
                </label>
              ))}
            </div>
            {ready ? <Chart option={option} height={560} label="시설 위치 세계 지도" /> : <div className="h-[560px] muted">지도 불러오는 중…</div>}
          </Card>
          <Card title="국가별 시설 수">
            <ol tabIndex={0} aria-label="국가별 시설 수 목록" className="max-h-[600px] space-y-0.5 overflow-y-auto text-sm">
              {byCountry.map(([c, n]) => <li key={c} className="flex justify-between"><span>{countryName(a, c)}</span><span className="tabular-nums">{fmt(n)}</span></li>)}
            </ol>
            <p className="mt-2 text-[11px] muted">한국·미국은 공장등록·EPA 등록 자료가 있어 많게 보입니다. 국가 간 비교 지표로 쓰지 마세요.</p>
          </Card>
        </div>
      ) : (
        <Card title="품목별 국가 점유율" right={<select aria-label="품목 선택" className="input" value={item} onChange={(e) => setItem(e.target.value)}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>}>
          {ready ? <Chart option={shareOption} height={560} label="품목별 국가 점유율 단계구분도" /> : <div className="h-[560px] muted">지도 불러오는 중…</div>}
          <p className="mt-2 text-xs muted">출처: CSET Semiconductor Supply Chain Dataset(TechInsights 자료 분석, CC BY-NC 4.0). 회색 = 자료 없음.</p>
        </Card>
      )}
    </div>
  );
}
