/* 반도체 산업지도(한국) · 인력 이동 흐름: 수집한 회사별 임직원 수의 최근 1년 증감과 시·도 간 추정 흐름 */
(() => {
  "use strict";
  const W = window.WorkforceFlow, geo = window.SobujangMapUtils, L = window.L;
  const card = document.getElementById("wf");
  if (!W || !geo || !card) return;
  const $ = (id) => document.getElementById("wf-" + id);
  const fmt = (n) => Math.round(n).toLocaleString("ko-KR");
  const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "±") + fmt(Math.abs(n));
  const pct = (r) => (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r * 100).toFixed(1) + "%";
  const short = (p) => p.replace(/(특별자치시|특별자치도|특별시|광역시)$/, "").replace(/^(충청|전라|경상)(북|남)도$/, (m, a, b) => a[0] + b)
    .replace(/도$/, "");
  const cls = (n) => (n > 0 ? "wf-up" : n < 0 ? "wf-down" : "");
  const KOREA = [[33.3, 125.6], [38.4, 129.6]];
  let map, built = false;

  const list = W.companies(window.COMPANY_FINANCIALS || [], geo.provinceOf);
  const provs = W.provinces(list);
  const flows = W.flows(provs, 12);

  function cell(tag, text, className) {
    const n = document.createElement(tag);
    n.textContent = text;
    if (className) n.className = className;
    return n;
  }
  function row(cells) {
    const tr = document.createElement("tr");
    cells.forEach(([text, className, tag]) => tr.append(cell(tag || "td", text, className)));
    return tr;
  }

  function summary() {
    const up = list.filter((c) => c.delta > 0).length, down = list.filter((c) => c.delta < 0).length;
    const from = list.reduce((a, c) => a + c.from, 0), to = list.reduce((a, c) => a + c.to, 0);
    $("period").textContent = W.mainPeriod(list) || "–";
    $("n").textContent = fmt(list.length) + "곳";
    $("updown").textContent = "늘어남 " + fmt(up) + " · 줄어듦 " + fmt(down);
    const net = $("net");
    net.textContent = signed(to - from) + "명 (" + pct(from ? (to - from) / from : 0) + ")";
    net.className = cls(to - from);
  }

  function provinceTable() {
    const body = $("prov");
    body.replaceChildren(...provs.map((p) => row([[p.province, "", "th"], [fmt(p.n)], [fmt(p.up) + " / " + fmt(p.down)],
      [fmt(p.from) + " → " + fmt(p.to), "wf-num"], [signed(p.net) + " (" + pct(p.rate) + ")", "wf-num " + cls(p.net)]])));
    $("flows").replaceChildren(...flows.map((f) => {
      const li = document.createElement("li");
      li.append(cell("span", short(f.from) + " → " + short(f.to)), cell("b", "약 " + fmt(f.value) + "명"));
      return li;
    }));
    if (!flows.length) $("flows").append(cell("li", "시·도 간 흐름을 낼 만큼 증감 자료가 없습니다."));
  }

  function topList(id, items) {
    $(id).replaceChildren(...items.map((c) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "dashboard.html?co=" + encodeURIComponent(c.code) + "#company";
      a.textContent = c.name;
      li.append(a, cell("span", (c.province ? short(c.province) + " · " : "") + fmt(c.from) + " → " + fmt(c.to) + "명", "wf-meta"),
        cell("b", signed(c.delta) + " (" + pct(c.rate) + ")", cls(c.delta)));
      return li;
    }));
    if (!items.length) $(id).append(cell("li", "해당 회사가 없습니다."));
  }

  function allTable(sortKey) {
    const key = sortKey || "delta";
    const sorted = [...list].sort((a, b) => key === "name" ? a.name.localeCompare(b.name, "ko") : key === "rate" ? b.rate - a.rate : b.delta - a.delta);
    $("all").replaceChildren(...sorted.map((c) => row([[c.name, "", "th"], [c.province ? short(c.province) : "–"], [c.period],
      [fmt(c.from) + " → " + fmt(c.to), "wf-num"], [signed(c.delta), "wf-num " + cls(c.delta)], [pct(c.rate), "wf-num " + cls(c.delta)]])));
  }

  function drawMap() {
    if (!L || map) return;
    map = L.map($("map"), { zoomSnap: 0.25, scrollWheelZoom: false, zoomControl: false, attributionControl: true }).fitBounds(KOREA);
    L.control.zoom({ zoomInTitle: "확대", zoomOutTitle: "축소" }).addTo(map);
    map.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap 기여자</a>', opacity: 0.55,
    }).addTo(map);
    const maxFlow = Math.max(1, ...flows.map((f) => f.value));
    for (const f of flows) {
      const pts = W.arc(W.CENTERS[f.from], W.CENTERS[f.to]);
      L.polyline(pts, { className: "wf-arc", weight: 1.5 + 5 * f.value / maxFlow, opacity: 0.85, interactive: true })
        .bindTooltip(short(f.from) + " → " + short(f.to) + " · 약 " + fmt(f.value) + "명 (추정)", { sticky: true }).addTo(map);
      L.circleMarker(pts[pts.length - 1], { radius: 3, className: "wf-head", weight: 0, fillOpacity: 1 }).addTo(map);
    }
    const maxNet = Math.max(1, ...provs.map((p) => Math.abs(p.net)));
    for (const p of provs) {
      const c = W.CENTERS[p.province];
      if (!c) continue;
      L.circleMarker(c, { radius: 6 + 22 * Math.sqrt(Math.abs(p.net) / maxNet), className: "wf-dot " + cls(p.net), weight: 1.5, fillOpacity: 0.35 })
        .bindTooltip(p.province + " · 회사 " + fmt(p.n) + "곳 · " + signed(p.net) + "명 (" + pct(p.rate) + ")").addTo(map);
    }
  }

  function build() {
    if (built) return;
    built = true;
    if (!list.length) {
      $("status").textContent = "임직원 수 자료가 아직 없습니다. 자료는 배포 때 DART 사업보고서·반기보고서에서 받아 옵니다.";
      return;
    }
    $("status").textContent = "";
    summary();
    provinceTable();
    const up = list.filter((c) => c.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 10);
    const down = list.filter((c) => c.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 10);
    topList("top-up", up);
    topList("top-down", down);
    allTable();
    $("sort").addEventListener("change", (e) => allTable(e.target.value));
    drawMap();
  }

  function sync(event) {
    const kr = event && event.target ? event.target.value === "KR" : new URLSearchParams(location.search).get("country") === "KR";
    card.hidden = !kr;
    if (kr) {
      build();
      if (map) setTimeout(() => { map.invalidateSize(); map.fitBounds(KOREA); }, 0);
    }
  }
  const country = document.getElementById("atlas-country");
  if (country) country.addEventListener("change", sync);
  sync();
})();
