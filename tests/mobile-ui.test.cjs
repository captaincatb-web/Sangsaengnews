"use strict";
// 브라우저 기반 화면 검사(Playwright): 360·390·768·1440px에서 메뉴·제목 위치·가로 넘침·카드/표·필터·다크모드·수집 현황을 확인한다.
// 외부 데이터에 영향을 받지 않도록 저장소의 고정 데이터와 시험용 해외 수집 자료(peers.js 대체)만 쓴다. 가격 값 자체는 검사하지 않는다.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const SITE = process.env.SITE_DIR ? path.resolve(process.env.SITE_DIR) : path.join(__dirname, "..", "site");
const REAL = !!process.env.REAL_DATA; // 배포 산출물의 실제 데이터로 검사(해외 수집 자료도 고정 자료로 바꾸지 않음)
const OPTIONAL = ["/favicon.ico"].concat(REAL ? [] : ["/data/market.js", "/data/peers.js"]); // 저장소 원본에는 배포 때 만들어지는 파일이 없다
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".svg": "image/svg+xml" };
const mk = (k, n, ctry, cat, src, st, why) => ({ k, n, ctry, cat, kind: cat, seg1: "증착", tk: k.toUpperCase(), src, st, why });
const M = [mk("a", "AMAT", "US", "장비", "SEC EDGAR", "확보", ""), mk("b", "TEL", "JP", "장비", "야후 파이낸스", "일부 확보", "영업이익 없음"), mk("c", "Soitec", "FR", "소재", "야후 파이낸스", "접속 실패", "시간 초과")];
const rec = (m, s, o, ni) => ({ ...m, url: "https://example.com/" + m.k, scope: "연결", cur: "USD", mt: 12, y: [2024, 2025], pe: ["2024-12-31", "2025-12-31"], s: [1, s], o: [1, o], ni: [1, ni], at: "2026-11-02T22:00:00Z", loc: { s: [1, s], o: [1, o], ni: [1, ni], ta: [1, 1], tl: [1, 1], te: [1, 1] }, q: null });
const PEERS = { updated: "2026-11-02", at: "2026-11-02T22:00:00Z", sec: "blocked", master: M, list: [rec(M[0], 100, 20, 10), rec(M[1], 90, null, 5)] };

let server, base, browser;
test.before(async () => {
  server = http.createServer((req, res) => {
    const p = path.join(SITE, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    if (!p.startsWith(SITE) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, r)); base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser.close(); server.close(); });

async function open(w, url, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: opts.dark ? "dark" : "light" }); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push("console: " + m.text()); });
  page.on("response", (r) => { const u = new URL(r.url()); if (r.status() >= 400 && r.url().startsWith(base) && !OPTIONAL.some((o) => u.pathname.endsWith(o))) errs.push(`HTTP ${r.status()} ${u.pathname}`); });
  if (!REAL) await page.route("**/data/peers.js*", (r) => r.fulfill({ contentType: "application/javascript", body: "window.PEERS=" + JSON.stringify(PEERS) + ";" }));
  // 러너가 잠깐 멈춰 페이지 열기가 시간 초과되면 한 번만 다시 연다(내용 검사는 재시도하지 않는다). 두 번째도 초과하면 실패
  await page.goto(base + url).catch((e) => { if (e.name !== "TimeoutError") throw e; console.log(`페이지 열기 재시도: ${w}px ${url}`); return page.goto(base + url); });
  await page.waitForTimeout(500);
  return { page, ctx, errs };
}

// 가로 넘침이 있으면 원인 요소(스크롤 영역 밖으로 튀어나온 것)를 알려 주는 진단 함수
async function overflowInfo(page) {
  return page.evaluate(() => { const w = innerWidth; if (document.documentElement.scrollWidth <= w) return "";
    const clipped = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") return true; } return false; };
    const bad = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 1 && getComputedStyle(e).position !== "fixed" && !clipped(e); }).slice(0, 5).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}#${e.id} right=${Math.round(e.getBoundingClientRect().right)}`);
    return `scrollWidth=${document.documentElement.scrollWidth} > ${w}; ${bad.join(" | ") || "원인 요소 미확인"}`; });
}
const PAGES = ["dashboard.html", "domestic.html#share", "compare.html", "companies.html", "analysis2.html", "guide.html"];

