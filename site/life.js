/* 생활 통계: data/life/life.json(KOSIS 공개 통계 가공본)을 읽어 세 가지 질문에 답한다. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const n0 = v => v == null ? "–" : Math.round(v).toLocaleString("ko-KR");
  const pct = v => v == null ? "–" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
  const man = v => v == null ? "–" : Math.abs(v) >= 1e4 ? `${(v / 1e4).toLocaleString("ko-KR", { maximumFractionDigits: Math.abs(v) >= 1e5 ? 0 : 1 })}만` : n0(v);
  const won = v => v == null ? "–" : `${Math.round(v / 10000).toLocaleString("ko-KR")}만 원`;
  let D = null;
  const state = { tab: "school", sido: "", sgg: "", wreg: "전국", hsido: "", hsgg: "", asido: "", asgg: "" };

  /* ---------- 선 그래프(SVG) ---------- */
  function lineChart(series, { fmt = n0, height = 240, now = null, label = "" } = {}) {
    const W = Math.max(340, Math.min(720, innerWidth - 72)), H = W < 500 ? Math.round(height * 0.9) : height, L = 54, R = 12, T = 14, B = 28;
    const xs = [...new Set(series.flatMap(s => s.pts.map(p => p[0])))].sort();
    if (!xs.length) return '<p class="sr-wait">표시할 값이 없습니다.</p>';
    const ys = series.flatMap(s => s.pts.map(p => p[1])).filter(v => v != null);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1;
    lo = Math.max(lo - pad, lo >= 0 ? 0 : -Infinity); hi += pad;
    const X = x => L + (xs.indexOf(x) / Math.max(xs.length - 1, 1)) * (W - L - R);
    const Y = y => T + (1 - (y - lo) / (hi - lo)) * (H - T - B);
    const ticks = Array.from({ length: 5 }, (_, i) => lo + (hi - lo) * i / 4);
    const step = Math.ceil(xs.length / (W < 500 ? 5 : 8));
    let svg = `<svg class="lf-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">`;
    for (const t of ticks) svg += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${esc(fmt(t))}</text>`;
    xs.forEach((x, i) => { if (i % step === 0 || (i === xs.length - 1 && i % step >= step / 2)) svg += `<text x="${X(x)}" y="${H - 8}" text-anchor="middle">${esc(x.length === 6 ? `${x.slice(2, 4)}.${x.slice(4)}` : x)}</text>`; });
    svg += `<line class="ax" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;
    if (now && xs.includes(now)) svg += `<line class="now" x1="${X(now)}" x2="${X(now)}" y1="${T}" y2="${H - B}"/>`;
    for (const s of series) {
      const pts = s.pts.filter(p => p[1] != null);
      if (!pts.length) continue;
      svg += `<path class="ln${s.est ? " is-est" : ""}" stroke="${s.color}" d="${pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("")}"/>`;
      const every = Math.ceil(pts.length / 40);
      pts.forEach((p, i) => { if (i % every === 0 || i === pts.length - 1) svg += `<circle class="dot" r="3.6" fill="${s.color}" cx="${X(p[0])}" cy="${Y(p[1])}" tabindex="0" data-tip="${esc(`${s.name} · ${p[0]}: ${fmt(p[1])}`)}"><title>${esc(`${s.name} ${p[0]}: ${fmt(p[1])}`)}</title></circle>`; });
    }
    return svg + "</svg>";
  }
  const keys = items => `<p class="sr-keys">${items.map(([c, t, dash]) => `<span class="sr-key" style="--k:${c}">${esc(t)}${dash ? " (점선)" : ""}</span>`).join("")}</p>`;
  const css = v => getComputedStyle(document.querySelector(".life-page")).getPropertyValue(v).trim() || "#1f6f66";
  const srcLine = list => `<p class="sr-src">자료: ${list.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(" · ")} (KOSIS, ${esc(list[0]?.collected || "")} 수집)</p>`;
  const opts = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(t)}</option>`).join("");

  /* ---------- 1) 초등학교 ---------- */
  function school() {
    const S = D.school, regs = S.regions;
    const nat = regs.find(r => r.c === "00");
    const sidos = regs.filter(r => r.level === "시도");
    if (!state.sido) state.sido = "";
    const inSido = regs.filter(r => r.level === "시군구" && (!state.sido || r.sido === state.sido));
    const pick = regs.find(r => r.c === state.sgg) || regs.find(r => r.level === "시도" && r.n === state.sido) || nat;
    const ranked = [...inSido].filter(r => r.change_pct != null).sort((a, b) => a.change_pct - b.change_pct);
    const maxAbs = Math.max(...ranked.map(r => Math.abs(r.change_pct)), 1);
    const row = r => `<li><button type="button" data-sgg="${esc(r.c)}">${esc(state.sido ? r.n : `${r.sido.replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, "")} ${r.n}`)}${r.caution ? " *" : ""}</button><span class="bar"><i style="--c:${r.change_pct < 0 ? css("--lf-b") : css("--lf-a")};${r.change_pct < 0 ? `right:50%;width:${Math.abs(r.change_pct) / maxAbs * 50}%` : `left:50%;width:${r.change_pct / maxAbs * 50}%`}"></i></span><b>${pct(r.change_pct)}</b></li>`;
    const sx = Object.entries(pick.students).map(([y, v]) => [y, v]);
    const px = [[String(pick.base_year), pick.base], ...Object.entries(pick.proj)];
    const bx = Object.entries(pick.births).map(([y, v]) => [y, v]);
    $("#panel-school").innerHTML = `
      <div class="sr-conclusion">
        <p class="sr-c-label">결론</p>
        <p class="sr-c-head">${S.end_year}년 전국 초등학생은 ${S.base_year}년보다 약 ${Math.abs(nat.change_pct).toFixed(0)}% 줄어든 ${n0(nat.end)}명으로 추정됩니다.</p>
        <p class="sr-c-body">이미 태어난 아이 수로 계산하기 때문에 ${S.end_year}년까지는 비교적 확실한 흐름입니다. 지역별 차이는 크며, 신도시처럼 전입이 많은 곳만 늘어납니다.</p>
        <p class="sr-c-caveat">학교 통폐합 시점은 예측하지 않습니다. 통폐합은 학생 수 외에 교육청 기준·통학 거리 등으로 정해집니다.</p>
      </div>
      <div class="sr-card">
        <div class="sr-card-head"><div><h2>내 지역 고르기</h2><p>시도를 고른 뒤 시군구를 선택하세요. 아래 순위에서 이름을 눌러도 됩니다.</p></div></div>
        <div class="lf-pick">
          <label>시도<select id="sc-sido"><option value="">전국</option>${opts(sidos.map(r => [r.n, r.n]), state.sido)}</select></label>
          <label>시군구<select id="sc-sgg"><option value="">${state.sido ? "시도 전체" : "전국"}</option>${opts(inSido.map(r => [r.c, r.n]), state.sgg)}</select></label>
        </div>
      </div>
      <dl class="sr-kpis">
        <div class="sr-kpi"><dt>${esc(pick.n)} 초등학생 (${pick.base_year}년, 실제)</dt><dd>${n0(pick.base)}<small>명</small></dd><p class="sr-kpi-sub">최대 ${pick.peak_year}년 ${n0(pick.peak)}명</p></div>
        <div class="sr-kpi"><dt>${pick.end_year}년 추정</dt><dd>${n0(pick.end)}<small>명</small></dd><p class="sr-kpi-sub">${pick.caution ? '<span class="lf-badge">전입·전출 영향 큼</span>' : "추정"}</p></div>
        <div class="sr-kpi"><dt>${pick.base_year}→${pick.end_year} 변화</dt><dd>${pct(pick.change_pct)}</dd><p class="sr-kpi-sub">최대 시점 대비 ${pct(pick.end && pick.peak ? (pick.end / pick.peak - 1) * 100 : null)}</p></div>
        <div class="sr-kpi"><dt>순이동률 (${pick.mig_year ?? "–"}년)</dt><dd>${pick.mig_rate == null ? "–" : `${pick.mig_rate > 0 ? "+" : ""}${pick.mig_rate}<small>%</small>`}</dd><p class="sr-kpi-sub">${pick.mig_rate == null ? "시군구를 고르면 표시됩니다" : "+ 전입 초과 · − 전출 초과"}</p></div>
      </dl>
      <div class="sr-grid-2">
        <div class="sr-card"><div class="sr-card-head"><div><h2>초등학생 수</h2><p>실선은 실제, 점선은 추정입니다.</p></div></div>
          ${keys([[css("--lf-a"), "실제"], [css("--lf-b"), "추정", 1]])}
          ${lineChart([{ name: "실제", color: css("--lf-a"), pts: sx }, { name: "추정", color: css("--lf-b"), est: true, pts: px }], { fmt: man, now: String(pick.base_year), label: `${pick.n} 초등학생 수 추이` })}
          <p class="lf-tip" data-tip-out></p></div>
        <div class="sr-card"><div class="sr-card-head"><div><h2>출생아 수</h2><p>7~12년 뒤 초등학생이 되는 아이들입니다.</p></div></div>
          ${keys([[css("--lf-c"), "출생아"]])}
          ${lineChart([{ name: "출생아", color: css("--lf-c"), pts: bx }], { fmt: man, label: `${pick.n} 출생아 수 추이` })}
          <p class="lf-tip" data-tip-out></p></div>
      </div>
      <div class="sr-card"><div class="sr-card-head"><div><h2>${esc(state.sido || "전국")} 시군구별 ${S.base_year}→${S.end_year} 변화</h2><p>감소가 큰 순서입니다. * 표시는 전입·전출 영향이 커서 전망이 흔들릴 수 있는 지역입니다.</p></div></div>
        <ul class="lf-rank">${(state.sido ? ranked : [...ranked.slice(0, 12), ...ranked.slice(-8)]).map(row).join("")}</ul>
        ${state.sido ? "" : '<p class="sr-src">전국 보기에서는 감소 상위 12곳과 증가 상위 8곳만 보여 줍니다.</p>'}
      </div>
      <ul class="sr-notes"><li>${esc(S.method)}</li></ul>
      ${srcLine(S.sources)}`;
    $("#sc-sido").onchange = e => { state.sido = e.target.value; state.sgg = ""; school(); };
    $("#sc-sgg").onchange = e => { state.sgg = e.target.value; school(); };
    $("#panel-school").querySelectorAll("[data-sgg]").forEach(b => b.onclick = () => {
      const r = regs.find(x => x.c === b.dataset.sgg); state.sido = r.sido; state.sgg = r.c; school();
      $("#sc-sgg")?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  /* ---------- 2) 임금 ---------- */
  function wage() {
    const W = D.wage, regs = W.regions;
    const r = regs.find(x => x.n === state.wreg) || regs.find(x => x.n === "서울") || regs[0];
    const ys = Object.keys(r.years);
    const base = r.years[ys[0]];
    const nom = ys.map(y => [y, r.years[y].total / base.total * 100]);
    const real = ys.map(y => [y, r.years[y].real && base.real ? r.years[y].real / base.real * 100 : null]);
    const cpiKeys = Object.keys(W.cpi).sort();
    const cy = Object.keys(W.cpi["전국"] || {});
    const sorted = [...regs].sort((a, b) => a.real_pct - b.real_pct);
    const maxAbs = Math.max(...regs.map(x => Math.abs(x.real_pct)), 1);
    $("#panel-wage").innerHTML = `
      <div class="sr-conclusion">
        <p class="sr-c-label">결론</p>
        <p class="sr-c-head">${r.from}→${r.to}년 ${esc(r.n)} 상용근로자 임금은 ${pct(r.nominal_pct)} 올랐지만, 물가(${pct(r.cpi_pct)})를 빼면 실제로는 ${pct(r.real_pct)}입니다.</p>
        <p class="sr-c-body">같은 기간 물가 상승이 임금 상승의 대부분을 상쇄했습니다. 아래 계산기에 내 월급을 넣어 직접 확인해 보세요.</p>
        <p class="sr-c-caveat">지역 평균(상용근로자, 1인 이상 사업체)이며 개인 임금과 다를 수 있습니다. 시도 단위까지만 공표됩니다.</p>
      </div>
      <div class="sr-card">
        <div class="sr-card-head"><div><h2>내 월급 실질 계산기</h2><p>두 해의 월급과 사는 지역을 넣으면 물가를 반영한 실제 변화를 계산합니다.</p></div></div>
        <div class="lf-pick">
          <label>지역(물가)<select id="wc-reg">${opts(cpiKeys.map(k => [k, k]), state.wreg in W.cpi ? state.wreg : "전국")}</select></label>
          <label>예전 연도<select id="wc-y0">${opts(cy.map(y => [y, `${y}년`]), cy[cy.length - 6] || cy[0])}</select></label>
          <label>예전 월급(원)<input id="wc-p0" type="number" inputmode="numeric" min="0" step="10000" placeholder="예: 3000000"></label>
          <label>최근 연도<select id="wc-y1">${opts(cy.map(y => [y, `${y}년`]), cy[cy.length - 1])}</select></label>
          <label>최근 월급(원)<input id="wc-p1" type="number" inputmode="numeric" min="0" step="10000" placeholder="예: 3500000"></label>
        </div>
        <div class="lf-result" id="wc-out" aria-live="polite"><p>월급 두 개를 넣으면 결과가 여기에 나옵니다. 입력값은 이 브라우저에서만 계산되고 저장·전송되지 않습니다.</p></div>
      </div>
      <div class="sr-card">
        <div class="sr-card-head"><div><h2>지역별 임금 추이 (${ys[0]}=100)</h2><p>명목 임금과 물가를 뺀 실질 임금을 비교합니다.</p></div>
          <div class="lf-pick"><label>시도<select id="w-reg">${opts(regs.map(x => [x.n, x.n]), r.n)}</select></label></div></div>
        ${keys([[css("--lf-b"), "명목 임금"], [css("--lf-a"), "실질 임금"]])}
        ${lineChart([{ name: "명목", color: css("--lf-b"), pts: nom }, { name: "실질", color: css("--lf-a"), pts: real }], { fmt: v => v.toFixed(0), height: 220, label: `${r.n} 임금 지수` })}
        <p class="lf-tip" data-tip-out></p>
        <div class="sr-table-wrap"><table class="sr-table lf-table"><thead><tr><th>연도</th><th>월 임금총액</th><th>물가지수</th><th>실질 임금(2020년 가격)</th></tr></thead><tbody>
          ${ys.map(y => `<tr><td>${y}</td><td>${won(r.years[y].total)}</td><td>${r.years[y].cpi?.toFixed(1) ?? "–"}</td><td>${won(r.years[y].real)}</td></tr>`).join("")}
        </tbody></table></div>
      </div>
      <div class="sr-card"><div class="sr-card-head"><div><h2>시도별 실질 임금 변화 (${r.from}→${r.to})</h2><p>이름을 누르면 위 그래프가 바뀝니다.</p></div></div>
        <ul class="lf-rank">${sorted.map(x => `<li><button type="button" data-wreg="${esc(x.n)}">${esc(x.n)}</button><span class="bar"><i style="--c:${x.real_pct < 0 ? css("--lf-b") : css("--lf-a")};${x.real_pct < 0 ? `right:50%;width:${Math.abs(x.real_pct) / maxAbs * 50}%` : `left:50%;width:${x.real_pct / maxAbs * 50}%`}"></i></span><b>${pct(x.real_pct)}</b></li>`).join("")}</ul>
      </div>
      <ul class="sr-notes"><li>${esc(W.method)}</li></ul>
      ${srcLine(W.sources)}`;
    $("#w-reg").onchange = e => { state.wreg = e.target.value; wage(); };
    $("#panel-wage").querySelectorAll("[data-wreg]").forEach(b => b.onclick = () => { state.wreg = b.dataset.wreg; wage(); });
    const calc = () => {
      const reg = $("#wc-reg").value, y0 = $("#wc-y0").value, y1 = $("#wc-y1").value;
      const p0 = Number($("#wc-p0").value), p1 = Number($("#wc-p1").value);
      const c = W.cpi[reg] || {}, c0 = c[y0], c1 = c[y1];
      const out = $("#wc-out");
      if (!(p0 > 0 && p1 > 0) || !c0 || !c1) { out.innerHTML = "<p>월급 두 개를 넣으면 결과가 여기에 나옵니다. 입력값은 이 브라우저에서만 계산되고 저장·전송되지 않습니다.</p>"; return; }
      const need = p0 * c1 / c0, realPct = (p1 / need - 1) * 100;
      out.innerHTML = `<p>${esc(y0)}년 ${won(p0)}은 ${esc(y1)}년 물가로 <strong>${won(need)}</strong>과 같습니다 (물가 ${pct((c1 / c0 - 1) * 100)}).</p>
        <p>지금 ${won(p1)}은 명목 ${pct((p1 / p0 - 1) * 100)}, <strong>실질 ${pct(realPct)}</strong>입니다. ${Math.abs(realPct) < 0.5 ? "물가만큼 올라 실제 구매력은 거의 그대로입니다." : realPct > 0 ? "물가보다 더 올랐습니다." : `물가를 따라가려면 월 ${won(need - p1)}이 더 필요합니다.`}</p>`;
    };
    ["#wc-reg", "#wc-y0", "#wc-y1", "#wc-p0", "#wc-p1"].forEach(s => $(s).addEventListener("input", calc));
  }

  /* ---------- 3) 집값 vs 소득 ---------- */
  function house() {
    const H = D.house, regs = H.regions;
    const sidos = regs.filter(r => r.level === "시도");
    const sub = regs.filter(r => r.level === "시군구" && (!state.hsido || r.sido === state.hsido));
    const pick = regs.find(r => r.c === state.hsgg) || regs.find(r => r.level === "시도" && r.n === state.hsido) || regs.find(r => r.c === "a0");
    const nat = H.compare.find(c => c.n === "전국");
    const comp = [...H.compare].sort((a, b) => (b.income_pct - b.house_pct) - (a.income_pct - a.house_pct));
    const mx = Math.max(...comp.flatMap(c => [Math.abs(c.house_pct), Math.abs(c.income_pct)]), 1);
    const bar = (v, c) => `<span class="bar"><i style="--c:${c};${v < 0 ? `right:50%;width:${Math.abs(v) / mx * 50}%` : `left:50%;width:${v / mx * 50}%`}"></i></span>`;
    $("#panel-house").innerHTML = `
      <div class="sr-conclusion">
        <p class="sr-c-label">결론</p>
        <p class="sr-c-head">${nat.from}→${nat.to}년 전국 아파트값 지수는 ${pct(nat.house_pct)}, 1인당 가처분소득은 ${pct(nat.income_pct)}로 소득 대비 집값 부담은 줄었습니다.</p>
        <p class="sr-c-body">다만 지수는 '변화'만 보여 줍니다. ${(() => { const a = H.regions.find(r => r.c === "a0"); return a ? `${a.peak_month.slice(0, 4)}년 ${+a.peak_month.slice(4)}월 고점에서 내려온 것이라 ` : ""; })()}부담 수준 자체가 낮다는 뜻은 아닙니다. 실거래가(원) 기준 비교는 다음 단계에서 추가합니다.</p>
        <p class="sr-c-caveat">소득은 시도 단위(최신 ${nat.to}년)까지만 공표되어 시군구 비교는 집값만 보여 줍니다.</p>
      </div>
      <div class="sr-card"><div class="sr-card-head"><div><h2>시도별 집값 vs 소득 변화 (${nat.from}→${nat.to})</h2><p>위에 있을수록 소득이 집값보다 많이 오른(덜 부담스러워진) 지역입니다.</p></div></div>
        ${keys([[css("--lf-b"), "아파트값"], [css("--lf-a"), "1인당 소득"]])}
        <ul class="lf-rank">${comp.map(c => `<li><span>${esc(c.n)}</span><span style="display:grid;gap:3px">${bar(c.house_pct, css("--lf-b"))}${bar(c.income_pct, css("--lf-a"))}</span><b>${pct(c.house_pct)}<br>${pct(c.income_pct)}</b></li>`).join("")}</ul>
      </div>
      <div class="sr-card">
        <div class="sr-card-head"><div><h2>아파트 매매가격지수 (월)</h2><p>2026년 6월 = 100 기준입니다.</p></div></div>
        <div class="lf-pick">
          <label>시도<select id="h-sido"><option value="">전국</option>${opts(sidos.map(r => [r.n, r.n]), state.hsido)}</select></label>
          <label>시군구<select id="h-sgg"><option value="">${state.hsido ? "시도 전체" : "전국"}</option>${opts(sub.map(r => [r.c, r.sido && !state.hsido ? `${r.sido} ${r.n}` : r.n]), state.hsgg)}</select></label>
        </div>
        <dl class="sr-kpis" style="margin-top:12px">
          <div class="sr-kpi"><dt>${esc(pick.n)} 최근 (${pick.last.slice(0, 4)}.${pick.last.slice(4)})</dt><dd>${pick.monthly[pick.last].toFixed(1)}</dd></div>
          <div class="sr-kpi"><dt>고점 (${pick.peak_month.slice(0, 4)}.${pick.peak_month.slice(4)}) 대비</dt><dd>${pct(pick.from_peak_pct)}</dd></div>
          <div class="sr-kpi"><dt>${pick.first.slice(0, 4)}.${pick.first.slice(4)} 대비</dt><dd>${pct(pick.since_first_pct)}</dd></div>
        </dl>
        ${lineChart([{ name: pick.n, color: css("--lf-b"), pts: Object.entries(pick.monthly) }], { fmt: v => v.toFixed(0), label: `${pick.n} 아파트 매매가격지수` })}
        <p class="lf-tip" data-tip-out></p>
      </div>
      ${aptCard(H.apt)}
      <ul class="sr-notes"><li>${esc(H.method)}</li>${H.apt ? `<li>${esc(H.apt.method)}</li>` : ""}</ul>
      ${srcLine(H.sources)}${H.apt ? `<p class="sr-src">자료: ${H.apt.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(" · ")} (공공데이터포털, ${esc(H.apt.sources[0].collected)} 수집)</p>` : ""}`;
    $("#h-sido").onchange = e => { state.hsido = e.target.value; state.hsgg = ""; house(); };
    $("#h-sgg").onchange = e => { state.hsgg = e.target.value; house(); };
    if ($("#a-sido")) {
      $("#a-sido").onchange = e => { state.asido = e.target.value; state.asgg = ""; house(); };
      $("#a-sgg").onchange = e => { state.asgg = e.target.value; house(); };
    }
  }

  /* 아파트 실거래가(원) — 국토부 실거래가를 시군구·월로 집계한 값 */
  const eok = v => v == null ? "–" : `${(v / 1e4).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}억`;
  const ymText = ym => `${ym.slice(0, 4)}.${ym.slice(4)}`;
  function aptCard(A) {
    if (!A || !A.regions.length) return "";
    const regs = A.regions.filter(r => r.last);
    if (!regs.length) return `<div class="sr-card"><div class="sr-card-head"><div><h2>아파트 실거래가</h2><p>국토교통부 실거래가를 모으는 중입니다. 매일 조금씩 채워집니다.</p></div></div></div>`;
    const sidos = [...new Set(regs.map(r => r.sido))].filter(Boolean);
    const sub = regs.filter(r => !state.asido || r.sido === state.asido);
    const pick = regs.find(r => r.c === state.asgg) || sub.slice().sort((a, b) => (b.m[b.last][0] - a.m[a.last][0]))[0];
    const v = pick.m[pick.last];
    const ranked = regs.filter(r => r.pir).sort((a, b) => b.pir.x - a.pir.x);
    const done = A.regions.reduce((n, r) => n + Object.keys(r.m).length, 0);
    const settledPts = Object.entries(pick.m).map(([ym, x]) => [ym, !x[5] && x[3] >= 5 ? x[4] : null]);
    const provPts = Object.entries(pick.m).map(([ym, x]) => [ym, x[3] >= 5 ? x[4] : null]);
    const li = r => `<li><span>${esc(r.sido)} ${esc(r.n)}</span><span></span><b>${r.pir.x.toFixed(1)}배<br><small>${eok(r.m[r.last][4])}</small></b></li>`;
    return `
      <div class="sr-card"><div class="sr-card-head"><div><h2>아파트 실거래가 (원 기준)</h2><p>국토교통부 실거래 신고를 시군구·계약월별로 모은 중위가격입니다. 지수와 달리 실제 가격 수준을 보여 줍니다.</p></div></div>
        <div class="lf-pick">
          <label>시도<select id="a-sido"><option value="">전체</option>${opts(sidos.map(x => [x, x]), state.asido)}</select></label>
          <label>시군구<select id="a-sgg">${opts(sub.map(r => [r.c, state.asido ? r.n : `${r.sido} ${r.n}`]), pick.c)}</select></label>
        </div>
        <dl class="sr-kpis" style="margin-top:12px">
          <div class="sr-kpi"><dt>${esc(pick.n)} 59~85㎡ 중위가 (${ymText(pick.last)})</dt><dd>${v[3] >= 5 ? eok(v[4]) : "거래 적음"}</dd></div>
          <div class="sr-kpi"><dt>전년 같은 달 대비</dt><dd>${pct(pick.yoy84 ?? null)}</dd></div>
          <div class="sr-kpi"><dt>거래 건수 (전체 면적)</dt><dd>${n0(v[0])}건</dd></div>
          <div class="sr-kpi"><dt>1인당 연 가처분소득의</dt><dd>${pick.pir ? `${pick.pir.x.toFixed(1)}배` : "–"}</dd></div>
        </dl>
        ${lineChart([{ name: "잠정 포함", color: css("--lf-a"), est: true, pts: provPts }, { name: "59~85㎡ 중위가", color: css("--lf-b"), pts: settledPts }], { fmt: eok, label: `${pick.n} 아파트 59~85㎡ 중위 거래가격` })}
        ${keys([[css("--lf-b"), "59~85㎡ 중위가"], [css("--lf-a"), "신고 기한 전 잠정값", true]])}
        <p class="lf-tip" data-tip-out></p>
        ${pick.pir ? `<p class="sr-c-caveat">소득 배수: ${esc(pick.sido)} 1인당 연간 가계총처분가능소득 ${n0(pick.pir.income / 10)}만 원(${esc(pick.pir.year)}년) 기준. 가구 소득이 아니라 1인 기준이라 실제 가구 부담보다 크게 나옵니다.</p>` : ""}
      </div>
      ${ranked.length >= 10 ? `<div class="sr-card"><div class="sr-card-head"><div><h2>소득 대비 아파트값이 높은 곳 / 낮은 곳</h2><p>59~85㎡ 중위가 ÷ 시도 1인당 연 가처분소득 (각 지역 최근 확정월, 거래 5건 이상)</p></div></div>
        <div class="lf-two"><div><h3>높은 곳</h3><ul class="lf-rank">${ranked.slice(0, 10).map(li).join("")}</ul></div>
        <div><h3>낮은 곳</h3><ul class="lf-rank">${ranked.slice(-10).reverse().map(li).join("")}</ul></div></div></div>` : ""}
      <p class="sr-src">수집 현황: ${A.regions.length}개 시군구 · ${n0(done)}개 (지역·월). 무료 이용 한도 안에서 매일 조금씩 채웁니다.</p>`;
  }

  /* ---------- 4) 자료 ---------- */
  function sources() {
    const all = [...D.school.sources, ...D.wage.sources, ...D.house.sources, ...(D.house.apt ? D.house.apt.sources : [])];
    const seen = new Set();
    $("#panel-sources").innerHTML = `
      <div class="sr-card"><div class="sr-card-head"><div><h2>사용한 통계표</h2><p>국가통계포털(KOSIS)은 월 1회, 국토교통부 실거래가(공공데이터포털)는 매일 자동으로 받습니다.</p></div></div>
        <div class="sr-table-wrap"><table class="sr-table"><thead><tr><th>통계표</th><th>표 ID</th><th>수집일</th></tr></thead><tbody>
        ${all.filter(s => !seen.has(s.tbl) && seen.add(s.tbl)).map(s => `<tr><td class="l"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></td><td>${esc(s.tbl)}</td><td>${esc(s.collected)}</td></tr>`).join("")}
        </tbody></table></div></div>
      <div class="sr-card"><div class="sr-card-head"><div><h2>계산 방법과 한계</h2></div></div>
        <ul class="sr-notes">
          <li><b>초등학생 전망</b>: ${esc(D.school.method)}</li>
          <li><b>실질임금</b>: ${esc(D.wage.method)}</li>
          <li><b>집값 vs 소득</b>: ${esc(D.house.method)}</li>
          ${D.house.apt ? `<li><b>아파트 실거래가</b>: ${esc(D.house.apt.method)}</li>` : ""}
          <li>원자료에 없는 값은 만들지 않았습니다. 행정구역이 바뀐 곳(예: 통합·분리된 시군)은 자료가 있는 기간만 계산합니다.</li>
          <li>교육통계와 주민등록 통계는 지역 코드 체계가 달라, 같은 시도 안에서 이름으로 연결했습니다.</li>
        </ul></div>
      <p class="sr-src">분석 파일 생성일: ${esc(D.generated)}</p>`;
  }

  /* ---------- CSV · 탭 · 툴팁 ---------- */
  function csvRows() {
    if (state.tab === "school") return [["시도", "시군구", "기준연도", "초등학생(실제)", "추정연도", "초등학생(추정)", "변화율%", "주의"], ...D.school.regions.map(r => [r.sido, r.n, r.base_year, r.base, r.end_year, r.end, r.change_pct, r.caution ? "전입·전출 영향 큼" : ""])];
    if (state.tab === "wage") return [["시도", "연도", "월 임금총액(원)", "물가지수(2020=100)", "실질 임금(원)"], ...D.wage.regions.flatMap(r => Object.entries(r.years).map(([y, v]) => [r.n, y, v.total, v.cpi, v.real]))];
    if (state.tab === "house") return [["지역", "시도", "월", "아파트매매가격지수"], ...D.house.regions.flatMap(r => Object.entries(r.monthly).map(([m, v]) => [r.n, r.sido, m, v]))];
    return [["통계표", "ID", "URL"], ...[...D.school.sources, ...D.wage.sources, ...D.house.sources].map(s => [s.name, s.tbl, s.url])];
  }
  function download() {
    const text = "﻿" + csvRows().map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    a.download = `life-${state.tab}.csv`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const RENDER = { school, wage, house, sources };
  function show(tab, push) {
    if (!RENDER[tab]) tab = "school";
    state.tab = tab;
    document.querySelectorAll(".sr-tabs [role=tab]").forEach(b => { const on = b.dataset.tab === tab; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
    document.querySelectorAll(".lf-panel").forEach(p => { p.hidden = p.id !== `panel-${tab}`; });
    RENDER[tab]();
    if (push) history.replaceState(null, "", `#${tab}`);
  }
  document.addEventListener("pointerover", e => { const d = e.target.closest?.("[data-tip]"); if (d) { const out = d.closest(".sr-card")?.querySelector("[data-tip-out]"); if (out) out.textContent = d.dataset.tip; } });
  document.addEventListener("focusin", e => { const d = e.target.closest?.("[data-tip]"); if (d) { const out = d.closest(".sr-card")?.querySelector("[data-tip-out]"); if (out) out.textContent = d.dataset.tip; } });

  fetch("data/life/life.json", { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
    D = d; $("#lf-load")?.remove();
    const tabs = [...document.querySelectorAll(".sr-tabs [role=tab]")];
    tabs.forEach((b, i) => {
      b.onclick = () => show(b.dataset.tab, true);
      b.onkeydown = e => { const j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null; if (j == null) return; const t = tabs[(j + tabs.length) % tabs.length]; t.focus(); show(t.dataset.tab, true); };
    });
    $("#lf-print").onclick = () => { ["school", "wage", "house", "sources"].forEach(t => RENDER[t]()); window.print(); show(state.tab); };
    $("#lf-csv").onclick = download;
    show(location.hash.slice(1) || "school");
    addEventListener("hashchange", () => { const t = location.hash.slice(1); if (t && t !== state.tab) show(t); });
  }).catch(() => { const l = $("#lf-load"); if (l) l.textContent = "통계 파일을 불러오지 못했습니다. 잠시 후 다시 열어 주세요."; });
})();
