import { useMemo, useState } from "react";
import { useAtlas } from "../hooks/useAtlas";
import { Card, EntityLink, PageHead, Seg, fmt, Planned } from "../components/ui";
import { DataTable, type Column } from "../components/DataTable";
import { concentration, makersOf, type Concentration, countryName } from "../services/db";

export default function Risk() {
  const a = useAtlas();
  const [tab, setTab] = useState<"conc" | "gap">("conc");
  const rows = useMemo(() => concentration(a), [a]);
  const cname = (id: string) => countryName(a, id);
  const flags = (r: Concentration) => {
    const f: string[] = [];
    if (r.topCountry && r.topCountry.share >= 50) f.push(`국가 집중(${cname(r.topCountry.id)} ${fmt(r.topCountry.share, 1)}%)`);
    if (r.krShare === 0) f.push("국내 점유 0%");
    if (r.companyShares[0]?.share >= 50) f.push("1개사 50% 이상");
    return f;
  };
  const cols: Column<Concentration>[] = [
    { key: "item", label: "품목(CSET)", get: (r) => r.name, render: (r) => r.itemId ? <span>{r.name} <span className="text-xs muted">→ </span><EntityLink id={r.itemId} /></span> : r.name },
    { key: "year", label: "기준연도", get: (r) => r.year },
    { key: "top", label: "1위 국가", get: (r) => (r.topCountry ? `${cname(r.topCountry.id)} ${fmt(r.topCountry.share, 1)}%` : ""), sort: (r) => r.topCountry?.share ?? -1 },
    { key: "kr", label: "한국 점유율", get: (r) => (r.krShare == null ? "자료 없음" : `${fmt(r.krShare, 1)}%`), sort: (r) => r.krShare ?? -1 },
    { key: "top1", label: "1위 기업", get: (r) => (r.companyShares[0] ? `${a.byId.get(r.companyShares[0].id)?.name} ${fmt(r.companyShares[0].share, 1)}%` : "") },
    { key: "n", label: "점유율 보고 기업 수", get: (r) => r.companyShares.length },
    { key: "sum", label: "기업 점유율 합계", get: (r) => `${fmt(r.companySum, 1)}%`, sort: (r) => r.companySum },
    { key: "other", label: "기타 기업 묶음", get: (r) => (r.otherShare ? `${fmt(r.otherShare, 1)}%` : "") },
    { key: "hhi", label: "HHI", get: (r) => (r.hhi == null ? "산출 불가" : r.hhi), sort: (r) => r.hhi ?? -1 },
    { key: "flag", label: "위험 신호", get: (r) => flags(r).join(" · "), render: (r) => <span className="text-xs font-semibold text-red-700">{flags(r).join(" · ")}</span> },
  ];
  const gaps = useMemo(() => {
    const list = [...a.db.equipment_categories, ...a.db.part_categories, ...a.db.material_categories].filter((x) => !x.parent_id || true);
    return list.map((x) => {
      const rels = makersOf(a, x.id);
      const ev = new Set(rels.filter((r) => r.status === "VERIFIED" || r.status === "REPORTED").map((r) => r.from));
      const cand = new Set(rels.filter((r) => r.status === "CANDIDATE").map((r) => r.from));
      const kr = new Set(rels.filter((r) => a.db.companies.find((c) => c.id === r.from)?.country === "KR").map((r) => r.from));
      return { id: x.id, ev: ev.size, cand: cand.size, kr: kr.size };
    });
  }, [a]);
  const gapCols: Column<(typeof gaps)[number]>[] = [
    { key: "item", label: "품목", get: (r) => a.byId.get(r.id)?.name ?? r.id, render: (r) => <EntityLink id={r.id} showKind /> },
    { key: "ev", label: "근거 있는 생산 기업", get: (r) => r.ev },
    { key: "cand", label: "후보 기업", get: (r) => r.cand },
    { key: "kr", label: "국내 기업(후보 포함)", get: (r) => r.kr },
    { key: "state", label: "데이터 상태", get: (r) => (r.ev === 0 && r.cand === 0 ? "기업 데이터 없음" : r.ev === 0 ? "후보만 있음" : "근거 있음"),
      render: (r) => <span className={r.ev === 0 && r.cand === 0 ? "text-slate-500" : r.ev === 0 ? "text-amber-700" : "text-teal-700"}>{r.ev === 0 && r.cand === 0 ? "기업 데이터 없음" : r.ev === 0 ? "후보만 있음" : "근거 있음"}</span> },
  ];
  const nConc = rows.filter((r) => flags(r).some((f) => f.startsWith("국가 집중"))).length;
  return (
    <div>
      <PageHead no="08 RISK INTELLIGENCE" title="공급망 위험 신호"
        desc="CSET 점유율 자료로 국가·기업 집중도를 봅니다. 위험 신호와 데이터 부족은 따로 표시합니다. 기업 점유율 합계가 95% 미만이면 HHI를 계산하지 않습니다(시장 전체 자료가 아니므로)."
        right={<Seg label="보기" value={tab} onChange={setTab} options={[["conc", "집중도(CSET)"], ["gap", "데이터 부족"]]} />} />
      <div className="mb-4 grid gap-3 md:grid-cols-4">
        <div className="card px-4 py-3"><div className="text-xs muted">점유율 자료가 있는 품목</div><div className="text-2xl font-bold">{rows.length}</div></div>
        <div className="card px-4 py-3"><div className="text-xs muted">1개국 50% 이상 품목</div><div className="text-2xl font-bold text-red-700">{nConc}</div></div>
        <div className="card px-4 py-3"><div className="text-xs muted">HHI 산출 가능 품목</div><div className="text-2xl font-bold">{rows.filter((r) => r.hhi != null).length}</div></div>
        <div className="card px-4 py-3"><div className="text-xs muted">한국 점유 0% 품목</div><div className="text-2xl font-bold text-orange-700">{rows.filter((r) => r.krShare === 0).length}</div></div>
      </div>
      {tab === "conc" ? (
        <Card title="품목별 집중도"><DataTable name="semi-atlas_risk_concentration" caption="품목별 집중도" rows={rows} columns={cols} /></Card>
      ) : (
        <Card title="품목별 기업 데이터 확보 현황">
          <p className="mb-2 text-xs muted">등록 기업이 1곳이라는 이유로 '단일 공급'으로 판단하지 않습니다. 아래는 데이터 확보 정도이며 위험 점수가 아닙니다.</p>
          <DataTable name="semi-atlas_data_gaps" caption="데이터 부족" rows={gaps} columns={gapCols} />
        </Card>
      )}
      <div className="mt-4"><Planned>대체 공급사 분석·수입 의존도(관세청)·원재료 생산국 집중도(USGS)·종합 위험 점수는 근거 데이터 확보 후 제공합니다.</Planned></div>
    </div>
  );
}
