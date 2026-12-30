// 경영분석(구분별 비교): 명단 수(국내 773 = 지정 111 + 기업 프로필 662(영업이 끝난 2곳 제외) · 글로벌 25)·3단계 필터·기존 업체 비교 화면 유지·모바일 가로 넘침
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
  assert.equal(all.filter(([s]) => s === "dom").length, 773);
  // 기업 프로필(companies.js) 전체가 들어간다(고객사 삼성전자·SK하이닉스 제외). 프로필에서 온 행은 DART 고유번호가 있다
  const pf = all.filter(([, e]) => e.pf);
  assert.equal(pf.length, 662);
  assert.ok(!all.some(([, e]) => ["파인넥스", "원익테라세미콘"].includes(e.n)));  // 폐업·합병 소멸
  // 이름 표기만 다른 같은 회사가 두 번 들어가지 않는다(분기 자료의 DART 고유번호로 확인)
  const quarters = JSON.parse(fs.readFileSync(path.join(SITE, "data/biz-quarters.json"), "utf8")).rows;
  const names = all.filter(([s]) => s === "dom").map(([, e]) => e.n), codes = all.filter(([s]) => s === "dom").map(([, e]) => e.cc || (quarters[e.n] || {}).c);
  assert.ok(codes.every(Boolean), `고유번호를 모르는 곳: ${names.filter((_, i) => !codes[i])}`);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(names.includes("원익아이피에스") && !names.includes("원익IPS"));
  assert.ok(pf.every(([, e]) => /^\d{8}$/.test(e.cc)));
  assert.ok(!all.some(([, e]) => e.n === "삼성전자"));
  assert.ok(all.some(([, e]) => e.n === "유니락"));
  assert.equal(all.filter(([s]) => s === "glo").length, 25);
  assert.equal(new Set(roster.groups.flatMap((g) => g.items.flatMap((it) => [...it.dom, ...it.glo].map((e) => g.g + it.i + e.s)))).size, 63);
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
      assert.deepEqual(await page.locator("#f-grp option").allInnerTexts(), ["전체", "설비", "부품", "원자재", "기타"]);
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

