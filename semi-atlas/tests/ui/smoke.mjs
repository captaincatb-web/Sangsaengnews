// 화면 점검: 9개 메뉴 + 상세·검색을 실제 브라우저로 열어 오류·핵심 요소·접근성(axe)을 확인한다.
// 사용: npm run build && npm run test:ui   (vite preview 를 자동으로 띄움)
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
const SHOT = process.env.SHOT_DIR;
if (SHOT) mkdirSync(SHOT, { recursive: true });

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"], { stdio: "pipe" });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error("preview 시작 실패")), 20000);
  server.stdout.on("data", (d) => { if (String(d).includes(String(PORT))) { clearTimeout(t); res(); } });
});

const CASES = [
  ["overview", "#/", ["반도체 공급망 한눈에 보기", "관계 유형 × 상태", "TRACK 01"]],
  ["equipment-tree", "#/equipment?id=EQ-ETCH", ["설비·부품 공급망", "식각 장비", "설비 구성 모듈"]],
  ["equipment-graph", "#/equipment?view=graph&id=EQ-ETCH-DIEL", ["공정·모듈·부품·기업"]],
  ["equipment-models", "#/equipment?id=EQ-LITHO-EUV", ["실제 설비 모델", "TWINSCAN NXE:3800E"]],
  ["model-detail", "#/item/EM-LAM-KIYO-G", ["Kiyo G Series", "제조사 공식 제품 페이지", "모델 적용 확인 부품"]],
  ["part-verified", "#/equipment?axis=part&id=PT-CE-ESC", ["세라믹 정전척", "근거"]],
  ["equipment-part", "#/equipment?axis=part&id=PT-CH-ESC", ["정전척", "이 부품이 쓰이는 공정"]],
  ["equipment-matrix", "#/equipment?view=matrix", ["Equipment–Part Matrix"]],
  ["equipment-table", "#/equipment?view=table", ["기업–품목 관계", "CSV", "Excel"]],
  ["materials", "#/materials?id=MT-GS-NF3", ["소재·원자재 공급망", "삼불화질소"]],
  ["materials-raw", "#/materials?view=graph&id=RM-FLUOR", ["형석"]],
  ["companies", "#/companies", ["기업 탐색", "식별 상태"]],
  ["company-verified", "#/search?q=원익QnC", ["원익QnC"]],
  ["company-detail", "#/companies/CO-0001", ["기업 정보", "생산·서비스 품목"]],
  ["network", "#/network?id=PT-CH-ESC", ["공급망 네트워크", "중심: 정전척"]],
  ["map", "#/map", ["글로벌 공급망 지도", "국가별 시설 수"]],
  ["technology", "#/technology", ["기술별 공급망", "HBM"]],
  ["risk", "#/risk", ["공급망 위험 신호", "품목별 집중도"]],
  ["sources", "#/sources", ["출처·수집·품질", "확보 vs 검증", "수집 기록"]],
  ["search-esc", "#/search?q=ESC", ["정전척"]],
  ["search-ko", "#/search?q=정전척", ["정전척"]],
  ["search-company", "#/search?q=Lam Research", ["Lam Research"]],
];

