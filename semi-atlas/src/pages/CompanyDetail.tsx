import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { Card, EntityLink, PageHead, SourceRef, StatusBadge, fmt, Planned } from "../components/ui";
import { CompanyHeader } from "../components/EntityPanel";
import { Graph } from "../components/Graph";
import { Legend } from "./EquipmentParts";
import { REL_LABEL, companyName, countryName } from "../services/db";

export default function CompanyDetail() {
  const { id = "" } = useParams();
  const a = useAtlas();
  const c = a.db.companies.find((x) => x.id === id);
  const rels = useMemo(() => (a.out.get(id) ?? []).filter((r) => r.type !== "COMPANY_OPERATES_FACILITY"), [a, id]);
  const facs = useMemo(() => a.db.facilities.filter((f) => f.company_id === id), [a, id]);
  const market = useMemo(() => a.db.market_statistics.filter((m) => m.holder_id === id), [a, id]);
  const g = useMemo(() => {
    const nodes = new Map<string, any>();
    const edges: any[] = [];
    const node = (x: string, root = false) => { const e = a.byId.get(x); if (e && !nodes.has(x)) nodes.set(x, { id: x, label: e.name, kind: e.kind, root }); };
    node(id, true);
    rels.forEach((r) => {
      node(r.to); edges.push({ id: r.id, source: id, target: r.to, status: r.status });
      (a.inc.get(r.to) ?? []).filter((x) => x.type === "PROCESS_USES_EQUIPMENT" || x.type === "PROCESS_USES_MATERIAL").slice(0, 3)
        .forEach((x) => { node(x.from); edges.push({ id: `${r.id}-${x.id}`, source: x.from, target: r.to, status: x.status }); });
    });
    return { nodes: [...nodes.values()], edges };
  }, [a, id, rels]);
  if (!c) return <div className="muted">기업을 찾을 수 없습니다.</div>;
  const cn = c.country ? countryName(a, c.country) : null;
  const field = (l: string, v: React.ReactNode) => <div className="flex gap-2 border-b border-slate-100 py-1.5 text-sm"><dt className="w-28 shrink-0 muted">{l}</dt><dd>{v ?? <span className="muted">미확인</span>}</dd></div>;
  return (
    <div>
      <PageHead no="04 COMPANY DETAIL" title={companyName(c)} right={<Link className="btn" to="/companies">← 기업 목록</Link>} />
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <Card title="기업 정보">
          <CompanyHeader id={id} />
          <dl className="mt-3">
            {field("국문명", c.name_ko)}
            {field("영문명", c.name_en)}
            {field("별칭", c.aliases.length ? c.aliases.join(" · ") : null)}
            {field("국가", cn)}
            {field("상장", c.listed == null ? null : c.listed ? `${c.market ?? ""} ${c.ticker ?? ""}` : "비상장")}
            {field("DART 고유번호", c.dart_corp ? <a href={`https://dart.fss.or.kr/dsab007/main.do?autoSearch=Y&textCrpNm=${encodeURIComponent(c.name_ko ?? "")}`} target="_blank" rel="noreferrer">{c.dart_corp}</a> : null)}
            {field("사업 분류", c.segment ? `${c.segment}${c.segment_detail ? ` · ${c.segment_detail}` : ""}` : null)}
            {field("출처", <span className="flex flex-wrap gap-2">{c.source_ids.map((s) => <SourceRef key={s} id={s} />)}</span>)}
          </dl>
          <Planned>본사 주소·홈페이지·임직원·매출·주요 고객은 공식 자료(DART 공시·IR) 연결 후 표시합니다. 주요 고객은 공시로 확인된 경우에만 등록합니다.</Planned>
        </Card>
        <div className="min-w-0 space-y-4">
          <Card title={`생산·서비스 품목 (${rels.length})`}>
            {rels.length ? (
              <table className="w-full text-sm">
                <thead><tr><th className="th">관계</th><th className="th">품목</th><th className="th">점유율</th><th className="th">상태</th><th className="th">출처</th></tr></thead>
                <tbody>
                  {rels.map((r) => (
                    <tr key={r.id}>
                      <td className="td">{REL_LABEL[r.type]}</td>
                      <td className="td"><EntityLink id={r.to} showKind /></td>
                      <td className="td tabular-nums">{r.share != null ? `${fmt(r.share, 1)}% (${r.year})` : "—"}</td>
                      <td className="td"><StatusBadge s={r.status} /></td>
                      <td className="td"><SourceRef id={r.source_id} /> {r.note && <span className="text-xs muted">{r.note}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <div className="text-sm muted">확인된 품목 관계가 없습니다. 제품 카탈로그 검증이 필요합니다.</div>}
          </Card>
          {g.nodes.length > 1 && <Card title="공급망 위치"><Graph nodes={g.nodes} edges={g.edges} height={380} layout="breadthfirst" label="기업 공급망 위치 그래프" /><Legend /></Card>}
          {market.length > 0 && (
            <Card title="글로벌 점유율 (CSET · TechInsights 기반)">
              <ul className="text-sm">{market.map((m) => <li key={m.id}>{a.db.cset_items.find((i) => i.id === m.cset_id)?.name}: <b className="tabular-nums">{fmt(m.share, 1)}%</b> ({m.year})</li>)}</ul>
            </Card>
          )}
          <Card title={`시설 (${facs.length})`}>
            {facs.length ? (
              <ul className="space-y-1 text-sm">{facs.slice(0, 50).map((f) => <li key={f.id}><b>{f.name}</b> <span className="text-xs muted">{f.type} · {f.country} · {f.address}{f.match === "subsidiary" ? " · 지역 법인 명의" : ""}</span> {f.source_url && <a className="text-xs" href={f.source_url} target="_blank" rel="noreferrer">{f.source_label ?? "출처"}</a>}</li>)}</ul>
            ) : <div className="text-sm muted">연결된 시설 없음(이름 일치 기준: 법인 접미어·지역 법인명 차이는 허용).</div>}
            <Link className="btn mt-2" to={`/map?company=${id}`}>지도에서 보기</Link>
          </Card>
          <Card title="기업 간 공급 관계">
            <div className="text-sm muted">확인된 고객·공급사 관계 없음. 공시·공식 발표로 확인된 거래만 등록합니다(제품 생산 사실로 납품 관계를 추정하지 않음).</div>
          </Card>
        </div>
      </div>
    </div>
  );
}