test("통합 검색: 첫 화면에서 종목코드 검색, 프로필 연결, 사업장 조건을 지도에 전달", async () => {
  const { page, ctx, errs } = await open(390, "", {dark: true});
  try {
    await page.route("https://unpkg.com/**", route => route.abort());
    await page.keyboard.press("Control+k");
    assert.equal(await page.evaluate(() => document.activeElement.id), "home-query");
    await page.locator("#home-query").fill("140860");
    await page.locator("#home-query").press("Enter");
    await page.waitForURL("**/search.html?q=140860");
    const company = page.locator("#search-companies li", {hasText: "파크시스템스"}).first();
    await company.waitFor();
    assert.equal(await company.getByRole("link", {name: "기업 프로필"}).getAttribute("href"), "profile.html#00244747");
    if (REAL) {
      assert.match(await company.getByRole("link", {name: "경영분석"}).getAttribute("href"), /co=00244747#company$/);
    }
    assert.equal(await overflowInfo(page), "");

    await page.goto(base + "search.html?" + new URLSearchParams({q: "TSMC"}));
    const site = page.locator("#search-sites li").first();
    await site.waitFor();
    const mapLink = site.getByRole("link", {name: "지도에서 보기"});
    const expected = new URL(await mapLink.getAttribute("href"), base);
    await mapLink.click();
    await page.waitForFunction(() => Number(document.getElementById("atlas-sites")?.textContent) > 0);
    assert.equal(await page.locator("#atlas-query").inputValue(), expected.searchParams.get("q"));
    assert.equal(await page.locator("#atlas-country").inputValue(), expected.searchParams.get("country"));
    assert.equal(await page.locator("#atlas-type").inputValue(), expected.searchParams.get("type"));
    assert.deepEqual(errs, []);
  } finally {
    await ctx.close();
  }
});

test("공개 SEMI ATLAS: 첫 화면 링크로 설비 모델과 공개 데이터에 접근", {skip: !REAL}, async () => {
  const { page, ctx, errs } = await open(390, "");
  try {
    await page.getByRole("main").getByRole("link", {name: "SEMI ATLAS", exact: true}).click();
    await page.waitForURL("**/semi-atlas/");
    await page.getByRole("heading", {name: "반도체 공급망 한눈에 보기"}).waitFor();
    const response = await page.request.get(new URL("data/db.json", page.url()).href);
    assert.ok(response.ok());
    const db = await response.json();
    assert.equal(db.meta.profile, "public");
    assert.equal(db.market_statistics.length, 0);
    assert.ok(db.equipment_models.some(model => model.model_name === "TWINSCAN NXE:3800E"));
    assert.ok(db.relations.some(relation => relation.status === "VERIFIED"));
    assert.equal(await overflowInfo(page), "");
    assert.deepEqual(errs, []);
  } finally {
    await ctx.close();
  }
});

test("모아팹: 모바일 기관 목록과 질문 버튼이 본문 흐름 안에 표시된다", async () => {
  for (const width of [320, 390, 860, 1280]) {
    const { page, ctx, errs } = await open(width, "moafab.html", { dark: width === 320 });
    const mobile = width <= 860;
    const sidebar = page.locator(".mf-side");
    const directory = page.locator(".mf-mobile-directory");
    const ask = page.getByRole("button", { name: "질문하기", exact: true });
    try {
      await page.locator(".mf-card").last().waitFor({ state: "attached" });
      await ask.waitFor();
      assert.equal(await sidebar.isVisible(), !mobile);
      assert.equal(await page.locator(".mf-desktop-directory").isVisible(), !mobile);
      assert.equal(await directory.isVisible(), mobile);
      assert.equal(await ask.evaluate(button => getComputedStyle(button).position), mobile ? "static" : "fixed");

      if (mobile) {
        const summary = directory.locator("summary");
        await summary.click();
        const institutions = directory.getByRole("link");
        assert.equal(await institutions.count(), await page.locator(".mf-card").count());
        assert.ok(await institutions.evaluateAll(links => links.every(link => {
          const rect = link.getBoundingClientRect();
          return rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth;
        })));
        await institutions.last().press("Enter");
        const destination = page.locator(".mf-card").last();
        assert.equal(new URL(page.url()).hash, "#" + await destination.getAttribute("id"));
        assert.equal(await destination.evaluate(el => el === document.activeElement), true);
        await page.waitForFunction(() => {
          const target = document.getElementById(location.hash.slice(1));
          const top = target?.getBoundingClientRect().top;
          return top >= 0 && top < 56;
        });
        assert.equal(await directory.evaluate(el => el.open), false);
        await ask.click();
        await page.getByRole("button", { name: "질문 창 닫기" }).click();
        assert.equal(await ask.evaluate(button => button === document.activeElement), true);
      }
      assert.equal(await overflowInfo(page), "");
      assert.deepEqual(errs, []);
    } finally {
      await ctx.close();
    }
  }
});

test("종목 리포트: 실제 일봉과 수급을 표시하고 기준일과 재생 전환을 반영한다", async () => {
  const { page, ctx, errs } = await open(390, "stock-report.html?code=005930");
  try {
    const data = JSON.parse(fs.readFileSync(path.join(SITE, "data/stock-report-market.json"), "utf8")).stocks["005930"];
    const note = page.locator("#sr-market-note");
    await page.waitForFunction(() => document.querySelector("#sr-market-note")?.textContent.includes("거래 기준일"));
    const cutoff = await page.locator("#sr-asof").inputValue();
    const candles = data.candles.filter(row => row.d <= cutoff).slice(-30);
    const last = candles.at(-1);
    assert.ok((await note.textContent()).includes(last.d));
    assert.ok((await page.locator("#sr-market-ohlc").textContent()).includes(last.c.toLocaleString("ko-KR") + "원"));
    assert.equal(await page.locator("#sr-chart .sr-grow").count(), candles.length);
    assert.equal(await page.locator("#sr-flow tbody tr").count(), 5);
    const flow = data.flow.find(row => row.date === last.d);
    if (flow) {
      const cells = page.locator("#sr-flow tbody tr").last().locator("td");
      for (const [index, key] of ["indiv", "foreign", "inst"].entries()) {
        assert.equal(await cells.nth(index + 1).textContent(), flow[key]?.toLocaleString("ko-KR") ?? "–");
      }
    }
    assert.match(await page.locator("#sr-market-sources a").last().getAttribute("href"), /\/005930\/investmentinfo$/);
    const prior = candles.at(-7).d;
    await page.locator("#sr-asof").fill(prior);
    assert.ok((await note.textContent()).includes(prior));
    await page.locator("#sr-demo").click();
    assert.equal(await note.isVisible(), false);
    await page.locator("#sr-real").click();
    assert.equal(await note.isVisible(), true);
    assert.ok((await note.textContent()).includes(prior));
    assert.deepEqual(errs, []);
  } finally {
    await ctx.close();
  }
});

test("첫 화면 모션: 모션 줄이기와 키보드 카드 전환", async () => {
  const { page, ctx, errs } = await open(390, "");
  try {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const motion = page.getByRole("region", { name: "산업 데이터 모션" });
    await motion.getByRole("button", { name: "입자", exact: true }).click();
    assert.equal(await motion.locator(".home-motion-play").isVisible(), false);
    const canvas = motion.getByRole("img", { name: /소부장/ });
    assert.equal(await canvas.isVisible(), true);
    await motion.getByRole("button", { name: "웨이퍼", exact: true }).click();
    assert.equal(await motion.getByRole("img", { name: /웨이퍼의 칩 격자/ }).isVisible(), true);
    await motion.getByRole("button", { name: "회로", exact: true }).click();
    assert.equal(await motion.getByRole("img", { name: /회로를 따라/ }).isVisible(), true);
    await motion.getByRole("button", { name: "카드", exact: true }).click();
    const flip = motion.getByRole("button", { name: "기업 카드 뒤집기" });
    await flip.press("Enter");
    assert.equal(await flip.getAttribute("aria-pressed"), "true");
    assert.match(await motion.locator("#home-motion-card-status").textContent(), /공시와 재무/);
    assert.equal(await canvas.isVisible(), false);
    assert.equal(await overflowInfo(page), "");
    assert.deepEqual(errs, []);
  } finally {
    await ctx.close();
  }
});

for (const w of [360, 390, 768]) {
  test(`모바일 ${w}px: 가로 넘침 없음·메뉴 접힘·제목 위치 동일·기준일 패널 맨 아래·화면 모드 버튼 머리글`, async () => {
    const tops = new Set();
    for (const u of PAGES) {
      const { page, ctx, errs } = await open(w, u);
      const r = await page.evaluate(() => { const h = document.querySelector(".krds-header"), t = document.querySelector("h1").getBoundingClientRect().top, main = document.querySelector("main"), vis = [...main.children].filter((e) => e.offsetHeight > 0), st = document.querySelector(".site-data-status");
        return { hs: document.documentElement.scrollWidth > innerWidth, gnb: document.querySelector("nav.gnb").offsetHeight > 0, menu: !!document.getElementById("site-menu") && document.getElementById("site-menu").offsetHeight > 0, top: Math.round(t), statusLast: vis[vis.length - 1] === st, themeInHeader: !!h.querySelector("#theme-btn, .th-btn, .th-icon") }; });
      assert.equal(r.hs, false, `${u} 가로 넘침: ${await overflowInfo(page)}`); assert.equal(r.gnb, false, `${u} 상단 메뉴가 접혀 있어야 함`); assert.equal(r.menu, true, `${u} 메뉴 버튼`);
      assert.equal(r.statusLast, true, `${u} 데이터 기준일 패널은 본문 맨 아래`); assert.equal(r.themeInHeader, true, `${u} 화면 모드 버튼은 머리글`);
      const home = page.getByRole("link", { name: "소부장 정보 홈", exact: true });
      assert.equal(await home.locator(".brand-name").isVisible(), true, `${u} 상단 홈 링크`);
      assert.equal(await home.getAttribute("href"), "./", `${u} 홈 링크 주소`);
      tops.add(r.top); assert.deepEqual(errs, [], `${u} 스크립트 오류`);
      await page.click("#site-menu"); assert.equal(await page.evaluate(() => document.querySelector("nav.gnb").offsetHeight > 0), true, `${u} 메뉴 열림`);
      await ctx.close();
    }
    assert.equal(tops.size, 1, `제목 시작 위치가 화면마다 같아야 함: ${[...tops]}`);
  });
}

test("PC 1440px: 상단 메뉴 표시·메뉴 버튼 없음·가로 넘침 없음·오류 없음", async () => {
  for (const u of PAGES) {
    const { page, ctx, errs } = await open(1440, u);
    const r = await page.evaluate(() => ({ hs: document.documentElement.scrollWidth > innerWidth, gnb: document.querySelector("nav.gnb").offsetHeight > 0, menu: getComputedStyle(document.getElementById("site-menu") || document.body).display !== "none" && !!document.getElementById("site-menu"), theme: !!document.querySelector(".krds-header #theme-btn, .krds-header .th-btn") }));
    assert.deepEqual([r.hs, r.gnb, r.menu, r.theme], [false, true, false, true], u); assert.deepEqual(errs, [], u); await ctx.close();
  }
});

test("국내 소부장 기업별 시총: 모바일은 카드·PC는 표, 160곳, 구분·속성 필터, 별도 관리 29곳", async () => {
  const { page, ctx, errs } = await open(390, "domestic.html#caps");
  assert.equal(await page.locator(".cp-card").count(), 160);
  assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.querySelector(".cp-cards")).display, getComputedStyle(document.querySelector(".cp-tblwrap")).display]), ["grid", "none"]);
  const n = async (sel, v) => { await page.selectOption(sel, v); return page.locator(".cp-card").count(); };
  assert.equal(await n("#cp-g", "N"), 37); await page.selectOption("#cp-g", "");
  assert.equal(await n("#cp-g", "E"), 123); await page.selectOption("#cp-g", "");
  assert.equal(await n("#cp-at", "infra"), 4); assert.equal(await n("#cp-at", "big"), 3); await page.selectOption("#cp-at", "");
  await page.locator(".cp-card summary").first().click(); assert.equal(await page.locator(".cp-card[open] .cp-dl").count(), 1);
  await page.evaluate(() => (document.querySelector(".cp-managed").open = true));
  assert.equal(await page.locator(".cp-mg li").count(), 29); assert.deepEqual(await page.locator(".cp-managed h4").allInnerTexts(), ["보류 22개사", "OSAT(후공정 서비스) 4개사", "유통 3개사"]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); assert.deepEqual(errs, []); await ctx.close();
  const d = await open(1440, "domestic.html#caps");
  assert.equal(await d.page.evaluate(() => [getComputedStyle(document.querySelector(".cp-cards")).display, document.querySelectorAll(".cp-tbl tbody tr").length]).then((x) => x.join()), "none,160"); await d.ctx.close();
});

