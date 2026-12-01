import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAtlas } from "../hooks/useAtlas";
import { Card, PageHead, StatusBadge, fmt } from "../components/ui";
import { STATUS_INFO } from "../services/db";
import type { Status } from "../types/db";

const LIC: Record<string, string> = { noncommercial: "비상업(CC BY-NC)", open: "공공·공개", mixed_open: "공개(출처별)", internal: "내부 분류", own: "자체 작성", official_fact: "공식 사실 정보" };
const SRC_STATUS: Record<string, string> = { OK: "bg-teal-50 text-teal-800", PENDING: "bg-slate-100 text-slate-700", BLOCKED: "bg-red-50 text-red-800" };

export default function DataSources() {
  const a = useAtlas();
  const { hash } = useLocation();
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" }); }, [hash]);
  const c = a.db.meta.counts;
  const relBy = c.relations_by_type as Record<string, Record<string, number>>;
  const sum = (s: string) => Object.values(relBy).reduce((t, v) => t + (v[s] ?? 0), 0);
  return (
    <div>
      <PageHead no="09 DATA SOURCES" title="출처·수집·품질" desc={`데이터 기준일 ${a.db.meta.built} · 빌드 ${a.db.meta.profile === "public" ? "공개용(비상업·내부 자료 제외)" : "내부 검토용(전체)"}. 확보한 수와 검증된 수를 나눠 표시합니다.`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="확보 vs 검증">
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr><th className="th">항목</th><th className="th">확보</th><th className="th">검증(VERIFIED)</th><th className="th">보고(REPORTED)</th><th className="th">후보</th></tr></thead>
            <tbody>
              <tr><td className="td">기업</td><td className="td">{fmt(c.companies)}</td><td className="td">{fmt(c.companies_verified)}</td><td className="td">{fmt(c.companies_reported)}</td><td className="td">{fmt(c.companies_candidate)}</td></tr>
              <tr><td className="td">관계</td><td className="td">{fmt(c.relations)}</td><td className="td">{fmt(sum("VERIFIED"))}</td><td className="td">{fmt(sum("REPORTED"))}</td><td className="td">{fmt(sum("CANDIDATE"))}</td></tr>
              <tr><td className="td">시설</td><td className="td">{fmt(c.facilities)}</td><td className="td">0</td><td className="td">{fmt(c.facilities)}</td><td className="td">—</td></tr>
              <tr><td className="td">설비 모델</td><td className="td">{fmt(c.equipment_models)}</td><td className="td">{fmt(a.db.equipment_models.filter((m) => m.status === "VERIFIED").length)}</td><td className="td">0</td><td className="td">0</td></tr>
            </tbody>
          </table></div>
          <p className="mt-2 text-xs muted">일반 관계(GENERAL) {fmt(sum("GENERAL"))}건은 공정·설비 분류 지식입니다. 기업 식별 VERIFIED = DART 고유번호 확인(제품·거래 검증이 아님).</p>
        </Card>
        <Card title="상태 기준">
          <ul className="space-y-1.5 text-sm">
            {(Object.keys(STATUS_INFO) as (Status | "SAMPLE")[]).map((s) => <li key={s} className="flex items-start gap-2"><StatusBadge s={s} /><span>{STATUS_INFO[s].desc}</span></li>)}
          </ul>
          <p className="mt-2 text-xs muted">SAMPLE은 실제 DB에 넣지 않습니다(검증 스크립트가 차단).</p>
        </Card>
      </div>
      <Card title="출처" className="mt-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{["ID", "기관", "자료", "기준연도", "수집일", "라이선스", "구분", "공개 빌드", "방법", "레코드", "상태", "비고"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>
              {a.db.sources.map((s) => (
                <tr key={s.id} id={s.id} className={hash === `#${s.id}` ? "bg-yellow-50" : ""}>
                  <td className="td text-xs">{s.id}</td><td className="td">{s.org}</td>
                  <td className="td">{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}</td>
                  <td className="td">{s.base_year || "—"}</td><td className="td">{s.collected || "—"}</td><td className="td text-xs">{s.license || "—"}</td><td className="td text-xs">{LIC[s.license_class ?? ""] ?? s.license_class ?? "—"}</td><td className="td text-xs">{s.public_ok === "Y" ? "포함" : "제외"}</td>
                  <td className="td text-xs">{s.collection}</td><td className="td tabular-nums">{s.records == null ? "—" : fmt(s.records)}</td>
                  <td className="td"><span className={`rounded px-1.5 py-px text-[11px] font-semibold ${SRC_STATUS[s.status] ?? ""}`}>{s.status}</span></td>
                  <td className="td text-xs">{s.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="수집 기록(성공·실패)" className="mt-4">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr>{["일자", "출처", "작업", "결과", "건수", "메모"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody>{a.db.collection_log.map((l, i) => <tr key={i}><td className="td">{l.date}</td><td className="td">{l.source_id}</td><td className="td">{l.action}</td><td className={`td ${l.result === "실패" ? "text-red-700" : ""}`}>{l.result}</td><td className="td">{l.records}</td><td className="td text-xs">{l.note}</td></tr>)}</tbody>
        </table></div>
      </Card>
    </div>
  );
}
