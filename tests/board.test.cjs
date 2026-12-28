"use strict";
// 의견 게시판: 화면(site/board.*)과 서버 코드(feedback-board/)를 함께 돌려 쓰기 → 확인 → 공개 → 답변 → 삭제를 점검한다. 실제 서버에는 접속하지 않는다.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const SITE = path.join(__dirname, "..", "site"), KEY = "시험용-관리자-키-123456";
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css", ".woff2": "font/woff2" };
let server, base, browser, worker, env;
test.before(async () => {
  const { DatabaseSync } = require("node:sqlite");
  const mod = await import("../feedback-board/src/index.js"); worker = mod.default;
  const db = new DatabaseSync(":memory:");
  const board = new mod.Board({ storage: { sql: { exec: (q, ...v) => { const rows = db.prepare(q).all(...v); return { toArray: () => rows.map((r) => ({ ...r })) }; } } } });
  env = { BOARD_ADMIN_KEY: KEY, REVIEW_FIRST: "1", BOARD: { idFromName: () => 1, get: () => ({ fetch: (u, i) => board.fetch(new Request(u, i)) }) } };
  server = http.createServer((q, r) => { const f = path.join(SITE, decodeURIComponent(new URL(q.url, "http://x").pathname)); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(e ? "" : b); }); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });
async function open(context, hash = "") {
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://*.workers.dev/**", async (route) => {
    const q = route.request();
    const res = await worker.fetch(new Request(q.url(), { method: q.method(), body: q.postData() || undefined, headers: { ...q.headers(), origin: "https://captaincatb-web.github.io" } }), env);
    await route.fulfill({ status: res.status, headers: { ...Object.fromEntries(res.headers), "access-control-allow-origin": "*" }, body: await res.text() });
  });
  await page.goto(base + "board.html" + hash);
  return { page, errors };
}
test("쓰기 → 관리자 확인 → 공개 → 답변 → 본인 삭제", async () => {
  const writer = await browser.newContext(), reader = await browser.newContext(), boss = await browser.newContext();
  const w = await open(writer);
  await w.page.getByText("아직 공개된 글이 없습니다.").waitFor();
  await w.page.getByLabel("내용").fill("연락 주세요 010-1234-5678");
  await w.page.getByRole("button", { name: "의견 올리기" }).click();
  await w.page.getByText("휴대폰 번호로 보이는 숫자가 있습니다").waitFor();
  assert.match(await w.page.getByLabel("내용").inputValue(), /연락 주세요/); // 거절돼도 쓴 내용은 남는다
  await w.page.getByRole("radio", { name: "오류 신고" }).check();
  await w.page.getByLabel("별명").fill("<b>독자</b>");
  await w.page.getByLabel("내용").fill('지도 글자가 겹쳐요 <img src=x onerror="window.hacked=1">');
  await w.page.getByRole("button", { name: "의견 올리기" }).click();
  await w.page.getByText("운영자가 확인하면 공개됩니다.").waitFor();
  await w.page.locator("#bd-mine").getByText("확인 대기").first().waitFor(); // 안내문이 먼저 뜨고 내 글 목록은 뒤따라 그려진다
  const r = await open(reader);
  await r.page.getByText("아직 공개된 글이 없습니다.").waitFor();

  const b = await open(boss, "#admin");
  await b.page.getByLabel("관리자 키").fill("틀린 키");
  await b.page.getByRole("button", { name: "관리 화면 열기" }).click();
  await b.page.getByText("관리자 키가 맞지 않습니다").waitFor();
  await b.page.getByLabel("관리자 키").fill(KEY);
  await b.page.getByRole("button", { name: "관리 화면 열기" }).click();
  await b.page.getByText("확인을 기다리는 글 1건").waitFor();
  assert.equal(await b.page.getByLabel("관리자 키").isVisible(), false);
  await b.page.getByRole("button", { name: "공개하기" }).click();
  await b.page.getByText("확인을 기다리는 글 0건").waitFor();
  await b.page.getByRole("textbox", { name: /글에 답변/ }).fill("고쳤습니다.");
  await b.page.getByRole("button", { name: "답변 저장" }).click();
  await b.page.locator("#bd-admin-list .bd-reply").waitFor();

  await r.page.reload();
  await r.page.locator("#bd-list .bd-reply").waitFor();
  const shown = await r.page.locator("#bd-list").innerText();
  assert.ok(shown.includes("<b>독자</b>") && shown.includes("<img src=x") && shown.includes("고쳤습니다."));
  assert.equal(await r.page.evaluate(() => window.hacked), undefined);
  assert.equal(await r.page.locator("#bd-list img, #bd-list b b").count(), 0);
  assert.equal(await r.page.locator("#bd-mine-card").isVisible(), false); // 다른 사람은 지울 수 없다

  await w.page.reload();
  await w.page.locator("#bd-mine").getByRole("button", { name: "지우기" }).click();
  await w.page.getByRole("button", { name: "한 번 더 누르면 지웁니다" }).click();
  await w.page.getByText("아직 공개된 글이 없습니다.").waitFor();
  assert.deepEqual([...w.errors, ...r.errors, ...b.errors], []);
  await Promise.all([writer.close(), reader.close(), boss.close()]);
});
test("서버에 닿지 않으면 이유를 알려 준다 · 휴대폰에서 넘치지 않는다", async () => {
  for (const [width, colorScheme] of [[320, "light"], [390, "dark"], [768, "light"], [1440, "light"]]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme }), page = await context.newPage();
    await page.route("https://*.workers.dev/**", (r) => r.abort());
    await page.goto(base + "board.html#admin");
    await page.getByText("게시판 서버에 연결하지 못했습니다").waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px 가로 넘침`);
    const small = await page.evaluate(() => [...document.querySelectorAll(".bd-main button, .bd-main input:not([name=site]):not([type=radio]), .bd-kinds span")].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).length);
    assert.equal(small, 0, `${width}px 작은 단추`);
    await context.close();
  }
});
