/* 종목 리포트: 종목 선택 → Claude Code 지시문 생성 → 결과 기록(JSON)을 9:16 작업실로 재생 */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v, d = 0) => (v == null || v === "" || Number.isNaN(Number(v)) ? "-" : Number(v).toLocaleString("ko-KR", { maximumFractionDigits: d }));
  const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "")) ? String(u) : "");

  // ── 종목 목록: 협력사 그룹(종목코드 있는 곳) + 소부장 시가총액 명단 + 대표 종목 ──
  const map = new Map();
  const add = (code, name, corp, extra) => {
    if (!/^[0-9A-Z]{6}$/.test(code || "")) return;
    const cur = map.get(code) || { code, name, corp: "", group: "", cap: null, price: null, market: "" };
    map.set(code, Object.assign(cur, { name: cur.name || name }, corp ? { corp } : {}, extra || {}));
  };
  add("005930", "삼성전자", "00126380", { group: "반도체 제조" });
  add("000660", "SK하이닉스", "00164779", { group: "반도체 제조" });
  for (const g of window.COMPANY_GROUPS || []) for (const [n, corp, code] of g.companies || []) add(code, n, corp, { group: g.label });
  for (const r of (window.SEMI_CAPS || {}).rows || []) add(r.c, r.n, "", { cap: r.cap, price: r.p, market: r.m, kind: r.k });
  for (const r of ((window.SEMI_MASTER || {}).rows) || []) if (map.has(r.c) && r.corp && !map.get(r.c).corp) map.get(r.c).corp = r.corp;
  const all = [...map.values()].sort((a, b) => (b.cap || 0) - (a.cap || 0) || a.name.localeCompare(b.name, "ko"));
  const fin = new Map((window.COMPANY_FINANCIALS || []).map((r) => [r.c, r]));
  const capAsOf = (window.SEMI_CAPS || {}).asOf || "";

  let cur = null, market, roomMode = "market";
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  $("sr-asof").value = today;

  function renderList() {
    const q = $("sr-q").value.trim().toLowerCase();
    const hits = all.filter((c) => !q || c.name.toLowerCase().includes(q) || c.code.includes(q)).slice(0, 60);
    $("sr-list").innerHTML = hits.map((c) => `<li><a href="?code=${c.code}" data-code="${c.code}"${cur && cur.code === c.code ? ' aria-current="true"' : ""}><span>${esc(c.name)}</span><small>${c.code}</small></a></li>`).join("")
      || '<li class="sr-empty">맞는 종목이 없습니다.</li>';
  }
  $("sr-q").addEventListener("input", renderList);
  $("sr-q").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const first = $("sr-list").querySelector("a[data-code]");
    if (first) { e.preventDefault(); select(first.dataset.code); }
  });
  $("sr-list").addEventListener("click", (e) => {
    const a = e.target.closest("a[data-code]");
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    select(a.dataset.code);
  });

  function jobId(c, asof) { return `SR-${c.code}-${asof.replace(/-/g, "")}-${String(Math.floor(Date.now() / 1000) % 10000).padStart(4, "0")}`; }

  function select(code, push = true) {
    cur = map.get(code) || all[0];
    if (!cur) return;
    if (push) history.replaceState(null, "", `?code=${cur.code}${location.hash}`);
    $("sr-job").value = jobId(cur, $("sr-asof").value || today);
    renderHead(); renderPrompt(); renderList(); showMarket();
    document.title = `${cur.name} 종목 리포트 | 소부장 분석`;
  }

  function renderHead() {
    const f = fin.get(cur.corp);
    const y = f && f.y && f.y.length ? f.y.length - 1 : -1;
    const kpi = (label, val, unit, note) => `<div class="sr-kpi"><span>${label}</span><b>${val}<small>${unit}</small></b>${note ? `<em>${note}</em>` : ""}</div>`;
    const q = f && f.q && f.q.labels && f.q.labels.length ? f.q : null;
    $("sr-head").innerHTML = `
      <div class="sr-title"><h1>${esc(cur.name)} <span>${cur.code}</span></h1>
        <p>${esc([cur.market, cur.group, cur.kind].filter(Boolean).join(" · ") || "상장 종목")}</p>
        <div class="sr-links">
          ${cur.corp ? `<a href="profile.html#${cur.corp}"><i class="ph ph-identification-card" aria-hidden="true"></i>기업 프로필</a>` : ""}
          <a href="https://finance.naver.com/item/main.naver?code=${cur.code}" rel="noopener" target="_blank"><i class="ph ph-chart-line" aria-hidden="true"></i>네이버 증권</a>
          <a href="https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(cur.name)}" rel="noopener" target="_blank"><i class="ph ph-files" aria-hidden="true"></i>DART 공시</a>
          <a href="https://kind.krx.co.kr/disclosure/searchdisclosure.do?method=searchDisclosureMain&searchCodeType=char&searchCorpName=${cur.code}" rel="noopener" target="_blank"><i class="ph ph-megaphone" aria-hidden="true"></i>KIND 공시</a>
        </div></div>
      <div class="sr-kpis">
        ${kpi("종가", num(cur.price), "원", capAsOf && cur.price ? `${capAsOf} 기준` : "사이트 수집 명단 밖")}
        ${kpi("시가총액", cur.cap ? num(cur.cap / 1e4, 1) : "-", "조 원", cur.cap ? "보통주 기준" : "")}
        ${kpi(y >= 0 ? `${f.y[y]}년 매출` : "연간 매출", y >= 0 ? num(f.s[y]) : "-", "억 원", y >= 0 ? "DART 개별" : "재무 분석 대상 밖")}
        ${kpi(q ? `${q.labels[q.labels.length - 1]} 영업이익` : "최근 분기 영업이익", q ? num(q.op[q.op.length - 1]) : "-", "억 원", q ? "DART 개별" : "")}
      </div>`;
  }

  // ── Claude Code 지시문 ──
  const ROLES = [
    ["chart-daily", "차트", "일봉·거래량"], ["chart-support", "차트", "지지선"], ["chart-resist", "차트", "저항선"], ["chart-trend", "차트", "빗각"],
    ["news-dart", "뉴스", "공시"], ["news-ir", "뉴스", "기업 발표"],
    ["flow-table", "수급", "5거래일 순매수 표"], ["flow-check", "수급", "수량 검산"],
    ["ana-rsi", "분석", "14일 RSI"], ["ana-ma20", "분석", "종가의 20일선 대비 위치"],
  ];
  function renderPrompt() {
    const job = $("sr-job").value.trim(), asof = $("sr-asof").value || today, s = `${cur.name} · ${cur.code}`;
    $("sr-prompt").textContent = `Claude Code에서 [${s}]의 종목 리포트를 만들어 줘. 공통 작업 번호는 ${job}, 기준일은 ${asof}야.
에이전트가 자료를 확인하고 쓰는 곳은 PMX Canvas 공유 보드야. PMX 공식 GitHub(https://github.com/pskoett/pmx-canvas)와 설치 안내를 먼저 확인해 줘.

1) 연결 확인
- 기존 연결이 있으면 그 보드에서 카드 한 장의 이름과 ID를 읽어 연결을 확인해 줘.
- 처음 쓰는 컴퓨터면 공식 안내대로 PMX를 시작하고, \`claude mcp add\`로 Claude Code에 MCP 서버로 연결한 뒤 \`claude mcp list\`로 연결 상태를 보여 줘.
- 이번 리포트에 쓸 보드 주소를 열고, 새 작업 영역에 빈 카드 네 장(차트·뉴스·수급·분석)을 배치해 줘.

2) 담당자 10명 (Agent 도구로 실제 하위 에이전트를 각각 실행)
${ROLES.map(([id, g, r], i) => `- ${String(i + 1).padStart(2, " ")}. ${g} · ${r} (역할 키 ${id})`).join("\n")}
- 각 담당자의 실제 실행 ID를 역할과 연결해 기록해 줘. 담당자마다 자기 ID로 작업 시작, 지금 보는 자료, 결과 카드, 작업 종료를 같은 보드에 직접 기록하고, 실제 시작한 담당자만 작업 중으로 표시해 줘.

3) 결과 카드 규칙
- 모든 카드: 종목, 역할, 기준일, 확인한 값과 단위, 원문 링크.
- 계산 값: 산식과 사용한 기간(예: RSI = 14일 평균 상승폭 ÷ (평균 상승폭 + 평균 하락폭) × 100).
- 지지선: 기준일 전 20거래일의 최저가와 그 날짜. 저항선: 같은 기간 최고가와 날짜. 빗각: 두 고점 또는 두 저점의 날짜·가격.
- 뉴스: 발표 날짜, 제목, 확인한 핵심 문장 한 줄.
- 수급: 최근 5거래일 개인·외국인·기관 순매수(주)와 원문 대조 결과. 기타 투자자 수급이 별도 집계될 수 있으므로 세 주체의 합계를 0으로 맞추지 말 것.
- 자료를 확보하지 못하면 그 칸에 미확인 사유를 적어 줘. 추정 값을 만들지 마.

4) 기록 파일
- 끝나면 PMX 기록을 아래 형식으로 모아 report-${job}.json으로 저장해 줘(소부장 분석 › 종목 리포트 › 9:16 작업실에서 재생).
  { job, stock{name,code}, asof, agents[{id,role,name}], events[{at(초),agent,type:start|view|card|end,target:chart|news|flow|analysis,note}], cards{실행ID:{role,values[{label,value,unit}],formula,period,links[],missing,candles[{d,o,h,l,c,v}],support{date,price},resistance{date,price},trend{p1{date,price},p2{date,price}},news{date,title,quote,url},flow[{date,indiv,foreign,inst}],rsi,ma20}}, conclusion[문장1,문장2] }

5) 마무리
- 확인된 카드만으로 결론을 두 문장으로 정리해 줘.
- 보드에서 결과 카드를 다시 열어 화면의 가격·문장·원문 링크와 대조하고, 다른 값이 있으면 목록으로 알려 줘.`;
  }
  ["sr-job", "sr-asof"].forEach((id) => $(id).addEventListener("input", () => {
    if (id === "sr-asof") {
      $("sr-job").value = jobId(cur, $("sr-asof").value || today);
      if (roomMode === "market") showMarket();
    }
    renderPrompt();
  }));
  $("sr-copy").addEventListener("click", async () => {
    const text = $("sr-prompt").textContent;
    try { await navigator.clipboard.writeText(text); $("sr-copied").textContent = "지시문을 복사했습니다. Claude Code에 붙여 넣으세요."; }
    catch (e) { const r = document.createRange(); r.selectNodeContents($("sr-prompt")); getSelection().removeAllRanges(); getSelection().addRange(r); $("sr-copied").textContent = "복사가 막혀 있어 지시문을 선택해 두었습니다. Ctrl+C로 복사하세요."; }
  });

  // ── 9:16 작업실 ──
  let rep = null, timers = [];
  const cellOf = { chart: "chart", news: "news", flow: "flow", analysis: "analysis" };
  function resetRoom() {
    timers.forEach(clearTimeout); timers = [];
    $("sr-room-name").textContent = cur ? `${cur.name} ${cur.code}` : "종목";
    $("sr-room-job").textContent = `작업 번호 ${(rep && rep.job) || $("sr-job").value || "-"}`;
    $("sr-chart").innerHTML = ""; $("sr-chart-note").textContent = "일봉·지지선·저항선·빗각 대기";
    $("sr-news").innerHTML = ""; $("sr-flow").tBodies[0].innerHTML = ""; $("sr-ana").innerHTML = "";
    $("sr-cursors").innerHTML = ""; $("sr-log").innerHTML = "";
    $("sr-roster").innerHTML = ((rep && rep.agents) || ROLES.map(([id, g, r]) => ({ id: "", role: id, name: `${g}·${r}` })))
      .map((a) => `<tr data-agent="${esc(a.id)}"><td>${esc(a.name)}</td><td><code>${esc(a.id || "-")}</code></td><td class="st">대기</td></tr>`).join("");
    $("sr-concl").innerHTML = "<p>기록을 재생하면 확인된 카드로 정리한 결론 두 문장이 여기에 나옵니다.</p>";
    $("sr-check").innerHTML = "";
  }

  function load(json, sample) {
    if (!json || !Array.isArray(json.agents) || !Array.isArray(json.events) || typeof json.cards !== "object") throw new Error("형식이 맞지 않습니다(agents·events·cards 필요).");
    rep = json;
    roomMode = "record";
    $("sr-market-meta").hidden = true;
    const code = json.stock && json.stock.code;
    if (code && map.has(code) && (!cur || cur.code !== code)) { cur = map.get(code); renderHead(); renderPrompt(); renderList(); }
    $("sr-banner").hidden = !sample;
    $("sr-banner").textContent = sample ? "예시 데이터입니다. 실제 시세·공시·수급이 아니며 작업실 동작을 보여 주기 위한 값입니다." : "";
    $("sr-play").disabled = false;
    resetRoom(); play();
  }

  function setStatus(agentId, text, cls) {
    const tr = $("sr-roster").querySelector(`tr[data-agent="${CSS.escape(agentId)}"]`);
    if (tr) { const td = tr.querySelector(".st"); td.textContent = text; td.className = "st " + (cls || ""); }
  }
  function cursor(agent, target) {
    const room = $("sr-room"), cell = room.querySelector(`[data-cell="${cellOf[target] || "chart"}"]`);
    if (!cell) return;
    let el = $("sr-cursors").querySelector(`[data-agent="${CSS.escape(agent.id)}"]`);
    if (!el) { el = document.createElement("div"); el.className = "sr-cursor"; el.dataset.agent = agent.id; el.innerHTML = `<i></i><span>${esc(agent.name)}</span>`; $("sr-cursors").append(el); }
    const r = room.getBoundingClientRect(), c = cell.getBoundingClientRect(), n = $("sr-cursors").children.length;
    el.style.transform = `translate(${c.left - r.left + 18 + (n % 3) * 26}px, ${c.top - r.top + 34 + (n % 4) * 18}px)`;
    return el;
  }
  function log(agent, ev) {
    const t = { start: "작업 시작", view: "자료 확인", card: "결과 카드", end: "작업 종료" }[ev.type] || ev.type;
    $("sr-log").insertAdjacentHTML("afterbegin", `<li><b>${esc(agent.name)}</b> ${t}${ev.note ? ` · ${esc(ev.note)}` : ""}</li>`);
  }

  // 차트 그리기: 일봉 카드의 캔들 + 지지·저항 가격선 + 빗각 두 점 연결
  let chart = { candles: [] };
  function drawCandles(cs) {
    chart = { candles: cs };
    const W = 300, H = 290, P = 14, svg = $("sr-chart");
    const lo = Math.min(...cs.map((c) => c.l)), hi = Math.max(...cs.map((c) => c.h)), span = hi - lo || 1;
    const x = (i) => P + (i + 0.5) * ((W - 2 * P) / cs.length), y = (v) => P + (hi - v) / span * (H - 2 * P);
    const bw = Math.max(2, (W - 2 * P) / cs.length * 0.6), vmax = Math.max(...cs.map((c) => c.v || 0)) || 1;
    chart.x = x; chart.y = y; chart.idx = (d) => cs.findIndex((c) => c.d === d);
    svg.innerHTML = cs.map((c, i) => {
      const up = c.c >= c.o, col = up ? "var(--sr-up)" : "var(--sr-down)";
      return `<rect x="${x(i) - bw / 2}" y="${328 - 32 * (c.v || 0) / vmax}" width="${bw}" height="${32 * (c.v || 0) / vmax}" fill="${col}" opacity=".35"/>`
        + `<line x1="${x(i)}" x2="${x(i)}" y1="${y(c.h)}" y2="${y(c.l)}" stroke="${col}"/><rect class="sr-grow" x="${x(i) - bw / 2}" y="${y(Math.max(c.o, c.c))}" width="${bw}" height="${Math.max(1, Math.abs(y(c.o) - y(c.c)))}" fill="${col}" style="animation-delay:${i * 18}ms"/>`;
    }).join("");
  }
  function hline(p, cls, label) {
    if (!chart.y || !p) return;
    const i = Math.max(0, chart.idx(p.date)), x0 = chart.x(i), y0 = chart.y(Number(p.price));
    $("sr-chart").insertAdjacentHTML("beforeend", `<circle cx="${x0}" cy="${y0}" r="3.5" class="${cls}"/><line class="sr-draw ${cls}" x1="${x0}" x2="292" y1="${y0}" y2="${y0}"/><text x="292" y="${Math.max(11, y0 - 4)}" text-anchor="end" class="${cls}-t">${label} ${num(p.price)}</text>`);
  }
  function tline(t) {
    if (!chart.y || !t || !t.p1 || !t.p2) return;
    const a = Math.max(0, chart.idx(t.p1.date)), b = Math.max(0, chart.idx(t.p2.date));
    $("sr-chart").insertAdjacentHTML("beforeend", `<line class="sr-draw sr-trend" x1="${chart.x(a)}" y1="${chart.y(+t.p1.price)}" x2="${chart.x(b)}" y2="${chart.y(+t.p2.price)}"/><circle cx="${chart.x(a)}" cy="${chart.y(+t.p1.price)}" r="3.5" class="sr-trend"/><circle cx="${chart.x(b)}" cy="${chart.y(+t.p2.price)}" r="3.5" class="sr-trend"/>`);
  }
  function typeInto(el, text, cursorEl) {
    let i = 0;
    const tick = () => { el.textContent = text.slice(0, ++i); if (cursorEl) { const r = $("sr-room").getBoundingClientRect(), e = el.getBoundingClientRect(); cursorEl.style.transform = `translate(${Math.min(e.right - r.left, r.width - 90)}px, ${e.top - r.top}px)`; } if (i < text.length) timers.push(setTimeout(tick, 22)); };
    tick();
  }

  function applyCard(agent, card, cEl) {
    const role = card.role || agent.role || "";
    if (card.missing) {
      const msg = `${agent.name}: 미확인 · ${card.missing}`;
      if (role.startsWith("news")) $("sr-news").insertAdjacentHTML("beforeend", `<li class="sr-miss">${esc(msg)}</li>`);
      else if (role.startsWith("ana")) $("sr-ana").insertAdjacentHTML("beforeend", `<p class="sr-miss">${esc(msg)}</p>`);
      else if (role.startsWith("flow")) $("sr-flow").tBodies[0].insertAdjacentHTML("beforeend", `<tr><td colspan="4" class="sr-miss">${esc(msg)}</td></tr>`);
      else $("sr-chart-note").textContent = msg;
      return;
    }
    if (role === "chart-daily" && Array.isArray(card.candles) && card.candles.length) { drawCandles(card.candles); $("sr-chart-note").textContent = `일봉 ${card.candles.length}개 · ${card.candles[0].d}~${card.candles[card.candles.length - 1].d}`; }
    if (role === "chart-support") hline(card.support, "sr-sup", "지지");
    if (role === "chart-resist") hline(card.resistance, "sr-res", "저항");
    if (role === "chart-trend") tline(card.trend);
    if (role.startsWith("news") && card.news) {
      const n = card.news, li = document.createElement("li");
      li.innerHTML = `<span class="sr-news-d">${esc(n.date)} · ${role === "news-dart" ? "공시" : "기업 발표"}</span><b>${esc(n.title)}</b><q></q>`;
      $("sr-news").append(li); typeInto(li.querySelector("q"), n.quote || "", cEl);
    }
    if (role === "flow-table" && Array.isArray(card.flow)) {
      flowRows(card.flow).forEach((row, i) => timers.push(setTimeout(() =>
        $("sr-flow").tBodies[0].insertAdjacentHTML("beforeend", row), i * 220)));
    }
    if (role === "flow-check" && card.values) $("sr-ana").insertAdjacentHTML("beforeend", `<p class="sr-ana-row"><span>수급 검산</span><b>${esc(card.values.map((v) => `${v.value}${v.unit || ""}`).join(" · "))}</b></p>`);
    if (role === "ana-rsi" && card.rsi != null) $("sr-ana").insertAdjacentHTML("beforeend", `<div class="sr-gauge"><span>RSI(14)</span><b>${num(card.rsi, 1)}</b><i style="--p:${Math.min(100, Math.max(0, +card.rsi))}%"></i><small>${+card.rsi >= 70 ? "과열 구간" : +card.rsi <= 30 ? "침체 구간" : "중립 구간"}</small></div>`);
    if (role === "ana-ma20" && card.ma20) { const m = card.ma20, d = (m.close / m.ma - 1) * 100; $("sr-ana").insertAdjacentHTML("beforeend", `<p class="sr-ana-row"><span>종가 / 20일선</span><b>${num(m.close)} / ${num(m.ma)}원</b><em class="${d >= 0 ? "up" : "down"}">${d >= 0 ? "+" : ""}${d.toFixed(1)}%</em></p>`); }
  }

  function flowRows(rows) {
    const max = Math.max(1, ...rows.flatMap(row => [row.indiv, row.foreign, row.inst].map(v => Math.abs(Number(v) || 0))));
    const cell = value => {
      if (value == null || value === "" || !Number.isFinite(Number(value))) return '<td aria-label="미확인">–</td>';
      const sign = Number(value) >= 0 ? "up" : "down";
      return `<td><span class="sr-bar ${sign}" style="--w:${Math.round(Math.abs(value) / max * 100)}%"></span>${num(value)}</td>`;
    };
    return rows.map(row => `<tr><td>${esc(String(row.date).slice(5))}</td>${cell(row.indiv)}${cell(row.foreign)}${cell(row.inst)}</tr>`);
  }

  function showMarket() {
    roomMode = "market";
    rep = null;
    $("sr-banner").hidden = true;
    $("sr-play").disabled = true;
    $("sr-market-meta").hidden = false;
    resetRoom();

    const note = $("sr-market-note");
    const stats = $("sr-market-ohlc");
    stats.hidden = true;
    const sources = $("sr-market-sources");
    sources.replaceChildren();
    const ticker = cur.code;
    const asof = $("sr-asof").value || today;
    const data = market?.stocks?.[ticker];
    const candles = (data?.candles || []).filter(row => row.d <= asof).slice(-30);
    if (!candles.length) {
      note.textContent = market === undefined ? "일별 시세와 수급을 불러오는 중입니다."
        : market === null ? "시세 파일을 불러오지 못했습니다. 원문에서 확인할 수 있습니다."
        : "선택한 종목·기준일에 수집된 일별 시세가 없습니다.";
      if (market === undefined) return;
    }
    const source = (label, href) => {
      const link = document.createElement("a");
      link.href = href;
      link.rel = "noopener";
      link.target = "_blank";
      link.textContent = label;
      return link;
    };
    const sourceBase = `https://stock.naver.com/domestic/stock/${ticker}`;
    sources.append(
      source("네이버 증권 차트·시세", sourceBase + "/price"),
      source("네이버 증권 투자자 동향", sourceBase + "/investmentinfo"),
    );
    if (!candles.length) return;

    const last = candles.at(-1);
    const end = last.d;
    const records = new Map((data.flow || []).map(row => [row.date, row]));
    const rows = candles.slice(-5).map(row => records.get(row.d) || { date: row.d });
    const verified = rows.filter(row => [row.indiv, row.foreign, row.inst].every(Number.isFinite)).length;
    note.textContent = `거래 기준일 ${end} · 수급 확인 ${verified}/${rows.length}거래일 · 단위 주`;
    stats.textContent = `시가 ${num(last.o)}원 · 고가 ${num(last.h)}원 · 저가 ${num(last.l)}원 · 종가 ${num(last.c)}원 · 거래량 ${num(last.v)}주`;
    stats.hidden = false;
    drawCandles(candles);
    $("sr-chart-note").textContent = `일봉 ${candles.length}개 · ${candles[0].d} ~ ${end}`;
    $("sr-flow").tBodies[0].innerHTML = flowRows(rows).join("");
    marketAnalysis(candles, rows);
  }

  // 수집한 일봉으로 계산하는 값(사이트 수집 데이터 기준). 산식과 기간을 함께 보여 준다.
  function marketAnalysis(candles, rows) {
    const win = candles.slice(-21, -1).length >= 5 ? candles.slice(-21, -1) : candles.slice(0, -1); // 기준일 전 20거래일
    const closes = candles.map(c => c.c), last = candles.at(-1);
    if (win.length) {
      const low = win.reduce((a, b) => (b.l < a.l ? b : a)), high = win.reduce((a, b) => (b.h > a.h ? b : a));
      hline({ date: low.d, price: low.l }, "sr-sup", "지지");
      hline({ date: high.d, price: high.h }, "sr-res", "저항");
      const lows = win.map((c, i) => ({ c, i })).filter(({ i }) => i > 0 && i < win.length - 1 && win[i - 1].l >= win[i].l && win[i + 1].l >= win[i].l);
      const two = (lows.length >= 2 ? lows.sort((a, b) => a.c.l - b.c.l).slice(0, 2) : []).sort((a, b) => a.i - b.i);
      if (two.length === 2) tline({ p1: { date: two[0].c.d, price: two[0].c.l }, p2: { date: two[1].c.d, price: two[1].c.l } });
      marketAnalysis.levels = { low, high, two };
    }
    let rsi = null;
    if (closes.length >= 15) {
      let g = 0, l = 0;
      for (let i = closes.length - 14; i < closes.length; i++) { const d = closes[i] - closes[i - 1]; if (d > 0) g += d; else l -= d; }
      rsi = g + l ? (g / (g + l)) * 100 : 50;
      $("sr-ana").insertAdjacentHTML("beforeend", `<div class="sr-gauge"><span>RSI(14)</span><b>${num(rsi, 1)}</b><i style="--p:${Math.min(100, Math.max(0, rsi))}%"></i><small>${rsi >= 70 ? "과열 구간" : rsi <= 30 ? "침체 구간" : "중립 구간"} · 최근 14거래일 종가</small></div>`);
    } else $("sr-ana").insertAdjacentHTML("beforeend", `<p class="sr-miss">RSI(14): 미확인 · 일봉이 15개 미만</p>`);
    let pos = null;
    if (closes.length >= 20) {
      const ma = closes.slice(-20).reduce((a, b) => a + b, 0) / 20; pos = (last.c / ma - 1) * 100;
      $("sr-ana").insertAdjacentHTML("beforeend", `<p class="sr-ana-row"><span>종가 / 20일 단순이동평균</span><b>${num(last.c)} / ${num(ma)}원</b><em class="${pos >= 0 ? "up" : "down"}">${pos >= 0 ? "+" : ""}${pos.toFixed(1)}%</em></p>`);
    } else $("sr-ana").insertAdjacentHTML("beforeend", `<p class="sr-miss">20일선: 미확인 · 일봉이 20개 미만</p>`);
    const ok = rows.filter(r => [r.indiv, r.foreign, r.inst].every(Number.isFinite));
    if (ok.length) {
      const f = ok.reduce((a, r) => a + r.foreign, 0), n = ok.reduce((a, r) => a + r.inst, 0), p = ok.reduce((a, r) => a + r.indiv, 0);
      $("sr-ana").insertAdjacentHTML("beforeend", `<p class="sr-ana-row"><span>${ok.length}거래일 누적 순매수(주)</span><b>외국인 ${num(f)} · 기관 ${num(n)} · 개인 ${num(p)}</b></p>`);
      marketAnalysis.flowSum = { f, n, p, days: ok.length };
    }
    filingsNews();
    const L = marketAnalysis.levels;
    const s1 = rsi != null && pos != null ? `종가 ${num(last.c)}원은 20일선 대비 ${pos >= 0 ? "+" : ""}${pos.toFixed(1)}% 위치이고, RSI(14)는 ${rsi.toFixed(1)}로 ${rsi >= 70 ? "과열" : rsi <= 30 ? "침체" : "중립"} 구간입니다.` : `종가는 ${num(last.c)}원입니다.`;
    const fs = marketAnalysis.flowSum;
    const s2 = L ? `기준일 전 20거래일 범위는 저가 ${num(L.low.l)}원(${L.low.d})~고가 ${num(L.high.h)}원(${L.high.d})이며${fs ? `, 최근 ${fs.days}거래일 외국인은 ${fs.f >= 0 ? "순매수" : "순매도"}, 기관은 ${fs.n >= 0 ? "순매수" : "순매도"}였습니다.` : "."}` : "";
    $("sr-concl").innerHTML = `<p class="sr-concl-src">사이트가 수집한 일봉·수급(네이버 증권, 거래 기준일 ${esc(last.d)})으로 계산한 요약입니다. 투자 권유가 아닙니다.</p><ol><li>${esc(s1)}</li>${s2 ? `<li>${esc(s2)}</li>` : ""}</ol>`;
  }

  // 공시 칸: 소부장 분석 프로필에 수집된 최근 DART 공시(기업 발표는 사이트가 수집하지 않음)
  function filingsNews() {
    const prof = (window.COMPANY_PROFILES || {})[cur.corp], list = $("sr-news");
    const fl = ((prof && prof.filings) || []).filter(f => f.title && /^\d{14}$/.test(f.rcept_no || "")).slice(0, 4);
    if (!fl.length) list.insertAdjacentHTML("beforeend", `<li class="sr-miss">공시: 미확인 · ${cur.corp ? "수집된 최근 공시 없음" : "DART 고유번호 미연결"}</li>`);
    fl.forEach(f => {
      const d = String(f.date || f.rcept_no.slice(0, 8)).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
      list.insertAdjacentHTML("beforeend", `<li><span class="sr-news-d">${esc(d)} · DART 공시</span><a class="sr-news-a" href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${esc(f.rcept_no)}" target="_blank" rel="noopener"><b>${esc(f.title)}</b></a></li>`);
    });
    list.insertAdjacentHTML("beforeend", `<li class="sr-miss">기업 발표: 사이트 미수집 · Claude Code 지시문 실행 시 확인</li>`);
  }

  $("sr-real").addEventListener("click", showMarket);

  function play() {
    if (!rep) return;
    resetRoom();
    const speed = Number($("sr-speed").value) || 1, agents = new Map(rep.agents.map((a) => [a.id, a]));
    const evs = [...rep.events].sort((a, b) => (a.at || 0) - (b.at || 0));
    evs.forEach((ev) => timers.push(setTimeout(() => {
      const a = agents.get(ev.agent); if (!a) return;
      const c = cursor(a, ev.target); log(a, ev);
      if (ev.type === "start") setStatus(a.id, "작업 중", "run");
      if (ev.type === "card") { const card = rep.cards[a.id]; if (card) applyCard(a, card, c); }
      if (ev.type === "end") { setStatus(a.id, rep.cards[a.id] && rep.cards[a.id].missing ? "종료(미확인)" : "완료", "done"); if (c) c.classList.add("off"); }
    }, (ev.at || 0) * 1000 / speed)));
    const last = evs.length ? (evs[evs.length - 1].at || 0) * 1000 / speed + 600 : 0;
    timers.push(setTimeout(finish, last));
  }
  function finish() {
    const c = rep.conclusion || [];
    $("sr-concl").innerHTML = c.length ? `<ol>${c.slice(0, 2).map((s) => `<li>${esc(s)}</li>`).join("")}</ol>` : "<p>기록에 결론이 없습니다.</p>";
    $("sr-check").innerHTML = rep.agents.map((a) => {
      const k = rep.cards[a.id] || {}, vals = k.missing ? `<span class="sr-miss">미확인 · ${esc(k.missing)}</span>` : (k.values || []).map((v) => `${esc(v.label)} <b>${esc(v.value)}</b>${esc(v.unit || "")}`).join("<br>") || (k.news ? esc(k.news.title) : "-");
      const links = [...(k.links || []), k.news && k.news.url].map(safeUrl).filter(Boolean);
      return `<tr><td>${esc(a.name)}<br><code>${esc(a.id)}</code></td><td>${vals}</td><td>${esc([k.formula, k.period].filter(Boolean).join(" · ") || "-")}</td><td>${links.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">원문${links.length > 1 ? i + 1 : ""}</a>`).join(" ") || "-"}</td><td><label><input type="checkbox"> 화면 값 일치</label></td></tr>`;
    }).join("");
  }
  $("sr-play").addEventListener("click", play);
  $("sr-file").addEventListener("change", async (e) => { const f = e.target.files[0]; if (f) readFile(f); e.target.value = ""; });
  async function readFile(f) { try { load(JSON.parse(await f.text()), false); } catch (err) { $("sr-banner").hidden = false; $("sr-banner").textContent = `기록 파일을 읽지 못했습니다: ${err.message}`; } }
  const roomSec = $("sr-room-sec");
  roomSec.addEventListener("dragover", (e) => { e.preventDefault(); roomSec.classList.add("drag"); });
  roomSec.addEventListener("dragleave", () => roomSec.classList.remove("drag"));
  roomSec.addEventListener("drop", (e) => { e.preventDefault(); roomSec.classList.remove("drag"); const f = e.dataTransfer.files[0]; if (f) readFile(f); });

  // 예시 기록(실제 값 아님): 작업실 동작을 보여 주기 위한 합성 데이터
  function sample() {
    const base = cur.price || 50000, cs = [], days = [];
    let p = base * 0.94, d = new Date(($("sr-asof").value || today) + "T00:00:00");
    while (days.length < 30) { d.setDate(d.getDate() - 1); if (d.getDay() % 6) days.unshift(d.toISOString().slice(0, 10)); }
    let seed = Number(cur.code) % 97 + 3; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    days.forEach((dd, i) => { const o = p, c = o * (1 + (rnd() - 0.47) * 0.04), h = Math.max(o, c) * (1 + rnd() * 0.015), l = Math.min(o, c) * (1 - rnd() * 0.015); cs.push({ d: dd, o: Math.round(o), h: Math.round(h), l: Math.round(l), c: Math.round(c), v: Math.round(5e5 + rnd() * 2e6) }); p = c; });
    const last20 = cs.slice(-20), low = last20.reduce((a, b) => (b.l < a.l ? b : a)), high = last20.reduce((a, b) => (b.h > a.h ? b : a));
    const lows = cs.slice(-20).map((c, i) => ({ c, i })).sort((a, b) => a.c.l - b.c.l).slice(0, 2).sort((a, b) => a.i - b.i);
    const closes = cs.map((c) => c.c), ma = closes.slice(-20).reduce((a, b) => a + b, 0) / 20;
    let g = 0, l2 = 0; for (let i = closes.length - 14; i < closes.length; i++) { const df = closes[i] - closes[i - 1]; if (df > 0) g += df; else l2 -= df; }
    const rsi = g + l2 ? (g / (g + l2)) * 100 : 50;
    const flow = days.slice(-5).map((dd) => { const f = Math.round((rnd() - 0.5) * 4e5), i2 = Math.round((rnd() - 0.5) * 2e5); return { date: dd, foreign: f, inst: i2, indiv: -(f + i2) }; });
    const ids = ROLES.map(([id]) => `run_${id.replace("-", "_")}_${String(Math.round(rnd() * 1e4)).padStart(4, "0")}`);
    const agents = ROLES.map(([id, g1, r], i) => ({ id: ids[i], role: id, name: `${g1}·${r}` }));
    const L = `https://finance.naver.com/item/sise_day.naver?code=${cur.code}`, cards = {};
    const C = (i, o) => (cards[ids[i]] = Object.assign({ role: ROLES[i][0], links: [L] }, o));
    C(0, { candles: cs, values: [{ label: "일봉", value: cs.length, unit: "개" }], period: `${days[0]}~${days[days.length - 1]}` });
    C(1, { support: { date: low.d, price: low.l }, values: [{ label: "20거래일 최저가", value: num(low.l), unit: "원" }, { label: "날짜", value: low.d }], period: "기준일 전 20거래일" });
    C(2, { resistance: { date: high.d, price: high.h }, values: [{ label: "20거래일 최고가", value: num(high.h), unit: "원" }, { label: "날짜", value: high.d }], period: "기준일 전 20거래일" });
    C(3, { trend: { p1: { date: lows[0].c.d, price: lows[0].c.l }, p2: { date: lows[1].c.d, price: lows[1].c.l } }, values: [{ label: "두 저점", value: `${lows[0].c.d} ${num(lows[0].c.l)} → ${lows[1].c.d} ${num(lows[1].c.l)}`, unit: "원" }] });
    C(4, { news: { date: days[days.length - 3], title: `[예시] ${cur.name} 주요사항보고서`, quote: "예시 문장입니다. 실제 기록에서는 공시 원문의 핵심 문장 한 줄이 들어갑니다.", url: `https://dart.fss.or.kr/` }, links: ["https://dart.fss.or.kr/"] });
    C(5, { missing: "예시: 기준 기간 안에 회사 보도자료를 찾지 못함", links: [] });
    C(6, { flow, values: [{ label: "기간", value: "최근 5거래일" }], unit: "주" });
    C(7, { values: flow.map((r) => ({ label: r.date.slice(5), value: r.indiv + r.foreign + r.inst, unit: "주(합)" })).slice(-1).concat([{ label: "판정", value: "세 주체 합 0" }]), formula: "개인 + 외국인 + 기관 = 0 (기타법인 제외 근사)" });
    C(8, { rsi, values: [{ label: "RSI(14)", value: rsi.toFixed(1) }], formula: "평균 상승폭 ÷ (평균 상승폭 + 평균 하락폭) × 100", period: "최근 14거래일 종가" });
    C(9, { ma20: { close: closes[closes.length - 1], ma }, values: [{ label: "종가/20일선", value: `${num(closes[closes.length - 1])} / ${num(ma)}`, unit: "원" }], formula: "종가 ÷ 20일 단순이동평균 − 1", period: "최근 20거래일" });
    const events = [];
    agents.forEach((a, i) => { const t0 = 0.3 * i, tgt = ["chart", "chart", "chart", "chart", "news", "news", "flow", "flow", "analysis", "analysis"][i];
      events.push({ at: t0, agent: a.id, type: "start", target: tgt }, { at: t0 + 1.2, agent: a.id, type: "view", target: tgt, note: i < 4 ? "일별 시세" : i < 6 ? "공시·보도자료 목록" : i < 8 ? "투자자별 매매동향" : "종가 계열" },
        { at: (i === 0 ? 2.6 : 4 + 0.35 * i), agent: a.id, type: "card", target: tgt }, { at: 9 + 0.2 * i, agent: a.id, type: "end", target: tgt }); });
    return { job: $("sr-job").value, stock: { name: cur.name, code: cur.code }, asof: $("sr-asof").value, sample: true, agents, events, cards,
      conclusion: [`[예시] 종가는 20일선 대비 ${((closes[closes.length - 1] / ma - 1) * 100).toFixed(1)}% 위치이고 RSI(14)는 ${rsi.toFixed(1)}로 ${rsi >= 70 ? "과열" : rsi <= 30 ? "침체" : "중립"} 구간입니다.`, `[예시] 20거래일 지지선 ${num(low.l)}원·저항선 ${num(high.h)}원 사이에서 움직이며, 기업 발표 카드는 미확인입니다.`] };
  }
  $("sr-demo").addEventListener("click", () => load(sample(), true));

  // 기록 형식 안내·빈 파일
  const template = () => ({ job: $("sr-job").value, stock: { name: cur.name, code: cur.code }, asof: $("sr-asof").value,
    agents: ROLES.map(([id, g, r]) => ({ id: "실행ID", role: id, name: `${g}·${r}` })),
    events: [{ at: 0, agent: "실행ID", type: "start", target: "chart", note: "" }],
    cards: { "실행ID": { role: "chart-support", values: [{ label: "20거래일 최저가", value: "", unit: "원" }], formula: "", period: "", links: [""], missing: "", support: { date: "", price: 0 } } },
    conclusion: ["", ""] });
  $("sr-template").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(template(), null, 2)], { type: "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `report-${$("sr-job").value || "template"}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  const qcode = new URLSearchParams(location.search).get("code");
  select(map.has(qcode) ? qcode : "005930", false);
  $("sr-schema").textContent = JSON.stringify(template(), null, 2);
  fetch("data/stock-report-market.json")
    .then(response => response.ok ? response.json() : null)
    .catch(() => null)
    .then(data => {
      market = data?.version === 1 ? data : null;
      if (roomMode === "market") showMarket();
    });
})();