test("국내 소부장 시장 비중: 상단 '대기업 제외' 하나로 코스피 상자 값을 바꾸고 되돌림(시장별 스위치 없음)", async () => {
  const { page, ctx } = await open(390, "domestic.html#share");
  assert.equal(await page.locator("input[data-big]").count(), 0, "시장별 '대형 겸업 포함' 스위치 없음");
  assert.equal(await page.locator("input[data-excl]").count(), 0, "꺼져 있을 때는 제외 칩 대신 요약 문장");
  assert.match(await page.locator(".ms-excl-sum").innerText(), /켜면 대기업 \d+곳/);
  const head = () => page.locator(".ms-mk").first().locator("header p").first().innerText();
  const a = await head(); await page.locator("#ms-excl-on").check(); const b = await head(); assert.notEqual(a, b);
  assert.ok((await page.locator("input[data-excl]").count()) >= 1, "켜면 제외 칩 표시");
  await page.locator("#ms-excl-on").uncheck(); assert.equal(await head(), a); await ctx.close();
});

test("해외 비교 수집 현황: KPI 6개·상세 펼침·국내 모집단 현황 분리·가로 넘침 없음", async () => {
  const { page, ctx, errs } = await open(390, "compare.html#coverage");
  assert.equal(await page.locator("#kpis-c > *").count(), 6); const nr = await page.locator(".cm-covrow").count(); assert.ok(REAL ? nr >= 1 : nr === 3, `수집 현황 행 ${nr}`);
  await page.locator(".cm-more").nth(REAL ? 0 : 1).click(); assert.match(await page.locator(".cm-det:not([hidden])").innerText(), REAL ? /마지막 수집/ : /영업이익/);
  assert.match(await page.locator("#c-domcov").innerText(), /160곳/); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); assert.deepEqual(errs, []); await ctx.close();
});