test("경영분석: 기존 화면 유지 + 한화비전 동일 사업 기준 실적", async () => {
  const ov = JSON.parse(fs.readFileSync(path.join(SITE, "data/biz-overrides.json"), "utf8")).companies["한화비전"];
  assert.deepEqual(ov.years.map((y) => [y.y, y.rev, y.op]), [[2023, 10467, 1533], [2024, 12152, 1698], [2025, 13350, 1823]]);
  for (const y of ov.years) { assert.ok(y.sources.length && y.sources.every((s) => /^https:\/\//.test(s.url))); assert.ok(y.status); }
  const srv = await serve(), base = `http://localhost:${srv.address().port}/`, browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    await page.goto(base + "management.html", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#pc-tbl tbody tr", { timeout: 15000 });
    assert.deepEqual(await page.locator("section.db-card").evaluateAll((s) => s.map((x) => x.id)), ["insight-card", "trend-card", "detail-card", "basis-card"]);
    await page.selectOption("#f-grp", "부품");
    await page.selectOption("#f-item", "설비부품");
    await page.selectOption("#f-sub", "IT 부품");
    const row = await page.locator("#pc-tbl tbody tr", { hasText: "한화비전" }).first().innerText();
    assert.match(row, /10,467/); assert.match(row, /13,350/); assert.match(row, /1,823/);
    assert.match(await page.locator("#pc-tbl").textContent(), /영상보안/);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); srv.close(); }
});

test("연도·분기 실적 화면: 국내 지정·프로필 기업 '23~'25년 · '24.1Q~'26.3Q, 대시보드와 같은 차트", async () => {
  const q = JSON.parse(fs.readFileSync(path.join(SITE, "data/biz-quarters.json"), "utf8"));
  const size = JSON.parse(fs.readFileSync(path.join(SITE, "data/biz-size.json"), "utf8"));
  const regno = JSON.parse(fs.readFileSync(path.join(SITE, "data/biz-regno.json"), "utf8"));
  assert.ok(Object.keys(regno.rows).length >= 700);
  for (const v of Object.values(regno.rows)) assert.match(v, /^\d{3}-\d{2}-\d{5}$/);
  assert.equal(new Set(Object.values(regno.rows)).size, Object.keys(regno.rows).length);  // 다른 회사에 같은 번호가 붙지 않는다
  assert.ok(Object.keys(size.rows).length >= 250);
  for (const z of Object.values(size.rows)) { assert.match(z.size, /^(대기업|중견|중소|외국계)$/); assert.ok(z.size !== "외국계" || (z.parent && z.rcp), JSON.stringify(z)); assert.ok(/^\d{14}$/.test(z.rcp || "") || ["공정위", "중견기업 확인서", "이노비즈", "메인비즈", "벤처기업", "금융위", "운영자 확인"].includes(z.src), JSON.stringify(z)); }
  assert.ok(Object.keys(q.rows).length >= 111);  // 기업 목록이 늘면 함께 늘어난다
  for (const r of Object.values(q.rows)) { assert.equal(r.labels.length, r.sales.length); assert.ok(r.sales.every(Number.isFinite)); assert.ok(r.labels[0] >= "'24.1Q"); assert.notEqual(r.sales[0], 0); }
  const srv = await serve(), base = `http://localhost:${srv.address().port}/`, browser = await launch();
  try {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      const errs = [];
      page.on("pageerror", (e) => errs.push(String(e)));
      await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
      await page.goto(base + "management-quarters.html", { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#qp-tbl tbody tr", { timeout: 15000 });
      assert.match(await page.locator("#year-sub").innerText(), /3년 실적이 모두 있는 \d+곳/);
      assert.match(await page.locator("#q-sub").innerText(), /'24\.1Q~'26\.3Q/);
      assert.match(await page.locator("#year-card .db-strip").innerText(), /2025년/);
      assert.match(await page.locator("#quarter-card .db-strip").innerText(), /'26\.3Q/);
      // 분기 공시가 있는 곳 + 연간 실적만 있는 곳(분기 공시 없음)
      const all = parseInt(await page.locator("#qp-count").innerText(), 10);
      assert.ok(all >= 255, `표 업체 수 ${all}`);
      // 업체별 표와 내려받기: 2026년 분기 매출·영업이익만
      const head = await page.locator("#qp-tbl thead").textContent();
      for (const x of ["'26.1Q", "'26.2Q", "'26.3Q", "'26년 누적", "매출", "영업이익"]) assert.ok(head.includes(x), x);
      assert.doesNotMatch(head, /'2[345]/);
      const ap = q.rows["AP시스템"], of26 = (k) => { const v = ap.labels.flatMap((l, i) => (l.startsWith("'26") ? [ap[k][i]] : [])); return [...v, v.reduce((x, y) => x + y, 0)]; };
      const s26 = of26("sales"), o26 = of26("op"), num = (x) => Number(x.replace(/,/g, ""));
      const row = page.locator('#qp-tbl tr:has(.qp-pick[data-n="AP시스템"])');
      if (w > 640) assert.deepEqual((await row.locator("td").allTextContents()).slice(2).map(num), [...s26, ...o26]);
      else { assert.deepEqual((await row.locator("td b").allTextContents()).map(num), s26); assert.deepEqual((await row.locator("td .qp-o").allTextContents()).map(num), o26); }
      // 휴대폰에서도 분기 매출이 표를 밀지 않고 바로 보인다
      const wrap = await page.locator(".qp-wrap").evaluate((e) => e.scrollWidth - e.clientWidth);
      assert.ok(wrap <= 1, `표 가로 넘침 ${wrap}px (${w}px 화면)`);
      // 사업자등록번호: 표와 내려받기가 자료 값과 같다
      assert.ok((await row.textContent()).includes(regno.rows["AP시스템"]));
      const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#qp-csv")]);
      assert.match(dl.suggestedFilename(), /^업체별_분기실적_2026년_.*\.csv$/);
      const csv = fs.readFileSync(await dl.path(), "utf8").split("\r\n");
      assert.ok(csv[0].startsWith("\ufeff업체,사업자등록번호,구분1,구분2,구분3,기업 규모,2025년 매출(억 원),2026년 1분기 매출(억 원)"));
      assert.ok(!/202[345]년 \d분기/.test(csv[0]));
      assert.equal(csv.length - 1, all);
      assert.ok(csv.some((x) => x.startsWith(`AP시스템,${regno.rows["AP시스템"]},`) && x.includes([...s26, ...o26].join(","))));
      // 대시보드와 같은 배치: 넓은 화면은 연도·분기 카드 2열, 좁은 화면은 '필터' 버튼으로 조건을 펼침
      const [yb, qb] = await Promise.all(["#year-card", "#quarter-card"].map((s) => page.locator(s).boundingBox()));
      if (w > 900) assert.ok(Math.abs(yb.y - qb.y) < 2 && qb.x > yb.x + yb.width - 1); else assert.ok(qb.y > yb.y + yb.height - 1);
      if (!(await page.locator("#f-grp").isVisible())) await page.click("#filter-toggle");
      const cnt = async () => parseInt(await page.locator("#qp-count").innerText(), 10);
      const names = () => page.locator("#qp-tbl .qp-pick").evaluateAll((b) => b.map((x) => x.dataset.n));
      const everyone = await names();
      // 매출액 필터: 3조 원 이상('25년 전사)을 빼면 업체 수가 줄고 이름이 안내된다
      await page.selectOption("#f-rev", "x");
      const kept = await cnt();
      assert.ok(kept > 0 && kept < all, `3조 원 이상 제외 후 ${kept}/${all}`);
      assert.match(await page.locator("#q-body").innerText(), /3조 원 이상 제외: 에이에스엠엘코리아, 삼성전기, 고려아연, 엘지이노텍, 엘지화학/);
      // 구간은 서로 겹치지 않고 합치면 전체가 된다
      const bands = [];
      for (const v of ["5", "4", "3", "2", "1", "0"]) { await page.selectOption("#f-rev", v); bands.push(...await names()); }
      assert.deepEqual([...bands].sort(), [...everyone].sort());
      await page.selectOption("#f-rev", "");
      // 기업 규모 필터: 공시 값과 같고, 대·중견·중소·외국계·미확인을 합치면 전체가 된다
      const sizes = [];
      for (const [v, z] of [["대", "대기업"], ["견", "중견"], ["소", "중소"], ["외", "외국계"], ["0", undefined]]) {
        await page.selectOption("#f-size", v);
        const ns = await names();
        assert.ok(ns.length > 0, z || "미확인");
        assert.ok(ns.every((n) => (size.rows[n] || {}).size === z), z || "미확인");
        sizes.push(...ns);
      }
      assert.deepEqual([...sizes].sort(), [...everyone].sort());
      // 두 조건을 함께 고르면 내려받기에도 함께 적용된다
      await page.selectOption("#f-size", "소"); await page.selectOption("#f-rev", "3");
      const [dl2] = await Promise.all([page.waitForEvent("download"), page.click("#qp-csv")]);
      const csv2 = fs.readFileSync(await dl2.path(), "utf8").split("\r\n").slice(1).map((x) => x.split(","));
      assert.equal(csv2.length, await cnt());
      assert.ok(csv2.length > 0 && csv2.every((c) => c[5] === "중소" && +c[6] >= 1000 && +c[6] < 3000));
      await page.selectOption("#f-size", ""); await page.selectOption("#f-rev", "");
      await page.selectOption("#f-grp", "부품");
      await page.selectOption("#f-item", "설비부품");
      await page.click('.qp-pick[data-n="한화비전"]');
      assert.equal(await page.locator("#f-co").inputValue(), "한화비전");
      assert.match(await page.locator("#year-body").innerText(), /1,823억/);
      assert.match(await page.locator("#q-body").innerText(), /흡수합병/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
      assert.deepEqual(errs, []);
      await page.close();
    }
  } finally { await browser.close(); srv.close(); }
});

test("8그룹 · 모아팹 기관: 1월 자료 14곳 그대로 + 이후 변경 표시", async () => {
  const d = JSON.parse(fs.readFileSync(path.join(SITE, "data/moafab.json"), "utf8"));
  assert.equal(d.institutions.length, 14);
  assert.equal(d.basis, "26.1월");
  const kanc = d.institutions.find((x) => x.title === "한국나노기술원");
  const director = kanc.items.find((i) => i.k === "기관장");
  assert.deepEqual(director.original_v, ["박노재 원장"]);
  assert.match(director.v[0], /변대석/);
  assert.ok(director.changed_lines.includes(0));
  assert.ok(kanc.updates.some((u) => /변대석/.test(u.text)));
  for (const x of d.institutions) for (const u of x.updates) assert.match(u.src, /^https?:\/\//);
  for (const x of d.institutions) for (const p of x.images) assert.ok(fs.existsSync(path.join(SITE, p.src)), p.src);
  const srv = await serve(), base = `http://localhost:${srv.address().port}/`, browser = await launch();
  try {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      const errs = [];
      page.on("pageerror", (e) => errs.push(String(e)));
      await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
      await page.goto(base + "moafab.html", { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".mf-card", { timeout: 15000 });
      assert.equal(await page.locator(".mf-card").count(), 14);
      assert.equal(await page.locator("#mf-table tbody tr").count(), 14);
      assert.ok((await page.locator("#mf-8 .mf-dl .mf-changed").allTextContents()).some((text) => /변대석/.test(text)));
      assert.match(await page.locator("#mf-8 .mf-upd").innerText(), /변대석[\s\S]*박노재 원장/);
      assert.match(await page.locator("#mf-8").innerText(), /모아팹 참여/);
      assert.match(await page.locator("#mf-5").innerText(), /정정[\s\S]*58명/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
      assert.deepEqual(errs, []);
      await page.close();
    }
  } finally { await browser.close(); srv.close(); }
});
