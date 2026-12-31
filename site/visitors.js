/* 방문자 현황 화면. 집계 서버(visit-counter/)의 날짜·화면별 횟수를 보여 준다. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const ROOT = "https://captaincatb-web.github.io";
  const NAMES = {
    "/Sangsaengnews/": "소부장 정보 홈", "/Sangsaengnews/companies.html": "기업 프로필 목록", "/Sangsaengnews/profile.html": "기업 프로필 상세", "/Sangsaengnews/moafab.html": "8그룹 · 모아팹 기관",
    "/Sangsaengnews/management.html": "경영분석(구분별 비교)", "/Sangsaengnews/management-quarters.html": "연도·분기 실적", "/Sangsaengnews/lookup.html": "여러 회사 한꺼번에 조회", "/Sangsaengnews/dashboard.html": "소부장 경영 정보", "/Sangsaengnews/growth-comparison.html": "성장 분석",
    "/Sangsaengnews/domestic.html": "국내 소부장", "/Sangsaengnews/compare.html": "해외 비교", "/Sangsaengnews/pair-compare.html": "업체 비교", "/Sangsaengnews/stock-report.html": "종목 리포트", "/Sangsaengnews/life.html": "생활 통계",
    "/Sangsaengnews/semiconductor-map.html": "반도체 산업지도", "/Sangsaengnews/semi-atlas/": "SEMI ATLAS", "/Sangsaengnews/supply-chain.html": "반도체 공급망 지도", "/Sangsaengnews/workforce.html": "인력 이동 흐름", "/Sangsaengnews/search.html": "통합 검색",
    "/Sangsaengnews/guide.html": "이용안내", "/Sangsaengnews/board.html": "의견 게시판", "/Sangsaengnews/zhbm.html": "차세대 HBM 비교", "/Sangsaengnews/videos.html": "반도체 영상", "/Sangsaengnews/games.html": "쉼터", "/Sangsaengnews/moon-rabbit.html": "달토끼 떡 대작전", "/Sangsaengnews/snow-camp.html": "눈보라 기지", "/Sangsaengnews/blue-watch.html": "푸른 망루",
    "/sobujang-news/": "뉴스레터 전체 주차", "/sobujang-news/latest.html": "뉴스레터 이번 주 소식", "/sobujang-news/dashboard.html": "뉴스레터 올해 대시보드", "/sobujang-news/quality.html": "뉴스레터 수집 품질",
  };
  const view = { scope: "all", metric: "visitors" };
  let data = null;
  const num = (n) => n.toLocaleString("ko-KR");
  const shift = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
  const label = (day) => `${+day.slice(5, 7)}월 ${+day.slice(8)}일`;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const pageName = (p) => { const m = /^\/sobujang-news\/news\/(\d{4}-\d\d-\d\d)\.html$/.exec(p); return m ? `뉴스레터 ${m[1].replaceAll("-", ".")} 호` : NAMES[p] || p; };
  const niceMax = (n) => { for (let p = 1; ; p *= 10) for (const k of [2, 4, 10]) if (n <= k * p) return k * p; };

  function draw() {
    const unit = view.metric === "visitors" ? "명" : "회", word = view.metric === "visitors" ? "방문자" : "조회수";
    const by = new Map(data.days.filter((d) => d.scope === view.scope).map((d) => [d.day, d[view.metric]]));
    const total = data.total[view.scope];
    const since = data.total.all?.since;
    const days = Array.from({ length: 30 }, (_, i) => shift(data.today, i - 29));
    const values = days.map((d) => by.get(d) || 0);
    const sum = (n) => values.slice(-n).reduce((a, b) => a + b, 0);
    $("vs-kpis").replaceChildren(...[["오늘", values[29]], ["어제", values[28]], ["최근 7일", sum(7)], ["누적", total ? total[view.metric] : 0]].map(([k, v]) => {
      const box = el("div"); box.append(el("dt", "", `${k} ${word}`), el("dd", "", num(v) + unit)); return box; }));
    $("vs-chart-title").textContent = `최근 30일 일별 ${word}`;
    const read = $("vs-read"), idle = since ? `집계 시작일 ${label(since)} · 막대에 올리거나 누르면 그날 수치가 나옵니다.` : "아직 집계된 방문이 없습니다.";
    read.textContent = idle;
    const max = niceMax(Math.max(...values, 1)), plot = $("vs-plot"), bars = el("div", "vs-bars");
    const before = (d) => !since || d < since;
    days.forEach((d, i) => {
      const b = el("div", "vs-bar"), fill = el("i"), text = before(d) ? `${label(d)} · 집계 전` : `${label(d)} · ${word} ${num(values[i])}${unit}`;
      fill.style.height = values[i] ? `max(2px, ${(values[i] / max) * 100}%)` : "0";
      b.tabIndex = i === 29 ? 0 : -1; b.setAttribute("role", "img"); b.setAttribute("aria-label", text); b.append(fill);
      const show = () => { read.textContent = text; }, hide = () => { read.textContent = idle; };
      b.addEventListener("pointerenter", show); b.addEventListener("focus", show); b.addEventListener("click", show);
      b.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); }); b.addEventListener("blur", hide);
      b.addEventListener("keydown", (e) => { const t = e.key === "ArrowLeft" ? b.previousSibling : e.key === "ArrowRight" ? b.nextSibling : null; if (t) { e.preventDefault(); b.tabIndex = -1; t.tabIndex = 0; t.focus(); } });
      bars.append(b);
    });
    plot.replaceChildren(...[max, max / 2].map((v) => { const g = el("div", "vs-grid"); g.style.bottom = `${(v / max) * 100}%`; g.append(el("span", "", num(v))); return g; }), bars);
    $("vs-axis").replaceChildren(...[0, 14, 29].map((i) => el("span", "", label(days[i]))));
    $("vs-days").replaceChildren(...days.map((d, i) => { const r = el("tr"); r.append(el("th", "", label(d)), el("td", "n", before(d) ? "집계 전" : num(values[i]) + unit)); return r; }).reverse());
    $("vs-day-head").textContent = word;
    const prefix = { info: "/Sangsaengnews/", news: "/sobujang-news/" }[view.scope] || "/";
    const pages = data.pages.filter((p) => p.page.startsWith(prefix)).slice(0, 15);
    $("vs-pages").replaceChildren(...(pages.length ? pages.map((p) => { const r = el("tr"), th = el("th"), a = el("a", "", pageName(p.page)); a.href = ROOT + p.page; th.append(a); r.append(th, el("td", "n", num(p.views) + "회")); return r; })
      : [(() => { const r = el("tr"), t = el("td", "", "아직 집계된 화면이 없습니다."); t.colSpan = 2; r.append(t); return r; })()]));
  }

  for (const b of document.querySelectorAll(".vs-seg button")) b.addEventListener("click", () => {
    view[b.dataset.key] = b.dataset.value;
    for (const o of b.parentElement.children) o.setAttribute("aria-pressed", String(o === b));
    if (data) draw();
  });

  const off = $("vs-off"), OFF = "sobujang:visit-off";
  const isOff = () => { try { return localStorage.getItem(OFF) === "1"; } catch (e) { return false; } };
  const paintOff = () => { off.textContent = isOff() ? "이 브라우저도 다시 세기" : "이 브라우저는 세지 않기"; $("vs-off-state").textContent = isOff() ? "지금 이 브라우저의 방문은 집계하지 않습니다." : "운영자 본인의 방문을 빼고 싶을 때 쓰세요."; };
  off.addEventListener("click", () => { try { isOff() ? localStorage.removeItem(OFF) : localStorage.setItem(OFF, "1"); } catch (e) { /* 저장이 막힌 브라우저 */ } paintOff(); });
  paintOff();

  fetch(window.VISIT_ENDPOINT + "/stats", { signal: AbortSignal.timeout(15000) })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => { data = d; draw(); $("vs-body").hidden = false; $("vs-status").hidden = true; })
    .catch(() => { $("vs-status").textContent = "집계 서버에 연결하지 못했습니다. 회사망에서 막혔을 수 있으니 휴대폰 등 다른 인터넷에서 열어 보세요."; });
})();