test("다크모드(390px): 배경이 어둡고 본문 글자와 대비가 충분", async () => {
  for (const u of ["domestic.html#caps", "index.html", "compare.html#coverage"]) {
    const { page, ctx } = await open(390, u, { dark: true });
    const c = await page.evaluate(() => { const p = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number), L = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      const bg = p(getComputedStyle(document.body).backgroundColor), fg = p(getComputedStyle(document.querySelector("h1")).color); const l1 = L(bg), l2 = L(fg); return { bgL: l1, ratio: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) }; });
    assert.ok(c.bgL < 0.2, `${u} 다크 배경`); assert.ok(c.ratio >= 4.5, `${u} 제목 대비 ${c.ratio.toFixed(1)}`); await ctx.close();
  }
});

test("하단 메뉴바: 항목 5개 이하 화면은 390px 한 화면에 모두 표시", async () => {
  for (const u of ["domestic.html#share", "index.html", "guide.html", "analysis2.html"]) {
    const { page, ctx } = await open(390, u);
    const off = await page.evaluate(() => [...document.querySelectorAll(".site-side .db-nav > li, .site-side .site-side-nav > button")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 0.5 || r.left < -0.5; }).length);
    assert.equal(off, 0, `${u} 하단 메뉴 넘침`); await ctx.close();
  }
});

// ---------- 실제 배포 데이터에도 쓰는 스모크·정확성 검사 ----------
test("스모크: 6개 화면 × 360·390·768·1440px — 스크립트·콘솔 오류 없음, 데이터 파일 로딩 실패 없음, 기준일 패널 표시", async () => {
  for (const w of [360, 390, 768, 1440]) for (const u of PAGES) {
    const { page, ctx, errs } = await open(w, u);
    assert.equal(await page.locator(".site-data-status").count(), 1, `${w}px ${u} 데이터 기준일 패널`);
    assert.equal(await overflowInfo(page), "", `${w}px ${u} 가로 넘침`);
    assert.deepEqual(errs, [], `${w}px ${u}`); await ctx.close();
  }
});

