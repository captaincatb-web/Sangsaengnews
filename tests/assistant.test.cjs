// 오른쪽 '질문하기' 사이드바: 준비 중 표시·열고 닫기·답변 흐름(가짜 중계 서버)·HTML 주입 방지·모바일 가로 넘침
const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const SITE = path.resolve(__dirname, "..", process.env.SITE_DIR || "site");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
function serve() {
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      const p = path.join(SITE, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
      fs.readFile(p, (e, b) => { if (e) { rsp.writeHead(404); return rsp.end(); } rsp.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" }); rsp.end(b); });
    }).listen(0, () => res(srv));
  });
}
async function launch() {
  return chromium.launch().catch(() => chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" }));
}

test("질문하기: 주소가 없으면 준비 중, 있으면 답변을 글자로 표시", async () => {
  const srv = await serve();
  const base = `http://localhost:${srv.address().port}/`;
  const browser = await launch();
  try {
    for (const [w, h] of [[1280, 900], [390, 844]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      const errs = [];
      page.on("pageerror", (e) => errs.push(String(e)));
      await page.route(/^https?:\/\/(?!localhost|ask\.test)/, (r) => r.abort());
      let endpoint = "";
      await page.route("**/data/assistant-config.js*", (r) => r.fulfill({
        contentType: "text/javascript", body: `window.ASSISTANT_ENDPOINT=${JSON.stringify(endpoint)};`,
      }));
      await page.goto(base + "companies.html", { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#ask-fab");
      await page.locator("#ask-fab").click();
      await page.waitForSelector("#ask-panel.open");
      assert.match(await page.locator("#ask-log").innerText(), /준비 중/);
      assert.equal(await page.locator("#ask-q").isDisabled(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, true);
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("#ask-fab").getAttribute("aria-expanded"), "false");

      // 가짜 중계 서버로 답변 흐름
      let sent = null;
      let networkFailure = true;
      const model = w === 1280 ? { provider: "groq", model: "openai/gpt-oss-20b" } : { provider: "gemini", model: "gemini-3.1-flash-lite" };
      const label = w === 1280 ? "Groq" : "Gemini";
      endpoint = "https://ask.test";
      await page.route("https://ask.test/ask", async (r) => {
        assert.match(r.request().headers()["content-type"], /^text\/plain/);
        if (networkFailure) return r.abort("connectionfailed");
        sent = JSON.parse(r.request().postData());
        await r.fulfill({ contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ answer: "<img src=x onerror=alert(1)> 답변", ...model }) });
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector("#ask-fab");
      await page.locator("#ask-fab").click();
      await page.fill("#ask-q", "이 화면은 무엇인가요?");
      await page.keyboard.press("Enter");
      await page.waitForSelector(".ask-msg.err");
      assert.match(await page.locator(".ask-msg.err").innerText(), /중계 서버에 연결하지 못했습니다/);
      assert.equal(await page.locator("#ask-q").inputValue(), "이 화면은 무엇인가요?");
      networkFailure = false;
      await page.keyboard.press("Enter");
      await page.waitForSelector(".ask-msg.bot small");
      assert.equal(sent.q, "이 화면은 무엇인가요?");
      assert.ok(sent.page.text.length > 0 && sent.page.text.length <= 6000);
      assert.equal(await page.locator("#ask-log img").count(), 0);  // HTML 로 해석하지 않음
      assert.match(await page.locator("#ask-log").innerText(), /AI 참고 답변/);
      assert.ok((await page.locator(".ask-msg.bot small").innerText()).includes(`${label} · ${model.model}`));
      // 내부 정보가 열려 있으면 전송하지 않음
      sent = null;
      await page.evaluate(() => { window.InternalData = { get: () => ({ secret: 1 }) }; });
      await page.fill("#ask-q", "내부 자료 요약");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
      assert.equal(sent, null);
      assert.match(await page.locator("#ask-log").innerText(), /내부 정보/);
      assert.deepEqual(errs, []);
      await page.close();
    }
    // 내부 정보 도구 화면에는 사이드바가 없음
    const p2 = await browser.newPage();
    await p2.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    await p2.goto(base + "internal-tool.html", { waitUntil: "domcontentloaded" });
    await p2.waitForTimeout(1200);
    assert.equal(await p2.locator("#ask-fab").count(), 0);
  } finally { await browser.close(); srv.close(); }
});
