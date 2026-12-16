// 성장 트렌드 분석: 기업 속성(상장·구분·지역 등)으로 거르고, 합산 추이·구분별·상장별·기업별 성장을 보여 준다.
(() => {
  const groups = window.COMPANY_GROUPS || [];
  const profiles = window.COMPANY_PROFILES || {};
  const segs = window.COMPANY_SEGMENTS || {};
  const attrs = window.COMPANY_ATTRS || {};
  const universe = window.COMPANY_UNIVERSE || [];
  const alias = window.COMPANY_UNIVERSE_ALIAS || {};
  const normName = (s) => String(s).replace(/주식회사|유한회사|\(주\)|㈜/g, "").replace(/[\s().,\-]/g, "");
  const uniByKey = new Map(universe.map((u) => [u[1], u]));
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const NA = "미입력";
  const num = (v) => Number(v).toLocaleString("ko-KR");
  const pct1 = (v) => (v == null ? "-" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`);
  const rate = (v) => (v == null ? "-" : `${v.toFixed(1)}%`);
  const big = (v) => (Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(1)}조` : num(Math.round(v)));
  const iga = (w) => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? "이" : "가");
  const growth = (a, b) => (a != null && b ? ((a - b) / Math.abs(b)) * 100 : null);

  const SIDO = { 서울특별시: "서울", 부산광역시: "부산", 대구광역시: "대구", 인천광역시: "인천", 광주광역시: "광주", 대전광역시: "대전", 울산광역시: "울산", 세종특별자치시: "세종", 경기도: "경기", 강원도: "강원", 강원특별자치도: "강원", 충청북도: "충북", 충청남도: "충남", 전라북도: "전북", 전북특별자치도: "전북", 전라남도: "전남", 경상북도: "경북", 경상남도: "경남", 제주특별자치도: "제주" };
  const AREA = { 서울: "서울", 경기: "경기", 인천: "경기", 충북: "충청", 충남: "충청", 대전: "충청", 세종: "충청", 경북: "경상", 경남: "경상", 부산: "경상", 울산: "경상", 대구: "경상", 전북: "전라", 전남: "전라", 광주: "전라" };
  const place = (adres) => {
    const [a, b] = String(adres || "").trim().split(/\s+/);
    const sido = SIDO[a] || (a ? a.slice(0, 2) : "");
    return { area: AREA[sido] || NA, city: (b || "").replace(/^\d+\.\s*/, "") };
  };
  // 명단에 있으면 명단의 사업장 지역을, 없으면 본사 주소로 권역을 정한다
  const sitesOf = (name, adres) => {
    const u = uniByKey.get(normName(alias[name] || name));
    if (u) return { sites: u[2], inList: true };
    const l = place(adres);
    return { sites: l.area === NA ? [] : [[l.area, l.city]], inList: false };
  };

  // ---------- 기업 목록 ----------
  const all = groups.flatMap((g) => g.companies.map(([name, code, stock]) => {
    const p = profiles[code] || {};
    const fin = p.financials;
    const row = (k) => (fin && fin.rows[k]) || [];
    const [kind, sub] = segs[code] || [NA, NA];
    const at = attrs[code] || {};
    const loc = sitesOf(name, (p.hq_doc && p.hq_doc.address) || p.adres);  // 원문 본사가 기업개황 주소와 다르면 원문 기준
    return {
      name, code, listed: !!stock, kind, sub,
      size: at.size || NA, trade: at.trade || NA, semi: at.semiShare ?? null,
      accMt: p.acc_mt ? `${Number(p.acc_mt)}월` : NA, areas: [...new Set(loc.sites.map((s) => s[0]))], cities: [...new Set(loc.sites.map((s) => s[1]).filter(Boolean))], inList: loc.inList,
      emp: p.employees && p.employees.count != null ? p.employees.count : null,
      std: p.standard || "별도",
      years: fin ? fin.years : [], sales: row("매출액"), op: row("영업이익"), net: row("당기순이익"),
    };
  }));
  const withData = all.filter((c) => c.years.length && c.sales.some((v) => v != null));

  // ---------- 필터 ----------
  const FILTERS = [
    { key: "listed", label: "상장 여부", get: (c) => [c.listed ? "상장" : "비상장"] },
    { key: "kind", label: "소재·부품·장비", get: (c) => [c.kind] },
    { key: "sub", label: "세부업종", get: (c) => [c.sub] },
    { key: "size", label: "기업규모", get: (c) => [c.size] },
    { key: "trade", label: "거래 관계", get: (c) => [c.trade] },
    { key: "area", label: "지역(권역)", get: (c) => (c.areas.length ? c.areas : [NA]) },
    { key: "city", label: "도시", get: (c) => (c.cities.length ? c.cities : [NA]) },
    { key: "accMt", label: "결산월", get: (c) => [c.accMt] },
  ];
  const state = { demand: false };
  const inScope = (c) => state.demand || c.kind !== "수요";
  FILTERS.forEach((f) => (state[f.key] = "all"));
  const ORDER = { 상장: 0, 비상장: 1, 소재: 0, 부품: 1, 장비: 2, 수요: 3, 대기업: 0, 중견: 1, 중소: 2, 서울: 0, 경기: 1, 충청: 2, 경상: 3, 전라: 4 };
  const sortOpt = (a, b) => (a === NA) - (b === NA) || (ORDER[a] ?? 9) - (ORDER[b] ?? 9) || a.localeCompare(b, "ko");

  function drawFilters() {
    $("filters").innerHTML = FILTERS.map((f) => {
      const pool = all.filter((c) => inScope(c) && FILTERS.every((g) => g.key === f.key || state[g.key] === "all" || g.get(c).includes(state[g.key])));
      const opts = [...new Set(pool.flatMap(f.get))].sort(sortOpt);
      const none = opts.length === 1 && opts[0] === NA;
      return `<div class="field"><label for="f-${f.key}">${f.label}</label>`
        + `<select class="krds-select" id="f-${f.key}" data-key="${f.key}"${none ? " disabled" : ""}><option value="all">전체</option>`
        + opts.map((o) => `<option value="${esc(o)}"${state[f.key] === o ? " selected" : ""}>${esc(o)}${o === NA && none ? " (입력 전)" : ""}</option>`).join("")
        + "</select></div>";
    }).join("") + `<label class="an-check"><input type="checkbox" id="f-demand"${state.demand ? " checked" : ""}> 수요기업(삼성전자·SK하이닉스·현대차) 포함</label>`;
  }
  $("filters").addEventListener("change", (e) => {
    if (e.target.id === "f-demand") { state.demand = e.target.checked; update(); return; }
    const k = e.target.dataset.key;
    if (!k) return;
    state[k] = e.target.value;
    update();
  });
  $("reset").addEventListener("click", () => { FILTERS.forEach((f) => (state[f.key] = "all")); state.demand = false; update(); });

  // ---------- 집계 ----------
  const sum = (arr) => arr.reduce((s, v) => s + (v ?? 0), 0);
  function panel(list) {
    // 가장 많은 기업이 가진 최신 연도를 끝으로 최대 3개 연도를 잡고, 그 연도 매출이 모두 있는 기업만 쓴다.
    const lastCount = {};
    list.forEach((c) => { const y = c.years[c.years.length - 1]; lastCount[y] = (lastCount[y] || 0) + 1; });
    const end = Number(Object.keys(lastCount).sort((a, b) => lastCount[b] - lastCount[a] || b - a)[0]);
    if (!end) return { years: [], rows: [] };
    const years = [end - 2, end - 1, end];
    const rows = list.filter((c) => years.every((y) => c.sales[c.years.indexOf(y)] != null)).map((c) => {
      const at = (arr, y) => { const i = c.years.indexOf(y); return i < 0 ? null : arr[i]; };
      return { ...c, s: years.map((y) => at(c.sales, y)), o: years.map((y) => at(c.op, y)) };
    });
    return { years, rows };
  }
  function agg(rows) {
    const s = [0, 1, 2].map((i) => sum(rows.map((r) => r.s[i])));
    const o = [0, 1, 2].map((i) => sum(rows.map((r) => r.o[i])));
    return { n: rows.length, s, o, m: s.map((v, i) => (v ? (o[i] / v) * 100 : null)), g: growth(s[2], s[1]), g2: growth(s[1], s[0]), og: growth(o[2], o[1]) };
  }
  const by = (rows, fn) => rows.reduce((m, r) => { (m[fn(r)] ||= []).push(r); return m; }, {});

  // ---------- 그래프 ----------
  const W = 480;
  const svg = (h, inner, label) => `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;

  function trendChart(a, years) {
    const H = 250, L = 56, R = 44, T = 22, B = 34, pw = W - L - R, ph = H - T - B;
    const max = Math.max(...a.s, 1);
    const mv = a.m.filter((v) => v != null), mmax = Math.max(...mv, 1), mmin = Math.min(0, ...mv);
    const bw = pw / years.length;
    let g = "";
    for (let i = 0; i <= 3; i++) {
      const y = T + ph - (ph * i) / 3;
      g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 6}" y="${y + 4}" class="ax" text-anchor="end">${big((max * i) / 3)}</text>`;
    }
    const pts = [];
    years.forEach((yr, i) => {
      const x = L + bw * i + bw / 2, h = (a.s[i] / max) * ph, w = Math.min(54, bw * 0.5);
      g += `<rect x="${x - w / 2}" y="${T + ph - h}" width="${w}" height="${h}" rx="3" class="bar"><title>${yr}년 매출 ${num(Math.round(a.s[i]))}억원, 영업이익 ${num(Math.round(a.o[i]))}억원</title></rect>`;
      g += `<text x="${x}" y="${T + ph + 18}" class="ax" text-anchor="middle">'${String(yr).slice(2)}</text>`;
      g += `<text x="${x}" y="${T + ph - h + 16}" class="val in" text-anchor="middle">${big(a.s[i])}</text>`;
      if (a.m[i] != null) pts.push([x, T + ph - ((a.m[i] - mmin) / (mmax - mmin || 1)) * ph * 0.9, a.m[i]]);
    });
    g += `<polyline class="line" points="${pts.map((p) => p.slice(0, 2).join(",")).join(" ")}"/>`;
    pts.forEach((p) => { g += `<circle cx="${p[0]}" cy="${p[1]}" r="4" class="dot"/><text x="${p[0]}" y="${p[1] - 9}" class="val m" text-anchor="middle">${rate(p[2])}</text>`; });
    return svg(H, g, `연도별 합산 매출과 영업이익률: ${years.map((y, i) => `${y}년 ${num(Math.round(a.s[i]))}억원 ${rate(a.m[i])}`).join(", ")}`);
  }

  // 가로 막대: 0을 기준으로 양수는 오른쪽, 음수는 왼쪽
  function hbars(items, { unit = "%", label, fmt }) {
    if (!items.length) return '<p class="an-empty">비교할 자료가 없습니다.</p>';
    const rowH = 34, T = 8, L = 96, R = 70, H = T * 2 + rowH * items.length;
    const vals = items.map((i) => i.v ?? 0);
    const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), span = hi - lo || 1;
    const x0 = L + ((0 - lo) / span) * (W - L - R);
    let g = `<line x1="${x0}" x2="${x0}" y1="${T}" y2="${H - T}" class="zero"/>`;
    items.forEach((it, i) => {
      const y = T + i * rowH, w = (Math.abs(it.v ?? 0) / span) * (W - L - R), x = (it.v ?? 0) >= 0 ? x0 : x0 - w;
      g += `<text x="${L - 8}" y="${y + rowH / 2 + 4}" class="ax" text-anchor="end">${esc(it.label)}</text>`;
      g += `<rect x="${x}" y="${y + 6}" width="${Math.max(w, 1)}" height="${rowH - 12}" rx="3" class="bar c${it.c ?? 0}"><title>${esc(it.label)} ${it.v == null ? "-" : fmt ? fmt(it.v) : it.v.toFixed(1) + unit}${it.note ? " · " + esc(it.note) : ""}</title></rect>`;
      const right = (it.v ?? 0) >= 0;
      g += `<text x="${right ? x + w + 6 : x0 + 6}" y="${y + rowH / 2 + 4}" class="val" text-anchor="start">${it.v == null ? "-" : fmt ? fmt(it.v) : unit === "%" && it.signed ? pct1(it.v) : rate(it.v)}</text>`;
    });
    return svg(H, g, label);
  }

  function scatter(rows) {
    const H = 280, L = 44, R = 14, T = 14, B = 36, pw = W - L - R, ph = H - T - B;
    const clampX = (v) => Math.max(-40, Math.min(80, v)), clampY = (v) => Math.max(-20, Math.min(40, v));
    const sx = (v) => L + ((clampX(v) + 40) / 120) * pw, sy = (v) => T + ph - ((clampY(v) + 20) / 60) * ph;
    let g = "";
    [-20, 0, 20, 40].forEach((v) => { g += `<line x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}" class="${v === 0 ? "zero" : "grid"}"/><text x="${L - 6}" y="${sy(v) + 4}" class="ax" text-anchor="end">${v}%</text>`; });
    [-40, 0, 40, 80].forEach((v) => { g += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${T}" y2="${T + ph}" class="${v === 0 ? "zero" : "grid"}"/><text x="${sx(v)}" y="${T + ph + 18}" class="ax" text-anchor="middle">${v}%</text>`; });
    rows.forEach((r) => {
      const gr = growth(r.s[2], r.s[1]), mg = r.s[2] ? (r.o[2] / r.s[2]) * 100 : null;
      if (gr == null || mg == null) return;
      g += `<circle cx="${sx(gr)}" cy="${sy(mg)}" r="5.5" class="pt c${KIND_C[r.kind] ?? 4}${r.listed ? "" : " open"}"><title>${esc(r.name)} · 성장률 ${pct1(gr)}, 영업이익률 ${rate(mg)}</title></circle>`;
    });
    return svg(H, g, "기업별 매출 성장률과 영업이익률 분포");
  }
  const KIND_C = { 소재: 0, 부품: 1, 장비: 2, 수요: 3 };

  // ---------- 지역 ----------
  const AREAS = ["서울", "경기", "충청", "경상", "전라"];
  const haveFin = new Set(withData.map((c) => normName(alias[c.name] || c.name)));
  function regionHtml(p) {
    const cnt = (n) => `${n}곳`;
    const byArea = AREAS.map((r, i) => {
      const us = universe.filter((u) => u[2].some((s) => s[0] === r));
      return { label: r, v: us.length, c: i % 5, note: `재무 수집 ${us.filter((u) => haveFin.has(u[1])).length}곳` };
    });
    const cityN = {};
    universe.forEach((u) => new Set(u[2].map((s) => s[1])).forEach((c) => (cityN[c] = (cityN[c] || 0) + 1)));
    const top = Object.entries(cityN).sort((x, z) => z[1] - x[1]).slice(0, 10).map(([c, v]) => ({ label: c, v, c: 0 }));
    const ga = AREAS.map((r, i) => { const rs = p.rows.filter((x) => x.areas[0] === r); return rs.length ? { label: `${r} ${rs.length}곳`, v: agg(rs).g, c: i % 5, signed: 1, note: `영업이익률 ${rate(agg(rs).m[2])}` } : null; }).filter(Boolean);
    return `<p class="an-mini">권역별 기업 수 (명단 ${universe.length}곳 기준, 사업장이 여러 권역이면 각각 셉니다)</p>` + hbars(byArea, { fmt: cnt, label: "권역별 기업 수" })
      + `<p class="an-mini">도시별 기업 수 상위 10</p>` + hbars(top, { fmt: cnt, label: "도시별 기업 수" })
      + `<p class="an-mini">권역별 매출 성장률 (본사 권역 기준, 선택한 기업)</p>` + hbars(ga, { label: "권역별 매출 성장률" });
  }

  // ---------- 분석 문장 ----------
  function insights(list, p, a) {
    const out = [];
    const y = p.years[2], yp = p.years[1];
    out.push(`분석 대상 ${p.rows.length}곳(재무가 ${p.years.join("·")}년 모두 있는 기업)의 '${String(y).slice(2)}년 합산 매출은 <strong>${num(Math.round(a.s[2]))}억원</strong>으로 전년 대비 <strong>${pct1(a.g)}</strong>, 영업이익은 ${num(Math.round(a.o[2]))}억원(${pct1(a.og)})입니다.`);
    const dm = a.m[2] != null && a.m[1] != null ? a.m[2] - a.m[1] : null;
    if (dm != null) out.push(`영업이익률은 ${rate(a.m[1])}에서 ${rate(a.m[2])}로 <strong>${Math.abs(dm).toFixed(1)}%p ${dm >= 0 ? "개선" : "하락"}</strong>했습니다. ${a.g > 0 && dm < 0 ? "매출은 늘었지만 이익률은 낮아져 외형 성장이 수익성으로 이어지지 못했습니다." : a.g > 0 && dm >= 0 ? "매출 증가와 수익성 개선이 함께 나타났습니다." : a.g <= 0 && dm >= 0 ? "매출은 줄었지만 수익성은 방어했습니다." : "매출과 수익성이 함께 약해졌습니다."}`);
    const sg = Object.entries(by(p.rows, (r) => r.kind)).filter(([k]) => k !== NA && k !== "수요").map(([k, rs]) => ({ k, ...agg(rs) })).filter((x) => x.g != null).sort((x, z) => z.g - x.g);
    if (sg.length >= 2) out.push(`구분별로는 <strong>${sg[0].k}</strong>(${pct1(sg[0].g)}, ${sg[0].n}곳)${iga(sg[0].k)} 가장 빠르게 늘었고 <strong>${sg[sg.length - 1].k}</strong>(${pct1(sg[sg.length - 1].g)}, ${sg[sg.length - 1].n}곳)${iga(sg[sg.length - 1].k)} 가장 더뎠습니다.`);
    const L = agg(p.rows.filter((r) => r.listed)), U = agg(p.rows.filter((r) => !r.listed));
    if (L.n && U.n) out.push(`상장사(${L.n}곳)는 매출 ${pct1(L.g)}·영업이익률 ${rate(L.m[2])}, 비상장사(${U.n}곳)는 ${pct1(U.g)}·${rate(U.m[2])}입니다. ${Math.abs(L.g - U.g) < 3 ? "성장 속도 차이는 크지 않습니다." : `성장은 ${L.g > U.g ? "상장" : "비상장"}사가 ${Math.abs(L.g - U.g).toFixed(1)}%p 앞섭니다.`}`);
    const gs = p.rows.map((r) => ({ r, g: growth(r.s[2], r.s[1]) })).filter((x) => x.g != null).sort((x, z) => z.g - x.g);
    if (gs.length >= 3) {
      const grew = gs.filter((x) => x.g > 0).length, loss = p.rows.filter((r) => r.o[2] < 0).length;
      out.push(`매출이 늘어난 기업은 ${gs.length}곳 중 <strong>${grew}곳</strong>이며 성장률 상위는 ${gs.slice(0, 3).map((x) => `${esc(x.r.name)}(${pct1(x.g)})`).join(", ")}입니다.${loss ? ` 영업적자 기업은 ${loss}곳입니다.` : ""}`);
    }
    const g2 = a.g2;
    if (g2 != null && a.g != null) out.push(`'${String(yp).slice(2)}년 ${pct1(g2)} → '${String(y).slice(2)}년 ${pct1(a.g)}로 성장세가 ${a.g > g2 ? "가속" : "둔화"}됐습니다.`);
    return out;
  }

  // ---------- 표 ----------
  const COLS = [
    { k: "name", t: "기업", text: 1 }, { k: "kind", t: "구분", text: 1 }, { k: "sub", t: "세부업종", text: 1 }, { k: "listed", t: "상장", text: 1 },
    { k: "sales", t: "매출액" }, { k: "g", t: "매출 성장률" }, { k: "m", t: "영업이익률" }, { k: "og", t: "영업이익 증감" }, { k: "emp", t: "종업원" }, { k: "area", t: "지역", text: 1 },
  ];
  let sortKey = "g", sortDir = -1, showAll = false;
  $("rank-head").innerHTML = COLS.map((c) => `<th scope="col"${c.text ? ' class="text"' : ""} aria-sort="none"><button type="button" class="sort" data-sort="${c.k}">${c.t}<span class="arrow" aria-hidden="true"></span></button></th>`).join("");
  $("rank-head").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sort]");
    if (!b) return;
    sortDir = sortKey === b.dataset.sort ? -sortDir : -1;
    sortKey = b.dataset.sort;
    drawRank();
  });
  let rankRows = [];
  $("more").addEventListener("click", () => { showAll = !showAll; drawRank(); });
  function drawRank() {
    const rows = rankRows.map((r) => ({ ...r, area: r.areas.join("·") || NA, sales: r.s[2], g: growth(r.s[2], r.s[1]), m: r.s[2] ? (r.o[2] / r.s[2]) * 100 : null, og: r.o[1] > 0 ? growth(r.o[2], r.o[1]) : null }));
    rows.sort((a, b) => {
      const x = a[sortKey], y = b[sortKey];
      if (x == null || x === NA) return 1;
      if (y == null || y === NA) return -1;
      return (typeof x === "string" ? x.localeCompare(y, "ko") : x - y) * sortDir;
    });
    document.querySelectorAll("#rank-head th").forEach((th) => th.setAttribute("aria-sort", th.querySelector("[data-sort]").dataset.sort === sortKey ? (sortDir > 0 ? "ascending" : "descending") : "none"));
    const total = rows.length;
    if (!showAll) rows.length = Math.min(rows.length, 20);
    const cls = (v) => (v == null ? "" : v > 0 ? ' class="up"' : v < 0 ? ' class="down"' : "");
    $("rank").querySelector("tbody")?.remove();
    $("rank").insertAdjacentHTML("beforeend", "<tbody>" + rows.map((r) => `<tr><th scope="row" class="text"><a href="profile.html#${r.code}">${esc(r.name)}</a></th>`
      + `<td class="text">${esc(r.kind)}</td><td class="text">${esc(r.sub)}</td><td class="text">${r.listed ? "상장" : "비상장"}</td>`
      + `<td>${num(r.sales)}</td><td${cls(r.g)}>${pct1(r.g)}</td><td>${rate(r.m)}</td><td${cls(r.og)}>${pct1(r.og)}</td>`
      + `<td>${r.emp == null ? "-" : num(r.emp)}</td><td class="text">${esc(r.areas.join("·") || NA)}${r.cities.length ? " " + esc(r.cities.join("·")) : ""}</td></tr>`).join("") + "</tbody>");
    const more = $("more");
    more.hidden = total <= 20;
    more.textContent = showAll ? "상위 20곳만 보기" : `전체 ${total}곳 보기`;
  }

  // ---------- 그리기 ----------
  function kpi(label, value, sub, tone) {
    return `<div class="an-kpi"><p class="an-kpi-label">${label}</p><p class="an-kpi-val">${value}</p><p class="an-kpi-sub${tone ? " " + tone : ""}">${sub}</p></div>`;
  }
  function update() {
    drawFilters();
    const list = withData.filter((c) => inScope(c) && FILTERS.every((f) => state[f.key] === "all" || f.get(c).includes(state[f.key])));
    const p = panel(list), a = agg(p.rows);
    $("count").innerHTML = `선택 <strong>${list.length}</strong>곳 중 분석 포함 <strong>${p.rows.length}</strong>곳${list.length - p.rows.length ? ` (재무 3개년 미비 ${list.length - p.rows.length}곳 제외)` : ""}`;
    rankRows = p.rows;
    if (!p.rows.length) {
      ["kpis", "insights", "c-trend", "c-seg", "c-list", "c-sc", "c-region"].forEach((id) => { if ($(id)) $(id).innerHTML = ""; });
      $("insights").innerHTML = "<li>조건에 맞는 기업이 없습니다. 필터를 줄여 보세요.</li>";
      $("rank").querySelector("tbody")?.remove();
      return;
    }
    const y = p.years[2];
    const tone = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
    $("kpis").innerHTML = kpi(`'${String(y).slice(2)}년 합산 매출`, `${num(Math.round(a.s[2]))}<small>억원</small>`, `전년 대비 ${pct1(a.g)}`, tone(a.g))
      + kpi("합산 영업이익", `${num(Math.round(a.o[2]))}<small>억원</small>`, `전년 대비 ${pct1(a.og)}`, tone(a.og))
      + kpi("영업이익률", rate(a.m[2]), `전년 ${rate(a.m[1])} · ${a.m[2] - a.m[1] >= 0 ? "+" : ""}${(a.m[2] - a.m[1]).toFixed(1)}%p`, tone(a.m[2] - a.m[1]))
      + kpi("매출 증가 기업", `${p.rows.filter((r) => r.s[2] > r.s[1]).length}<small>/ ${p.rows.length}곳</small>`, `${p.years[0]}→${y}년 연평균 ${pct1((Math.pow(a.s[2] / a.s[0], 1 / 2) - 1) * 100)}`, "");
    $("insights").innerHTML = insights(list, p, a).map((t) => `<li>${t}</li>`).join("");
    $("c-trend").innerHTML = trendChart(a, p.years);

    const kinds = Object.entries(by(p.rows, (r) => r.kind)).sort(([x], [z]) => sortOpt(x, z));
    $("s-seg").textContent = `'${String(y).slice(2)}년 매출 전년 대비 증감률. 괄호는 기업 수와 영업이익률.`;
    $("c-seg").innerHTML = hbars(kinds.map(([k, rs]) => { const g = agg(rs); return { label: k, v: g.g, c: KIND_C[k] ?? 4, signed: 1, note: `${g.n}곳 · 영업이익률 ${rate(g.m[2])}` }; }), { label: "소재·부품·장비 구분별 매출 성장률" });
    const lg = [["상장", (r) => r.listed], ["비상장", (r) => !r.listed]].map(([k, f]) => ({ k, a: agg(p.rows.filter(f)) })).filter((x) => x.a.n);
    $("c-list").innerHTML = `<p class="an-mini">매출 성장률</p>` + hbars(lg.map((x) => ({ label: `${x.k} ${x.a.n}곳`, v: x.a.g, c: 5, signed: 1 })), { label: "상장·비상장 매출 성장률" })
      + `<p class="an-mini">영업이익률</p>` + hbars(lg.map((x) => ({ label: `${x.k} ${x.a.n}곳`, v: x.a.m[2], c: 6 })), { label: "상장·비상장 영업이익률" });
    if ($("c-region")) $("c-region").innerHTML = regionHtml(p);
    $("c-sc").innerHTML = scatter(p.rows) + `<ul class="an-legend">${["소재", "부품", "장비", "수요"].filter((k) => p.rows.some((r) => r.kind === k)).map((k) => `<li><i class="sw c${KIND_C[k]}"></i>${k}</li>`).join("")}<li><i class="sw ring"></i>속이 빈 점은 비상장</li></ul>`;
    $("s-rank").textContent = `'${String(y).slice(2)}년 기준. 열 머리글을 누르면 정렬됩니다. 영업이익 증감은 전년 영업이익이 흑자인 경우만 계산합니다.`;
    drawRank();
  }

  const upd = window.COMPANY_PROFILES_UPDATED || "";
  const filled = (k) => all.filter((c) => c[k] !== NA && c[k] != null).length;
  $("lead").innerHTML = `기업 <strong>${all.length}</strong>곳의 매출·영업이익 성장 추이를 상장 여부, 소재·부품·장비, 지역 등으로 나눠 비교합니다.`;
  $("meta").innerHTML = [`분석 가능 ${withData.length}곳`, `분류 ${filled("kind")}곳`, `기업규모 ${filled("size")}곳 입력`, upd ? `${esc(upd)} 갱신` : ""].filter(Boolean).map((t) => `<li>${t}</li>`).join("");

  // Growth-analysis tabs: keyboard navigation, deep links and accessible panel state.
  function initAnalysisTabs() {
    const nav = $("tabs");
    if (!nav) return;
    const buttons = [...nav.querySelectorAll("[data-tab]")];
    const panels = buttons.map((button) => $(button.dataset.tab));
    if (!buttons.length || panels.some((panel) => !panel)) return;
    const ids = buttons.map((button) => button.dataset.tab);
    buttons.forEach((button, index) => {
      button.id = button.id || `tab-${button.dataset.tab}`;
      button.setAttribute("aria-controls", panels[index].id);
      panels[index].setAttribute("aria-labelledby", button.id);
      panels[index].setAttribute("tabindex", "0");
    });
    const activate = (id, options = {}) => {
      if (!ids.includes(id)) id = ids[0];
      buttons.forEach((button, index) => {
        const active = button.dataset.tab === id;
        button.setAttribute("aria-selected", String(active));
        button.tabIndex = active ? 0 : -1;
        panels[index].hidden = !active;
      });
      if (options.focus) buttons[ids.indexOf(id)].focus();
      if (options.updateHash && location.hash !== `#${id}`) {
        history.replaceState(null, "", `${location.pathname}${location.search}#${id}`);
      }
      const active = buttons[ids.indexOf(id)];
      if (active && matchMedia("(max-width: 860px)").matches) {
        active.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    };
    nav.addEventListener("click", (event) => {
      const button = event.target.closest("[data-tab]");
      if (button && nav.contains(button)) activate(button.dataset.tab, { updateHash: true });
    });
    nav.addEventListener("keydown", (event) => {
      const button = event.target.closest("[data-tab]");
      if (!button) return;
      const index = ids.indexOf(button.dataset.tab);
      let next = null;
      if (event.key === "ArrowRight") next = (index + 1) % ids.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + ids.length) % ids.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = ids.length - 1;
      if (next == null) return;
      event.preventDefault();
      activate(ids[next], { focus: true, updateHash: true });
    });
    window.addEventListener("hashchange", () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (ids.includes(id)) activate(id, { updateHash: false });
    });
    const initial = decodeURIComponent(location.hash.slice(1));
    const selected = buttons.find((button) => button.getAttribute("aria-selected") === "true");
    activate(ids.includes(initial) ? initial : selected ? selected.dataset.tab : ids[0], { updateHash: false });
  }

  initAnalysisTabs();
  update();
})();