// 프로젝트의 Playwright 버전에 맞는 브라우저가 없으면 PW_CHROMIUM(또는 시스템 기본 경로)을 쓴다
const browser = await chromium.launch().catch(() => chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" }));
let fail = 0;
const results = [];
for (const vp of [{ name: "desktop", width: 1440, height: 900 }, { name: "mobile", width: 390, height: 844 }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  for (const [name, path, texts] of CASES) {
    if (vp.name === "mobile" && !["overview", "equipment-tree", "companies", "map", "sources"].includes(name)) continue;
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);
    const body = await page.locator("main").innerText().catch(() => "");
    const missing = texts.filter((t) => !body.includes(t));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    let axe = [];
    if (vp.name === "desktop") {
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).disableRules(["region"]).analyze();
      axe = r.violations.filter((v) => ["serious", "critical"].includes(v.impact)).map((v) => `${v.id}(${v.nodes.length})`);
    }
    const ok = !errors.length && !missing.length && overflow <= 1 && !axe.length;
    if (!ok) fail++;
    results.push({ vp: vp.name, name, ok, errors: errors.slice(0, 3), missing, overflow, axe });
    if (SHOT) await page.screenshot({ path: `${SHOT}/${vp.name}-${name}.png`, fullPage: false });
    await page.close();
  }
  await ctx.close();
}
// 상호작용: 교차 필터·그래프 노드 탐색·빈 상태·렌더링 시간
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const check = (name, ok, info = {}) => { results.push({ vp: "desktop", name, ok, ...info }); if (!ok) fail++; };
  await page.goto(BASE + "#/companies", { waitUntil: "networkidle" });
  const before = await page.locator("text=/^[0-9,]+건$/").first().innerText();
  await page.getByRole("list", { name: "국가 교차 필터" }).getByRole("button").filter({ hasText: "한국" }).click();
  const after = await page.locator("text=/^[0-9,]+건$/").first().innerText();
  const trackAfter = await page.getByRole("list", { name: "분야 교차 필터" }).innerText();
  check("cross-filter", before !== after, { before, after, trackAfter: trackAfter.slice(0, 60) });
  // 드릴다운: 트리에서 하위 설비 선택 → 상세 갱신
  await page.goto(BASE + "#/equipment?id=EQ-ETCH", { waitUntil: "networkidle" });
  await page.getByRole("tree", { name: "설비 분류 트리" }).getByRole("button", { name: /^절연막 식각 장비/ }).click();
  check("drill-down", (await page.locator("main").innerText()).includes("Dielectric Etch Tool") && page.url().includes("EQ-ETCH-DIEL"));
  // 그래프 렌더링 시간과 노드 탭
  const t0 = Date.now();
  await page.goto(BASE + "#/network?id=PT-CH-ESC", { waitUntil: "networkidle" });
  await page.getByRole("radio", { name: "2단계" }).or(page.getByRole("button", { name: "2단계" })).click();
  await page.waitForTimeout(300);
  const ms = Date.now() - t0;
  const box = await page.getByRole("img", { name: "공급망 네트워크 그래프" }).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(300);
  const panel = await page.locator("main").innerText();
  check("graph-render-time", ms < 4000, { ms });
  check("graph-node-tap", !panel.includes("그래프에서 노드를 누르세요"));
  // 빈 데이터·오류 상태
  await page.goto(BASE + "#/item/EQ-NOPE", { waitUntil: "networkidle" });
  check("empty-state", (await page.locator("main").innerText()).includes("찾을 수 없습니다"));
  await page.goto(BASE + "#/search?q=zzzxxq", { waitUntil: "networkidle" });
  check("empty-search", (await page.locator("main").innerText()).includes("결과가 없습니다"));
  // 출처 링크: 관계의 출처 → Data Sources 해당 행
  await page.goto(BASE + "#/item/EQ-ETCH-DIEL", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Georgetown CSET (Emerging Technology Observatory)" }).first().click();
  await page.waitForTimeout(300);
  check("source-link", page.url().includes("sources") && (await page.locator("#SRC-CSET").count()) === 1);
  await ctx.close();
}
// 본 사이트와 같은 틀: 머리글 메뉴가 홈과 같고, 화면 모드가 함께 바뀌며, 어두운 화면·휴대폰에서도 접근성 오류가 없다
{
  const home = readFileSync(new URL("../../../site/index.html", import.meta.url), "utf8");
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const page = await ctx.newPage();
  const check = (name, ok, info = {}) => { results.push({ vp: "desktop", name, ok, ...info }); if (!ok) fail++; };
  await page.goto(BASE, { waitUntil: "networkidle" });
  const read = (sel) => [...document.querySelectorAll(sel)].map((e) => e.textContent.trim());
  const here = await page.evaluate(read, "header.krds-header nav a, header.krds-header nav summary");
  const there = await page.evaluate(([html, sel]) => [...new DOMParser().parseFromString(html, "text/html").querySelectorAll(sel)].map((e) => e.textContent.trim()), [home, "header.krds-header nav a, header.krds-header nav summary"]);
  check("site-header", here.length > 10 && here.join("|") === there.join("|"));
  check("site-current", (await page.locator('header.krds-header nav a[aria-current="page"]').allTextContents()).join() === "SEMI ATLAS");
  const bg = () => page.evaluate(() => getComputedStyle(document.querySelector(".card")).backgroundColor);
  const light = await bg();
  await page.getByRole("button", { name: "색상 모드 전환" }).click();
  await page.waitForTimeout(900);
  check("site-theme", light !== (await bg()));
  for (const path of ["#/", "#/companies", "#/risk", "#/sources", "#/equipment?id=EQ-ETCH"]) {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    check(`dark ${path}`, !r.violations.length, { axe: r.violations.map((v) => `${v.id}(${v.nodes.length})`) });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "목차" }).click();
  const boxes = await page.locator(".atlas-side .db-nav a").evaluateAll((e) => e.map((x) => x.getBoundingClientRect()).map((r) => [r.left, r.top, r.right]));
  check("mobile-menu-list", boxes.length === 9 && boxes.every((b, i) => b[2] <= 270 && b[0] === boxes[0][0] && (!i || b[1] > boxes[i - 1][1])), { boxes });
  await page.getByRole("navigation", { name: "SEMI ATLAS 메뉴" }).getByRole("link", { name: "글로벌 지도" }).click();
  check("mobile-menu", page.url().endsWith("#/map") && !(await page.getByRole("navigation", { name: "SEMI ATLAS 메뉴" }).isVisible()));
  await ctx.close();
}
// 다운로드 동작 확인(CSV)
{
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(BASE + "#/companies", { waitUntil: "networkidle" });
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "CSV" }).click()]);
  const ok = dl.suggestedFilename().endsWith(".csv");
  results.push({ vp: "desktop", name: "csv-download", ok, file: dl.suggestedFilename() });
  if (!ok) fail++;
  const [dx] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Excel" }).click()]);
  const okx = dx.suggestedFilename().endsWith(".xlsx");
  results.push({ vp: "desktop", name: "xlsx-download", ok: okx, file: dx.suggestedFilename() });
  if (!okx) fail++;
  await ctx.close();
}
await browser.close();
server.kill();
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.vp} ${r.name}${r.ok ? (r.ms ? ` (${r.ms}ms)` : "") : " " + JSON.stringify(r)}`);
console.log(`\n${results.length - fail}/${results.length} 통과`);
process.exit(fail ? 1 : 0);