test("국내 소부장: 화면 데이터(160·123/37·소재 37/부품 47/장비 76·별도 29)와 시총 확보/미확보 수가 화면 문구와 일치", async () => {
  const { page, ctx, errs } = await open(1440, "domestic.html#caps");
  const d = await page.evaluate(() => { const C = window.SEMI_CAPS, S = window.SEMI_SHARE, k = {}; C.rows.forEach((r) => (k[r.k] = (k[r.k] || 0) + 1));
    return { n: C.rows.length, e: C.rows.filter((r) => r.g === "E").length, nw: C.rows.filter((r) => r.g === "N").length, k, mg: C.managed.length, withCap: C.rows.filter((r) => r.cap).length, noCap: C.rows.filter((r) => !r.cap).length, konex: C.rows.filter((r) => r.m === "KONEX").length, shareN: S.counts, def: document.querySelector(".cp-def").innerText }; });
  assert.deepEqual([d.n, d.e, d.nw, d.k["소재"], d.k["부품"], d.k["장비"], d.mg, d.konex], [160, 123, 37, 37, 47, 76, 29, 3]);
  assert.equal(d.shareN.withCap, d.withCap); assert.equal(d.shareN.noCap, d.noCap); assert.ok(d.def.includes(String(d.withCap)) && d.def.includes("134곳"), d.def);
  assert.deepEqual(errs, []); await ctx.close();
});

test("CSV 다운로드: 열·행 수·기준일·시가총액 합계가 화면 데이터와 일치, 필터가 파일에 반영", async () => {
  const { page, ctx } = await open(1440, "domestic.html#caps");
  const parse = (t) => { const rows = []; let row = [], f = "", q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f.replace(/\r$/, "")); rows.push(row); row = []; f = ""; } else f += c; } if (f || row.length) { row.push(f); rows.push(row); } return rows; };
  const dl = async () => { const [d] = await Promise.all([page.waitForEvent("download"), page.click("#cp-csv")]); return parse(fs.readFileSync(await d.path(), "utf8").replace(/^\ufeff/, "")); };
  const all = await dl(); const head = all[0], body = all.slice(1).filter((r) => r.length > 1);
  for (const h of ["기업명", "종목코드", "시가총액(억 원)", "기준일(종가)", "모집단 구분", "데이터 출처·산출 기준(비고)"]) assert.ok(head.includes(h), `열 ${h}`);
  assert.equal(body.length, 160);
  const ref = await page.evaluate(() => ({ asOf: window.SEMI_CAPS.asOf, sum: window.SEMI_CAPS.rows.reduce((t, r) => t + (r.cap || 0), 0) }));
  assert.equal(body.reduce((t, r) => t + (Number(r[head.indexOf("시가총액(억 원)")]) || 0), 0), ref.sum); assert.ok(body.every((r) => r[head.indexOf("기준일(종가)")] === ref.asOf));
  await page.selectOption("#cp-g", "N"); const nw = await dl(); assert.equal(nw.slice(1).filter((r) => r.length > 1).length, 37); await ctx.close();
});

