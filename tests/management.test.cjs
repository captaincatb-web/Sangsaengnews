// 경영분석(구분별 비교): 명단 수(국내 111·글로벌 25)·3단계 필터·기존 업체 비교 화면 유지·모바일 가로 넘침
const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const SITE = path.resolve(__dirname, "..", process.env.SITE_DIR || "site");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const serve = () => new Promise((res) => { const s = http.createServer((q, r) => { const p = path.join(SITE, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(p, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" }); r.end(b); }); }).listen(0, () => res(s)); });
const launch = () => chromium.launch().catch(() => chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" }));

test("경영분석: 3단계 구분 명단과 필터", async () => {
  const roster = JSON.parse(fs.readFileSync(path.join(SITE, "data/biz-roster.json"), "utf8"));
  const all = roster.groups.flatMap((g) => g.items.flatMap((it) => [...it.dom.map((e) => ["dom", e]), ...it.glo.map((e) => ["glo", e])]));
  assert.equal(all.filter(([s]) => s === "dom").length, 111);
  assert.equal(all.filter(([s]) => s === "glo").length, 25);
  assert.equal(new Set(roster.groups.flatMap((g) => g.items.flatMap((it) => [...it.dom, ...it.glo].map((e) => g.g + it.i + e.s)))).size, 55);
  const srv = await serve(), base = `http://localhost:${srv.address().port}/`, browser = await launch();
  try {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      const errs = [];
      page.on("pageerror", (e) => errs.push(String(e)));
      await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
      await page.goto(base + "management.html", { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#pc-tbl tbody tr", { timeout: 15000 });
      assert.match(await page.locator("h1").innerText(), /경영분석/);
      assert.deepEqual(await page.locator("#f-grp option").allInnerTexts(), ["전체", "설비", "부품", "원자재"]);
      await page.selectOption("#f-grp", "설비");
      await page.selectOption("#f-item", "전공정");
      const subs = await page.locator("#f-sub option").allInnerTexts();
      assert.deepEqual(subs, ["전체", "메인설비", "부대설비", "인프라", "계측기"]);
      await page.selectOption("#f-sub", "메인설비");
      const heads = await page.locator("#pc-tbl tr.pc-item th").allInnerTexts();
      assert.deepEqual(heads, ["설비 › 전공정 › 메인설비"]);
      const body = await page.locator("#pc-tbl").innerText();
      for (const n of ["에이치피에스피", "피에스케이", "Applied Materials", "히타치하이테크코리아"]) assert.ok(body.includes(n), n);
      assert.ok(!body.includes("고영테크놀러지"));
      assert.match(page.url(), /s=%EB%A9%94%EC%9D%B8%EC%84%A4%EB%B9%84/);  // 주소에 구분3 유지
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
      assert.deepEqual(errs, []);
      await page.close();
    }
    // 기존 업체 비교 화면은 그대로(구분3 선택 없음)
    const p2 = await browser.newPage();
    await p2.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    await p2.goto(base + "pair-compare.html", { waitUntil: "domcontentloaded" });
    await p2.waitForSelector("#pc-tbl tbody tr", { timeout: 15000 });
    assert.equal(await p2.locator("#f-sub").count(), 0);
    assert.ok((await p2.locator("#pc-tbl tr.pc-item").count()) > 0);
  } finally { await browser.close(); srv.close(); }
});

test("경영분석: 한화비전 검증 실적·엄격 비교·집계 지표", async () => {
  const ov = JSON.parse(fs.readFileSync(path.join(SITE, "data/biz-overrides.json"), "utf8")).companies["한화비전"];
  assert.deepEqual(ov.years.map((y) => [y.y, y.rev, y.op]), [[2023, 10467, 1533], [2024, 12152, 1698], [2025, 13350, 1823]]);
  assert.equal(ov.comparable, false);
  for (const y of ov.years) { assert.ok(y.sources.length && y.sources.every((s) => /^https:\/\//.test(s.url))); assert.ok(y.status); }
  const srv = await serve(), base = `http://localhost:${srv.address().port}/`, browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    await page.goto(base + "management.html", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#pc-tbl tbody tr", { timeout: 15000 });
    await page.selectOption("#f-grp", "부품");
    await page.selectOption("#f-item", "설비부품");
    await page.selectOption("#f-sub", "IT 부품");
    const row = await page.locator("#pc-tbl tbody tr", { hasText: "한화비전" }).first().innerText();
    assert.match(row, /10,467/); assert.match(row, /13,350/); assert.match(row, /1,823/);
    // 지표 표: 가중 영업이익률 = 1823/13350
    const st = await page.locator("#bs-body").innerText();
    assert.match(st, /가중 영업이익률\s+13\.7%/);
    // 엄격 비교: 한화비전 제외 + 사유
    await page.selectOption("#f-basis", "strict");
    assert.match(await page.locator("#pc-tbl").textContent(), /엄격한 동종 사업 비교에서는 제외/);
    assert.match(await page.locator("#pc-miss").innerText(), /한화비전/);
    // 국내/해외·국가 필터
    await page.selectOption("#f-basis", "std");
    await page.selectOption("#f-grp", "");
    await page.selectOption("#f-side", "glo");
    await page.selectOption("#f-ct", "일본");
    const t = await page.locator("#pc-tbl").innerText();
    assert.ok(t.includes("TOKYO ELECTRON") && !t.includes("ASML") && !t.includes("원익아이피에스"));
    assert.match(await page.locator("#bs-body").innerText(), /일본/);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); srv.close(); }
});

test("경영분석: 집계 규칙(가중·평균·중앙값, 같은 실적 1회)", () => {
  const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const rows = [{ key: "A", r: 1000, o: 100 }, { key: "B", r: 100, o: 30 }, { key: "A", r: 1000, o: 100 }];
  const u = rows.filter((x, i) => rows.findIndex((y) => y.key === x.key) === i);
  assert.equal(u.length, 2);
  const w = u.reduce((t, x) => t + x.o, 0) / u.reduce((t, x) => t + x.r, 0) * 100, ms = u.map((x) => x.o / x.r * 100);
  assert.equal(w.toFixed(1), "11.8"); assert.equal((ms.reduce((a, b) => a + b) / ms.length).toFixed(1), "20.0"); assert.equal(median(ms).toFixed(1), "20.0");
  const src = fs.readFileSync(path.join(SITE, "biz-stats.js"), "utf8");
  assert.match(src, /const uniq = /); assert.match(src, /wm: m\(O, Ro\)/);
});
