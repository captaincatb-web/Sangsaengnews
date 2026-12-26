// node visit-counter/test.mjs — 네트워크 없이 집계 규칙 점검(실제 SQLite 사용)
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { Counter, kstDay, parseHit, tooMany } from "./src/index.js";

const memory = () => {
  const db = new DatabaseSync(":memory:");
  return { storage: { sql: { exec: (q, ...v) => { const rows = db.prepare(q).all(...v); return { toArray: () => rows.map((r) => ({ ...r })) }; } } } };
};
assert.equal(kstDay(Date.parse("2026-12-26T14:59:59Z")), "2026-12-26");
assert.equal(kstDay(Date.parse("2026-12-26T15:00:00Z")), "2026-12-27"); // 한국 시간 자정에 날짜가 바뀐다

assert.deepEqual(parseHit('{"p":"/Sangsaengnews/index.html","a":1,"s":1}'), { site: "info", page: "/Sangsaengnews/", a: 1, s: 1 });
assert.equal(parseHit('{"p":"/sobujang-news/news/2026-12-24.html"}').page, "/sobujang-news/news/2026-12-24.html");
for (const p of ["/other/", "/Sangsaengnews/<script>", "/Sangsaengnews/../x", "/Sangsaengnews/a.html?q=비밀", "https://x/Sangsaengnews/"])
  assert.equal(parseHit(JSON.stringify({ p })), null, p);
assert.equal(parseHit("x"), null);
assert.equal(parseHit('{"p":"/Sangsaengnews/","a":999}').a, 0); // 한 번에 1명만

const now = Date.parse("2026-12-26T03:00:00Z"), c = new Counter(memory());
c.hit(parseHit('{"p":"/Sangsaengnews/","a":1,"s":1}'), now - 86400000);
c.hit(parseHit('{"p":"/Sangsaengnews/","a":1,"s":1}'), now);
c.hit(parseHit('{"p":"/Sangsaengnews/guide.html"}'), now);
c.hit(parseHit('{"p":"/sobujang-news/","s":1}'), now); // 같은 사람이 뉴스레터로 이동: 전체 방문자는 그대로
c.hit(parseHit('{"p":"/Sangsaengnews/","a":1,"s":1}'), now - 40 * 86400000);
const s = c.stats(now);
assert.deepEqual(s.total.all, { views: 5, visitors: 3, since: "2026-11-16" });
assert.deepEqual(s.days.filter((d) => d.day === "2026-12-26"), [
  { day: "2026-12-26", scope: "all", views: 3, visitors: 1 }, { day: "2026-12-26", scope: "info", views: 2, visitors: 1 }, { day: "2026-12-26", scope: "news", views: 1, visitors: 1 }]);
assert.equal(s.pages[0].page, "/Sangsaengnews/"); assert.equal(s.pages[0].views, 2); // 30일 밖은 제외

const env = { COUNTER: { idFromName: () => 1, get: () => ({ fetch: (u, i) => c.fetch(new Request(u, i)) }) } };
const post = (h, body = '{"p":"/Sangsaengnews/","a":1,"s":1}') => worker.fetch(new Request("https://w/hit", { method: "POST", body, headers: { Origin: "https://captaincatb-web.github.io", "User-Agent": "Mozilla/5.0", ...h } }), env);
const views = () => c.stats().total.all.views;
let v = views();
assert.equal((await post({})).status, 204); assert.equal(views(), v + 1);
assert.equal((await post({ Origin: "https://evil.example" })).status, 403);
assert.equal((await post({}, "{}")).status, 400);
await post({ "User-Agent": "Googlebot/2.1" }); assert.equal(views(), v + 1); // 검색 로봇은 세지 않는다
const g = await worker.fetch(new Request("https://w/stats"), env);
assert.equal(g.headers.get("Access-Control-Allow-Origin"), "https://captaincatb-web.github.io");
assert.ok((await g.json()).total.all.views > 0);
for (let i = 0; i < 120; i++) assert.equal(tooMany("ip"), false);
assert.equal(tooMany("ip"), true);
console.log("방문자 집계 규칙 점검 통과");