test("기업 프로필·재무 분석 이동: 종목코드가 같은 기업에만 링크, 링크 주소 형식과 이동 후 오류 없음", async () => {
  const { page, ctx, errs } = await open(390, "domestic.html#caps");
  const links = await page.evaluate(() => [...document.querySelectorAll(".cp-card")].map((c) => ({ code: c.querySelector("small").innerText.split(" ")[0], a: [...c.querySelectorAll(".cp-links a")].map((x) => x.getAttribute("href")) })).filter((x) => x.a.length));
  assert.ok(links.length > 0 && links.length <= 160, `링크 ${links.length}곳`);
  const bad = await page.evaluate((links) => links.filter((l) => { const g = (window.COMPANY_GROUPS || []).flatMap((x) => x.companies); const corp = (l.a[0].match(/#(\d{8})$/) || [])[1]; return !(l.a.length === 2 && /^profile\.html#\d{8}$/.test(l.a[0]) && l.a[1] === `dashboard.html?co=${corp}#company` && g.some((c) => c[1] === corp && c[2] === l.code)); }).map((l) => l.code), links);
  assert.deepEqual(bad, [], "링크가 종목코드와 DART 고유번호로 확인되지 않은 기업"); await ctx.close();
  const p = await open(1440, links[0].a[0]); assert.deepEqual(p.errs, []); assert.equal(await p.page.evaluate(() => location.hash), "#" + links[0].a[0].split("#")[1]); await p.ctx.close();
  const d = await open(1440, links[0].a[1]); assert.deepEqual(d.errs, []); assert.equal(await d.page.evaluate(() => location.hash), "#company"); await d.ctx.close();
});

test("배포 산출물 = 테스트한 커밋(EXPECT_SHA 지정 시) · 모든 로컬 JS/CSS 캐시 버전 동일", async () => {
  const sha = process.env.EXPECT_SHA; if (!sha) return;
  const b = JSON.parse(fs.readFileSync(path.join(SITE, "data", "build.json"), "utf8")); assert.equal(b.sha, sha);
  const vs = new Set(); for (const f of fs.readdirSync(SITE).filter((x) => x.endsWith(".html"))) for (const m of fs.readFileSync(path.join(SITE, f), "utf8").matchAll(/(?:src|href)="(?!https?:|\/\/)[^"?#]+\.(?:js|css)(\?v=[^"#]*)?"/g)) vs.add(m[1] || "(없음)");
  assert.deepEqual([...vs], ["?v=" + b.version]);
});

// SCM 분석은 비공개: 배포 산출물(site_built)에서는 페이지가 빠지므로 소스(site/)에서만 동작을 검사한다
const SCM_SKIP = fs.existsSync(path.join(SITE, "scm.html")) ? false : "SCM 페이지는 공개 배포에서 제외됨";

test("SCM 비공개: 배포 산출물에는 SCM 페이지·데이터가 없다", { skip: REAL ? false : "배포 산출물 검사에서만" }, () => {
  for (const f of ["scm.html", "scm-report.html", "scm-structure.html", "scm-dependence.html", "data/scm-pilot.json"]) {
    assert.equal(fs.existsSync(path.join(SITE, f)), false, f + " 이 공개 배포에 남아 있음");
  }
});

test("SCM(비공개 소스): 검증된 분자·분모, 미확보 데이터, 원문 링크를 확인한다", { skip: SCM_SKIP }, async () => {
  for (const width of [320, 390, 1440]) {
    const { page, ctx, errs } = await open(width, "", { dark: width === 320 });
    try {
      // SCM 분석은 공개 메뉴에서 빠지고 배포에서도 제외된다(소스 코드는 저장소에 남겨 페이지 동작만 검사)
      await page.goto(page.url().replace(/[^/]*$/, "") + "scm.html");
      assert.equal(await page.locator('nav.gnb a[href="scm.html"]').count(), 0);
      await page.locator("#scm-company-list > li").last().waitFor();
      assert.equal(await page.locator("#scm-company-list > li").count(), 20);
      assert.equal(await page.locator("#hyundai-report").isVisible(), false);
      assert.deepEqual(await page.locator(".scm-rate").allTextContents(), ["17.77%", "9.62%"]);
      assert.match(await page.locator("#scm-confirmed").innerText(), /108,615\.94억 원[\s\S]*86,329\.52억 원/);
      // ① 공급망 구조: 산업별 1~3차 공개 수치(정의·출처 포함), 반도체 2·3차 수는 미공개(N/A)
      assert.equal(await page.locator("#structure").isVisible(), true);
      assert.equal(await page.locator(".scm-structure-head").isVisible() || page.viewportSize().width < 760, true);
      assert.ok(await page.locator(".scm-structure-card").count() >= 19);
      assert.match(await page.locator("#scm-structure-grid").innerText(), /1,889 개사[\s\S]*5,000 개사 이상/);
      assert.match(await page.locator("#scm-structure-grid").innerText(), /N\/A/);
      assert.ok(await page.locator(".scm-structure-card .scm-sources a").count() >= 19);

      await page.locator("#scm-industry").selectOption("semiconductor");
      assert.equal(await page.locator("#scm-company-list > li:visible").count(), 10);
      await page.locator("#scm-query").fill("005290");
      const supplier = page.locator("#scm-company-list > li:visible");
      assert.equal(await supplier.count(), 1);
      const row = supplier.locator("summary");
      assert.match(await row.innerText(), /동진쎄미켐[\s\S]*N\/A/);
      await row.press("Enter");
      assert.match(await supplier.locator(".scm-company-body").innerText(), /7,061\.85억 원/);
      assert.ok((await supplier.locator(".scm-company-body a").first().getAttribute("href")).startsWith("https://"));
      assert.equal(await overflowInfo(page), "");

      await page.locator("#scm-query").fill("");
      await page.locator("#scm-measurement").selectOption("measured");
      assert.equal(await page.locator("#scm-empty").isVisible(), true);
      await page.locator("#scm-industry").selectOption("automotive");
      assert.equal(await supplier.count(), 2);

      const edges = page.locator(".scm-relationship-list > li");
      const semiconductor = page.getByRole("region", { name: "삼성전자 DS 거래 관계", exact: true });
      const automotive = page.getByRole("region", { name: "현대자동차 거래 관계", exact: true });
      const data = await (await page.request.get(base + "data/scm-pilot.json")).json();
      const semiCount = data.relationships.filter(edge => edge.industry === "semiconductor").length;
      assert.equal(await edges.count(), data.relationships.length);
      assert.equal(await semiconductor.locator(".scm-relationship-list > li").count(), semiCount);
      assert.equal(await automotive.locator(".scm-relationship-list > li").count(), data.relationships.length - semiCount);
      const relationshipQuery = page.locator("#scm-relationship-query");
      await relationshipQuery.fill("240810");
      assert.equal(await semiconductor.isVisible(), true);
      assert.equal(await automotive.isVisible(), false);
      assert.ok(await edges.filter({ hasText: "아이에스티이" }).isVisible());
      await relationshipQuery.fill("없는 기업");
      assert.equal(await page.locator("#scm-relationship-empty").isVisible(), true);
      await relationshipQuery.fill("");
      const qnc = page.locator("#scm-edge-074600-240810");
      await qnc.locator("summary").click();
      assert.match(await qnc.innerText(), /66\.21억 원[\s\S]*최종 OEM 귀속[\s\S]*N\/A[\s\S]*63\.47억 원/);
      const csv = await page.request.get(base + "data/scm-relationships.csv");
      assert.equal(csv.ok(), true);
      assert.match(await csv.text(), /화신정공/);

      await page.locator("#scm-industry").selectOption("semiconductor");
      await page.locator("#scm-measurement").selectOption("");
      await page.locator("#scm-query").fill("동진");
      await relationshipQuery.fill("현대모비스");
      await supplier.getByRole("link", { name: "삼양엔씨켐", exact: true }).click();
      assert.equal(new URL(page.url()).hash, "#scm-edge-482630-005290");
      await page.waitForFunction(() => document.querySelector("#scm-edge-482630-005290 details")?.open);
      await semiconductor.getByRole("link", { name: "삼성전자 DS만 보기" }).click();
      await page.waitForURL("**/scm.html?oem=samsung-ds#relationships");
      await semiconductor.waitFor();
      const views = page.getByRole("navigation", { name: "공급망 보기" });
      assert.equal(await views.getByRole("link", { name: "삼성전자 DS", exact: true }).getAttribute("aria-current"), "page");
      assert.equal(await page.locator("#scm-company-list > li").count(), 10);
      assert.equal(await page.locator(".scm-rate").count(), 0);
      assert.equal(await automotive.count(), 0);
      assert.equal(await page.locator("#hyundai-report").isVisible(), false);
      assert.equal(await edges.count(), semiCount);
      assert.equal(await overflowInfo(page), "");

      await views.getByRole("link", { name: "현대자동차", exact: true }).click();
      await page.waitForURL("**/scm.html?oem=hyundai");
      await automotive.waitFor();
      assert.equal(await views.getByRole("link", { name: "현대자동차", exact: true }).getAttribute("aria-current"), "page");
      assert.equal(await page.locator("#scm-company-list > li").count(), 10);
      assert.deepEqual(await page.locator(".scm-rate").allTextContents(), ["17.77%", "9.62%"]);
      assert.equal(await semiconductor.count(), 0);
      const report = page.getByRole("region", { name: "현대자동차 2025년 공급망 분석 보고서" });
      assert.equal(await report.isVisible(), true);
      await page.getByRole("navigation", { name: "현대자동차 SCM 분석 메뉴" }).getByRole("link", { name: "분석 보고서" }).click();
      await page.waitForURL("**/scm.html?oem=hyundai#hyundai-report");
      assert.match(await report.innerText(), /36개사·54개 거래[\s\S]*17\.77%[\s\S]*2,000억 원/);
      assert.match(await report.getByRole("link", { name: "상세 보고서 원문 보기" }).getAttribute("href"), /\/docs\/scm\/hyundai-supply-chain-report-2025\.md$/);
      const sjg = page.locator("#scm-edge-033530-012330");
      await sjg.locator("summary").press("Enter");
      assert.match(await sjg.innerText(), /2,936\.18억 원[\s\S]*15\.5%[\s\S]*최종 OEM 귀속[\s\S]*N\/A/);
      assert.equal(await overflowInfo(page), "");
      assert.deepEqual(errs, []);
    } finally {
      await ctx.close();
    }
  }
});

test("SCM 구조 상세: 두 OEM 메뉴와 현대자동차 실명 경로의 단계별 근거", { skip: SCM_SKIP }, async () => {
  const { page, ctx, errs } = await open(390, "scm.html?oem=samsung-ds");
  try {
    const dsNav = page.getByRole("navigation", { name: "삼성전자 DS SCM 분석 메뉴" });
    await dsNav.getByRole("link", { name: "공급망 구조" }).click();
    await page.getByRole("heading", { name: "삼성전자 DS 공급망 구조", exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("oem"), "samsung-ds");
    await dsNav.getByRole("link", { name: "거래 의존도" }).click();
    await page.getByRole("heading", { name: "삼성전자 DS 거래 의존도" }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("oem"), "samsung-ds");
    await dsNav.getByRole("link", { name: "개요" }).click();
    await page.waitForURL("**/scm.html?oem=samsung-ds");
    await page.getByRole("navigation", { name: "공급망 보기" }).getByRole("link", { name: "현대자동차" }).click();
    await page.getByRole("navigation", { name: "현대자동차 SCM 분석 메뉴" }).getByRole("link", { name: "공급망 구조" }).click();
    const search = page.getByRole("searchbox", { name: "회사 또는 경로 검색" });
    await page.waitForFunction(() => document.getElementById("scm-tier-search")?.disabled === false);
    assert.equal(await page.locator(".scm-tier-group").count(), 3);
    assert.ok(await page.locator(".scm-tier-company").count() >= 40);
    await search.fill("004020");
    const tier3 = page.getByRole("region", { name: "3차 · 2차사에 납품", exact: true });
    await tier3.locator("summary").filter({ hasText: "현대제철" }).press("Enter");
    assert.match(await tier3.innerText(), /현대제철 → 화신정공 → 화신 → 현대자동차/);
    assert.doesNotMatch(await tier3.innerText(), /현대제철 → 에스제이지세종/);
    assert.ok((await tier3.locator(".scm-sources a").first().getAttribute("href")).startsWith("https://"));
    assert.match(await tier3.innerText(), /2025 사업보고서 대조 · /);
    const scope = page.getByRole("table", { name: "집계 범위별 수치 · 2025년" });
    assert.match(await scope.innerText(), /현대차·기아 공동 발표\s+5,000곳 이상/);
    assert.equal(await scope.getByText("N/A", { exact: true }).count(), 3);
    await search.fill("234100");
    const polaris = tier3.locator(".scm-tier-company:visible").filter({ hasText: "폴라리스세원" });
    await polaris.locator("summary").press("Enter");
    assert.match(await polaris.innerText(), /폴라리스세원 → 한온시스템 → 현대모비스 → 현대자동차/);
    assert.match(await polaris.innerText(), /동일 품목의 최종 차량 투입 미확인/);
    const tierReview = page.locator("#tier23-review");
    assert.match(await tierReview.innerText(), /55210-P9000[\s\S]*62401-P9000/);
    const pipe = page.locator("#sjg-pipe-review");
    assert.match(await pipe.innerText(), /공급 법인 보류[\s\S]*673\.03억 원[\s\S]*발주·정산[\s\S]*N\/A[\s\S]*실명 경로 집계에서 보류/);
    assert.match(await pipe.getByRole("link", { name: /현대스틸파이프 2025 감사보고서/ }).getAttribute("href"), /rcpNo=20260327000221$/);
    await search.fill("없는 회사");
    assert.equal(await page.locator(".scm-tier-company:visible").count(), 0);
    assert.equal(await overflowInfo(page), "");
    assert.deepEqual(errs, []);
  } finally {
    await ctx.close();
  }
});


test("SCM OpenDART: 현대자동차 표본의 사업보고서와 연결 매출 출처를 표시한다", { skip: SCM_SKIP }, async () => {
  const { page, ctx, errs } = await open(390, "scm-dependence.html?oem=hyundai#opendart");
  try {
    const table = page.getByRole("table", { name: "OpenDART으로 확인한 2025년 공시" });
    await table.waitFor();
    const rows = table.locator("tbody tr");
    assert.equal(await rows.count(), 8);
    const hyundai = rows.filter({ has: page.getByRole("rowheader", { name: "현대자동차", exact: true }) });
    const annual = await hyundai.getByRole("link", { name: "사업보고서", exact: true }).getAttribute("href");
    assert.match(annual, /^https:\/\/dart\.fss\.or\.kr\/dsaf001\/main\.do\?rcpNo=\d{14}$/);
    const verified = page.getByRole("table", { name: "현대자동차 본사 직접 매출 비중" });
    assert.equal(await verified.locator("tbody tr").count(), 2);
    assert.match(await verified.innerText(), /현대모비스[\s\S]*17\.77%[\s\S]*현대위아[\s\S]*9\.62%/);
    const reviewed = page.getByRole("table", { name: "추가 공시 대조 · 5개사" });
    assert.equal(await reviewed.locator("tbody tr").count(), 5);
    assert.match(await reviewed.getByRole("row").filter({ hasText: "한온시스템" }).innerText(), /21\.39%[\s\S]*본사 단독 비중은 N\/A/);
    assert.equal(await overflowInfo(page), "");
    assert.deepEqual(errs, []);
  } finally {
    await ctx.close();
  }
});


test("반도체 영상: 그림을 누르면 재생 창이 열리고 다음 영상과 닫기가 동작한다", async () => {
  const { page, ctx, errs } = await open(390, "videos.html");
  try {
    assert.equal(await overflowInfo(page), "");
    await page.locator("#nano3").click();
    assert.ok(await page.locator("#nano3-view").evaluate(view => view.open));
    await page.locator("#nano3-view .v-next").click();
    await page.locator("#nand-view[open]").waitFor();
    assert.equal(await page.locator("dialog[open]").count(), 1);
    await page.locator("#nand-view .v-close").click();
    assert.equal(await page.locator("dialog[open]").count(), 0);
    assert.deepEqual(errs, []);
  } finally {
    await ctx.close();
  }
});


test("반도체 영상: 위쪽 화면은 단추로 넘어가고 멈출 수 있으며 목록은 옆으로 움직인다", async () => {
  const { page, ctx, errs } = await open(1440, "videos.html");
  try {
    const title = () => page.locator(".v-slide.is-on h2").textContent();
    const first = await title();
    await page.locator(".v-auto").click();
    assert.equal(await page.locator(".v-hero.is-auto").count(), 0);
    await page.locator('.v-ctrl [data-go="1"]').click();
    assert.notEqual(await title(), first);
    await page.locator('.v-ctrl [data-go="-1"]').click();
    assert.equal(await title(), first);
    await page.locator('.v-group:has(#g-zhbm) .v-arrow[data-go="1"]').click();
    await page.waitForFunction(() => document.querySelector(".v-group:has(#g-zhbm) .v-rail").scrollLeft > 100);
    await page.locator(".v-slide.is-on .v-play").click();
    assert.equal(await page.locator("dialog[open]").count(), 1);
    assert.deepEqual(errs, []);
  } finally {
    await ctx.close();
  }
});
