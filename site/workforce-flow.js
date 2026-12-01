/* 반도체 산업지도(한국) · 인력 이동 흐름
   - 시·도 단계구분도: 1년 임직원 순증감률을 발산 색 계급(감소 파랑 ↔ 회색 ↔ 증가 빨강)으로
   - 혜성 점: 줄어든 시·도 → 늘어난 시·도 추정 흐름. 점 하나 = N명, 같은 속력, 긴 꼬리.
     점은 시·도 한가운데가 아니라 그 안에서 실제로 인원이 줄어든 회사 본사에서 떠서, 늘어난 회사 본사에 내린다(증감 인원 비중).
   - 시·도를 누르면 확대하고 그 시·도의 흐름·회사만, ▶ 로 반기마다 1년 증감을 넘겨 본다 */
(() => {
  "use strict";
  const W = window.WorkforceFlow, geo = window.SobujangMapUtils;
  const card = document.getElementById("wf");
  if (!W || !geo || !card) return;
  const $ = (id) => document.getElementById("wf-" + id);
  const fmt = (n) => Math.round(n).toLocaleString("ko-KR");
  const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "±") + fmt(Math.abs(n));
  const pct = (r) => (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r * 100).toFixed(1) + "%";
  const short = (p) => p.replace(/(특별자치시|특별자치도|특별시|광역시)$/, "").replace(/^(충청|전라|경상)(북|남)도$/, (m, a, b) => a[0] + b).replace(/도$/, "");
  const cls = (n) => (n > 0 ? "wf-up" : n < 0 ? "wf-down" : "");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const NICE = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  // 대상: 협력사(수집 대상) / 반도체 회사. data/workforce.js(배포 때 DART에서 6개년 수집)가 없으면 재무 분석 명단으로 대체
  const WF = window.WORKFORCE && Array.isArray(window.WORKFORCE.rows) && window.WORKFORCE.rows.length ? window.WORKFORCE : null;
  const POPS = WF ? Object.entries(WF.populations || {}).map(([key, p]) => ({ key, label: p.label, codes: new Set(p.codes || []) }))
    : [{ key: "fin", label: "재무 분석 명단", codes: null }];
  const allRows = WF ? WF.rows : (window.COMPANY_FINANCIALS || []);
  const prevQ = (l) => "'" + String(Number(l.slice(1, 3)) - 1).padStart(2, "0") + l.slice(3);
  let pop, rows, years, periods, LONG;
  // 재생 단계: 최근 5개년의 해마다 1년 증감(사업보고서) + 그보다 새로운 반기 비교('26.2Q 등)
  function loadPopulation(key) {
    pop = POPS.find((p) => p.key === key) || POPS[0];
    rows = pop.codes ? allRows.filter((r) => pop.codes.has(r.c)) : allRows;
    years = W.annualYears(rows, 1).slice(-5);
    const lastYear = years[years.length - 1] || 0;
    const halves = W.periods(rows).filter((l) => 2000 + Number(l.slice(1, 3)) > lastYear);
    periods = years.map((y) => ({ end: y, span: 1, label: (y - 1) + " → " + y, tick: y + "년" }))
      .concat(halves.map((l) => ({ end: l, span: 1, label: prevQ(l) + " → " + l, tick: l + " 반기" })));
    if (!periods.length) periods.push({ end: undefined, span: 1, label: "", tick: "" });
    // 5년 누적: 5년 전 값이 있는 회사가 충분한 가장 최근 해 (없으면 4·3년)
    LONG = [5, 4, 3].map((n) => ({ n, y: W.annualYears(rows, n).slice(-1)[0] })).find((x) => x.y);
  }
  const initialPop = new URLSearchParams(location.search).get("pop");
  loadPopulation(POPS.some((p) => p.key === initialPop) ? initialPop : POPS[0].key);
  const state = { step: periods[periods.length - 1], mode: "1y", selected: "", list: [], provs: [], flows: [] };
  let svg, canvas, ctx, vb = { x: 0, y: 0, w: 800, h: 759 }, full, anchors = {}, project = null, locations = {};
  let dots = [], unit = 10, raf = 0, playTimer = 0, built = false, cycleAt = 0;

  // ── 자료 계산 ──────────────────────────────────────────
  function compute() {
    const st = state.mode === "long" && LONG ? { end: LONG.y, span: LONG.n } : state.step;
    state.list = W.companies(rows, geo.provinceOf, st.end, st.span);
    state.provs = W.provinces(state.list);
    state.flows = W.flows(state.provs, 16);
    const ref = state.flows.map((f) => f.value).sort((a, b) => b - a)[Math.min(3, state.flows.length - 1)] || 1;
    unit = NICE.find((u) => ref / u <= 14) || 1000;
  }
  const visibleFlows = () => state.flows.filter((f) => !state.selected || f.from === state.selected || f.to === state.selected);

  // ── 화면: 요약·표 ─────────────────────────────────────
  const cell = (tag, text, className) => { const n = document.createElement(tag); n.textContent = text; if (className) n.className = className; return n; };
  const row = (cells) => { const tr = document.createElement("tr"); cells.forEach(([t, c, tag]) => tr.append(cell(tag || "td", t, c))); return tr; };
  const inSel = (c) => !state.selected || c.province === state.selected;

  function summary() {
    const list = state.list.filter(inSel);
    const up = list.filter((c) => c.delta > 0).length, down = list.filter((c) => c.delta < 0).length;
    const from = list.reduce((a, c) => a + c.from, 0), to = list.reduce((a, c) => a + c.to, 0);
    $("period").textContent = state.mode === "long" && LONG ? (LONG.y - LONG.n) + " → " + LONG.y + " (" + LONG.n + "년)" : state.step.label || W.mainPeriod(list) || "–";
    $("n").textContent = fmt(list.length) + "곳" + (state.selected ? " · " + short(state.selected) : "");
    $("updown").textContent = "늘어남 " + fmt(up) + " · 줄어듦 " + fmt(down);
    $("net").textContent = signed(to - from) + "명 (" + pct(from ? (to - from) / from : 0) + ")";
    $("net").className = cls(to - from);
  }
  function rank() {
    $("rank").replaceChildren(...state.provs.map((p) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-pressed", String(state.selected === p.province));
      b.append(cell("span", short(p.province)), cell("span", fmt(p.n) + "곳", "wf-meta"), cell("b", signed(p.net) + " (" + pct(p.rate) + ")", cls(p.net)));
      b.addEventListener("click", () => select(state.selected === p.province ? "" : p.province));
      b.addEventListener("mouseenter", () => hover(p.province));
      b.addEventListener("mouseleave", () => hover(""));
      li.append(b);
      return li;
    }));
  }
  function flowList() {
    const fl = visibleFlows();
    $("flows").replaceChildren(...fl.map((f) => { const li = document.createElement("li"); li.append(cell("span", short(f.from) + " → " + short(f.to)), cell("b", "약 " + fmt(f.value) + "명")); return li; }));
    if (!fl.length) $("flows").append(cell("li", "이 범위에서 시·도 간 흐름이 없습니다."));
    $("unit").textContent = reduce.matches ? "선 굵기 = 추정 이동 인원" : "점 하나 = 약 " + fmt(unit) + "명";
  }
  function topList(id, items) {
    $(id).replaceChildren(...items.map((c) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "dashboard.html?co=" + encodeURIComponent(c.code) + "#company";
      a.textContent = c.name;
      li.append(a, cell("span", (c.province ? short(c.province) + " · " : "") + fmt(c.from) + " → " + fmt(c.to) + "명", "wf-meta"), cell("b", signed(c.delta) + " (" + pct(c.rate) + ")", cls(c.delta)));
      return li;
    }));
    if (!items.length) $(id).append(cell("li", "해당 회사가 없습니다."));
  }
  function tables() {
    $("prov").replaceChildren(...state.provs.map((p) => row([[p.province, "", "th"], [fmt(p.n)], [fmt(p.up) + " / " + fmt(p.down)], [fmt(p.from) + " → " + fmt(p.to), "wf-num"], [signed(p.net) + " (" + pct(p.rate) + ")", "wf-num " + cls(p.net)]])));
    const list = state.list.filter(inSel);
    topList("top-up", list.filter((c) => c.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 10));
    topList("top-down", list.filter((c) => c.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 10));
    const key = $("sort").value;
    const sorted = [...list].sort((a, b) => key === "name" ? a.name.localeCompare(b.name, "ko") : key === "rate" ? b.rate - a.rate : b.delta - a.delta);
    $("all").replaceChildren(...sorted.map((c) => row([[c.name, "", "th"], [c.province ? short(c.province) : "–"], [c.period], [fmt(c.from) + " → " + fmt(c.to), "wf-num"], [signed(c.delta), "wf-num " + cls(c.delta)], [pct(c.rate), "wf-num " + cls(c.delta)]])));
    $("scope").textContent = state.selected ? state.selected + " 본사 회사" : "전체 회사";
  }

  // ── 지도: 시·도 SVG + 혜성 캔버스 ─────────────────────
  function paint() {
    if (!svg) return;
    const byName = Object.fromEntries(state.provs.map((p) => [p.province, p]));
    for (const path of svg.querySelectorAll("path[data-region]")) {
      const name = path.dataset.region, p = byName[name];
      path.setAttribute("class", "wf-region wf-c" + (p ? String(W.classOf(p.rate)).replace("-", "m") : "na") + (state.selected === name ? " is-on" : ""));
      path.setAttribute("aria-pressed", String(state.selected === name));
      const label = name + (p ? " · 회사 " + fmt(p.n) + "곳 · " + signed(p.net) + "명 (" + pct(p.rate) + ")" : " · 자료 없음");
      path.setAttribute("aria-label", label);
      path.querySelector("title").textContent = label;
    }
  }
  function hover(name) {
    if (!svg) return;
    for (const path of svg.querySelectorAll("path[data-region]")) path.classList.toggle("is-hover", path.dataset.region === name);
  }
  // 시·도 안쪽 대표점: 격자 표본 중 경계에서 가장 먼 점 (경기도처럼 가운데가 서울로 비어 있는 곳도 안쪽에 찍힌다)
  function anchorOf(path) {
    const b = path.getBBox(), pts = [], out = [], N = 22;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const p = new DOMPoint(b.x + b.width * i / N, b.y + b.height * j / N);
      (path.isPointInFill(p) ? pts : out).push(p);
    }
    let best = [b.x + b.width / 2, b.y + b.height / 2], bd = -1;
    for (const p of pts) {
      let d = Infinity;
      for (const q of out) d = Math.min(d, (p.x - q.x) ** 2 + (p.y - q.y) ** 2);
      if (d > bd) { bd = d; best = [p.x, p.y]; }
    }
    return { pt: best, inside: pts.map((p) => [p.x, p.y]) };
  }
  // 위경도 → SVG 좌표: 같은 시·도의 GeoJSON 범위와 SVG 경로 범위를 짝지어 최소제곱으로 맞춘다 (경도 → x, 메르카토르 위도 → y)
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  function fit(pairs) {
    const n = pairs.length, sx = pairs.reduce((t, p) => t + p[0], 0), sy = pairs.reduce((t, p) => t + p[1], 0);
    const sxx = pairs.reduce((t, p) => t + p[0] * p[0], 0), sxy = pairs.reduce((t, p) => t + p[0] * p[1], 0);
    const k = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    return [k, (sy - k * sx) / n];
  }
  function makeProjection(gj, paths) {
    const xs = [], ys = [];
    for (const f of gj.features || []) {
      const name = geo.canonical(f.properties && f.properties.title);
      const path = name && paths[name];
      if (!path) continue;
      let a = [180, 90, -180, -90];
      const walk = (c) => { if (typeof c[0] === "number") a = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[0]), Math.max(a[3], c[1])]; else c.forEach(walk); };
      walk(f.geometry.coordinates);
      const b = path.getBBox();
      xs.push([a[0], b.x], [a[2], b.x + b.width]);
      ys.push([merc(a[3]), b.y], [merc(a[1]), b.y + b.height]);
    }
    if (xs.length < 4) return null;
    const [kx, bx] = fit(xs), [ky, by] = fit(ys);
    return (lat, lng) => [kx * lng + bx, ky * merc(lat) + by];
  }
  // 회사 본사 점 (좌표가 없으면 그 시·도 안쪽 표본점 중 하나)
  function pointOf(c, seed) {
    const loc = locations[c.code];
    if (loc && project) return project(loc[1], loc[2]);
    const a = anchors[c.province];
    if (!a) return null;
    if (!a.inside.length) return a.pt;
    return a.inside[Math.floor(seed * a.inside.length) % a.inside.length];
  }
  let seedN = 1;
  const rnd = () => { const x = Math.sin(++seedN * 78.233) * 43758.5453; return x - Math.floor(x); };
  function weightedPick(items, weight) {
    const tot = items.reduce((t, c) => t + weight(c), 0);
    let r = rnd() * tot;
    for (const c of items) if ((r -= weight(c)) <= 0) return c;
    return items[items.length - 1];
  }
  const CYCLE = 4200;
  function spawn(now) {
    cycleAt = now + CYCLE;
    for (const f of visibleFlows()) {
      const losers = state.list.filter((c) => c.province === f.from && c.delta < 0);
      const gainers = state.list.filter((c) => c.province === f.to && c.delta > 0);
      if (!losers.length || !gainers.length) continue;
      const k = Math.min(36, Math.max(1, Math.round(f.value / unit)));
      for (let j = 0; j < k; j++) {
        const a = pointOf(weightedPick(losers, (c) => -c.delta), rnd()), b = pointOf(weightedPick(gainers, (c) => c.delta), rnd());
        if (!a || !b) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
        // 거리에 비례한 시간 = 모든 점이 같은 속력
        dots.push({ a, b, c: [(a[0] + b[0]) / 2 - dy * 0.22, (a[1] + b[1]) / 2 + dx * 0.22], t0: now + (j + rnd()) / k * CYCLE, dur: Math.min(3400, 700 + len * 6) * (0.9 + rnd() * 0.2) });
      }
    }
  }
  function rgb(color) {
    const probe = document.createElement("i");
    probe.style.color = color;
    card.append(probe);
    const m = (getComputedStyle(probe).color.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
    probe.remove();
    return m;
  }
  let colA = [42, 91, 184], colB = [192, 57, 43];
  function recolor() { colA = rgb("var(--wf-down)"); colB = rgb("var(--wf-up)"); kick(); }
  const mix = (t, al) => "rgba(" + colA.map((v, i) => Math.round(v + (colB[i] - v) * t)).join(",") + "," + al.toFixed(3) + ")";
  function toPx(p) {
    const r = canvas.clientWidth / vb.w;
    return [(p[0] - vb.x) * r, (p[1] - vb.y) * r];
  }
  const bez = (d, t) => { const u = 1 - t; return [u * u * d.a[0] + 2 * u * t * d.c[0] + t * t * d.b[0], u * u * d.a[1] + 2 * u * t * d.c[1] + t * t * d.b[1]]; };
  function draw(now) {
    raf = 0;
    if (!ctx || card.hidden) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round";
    if (reduce.matches) { // 동작 줄이기: 흐르는 점 대신 출발 파랑 → 도착 빨강 곡선
      const fl = visibleFlows(), mx = Math.max(1, ...fl.map((f) => f.value));
      for (const f of fl) {
        const a = anchors[f.from] && anchors[f.from].pt, b = anchors[f.to] && anchors[f.to].pt;
        if (!a || !b) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1], c = [(a[0] + b[0]) / 2 - dy * 0.22, (a[1] + b[1]) / 2 + dx * 0.22];
        const p0 = toPx(a), p1 = toPx(b), q = toPx(c), g = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
        g.addColorStop(0, mix(0, 0.8)); g.addColorStop(1, mix(1, 0.8));
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(q[0], q[1], p1[0], p1[1]);
        ctx.strokeStyle = g; ctx.lineWidth = 1 + 4 * f.value / mx; ctx.stroke();
      }
      return;
    }
    if (now >= cycleAt) spawn(now);
    const TAIL = 0.36, SEG = 8;
    let w = 0;
    for (const d of dots) {
      const u = (now - d.t0) / d.dur;
      if (u > 1) continue;
      dots[w++] = d;
      if (u < 0) continue;
      const al = Math.min(1, u / 0.08, (1 - u) / 0.12);
      let [px, py] = toPx(bez(d, Math.max(0, u - TAIL)));
      for (let s = 1; s <= SEG; s++) {
        const t = Math.max(0, u - TAIL * (1 - s / SEG)), f = s / SEG, [qx, qy] = toPx(bez(d, t));
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy);
        ctx.strokeStyle = mix(t, 0.9 * f * f * al); ctx.lineWidth = 0.8 + 1.8 * f; ctx.stroke();
        px = qx; py = qy;
      }
      ctx.beginPath(); ctx.arc(px, py, 3.4, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255," + (0.85 * al).toFixed(3) + ")"; ctx.fill();
      ctx.beginPath(); ctx.arc(px, py, 2.4, 0, Math.PI * 2); ctx.fillStyle = mix(u, al); ctx.fill();
    }
    dots.length = w;
    kick();
  }
  function kick() { if (!raf && ctx && !card.hidden && document.visibilityState !== "hidden") raf = requestAnimationFrame(draw); }
  function resize() {
    if (!canvas) return;
    const width = canvas.parentElement.clientWidth, height = width * full.h / full.w, dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    canvas.style.width = width + "px"; canvas.style.height = height + "px";
    kick();
  }
  function setView(target) {
    const from = { ...vb }, t0 = performance.now(), dur = reduce.matches ? 0 : 450;
    const step = (now) => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - (1 - k) ** 3;
      vb = { x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, w: from.w + (target.w - from.w) * e, h: from.h + (target.h - from.h) * e };
      svg.setAttribute("viewBox", [vb.x, vb.y, vb.w, vb.h].join(" "));
      kick();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function viewFor(name) {
    const path = name && svg.querySelector('path[data-region="' + name + '"]');
    if (!path) return full;
    // 고른 시·도 + 오가는 상대 시·도까지 한 화면에 담아야 흐름이 보인다(예: 제주 ↔ 수도권)
    const pb = path.getBBox();
    let x0 = pb.x, y0 = pb.y, x1 = pb.x + pb.width, y1 = pb.y + pb.height;
    for (const f of visibleFlows()) {
      const other = anchors[f.from === name ? f.to : f.from];
      if (!other) continue;
      x0 = Math.min(x0, other.pt[0]); y0 = Math.min(y0, other.pt[1]);
      x1 = Math.max(x1, other.pt[0]); y1 = Math.max(y1, other.pt[1]);
    }
    const bw = x1 - x0, bh = y1 - y0, pad = Math.max(bw, bh) * 0.18 + Math.max(pb.width, pb.height) * 0.2;
    let w = bw + pad * 2, h = bh + pad * 2;
    if (w / h > full.w / full.h) h = w * full.h / full.w; else w = h * full.w / full.h;
    if (w >= full.w) return full;
    return { x: x0 + bw / 2 - w / 2, y: y0 + bh / 2 - h / 2, w, h };
  }

  // ── 상호작용 ─────────────────────────────────────────
  function render() {
    summary(); rank(); flowList(); tables(); paint();
    dots = []; cycleAt = 0; kick();
  }
  function select(name) {
    state.selected = name;
    if (svg) setView(viewFor(name));
    $("reset").hidden = !name;
    render();
  }
  function setPeriod(i) {
    state.step = periods[i] || periods[periods.length - 1];
    $("slider").value = String(i);
    $("slider").setAttribute("aria-valuetext", state.step.label + " 1년 증감");
    $("tick").textContent = state.step.tick;
    compute(); refit(); render();
  }
  function refit() { if (svg && state.selected) setView(viewFor(state.selected)); }
  function setMode(mode) {
    state.mode = mode;
    togglePlay(false);
    for (const b of document.querySelectorAll("[data-wf-mode]")) b.setAttribute("aria-pressed", String(b.dataset.wfMode === mode));
    $("player").hidden = mode === "long" || periods.length < 2;
    $("title-span").textContent = mode === "long" && LONG ? "최근 " + LONG.n + "년 누적" : "1년 증감";
    compute(); refit(); render();
  }
  // 연도별 합계 막대: 모든 해에 값이 있는 회사만 더해 같은 회사끼리 비교
  function trend() {
    const host = $("trend");
    if (!host) return;
    const ys = W.annualYears(rows, 1).slice(-5);
    const all = ys.length ? [ys[0] - 1].concat(ys) : [];
    const t = W.yearlyTotals(rows, all);
    if (all.length < 2 || !t.companies) { host.hidden = true; return; }
    const max = Math.max(...t.totals), min = Math.min(...t.totals), W0 = 640, H0 = 190, bw = W0 / all.length;
    const base = Math.max(0, min - (max - min) * 1.2), h = (v) => 20 + (v - base) / (max - base || 1) * (H0 - 70);
    let g = "";
    all.forEach((y, i) => {
      const v = t.totals[i], x = i * bw + bw * 0.2, hh = h(v), prev = t.totals[i - 1];
      const ch = prev ? (v - prev) / prev : null;
      g += '<rect x="' + x.toFixed(1) + '" y="' + (H0 - 28 - hh).toFixed(1) + '" width="' + (bw * 0.6).toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="4" class="wf-bar' + (ch == null ? "" : ch >= 0 ? " up" : " down") + '"><title>' + y + "년 " + fmt(v) + "명</title></rect>"
        + '<text x="' + (x + bw * 0.3).toFixed(1) + '" y="' + (H0 - 34 - hh).toFixed(1) + '" text-anchor="middle" class="wf-bar-v">' + fmt(v) + "</text>"
        + '<text x="' + (x + bw * 0.3).toFixed(1) + '" y="' + (H0 - 12) + '" text-anchor="middle" class="wf-bar-y">' + y + (ch == null ? "" : " (" + pct(ch) + ")") + "</text>";
    });
    host.querySelector("svg").innerHTML = g;
    host.querySelector("svg").setAttribute("viewBox", "0 0 " + W0 + " " + H0);
    host.querySelector(".wf-trend-note").textContent = "같은 " + fmt(t.companies) + "곳의 연말 임직원 합계 · " + all[0] + " → " + all[all.length - 1] + " " + signed(t.totals[t.totals.length - 1] - t.totals[0]) + "명 (" + pct((t.totals[t.totals.length - 1] - t.totals[0]) / t.totals[0]) + ")";
    host.hidden = false;
  }
  function togglePlay(force) {
    const on = force != null ? force : !playTimer;
    clearInterval(playTimer); playTimer = 0;
    $("play").setAttribute("aria-pressed", String(on));
    $("play").textContent = on ? "❚❚ 멈춤" : "▶ 재생";
    if (!on) return;
    let i = Number($("slider").value);
    if (i >= periods.length - 1) i = -1;
    const next = () => { i += 1; if (i >= periods.length) return togglePlay(false); setPeriod(i); };
    next();
    playTimer = setInterval(next, 2800);
  }

  async function mountMap() {
    try {
      const [text, gj, loc] = await Promise.all([
        fetch("data/geo/korea-sido.svg").then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }),
        fetch("data/geo/korea-sido.geojson").then((r) => r.json()).catch(() => null),
        fetch("data/geo/company-locations.json").then((r) => r.json()).catch(() => ({ locations: {} })),
      ]);
      locations = loc.locations || {};
      const holder = $("map");
      holder.insertAdjacentHTML("afterbegin", text.slice(text.indexOf("<svg")));
      svg = holder.querySelector("svg");
      svg.removeAttribute("width"); svg.removeAttribute("height");
      svg.setAttribute("class", "wf-svg");
      svg.setAttribute("role", "group");
      svg.setAttribute("aria-label", "시·도별 임직원 순증감 지도. 시·도를 누르면 확대합니다");
      const v = (svg.getAttribute("viewBox") || "0 0 800 759").split(/\s+/).map(Number);
      full = vb = { x: v[0], y: v[1], w: v[2], h: v[3] };
      for (const path of svg.querySelectorAll("path[id]")) {
        const name = geo.canonical(path.id) || geo.canonical(path.id.replace("강원도", "강원특별자치도").replace("전라북도", "전북특별자치도"));
        if (!name) continue;
        path.dataset.region = name;
        path.setAttribute("tabindex", "0");
        path.setAttribute("role", "button");
        path.prepend(document.createElementNS("http://www.w3.org/2000/svg", "title"));
        anchors[name] = anchorOf(path);
        const pick = () => select(state.selected === name ? "" : name);
        path.addEventListener("click", pick);
        path.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      }
      const paths = {};
      for (const path of svg.querySelectorAll("path[data-region]")) paths[path.dataset.region] = path;
      if (gj) project = makeProjection(gj, paths);
      canvas = document.createElement("canvas");
      canvas.className = "wf-canvas";
      canvas.setAttribute("aria-hidden", "true");
      holder.append(canvas);
      ctx = canvas.getContext("2d");
      recolor(); resize(); paint();
      new ResizeObserver(resize).observe(holder);
      matchMedia("(prefers-color-scheme: dark)").addEventListener("change", recolor);
      new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      reduce.addEventListener("change", () => { dots = []; flowList(); kick(); });
      document.addEventListener("visibilitychange", kick);
    } catch (e) {
      $("map").textContent = "지도를 불러오지 못했습니다. 아래 표에서 시·도별 증감을 볼 수 있습니다.";
    }
  }

  // 기간 조작부를 지금 대상에 맞춘다 (대상을 바꿀 때마다 다시 부른다)
  function setupControls() {
    $("player").hidden = state.mode === "long" || periods.length < 2;
    $("slider").max = String(Math.max(0, periods.length - 1));
    $("slider").value = String(Math.max(0, periods.length - 1));
    state.step = periods[periods.length - 1];
    $("tick").textContent = state.step.tick;
    for (const b of document.querySelectorAll("[data-wf-mode]")) {
      if (b.dataset.wfMode !== "long") continue;
      b.hidden = !LONG;
      if (LONG) b.textContent = "최근 " + LONG.n + "년 누적";
    }
    if (state.mode === "long" && !LONG) state.mode = "1y";
    for (const b of document.querySelectorAll("[data-wf-mode]")) b.setAttribute("aria-pressed", String(b.dataset.wfMode === state.mode));
    $("title-span").textContent = state.mode === "long" && LONG ? "최근 " + LONG.n + "년 누적" : "1년 증감";
    for (const b of document.querySelectorAll("[data-wf-pop]")) b.setAttribute("aria-pressed", String(b.dataset.wfPop === pop.key));
    trend();
  }
  function setPopulation(key) {
    togglePlay(false);
    loadPopulation(key);
    try { const u = new URL(location.href); u.searchParams.set("pop", pop.key); history.replaceState(null, "", u); } catch (e) { /* 주소 갱신 실패는 무시 */ }
    setupControls();
    compute();
    $("status").textContent = state.list.length ? "" : "이 대상의 임직원 수 자료가 아직 없습니다.";
    render();
  }
  function build() {
    if (built) return;
    built = true;
    const host = $("pops");
    if (host) {
      host.hidden = POPS.length < 2;
      const lab = document.createElement("span");
      lab.className = "wf-grp-l";
      lab.textContent = "대상";
      host.replaceChildren(lab, ...POPS.map((p) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.wfPop = p.key;
        const n = p.codes ? allRows.filter((r) => p.codes.has(r.c)).length : allRows.length;
        b.textContent = p.label + " " + fmt(n) + "곳";
        b.addEventListener("click", () => setPopulation(p.key));
        return b;
      }));
    }
    for (const b of document.querySelectorAll("[data-wf-mode]")) b.addEventListener("click", () => setMode(b.dataset.wfMode));
    $("slider").addEventListener("input", (e) => { togglePlay(false); setPeriod(Number(e.target.value)); });
    $("play").addEventListener("click", () => togglePlay());
    $("reset").addEventListener("click", () => select(""));
    $("sort").addEventListener("change", tables);
    setupControls();
    compute();
    if (!state.list.length) {
      $("status").textContent = "임직원 수 자료가 아직 없습니다. 자료는 배포 때 DART 사업보고서·반기보고서에서 받아 옵니다.";
      return;
    }
    $("status").textContent = "";
    render();
    mountMap();
  }
  function sync(event) {
    const standalone = !document.getElementById("atlas-country");  // 인력 이동 흐름 전용 화면
    const kr = standalone || (event && event.target ? event.target.value === "KR" : new URLSearchParams(location.search).get("country") === "KR");
    card.hidden = !kr;
    if (kr) { build(); resize(); jump(); } else togglePlay(false);
  }
  // 메뉴의 '인력 이동 흐름'(#wf)으로 들어오면 카드로 이동한다 (카드가 늦게 보이므로 브라우저 기본 이동을 다시 맞춘다)
  function jump() {
    if (location.hash !== "#wf" || card.hidden) return;
    requestAnimationFrame(() => card.scrollIntoView({ block: "start", behavior: reduce.matches ? "auto" : "smooth" }));
  }
  window.addEventListener("hashchange", jump);
  const country = document.getElementById("atlas-country");
  if (country) country.addEventListener("change", sync);
  sync();
})();
