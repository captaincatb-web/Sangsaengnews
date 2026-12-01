import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { Card, PageHead, Stat, StatusBadge, fmt, Planned } from "../components/ui";
import { Chart } from "../components/Chart";
import { REL_LABEL, companyName, countryName } from "../services/db";
import type { Status } from "../types/db";

export default function Overview() {
  const a = useAtlas();
  const c = a.db.meta.counts;
  const statusCounts = useMemo(() => {
    const m: Record<string, number> = {};
    a.db.relations.forEach((r) => { m[r.status] = (m[r.status] ?? 0) + 1; });
    return m;
  }, [a]);
  const relTypes = c.relations_by_type as Record<string, Record<string, number>>;
  const typeOption = useMemo(() => {
    const types = Object.keys(relTypes);
    const statuses: Status[] = ["VERIFIED", "REPORTED", "CANDIDATE", "GENERAL"];
    const colors: Record<string, string> = { VERIFIED: "#1d4ed8", REPORTED: "#0f766e", CANDIDATE: "#d97706", GENERAL: "#94a3b8" };
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 150, right: 20, top: 30, bottom: 20 },
      xAxis: { type: "value" },
      yAxis: { type: "category", data: types.map((t) => REL_LABEL[t] ?? t), axisLabel: { fontSize: 11 } },
      series: statuses.map((s) => ({ name: s, type: "bar", stack: "a", itemStyle: { color: colors[s] }, data: types.map((t) => relTypes[t][s] ?? 0) })),
    } as any;
  }, [relTypes]);
  const countryOption = useMemo(() => {
    const m: Record<string, number> = {};
    a.db.companies.forEach((x) => { if (x.country) m[x.country] = (m[x.country] ?? 0) + 1; });
    const top = Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, 10);
    const name = (id: string) => countryName(a, id);
    return {
      tooltip: {}, grid: { left: 70, right: 20, top: 10, bottom: 20 },
      xAxis: { type: "value" }, yAxis: { type: "category", inverse: true, data: top.map((t) => name(t[0])) },
      series: [{ type: "bar", data: top.map((t) => t[1]), itemStyle: { color: "#475569" }, label: { show: true, position: "right", fontSize: 11 } }],
    } as any;
  }, [a]);
  const topEq = useMemo(() => {
    const m = new Map<string, Set<string>>();
    a.db.relations.filter((r) => r.type === "COMPANY_MANUFACTURES_EQUIPMENT").forEach((r) => {
      (m.get(r.to) ?? m.set(r.to, new Set()).get(r.to)!).add(r.from);
    });
    return [...m.entries()].map(([id, s]) => ({ id, n: s.size })).sort((x, y) => y.n - x.n).slice(0, 8);
  }, [a]);
  const kr = a.db.companies.filter((x) => x.country === "KR");
  return (
    <div>
      <PageHead no="01 OVERVIEW" title="반도체 공급망 한눈에 보기"
        desc="공정 → 설비 → 모듈 → 부품 → 기업(TRACK 01)과 공정 → 소재 → 원재료 → 원산지(TRACK 02)를 하나의 지식 그래프로 연결했습니다. 모든 관계에는 상태(status)와 출처가 붙어 있습니다." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="공정 분류(5단계)" value={fmt(c.processes)} />
        <Stat label="설비 분류" value={fmt(c.equipment_categories)} color="#2563eb" sub={`확인 모델 ${c.equipment_models}건`} />
        <Stat label="부품 분류" value={fmt(c.part_categories)} color="#0f766e" sub={`모듈 ${c.modules}종`} />
        <Stat label="소재 분류" value={fmt(c.material_categories)} color="#15803d" />
        <Stat label="원자재" value={fmt(c.raw_materials)} color="#b45309" />
        <Stat label="기술" value={fmt(c.technologies)} color="#7c3aed" />
        <Stat label="기업" value={fmt(c.companies)} sub={`검증 ${c.companies_verified} · 보고 ${c.companies_reported} · 후보 ${c.companies_candidate}`} />
        <Stat label="국내 기업" value={fmt(kr.length)} sub="DART 식별 기준 포함" />
        <Stat label="시설(좌표 보유)" value={fmt(c.facilities)} sub={`기업 연결 ${fmt(c.facilities_linked)} · 원자료 ${fmt(c.sites_total)}`} color="#0e7490" />
        <Stat label="관계" value={fmt(c.relations)} sub={`검증 ${fmt(statusCounts.VERIFIED ?? 0)} · 보고 ${fmt(statusCounts.REPORTED ?? 0)}`} />
        <Stat label="점유율 통계" value={fmt(c.market_statistics)} sub="CSET(TechInsights 기반)" />
        <Stat label="기업 간 거래(확인)" value={fmt(relTypes.COMPANY_SUPPLIES_TO_COMPANY ? Object.values(relTypes.COMPANY_SUPPLIES_TO_COMPANY).reduce((s, v) => s + v, 0) : 0)} sub="근거 확보 시에만 등록" color="#b91c1c" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="관계 유형 × 상태" className="lg:col-span-2" right={<span className="text-xs muted">GENERAL은 일반 공정 지식(거래·모델 확인 아님)</span>}>
          <Chart option={typeOption} height={330} label="관계 유형별 상태 분포 막대 차트" />
        </Card>
        <Card title="상태 기준">
          <ul className="space-y-2 text-sm">
            {(["VERIFIED", "REPORTED", "GENERAL", "CANDIDATE", "UNKNOWN"] as Status[]).map((s) => (
              <li key={s} className="flex items-center justify-between gap-2"><StatusBadge s={s} /><span className="tabular-nums">{fmt(statusCounts[s] ?? 0)}</span></li>
            ))}
          </ul>
          <p className="mt-3 text-xs muted">기업 생산 관계는 GENERAL로 만들 수 없습니다. 기업 간 공급은 공식 근거가 있을 때만 등록합니다.</p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="TRACK 01 · 설비·부품">
          <p className="text-sm">공정 → 설비 분류 → 구성 모듈 → 부품 분류 → 부품 기업</p>
          <div className="mt-2 text-xs font-semibold text-slate-600">생산 기업이 많이 연결된 설비 분류</div>
          <ol className="mt-1 space-y-0.5 text-sm">
            {topEq.map((x, i) => <li key={x.id}>{i + 1}. <Link to={`/item/${x.id}`}>{a.byId.get(x.id)?.name}</Link> <span className="text-xs muted">{x.n}개사</span></li>)}
          </ol>
          <Link className="btn mt-3" to="/equipment">설비·부품 탐색 →</Link>
        </Card>
        <Card title="TRACK 02 · 원자재·소재">
          <p className="text-sm">공정 → 소재 → 원재료 → 원재료 기업·원산지</p>
          <ul className="mt-2 space-y-0.5 text-sm">
            <li>공정 투입 소재 관계 {fmt(relTypes.PROCESS_USES_MATERIAL?.GENERAL ?? 0)}건</li>
            <li>원재료 → 소재 관계 {fmt(relTypes.RAW_MATERIAL_FOR_MATERIAL?.GENERAL ?? 0)}건</li>
            <li>소재 생산 기업 관계 {fmt(Object.values(relTypes.COMPANY_MANUFACTURES_MATERIAL ?? {}).reduce((s, v) => s + v, 0))}건</li>
          </ul>
          <Planned>원재료 생산국·공급기업 통계(USGS·관세청·UN Comtrade) 연결은 Phase 3</Planned>
          <Link className="btn mt-3" to="/materials">소재·원자재 탐색 →</Link>
        </Card>
        <Card title="기업 국가 분포(상위 10)">
          <Chart option={countryOption} height={250} label="국가별 기업 수 막대 차트" />
        </Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="국내 상장 기업 (DART 식별)">
          <div className="flex flex-wrap gap-1.5 text-sm">
            {kr.filter((x) => x.listed).slice(0, 30).map((x) => <Link key={x.id} className="rounded border border-slate-200 px-1.5 py-0.5" to={`/companies/${x.id}`}>{companyName(x)}</Link>)}
          </div>
        </Card>
        <Card title="데이터 한계">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>설비 <b>모델</b> {fmt(c.equipment_models)}종: 제조사 공식 제품 페이지로 확인된 것만 등록(현재 ASML·Lam Research). 다른 장비사는 확인 전입니다.</li>
            <li>부품 기업 관계: 공식 홈페이지로 검증 {fmt(relTypes.COMPANY_MANUFACTURES_PART?.VERIFIED ?? 0)}건, 후보(CANDIDATE) {fmt(relTypes.COMPANY_MANUFACTURES_PART?.CANDIDATE ?? 0)}건. 후보는 제품 카탈로그·사업보고서 확인이 필요합니다.</li>
            <li>점유율은 CSET 공개 데이터(2026년 9월 릴리스, 주로 2025년 기준)이며 비상업 라이선스입니다. 공개용 빌드에서는 빠집니다.</li>
            <li>기업 간 거래는 공급사 공식 홈페이지 자기 기재 {fmt(Object.values(relTypes.COMPANY_SUPPLIES_TO_COMPANY ?? {}).reduce((s, v) => s + v, 0))}건(REPORTED)뿐입니다. 고객사 쪽 확인은 없습니다.</li>
          </ul>
          <Link className="btn mt-3" to="/sources">출처·수집 기록 보기 →</Link>
        </Card>
      </div>
    </div>
  );
}
