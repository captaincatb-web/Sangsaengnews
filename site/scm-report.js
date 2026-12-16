/* SCM 분석 보고서. 수치는 data/scm-report/*.json 에서만 읽는다(화면 코드에 수치를 넣지 않는다).
   내부 자료 기반 수치는 data/scm-report/internal.json 이 있을 때만 보인다. 이 파일은 공개 저장소에 두지 않으며,
   없으면 해당 칸을 '공개 승인 대기'로 표시한다. 없는 값은 만들지 않고, 확인되지 않은 거래 비중을 0으로 바꾸지 않는다. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v, d = 1) => (v == null ? "–" : Number(v).toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const TABS = ["overview", "equipment", "components", "materials", "sources"];
  const IND = { semiconductor: { label: "반도체", c: "var(--sr-semi)", c2: "var(--sr-semi-soft)", cls: "sr-num-semi" },
                automotive: { label: "자동차", c: "var(--sr-auto)", c2: "var(--sr-auto-soft)", cls: "sr-num-auto" } };
  let D = null, LEG = {}, SRC = {};
  const csvRows = {};  // 탭별 CSV: [[머리], ...행]

  const badge = (st, note) => st ? `<span class="sr-badge is-${esc(st)}"${note ? ` title="${esc(note)}"` : ""}>${esc(LEG[st] || st)}</span>` : "";
  const srcLine = (id, extra) => {
    const s = SRC[id];
    if (!s) return "";
    const t = s.url ? `<a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.title)}</a>` : esc(s.title);
    return `<p class="sr-src">출처: ${t}${s.basis ? ` · ${esc(s.basis)}` : ""}${extra ? ` · ${esc(extra)}` : ""}</p>`;
  };
  const notes = (arr) => (arr && arr.length ? `<ul class="sr-notes">${arr.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : "");
  const wait = (st, what) => `<div class="sr-wait">${badge(st)} <strong>${esc(what)}</strong> — ${st === "pending_approval"
    ? "내부 거래자료 기반 수치로, 공개 승인 전에는 표시하지 않습니다."
    : st === "provisional" ? "원본 Excel로 재계산·검증한 뒤 표시합니다." : "정량 분석 전입니다. 수치를 추정해 채우지 않습니다."}</div>`;

  /* ---------- 종합 분석 보고서 ---------- */
  function overview() {
    const o = D.overview, dep = o.dependence, semi = dep.semiconductor, auto = dep.automotive;
    const kp = [
      { l: "1차사 → 제조사 직상위 거래 비중", s: semi.values && semi.values.t1, a: auto.values.t1, u: "%", st: semi.values ? semi.status : "pending_approval" },
      { l: "2024년 수입 중간재 비중", s: o.intermediate.rows.find((r) => r.industry === "semiconductor").imported["2024"], a: o.intermediate.rows.find((r) => r.industry === "automotive").imported["2024"], u: "%", st: "verified" },
      { l: "수출 100원당 간접 부가가치", s: o.value_added.rows.find((r) => r.industry === "semiconductor").indirect, a: o.value_added.rows.find((r) => r.industry === "automotive").indirect, u: "원", st: "verified" },
    ];
    const kpis = `<dl class="sr-kpis">${kp.map((k) => `<div class="sr-kpi${k.s == null ? " is-empty" : ""}"><dt>${esc(k.l)}</dt>
      <dd><span class="sr-num-semi">${k.s == null ? "공개 승인 대기" : num(k.s) + `<small>${k.u}</small>`}</span></dd>
      <p class="sr-kpi-sub">반도체 · 자동차 <b class="sr-num-auto">${num(k.a)}${k.u}</b> ${badge(k.s == null ? "pending_approval" : k.st)}</p></div>`).join("")}
      <div class="sr-kpi"><dt>간접 부가가치 유발효과(자동차 대비)</dt><dd>${num(o.value_added.derived[0].value)}<small>%</small></dd><p class="sr-kpi-sub">${esc(o.value_added.derived[0].formula)} ${badge("verified")}</p></div></dl>`;

    // 4-2 직상위 거래 비중: 단계별 막대 + 구조도 + 표본
    const bar = (ind, v, st) => {
      const I = IND[ind];
      if (v == null) return `<button type="button" class="sr-bar is-empty" disabled><b>${I.label} · ${esc(LEG[st] || st)}</b></button>`;
      const w = Math.max(0, Math.min(100, v));
      return `<button type="button" class="sr-bar${w < 22 ? " is-low" : ""}" style="--c:${I.c};--w:${w}%" data-ind="${ind}" aria-pressed="false" aria-label="${I.label} ${num(v)}%"><span style="width:${w}%"></span><b>${I.label} ${num(v)}%</b></button>`;
    };
    const bars = dep.stages.map((s) => `<div class="sr-bar-group" data-stage="${s.id}"><div class="sr-bar-label">${esc(s.label)}</div><div class="sr-bar-stack">
      ${bar("semiconductor", semi.values && semi.values[s.id], semi.values ? semi.status : "pending_approval")}
      ${bar("automotive", auto.values[s.id], auto.status)}</div></div>`).join("");
    const tierSample = (smp) => (smp ? `${smp.total}개사${smp.label ? " " + smp.label : ""}(1차 ${smp.t1} · 2차 ${smp.t2} · 3차 ${smp.t3})` : "공개 승인 대기");
    const chain = (ind, smp, vals) => `<ol class="sr-chain is-tier" aria-label="${IND[ind].label} 1~3차 구조">${["제조사", "1차", "2차", "3차"].map((t, i) => {
      const n = i && smp ? smp["t" + i] : null, v = i && vals ? vals["t" + i] : null;
      return `<li><span class="sr-node" style="border-color:${IND[ind].c}">${i ? t + " 협력사" : (ind === "automotive" ? "완성차" : "반도체 제조사")}${i ? `<small>${n == null ? "업체 수 –" : n + "개사"} · 직상위 ${v == null ? "–" : num(v) + "%"}</small>` : ""}</span></li>`;
    }).join("")}</ol>`;
    const depTable = `<div class="sr-table-wrap"><table class="sr-table"><thead><tr><th>구분</th><th>반도체</th><th>자동차</th></tr></thead><tbody>
      ${dep.stages.map((s) => `<tr data-stage="${s.id}"><td>${esc(s.label)}</td><td class="sr-num-semi">${semi.values ? num(semi.values[s.id]) + "%" : "공개 승인 대기"}</td><td class="sr-num-auto">${num(auto.values[s.id])}%</td></tr>`).join("")}
      <tr><td>분석 대상</td><td>${esc(tierSample(semi.sample))}</td><td>${esc(tierSample(auto.sample))}</td></tr></tbody></table></div>`;
    csvRows.overview = [["항목", "구분", "반도체", "자동차", "단위", "상태", "출처"]];
    dep.stages.forEach((s) => csvRows.overview.push(["직상위 거래 비중", s.label, semi.values ? semi.values[s.id] : "공개 승인 대기", auto.values[s.id], "%", (LEG[semi.values ? semi.status : "pending_approval"]) + " / " + LEG[auto.status], "반도체: 내부 자체 분석 · 자동차: " + SRC[auto.source_id].title]));

    // 4-3 중간재: 100% 누적 막대
    const im = o.intermediate;
    const stackRows = im.rows.flatMap((r) => im.years.map((y) => `<div class="sr-stack-row"><div class="sr-bar-label"><b>${esc(r.label)}</b> ${y} <small class="sr-src">(${esc(r.classification)})</small></div>
      <div class="sr-stack" style="--c:${IND[r.industry].c}" role="img" aria-label="${esc(r.label)} ${y}년 국산 ${num(r.domestic[y])}%, 수입 ${num(r.imported[y])}%"><span class="is-dom" style="width:${r.domestic[y]}%">국산 ${num(r.domestic[y])}%</span><span class="is-imp" style="width:${r.imported[y]}%">수입 ${num(r.imported[y])}%</span></div></div>`)).join("");
    const imTable = `<div class="sr-table-wrap"><table class="sr-table"><thead><tr><th>구분</th>${im.rows.map((r) => im.years.map((y) => `<th>${esc(r.label)} ${y}</th>`).join("")).join("")}</tr></thead><tbody>
      <tr><td>국산 중간재</td>${im.rows.map((r) => im.years.map((y) => `<td class="${IND[r.industry].cls}">${num(r.domestic[y])}%</td>`).join("")).join("")}</tr>
      <tr><td>수입 중간재</td>${im.rows.map((r) => im.years.map((y) => `<td class="${IND[r.industry].cls}">${num(r.imported[y])}%</td>`).join("")).join("")}</tr>
      <tr><td>상태</td>${im.rows.map((r) => `<td colspan="${im.years.length}">${badge(r.status, r.status_note)}</td>`).join("")}</tr></tbody></table></div>`;
    const derived = (arr) => `<ul class="sr-items">${arr.map((d) => `<li><span>${esc(d.label)}<br><small class="sr-src">${esc(d.formula)}</small></span><b>${d.value > 0 && d.unit === "%p" ? "+" : ""}${num(d.value)}${esc(d.unit)}</b></li>`).join("")}</ul>`;
    im.rows.forEach((r) => im.years.forEach((y) => csvRows.overview.push(["중간재 구성", `${r.label}(${r.classification}) ${y}`, r.industry === "semiconductor" ? `국산 ${r.domestic[y]} / 수입 ${r.imported[y]}` : "", r.industry === "automotive" ? `국산 ${r.domestic[y]} / 수입 ${r.imported[y]}` : "", "%", LEG[r.status], SRC[im.source_id].title])));

    // 4-4 부가가치: 직접·간접 누적 막대(최대 70원 축)
    const va = o.value_added, MAX = 70;
    const vaRows = va.rows.map((r) => `<div class="sr-stack-row"><div class="sr-bar-label"><b>${esc(r.label)}</b><br>${badge(r.status, r.status_note)}</div>
      <div class="sr-stack" style="--c:${IND[r.industry].c};--c2:${IND[r.industry].c2}" role="img" aria-label="${esc(r.label)} 직접 ${num(r.direct)}원, 간접 ${num(r.indirect)}원, 합계 ${num(r.total)}원">
      <span class="is-dom" style="width:${(r.direct / MAX) * 100}%">직접 ${num(r.direct)}</span><span class="is-indirect" style="width:${(r.indirect / MAX) * 100}%">간접 ${num(r.indirect)}</span></div></div>`).join("");
    const vaTable = `<div class="sr-table-wrap"><table class="sr-table"><thead><tr><th>구분(수출 100원당)</th>${va.rows.map((r) => `<th>${esc(r.label)}</th>`).join("")}</tr></thead><tbody>
      ${[["direct", "직접 부가가치"], ["indirect", "간접 부가가치"], ["total", "합계"]].map(([k, l]) => `<tr><td>${l}</td>${va.rows.map((r) => `<td class="${IND[r.industry].cls}">${num(r[k])}원</td>`).join("")}</tr>`).join("")}
      ${va.comparison.map((c) => `<tr><td>${esc(c.label)}</td><td colspan="${va.rows.length}">${num(c.value)}${esc(c.unit)}</td></tr>`).join("")}</tbody></table></div>`;
    va.rows.forEach((r) => ["direct", "indirect", "total"].forEach((k) => csvRows.overview.push(["수출 100원당 부가가치", `${r.label} ${({ direct: "직접", indirect: "간접", total: "합계" })[k]}`, r.industry === "semiconductor" ? r[k] : "", r.industry === "automotive" ? r[k] : "", "원", LEG[r.status], SRC[va.source_id].title])));
    va.derived.forEach((d) => csvRows.overview.push(["파생 지표", d.label, d.value, "", d.unit, "계산: " + d.formula, ""]));
    im.derived.forEach((d) => csvRows.overview.push(["파생 지표", d.label, d.value, "", d.unit, "계산: " + d.formula, ""]));

    $("panel-overview").innerHTML = `
      <div class="sr-conclusion"><p class="sr-c-label">종합 결론</p><p class="sr-c-head">${esc(o.conclusion.headline)}</p><p class="sr-c-body">${esc(o.conclusion.body)}</p><p class="sr-c-caveat">단, ${esc(o.conclusion.caveat)}</p></div>
      ${kpis}
      <article class="sr-card"><div class="sr-card-head"><div><h2>① 국내 협력사 직상위 거래 비중</h2><p>${esc(o.background)}</p></div></div>
        <div class="sr-keys"><span class="sr-key" style="--k:var(--sr-semi)">반도체</span><span class="sr-key" style="--k:var(--sr-auto)">자동차</span><span>막대를 누르면 단계별 상세가 열립니다.</span></div>
        <div class="sr-bars" id="sr-dep-bars">${bars}</div>
        <div class="sr-detail" id="sr-dep-detail" aria-live="polite"></div>
        <h3>1~3차 공급망 구조</h3>${chain("semiconductor", semi.sample, semi.values)}${chain("automotive", auto.sample, auto.values)}
        <h3>단계별 거래 비중과 분석 대상</h3>${depTable}
        ${notes(dep.notes)}${srcLine(auto.source_id, "자동차")}${srcLine(semi.source_id, "반도체")}</article>
      <article class="sr-card"><div class="sr-card-head"><div><h2>② 중간재 공급망 구조</h2><p>중간재 투입액 중 국산·수입 비중(2020년 → 2024년)</p></div></div>
        <div class="sr-keys"><span class="sr-key" style="--k:var(--sr-semi)">반도체 국산</span><span class="sr-key" style="--k:var(--sr-auto)">자동차 국산</span><span class="sr-key" style="--k:var(--sr-imp)">수입</span></div>
        ${stackRows}<h3>2020년 대비 2024년 변화</h3>${derived(im.derived)}<h3>상세</h3>${imTable}${notes(im.notes)}${srcLine(im.source_id)}${srcLine("SRC-BOK-AI-2026", "반도체 국산 비중 대조")}</article>
      <article class="sr-card"><div class="sr-card-head"><div><h2>③ 국내 경제적 파급효과</h2><p>${esc(va.basis)}</p></div></div>
        <div class="sr-keys"><span class="sr-key" style="--k:var(--sr-semi)">반도체 직접</span><span class="sr-key" style="--k:var(--sr-semi-soft)">반도체 간접</span><span class="sr-key" style="--k:var(--sr-auto)">자동차 직접</span><span class="sr-key" style="--k:var(--sr-auto-soft)">자동차 간접</span></div>
        ${vaRows}<h3>핵심 지표</h3>${derived(va.derived)}<h3>상세</h3>${vaTable}${notes(va.notes)}${srcLine(va.source_id)}</article>`;

    const det = $("sr-dep-detail");
    $("sr-dep-bars").addEventListener("click", (e) => {
      const b = e.target.closest(".sr-bar[data-ind]");
      if (!b) return;
      const on = b.getAttribute("aria-pressed") !== "true";
      $("sr-dep-bars").querySelectorAll(".sr-bar").forEach((x) => x.setAttribute("aria-pressed", "false"));
      const sid = b.closest(".sr-bar-group").dataset.stage, ind = b.dataset.ind, src = ind === "semiconductor" ? semi : auto;
      document.querySelectorAll("#panel-overview tr[data-stage]").forEach((tr) => tr.classList.toggle("is-hit", on && tr.dataset.stage === sid));
      if (!on) { det.innerHTML = ""; return; }
      b.setAttribute("aria-pressed", "true");
      const st = dep.stages.find((s) => s.id === sid);
      det.innerHTML = `<p><b>${IND[ind].label} · ${esc(st.label)}</b> ${num(src.values[sid])}% ${badge(src.status)}</p>
        <p>분석 대상 ${sid.replace("t", "")}차사: ${src.sample ? src.sample[sid] + "개사" : "–"} · 방법: ${esc(src.method)}</p>
        <p>직상위 거래 비중이며 최종 제조사 귀속 매출 비중과 다릅니다.</p>`;
    });
  }

  /* ---------- 업종별 SCM ---------- */
  function sector(key) {
    const s = D[key], I = s.internal, isEq = key === "equipment";
    const kpis = `<dl class="sr-kpis">${s.kpis.map((k) => {
      const v = I && I.kpis ? I.kpis[k.id] : null;
      return `<div class="sr-kpi${v == null ? " is-empty" : ""}"><dt>${esc(k.label)}</dt><dd>${v == null ? esc(LEG[s.item_status.tier_counts === "planned" ? "planned" : "pending_approval"]) : num(v, Number.isInteger(v) ? 0 : 1) + `<small>${esc(k.unit)}</small>`}</dd>
        <p class="sr-kpi-sub">${v == null ? "" : badge(I.status)}</p></div>`;
    }).join("")}</dl>`;
    const st = (id) => (I && (id === "tier_counts" || id === "direct_dependence") && I.kpis) || (I && id === "top_firms" && I.top_firms) || (I && id === "sales_5y" && I.sales_index) ? I.status : s.item_status[id];
    const items = `<ul class="sr-items">${s.items.map((it) => `<li><span>${it.no}. ${esc(it.label)}</span>${badge(st(it.id))}</li>`).join("")}</ul>`;
    const chain = `<ol class="sr-chain">${s.structure.concept.map((c, i) => `<li><span class="sr-node">${esc(c)}${i ? `<small>${i}차</small>` : ""}</span></li>`).join("")}</ol><p class="sr-src">${esc(s.structure.note)}</p>`;
    csvRows[key] = [["항목", "값", "단위", "상태"]];
    s.kpis.forEach((k) => csvRows[key].push([k.label, I && I.kpis ? I.kpis[k.id] ?? "" : "", k.unit, I && I.kpis ? LEG[I.status] : LEG[s.item_status.tier_counts === "planned" ? "planned" : "pending_approval"]]));

    let firms = "", line = "";
    if (isEq) {
      if (I && I.top_firms) {
        const all = [...I.top_firms.map((f) => ({ ...f, kind: "top" })), ...I.sub_suppliers.map((f) => ({ ...f, kind: "sub" }))];
        const barList = (arr, c) => arr.map((f) => `<div class="sr-bar-group" data-firm="${esc(f.name)}"><div class="sr-bar-label">${esc(f.name)}</div><div class="sr-bar-stack"><button type="button" class="sr-bar${f.share < 22 ? " is-low" : ""}" style="--c:${c};--w:${f.share}%" data-firm="${esc(f.name)}" aria-pressed="false"><span style="width:${f.share}%"></span><b>${num(f.share, 0)}%</b></button></div></div>`).join("");
        firms = `<div class="sr-grid-2">
          <article class="sr-card"><h2>제조사 거래 의존도 상위 업체</h2><p class="sr-src">${esc(s.oem_basis)} · ${badge(I.status)}</p><div class="sr-bars" id="sr-top-bars">${barList(I.top_firms, "var(--sr-semi)")}</div></article>
          <article class="sr-card"><h2>설비 하위 공급사 후보 거래 비중</h2><p class="sr-src">분석 대상 설비사에 대한 확인 거래 비중 · 평균 ${num(I.sub_share_mean)}% · ${badge(I.status)}</p><div class="sr-bars" id="sr-sub-bars">${barList(I.sub_suppliers, "var(--sr-imp)")}</div>${notes(s.sub_supplier_notes)}</article></div>
          <article class="sr-card"><h2>기업별 상세</h2>
            <div class="sr-filter"><label>기업명 검색<input type="search" id="sr-firm-q" placeholder="기업명" maxlength="40"></label>
              <label>구분<select id="sr-firm-kind"><option value="">전체</option><option value="top">제조사 거래 상위</option><option value="sub">하위 공급사 후보</option></select></label></div>
            <div class="sr-table-wrap"><table class="sr-table" id="sr-firm-table"><thead><tr><th>기업명</th><th class="l">구분</th><th>거래 비중</th><th class="l">비중 기준</th><th class="l">상태</th></tr></thead><tbody>
            ${all.map((f) => `<tr data-name="${esc(f.name)}" data-kind="${f.kind}"><td>${esc(f.name)}</td><td class="l">${f.kind === "top" ? "제조사 거래 상위" : "하위 공급사 후보"}</td><td>${num(f.share, 0)}%</td><td class="l">${f.kind === "top" ? "제조사(삼성전자+SK하이닉스) 거래 비중" : "분석 대상 설비사 거래 비중"}</td><td class="l">${badge(I.status)}</td></tr>`).join("")}</tbody></table></div>
            <p class="sr-src" id="sr-firm-count" role="status"></p></article>`;
        all.forEach((f) => csvRows[key].push([`${f.kind === "top" ? "제조사 거래 비중" : "하위 공급사 설비사 거래 비중"} · ${f.name}`, f.share, "%", LEG[I.status]]));
      } else {
        firms = `<article class="sr-card"><h2>주요 협력사·하위 공급사 거래 비중</h2>${wait("pending_approval", "기업별 거래 비중")}${notes(s.sub_supplier_notes)}</article>`;
      }
      if (I && I.sales_index) {
        const ys = Object.keys(I.sales_index.values), vs = ys.map((y) => I.sales_index.values[y]);
        const W = 560, H = 220, P = 36, lo = Math.floor(Math.min(...vs) / 10) * 10 - 5, hi = Math.ceil(Math.max(...vs) / 10) * 10 + 5;
        const x = (i) => P + (i * (W - 2 * P)) / (ys.length - 1), y = (v) => H - P - ((v - lo) / (hi - lo)) * (H - 2 * P);
        const ticks = []; for (let t = Math.ceil(lo / 10) * 10; t <= hi; t += 10) ticks.push(t);
        line = `<article class="sr-card sr-line"><h2>5개년 매출액 추이</h2><p class="sr-src">${esc(I.sales_index.base)}년 합산 매출액 = 100 · ${badge(I.status)} · 점을 누르면 값이 보입니다.</p>
          <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="설비 업체 합산 매출액 지수 ${ys.map((yy, i) => `${yy}년 ${num(vs[i])}`).join(", ")}">
          ${ticks.map((t) => `<line class="sr-axis" x1="${P}" x2="${W - P}" y1="${y(t)}" y2="${y(t)}" stroke-dasharray="2 4"/><text x="${P - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join("")}
          <polyline class="sr-path" points="${vs.map((v, i) => `${x(i)},${y(v)}`).join(" ")}"/>
          ${vs.map((v, i) => `<circle r="6" cx="${x(i)}" cy="${y(v)}" tabindex="0" data-i="${i}"><title>${ys[i]}년 ${num(v)}</title></circle><text x="${x(i)}" y="${H - 10}" text-anchor="middle">${ys[i]}</text><text x="${x(i)}" y="${y(v) - 12}" text-anchor="middle">${num(v)}</text>`).join("")}
          </svg><div class="sr-detail" id="sr-line-detail" aria-live="polite"></div></article>`;
        ys.forEach((yy, i) => csvRows[key].push([`매출액 지수 ${yy}`, vs[i], `${I.sales_index.base}=100`, LEG[I.status]]));
      } else line = `<article class="sr-card"><h2>5개년 매출액 추이</h2>${wait("pending_approval", "합산 매출액 지수")}</article>`;
    }

    $("panel-" + key).innerHTML = `
      <article class="sr-card"><div class="sr-card-head"><div><h2>${esc(s.label)} SCM 분석</h2><p>${esc(s.scope)} · 주요 수요 요인: ${esc(s.demand_driver)}</p></div>${badge(isEq && I ? I.status : isEq ? "pending_approval" : "planned")}</div>
        ${isEq ? "" : wait("planned", s.label + " 정량 분석")}
        <h3>핵심 지표</h3>${kpis}<p class="sr-src">${esc(s.oem_basis)}</p></article>
      ${isEq ? firms + line : ""}
      <article class="sr-card"><h2>공급망 구조</h2>${chain}</article>
      <article class="sr-card"><h2>공통 분석 항목(10개)</h2><p class="sr-src">세 업종에 같은 화면 구조를 씁니다. 분석되지 않은 항목은 수치를 만들지 않고 상태만 표시합니다.</p>${items}${srcLine(s.source_id)}</article>`;

    if (isEq && I && I.top_firms) {
      const q = $("sr-firm-q"), kind = $("sr-firm-kind"), rows = [...document.querySelectorAll("#sr-firm-table tbody tr")];
      const filt = (pick) => {
        const t = q.value.trim().normalize("NFKC").toLowerCase().replace(/\s/g, ""), k = kind.value; let n = 0;
        rows.forEach((r) => { const ok = (!t || r.dataset.name.toLowerCase().replace(/\s/g, "").includes(t)) && (!k || r.dataset.kind === k); r.hidden = !ok; r.classList.toggle("is-hit", !!pick && r.dataset.name === pick); n += ok; });
        $("sr-firm-count").textContent = `${n}곳 표시`;
      };
      q.addEventListener("input", () => filt()); kind.addEventListener("change", () => filt()); filt();
      ["sr-top-bars", "sr-sub-bars"].forEach((id) => $(id).addEventListener("click", (e) => {
        const b = e.target.closest(".sr-bar[data-firm]"); if (!b) return;
        document.querySelectorAll("#panel-equipment .sr-bar").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        q.value = ""; kind.value = ""; filt(b.dataset.firm);
        rows.find((r) => r.dataset.name === b.dataset.firm)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }));
      const ld = $("sr-line-detail");
      document.querySelectorAll("#panel-equipment .sr-line circle").forEach((c) => {
        const show = () => { document.querySelectorAll("#panel-equipment .sr-line circle").forEach((x) => x.classList.toggle("is-on", x === c));
          const ys = Object.keys(I.sales_index.values), i = +c.dataset.i, v = I.sales_index.values[ys[i]], p = i ? I.sales_index.values[ys[i - 1]] : null;
          ld.innerHTML = `<p><b>${ys[i]}년</b> 지수 ${num(v)}${p ? ` · 전년 대비 ${num(((v / p) - 1) * 100)}%` : ""}</p>`; };
        c.addEventListener("click", show); c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } });
      });
    }
  }

  /* ---------- 분석 데이터·출처 ---------- */
  function sources() {
    const S = D.sources;
    csvRows.sources = [["ID", "자료", "발행", "기준일", "분석 기준", "사용처", "상태", "확인일", "URL"]];
    S.sources.forEach((s) => csvRows.sources.push([s.id, s.title, s.publisher, s.date || "", s.basis, s.used_for, LEG[s.status], s.checked || "", s.url || ""]));
    $("panel-sources").innerHTML = `
      <article class="sr-card"><h2>출처와 검증 상태</h2><p class="sr-src">기준일 ${esc(S.updated)} · 내부 수치 파일 ${D.internalLoaded ? "로드됨(로컬 검토용)" : "없음 → 내부 수치는 '공개 승인 대기'"}</p>
        <div class="sr-table-wrap"><table class="sr-table"><thead><tr><th>자료</th><th class="l">분석 기준</th><th class="l">사용처</th><th class="l">상태</th><th>확인일</th></tr></thead><tbody>
        ${S.sources.map((s) => `<tr><td>${s.url ? `<a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.title)}</a>` : esc(s.title)}<br><small class="sr-src">${esc(s.publisher)}${s.date ? " · " + esc(s.date) : ""} · ${esc(s.id)}</small></td><td class="l">${esc(s.basis)}</td><td class="l">${esc(s.used_for)}</td><td class="l">${badge(s.status)}</td><td>${esc(s.checked || "–")}</td></tr>`).join("")}
        </tbody></table></div></article>
      <div class="sr-grid-2">
        <article class="sr-card"><h2>거래 매칭 규칙</h2>${notes(S.matching_rules)}</article>
        <article class="sr-card"><h2>데이터 보안</h2>${notes(S.security)}</article></div>
      <article class="sr-card"><h2>상태 구분</h2><ul class="sr-items">${Object.keys(LEG).map((k) => `<li>${badge(k)}<span>${esc({ verified: "원문과 수치를 대조함", reported: "출처 제시 수치. 원문 표·그림 대조가 남음", provisional: "내부 원본으로 다시 계산해야 함", pending_approval: "내부 자료. 공개 승인 전 비표시", planned: "아직 분석하지 않음. 수치 없음" }[k])}</span></li>`).join("")}</ul></article>`;
  }

  /* ---------- 탭·CSV·인쇄 ---------- */
  function show(tab) {
    if (!TABS.includes(tab)) tab = "overview";
    TABS.forEach((t) => { const on = t === tab; $("tab-" + t).setAttribute("aria-selected", String(on)); $("tab-" + t).tabIndex = on ? 0 : -1; $("panel-" + t).hidden = !on; });
    if (location.hash.slice(1) !== tab) history.replaceState(null, "", "#" + tab);
  }
  function csv() {
    const tab = TABS.find((t) => !$("panel-" + t).hidden) || "overview", rows = csvRows[tab] || [];
    const body = "﻿" + rows.map((r) => r.map((v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
    a.download = `scm-report-${tab}-${D.overview.updated}.csv`;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  const get = (u) => fetch(u, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  Promise.all(["overview", "equipment", "components", "materials", "sources"].map((n) => get(`data/scm-report/${n}.json`)).concat(get("data/scm-report/internal.json").catch(() => null)))
    .then(([ov, equipment, components, materials, srcs, internal]) => {
      D = { overview: ov, equipment, components, materials, sources: srcs, internalLoaded: !!internal };
      LEG = ov.status_legend; SRC = Object.fromEntries(srcs.sources.map((s) => [s.id, s]));
      if (internal) {
        const ds = internal.overview && internal.overview.dependence_semiconductor;
        if (ds) Object.assign(ov.dependence.semiconductor, ds);
        if (internal.equipment) equipment.internal = internal.equipment;
      }
      $("sr-legend").innerHTML = `<span>데이터 상태:</span>${Object.keys(LEG).map((k) => badge(k)).join("")}<span>· 기준일 ${esc(ov.updated)}</span>`;
      overview(); ["equipment", "components", "materials"].forEach(sector); sources();
      $("sr-load").hidden = true;
      document.querySelector(".sr-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab); });
      document.querySelector(".sr-tabs").addEventListener("keydown", (e) => {
        const i = TABS.findIndex((t) => $("tab-" + t).getAttribute("aria-selected") === "true");
        const j = e.key === "ArrowRight" ? (i + 1) % TABS.length : e.key === "ArrowLeft" ? (i + TABS.length - 1) % TABS.length : -1;
        if (j >= 0) { e.preventDefault(); show(TABS[j]); $("tab-" + TABS[j]).focus(); }
      });
      window.addEventListener("hashchange", () => show(location.hash.slice(1)));
      $("sr-print").addEventListener("click", () => window.print());
      $("sr-csv").addEventListener("click", csv);
      show(location.hash.slice(1));
    })
    .catch((e) => { console.error(e); $("sr-load").textContent = "보고서 데이터를 불러오지 못했습니다. 새로고침해 주세요."; });
})();
