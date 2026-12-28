"use strict";
// 홈 시작 화면: 처음 한 번만 나오고, 건너뛸 수 있고, 동작 줄이기·저장 막힘에서는 나오지 않는다.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const SITE = path.join(__dirname, "..", "site");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".webp": "image/webp" };
let server, base, browser;
test.before(async () => {
  server = http.createServer((q, r) => { let f = decodeURIComponent(new URL(q.url, "http://x").pathname); if (f === "/") f = "/index.html"; fs.readFile(path.join(SITE, f), (e, b) => { r.writeHead(e ? 404 : 200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(e ? "" : b); }); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });
async function visitor(options = {}, setup) {
  const context = await browser.newContext(options), errors = [];
  await context.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
  if (setup) await context.addInitScript(setup);
  const page = await context.newPage(); page.on("pageerror", (e) => errors.push(e.message));
  return { context, page, errors };
}
const shown = (page) => page.locator(".intro").count();
test("처음에는 나오고 저절로 끝나며, 두 번째부터는 바로 홈이 보인다", async () => {
  const { context, page, errors } = await visitor();
  await page.goto(base);
  assert.equal(await shown(page), 1);
  assert.equal(await page.locator("#home-title").evaluate((e) => !!e.closest("[inert]")), true);
  if (process.env.SHOT) for (let i = 0; i < 6; i++) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOT}-${i}.png` }); }
  await page.locator(".intro").waitFor({ state: "detached", timeout: 12000 });
  assert.equal(await page.evaluate(() => document.querySelectorAll("[inert]").length + (getComputedStyle(document.documentElement).overflow === "hidden" ? 1 : 0)), 0);
  await page.reload();
  assert.equal(await shown(page), 0);
  assert.equal(await page.evaluate(() => document.documentElement.className.includes("intro")), false);
  await page.goto(base + "?intro");
  assert.equal(await shown(page), 1);
  assert.deepEqual(errors, []);
  await context.close();
});
test("건너뛰기·Esc 로 바로 닫힌다 (휴대폰 포함)", async () => {
  for (const [options, close] of [[{ viewport: { width: 390, height: 844 } }, (p) => p.getByRole("button", { name: "건너뛰기" }).click()], [{}, (p) => p.keyboard.press("Escape")]]) {
    const { context, page } = await visitor(options);
    await page.goto(base);
    assert.equal(await page.getByRole("button", { name: "건너뛰기" }).evaluate((e) => e === document.activeElement), true);
    await close(page);
    await page.locator(".intro").waitFor({ state: "detached", timeout: 3000 });
    await context.close();
  }
});
test("동작 줄이기, 주소에 위치가 있을 때, 저장이 막힌 브라우저에서는 나오지 않는다", async () => {
  for (const [options, hash, setup] of [[{ reducedMotion: "reduce" }, ""], [{}, "#content"], [{}, "", () => { Storage.prototype.setItem = () => { throw new Error("막힘"); }; }]]) {
    const { context, page } = await visitor(options, setup);
    await page.goto(base + hash);
    assert.equal(await shown(page), 0);
    await context.close();
  }
});
