/**
 * 방문자 집계 서버 (Cloudflare Worker + Durable Object, 무료 요금제)
 * - 날짜·화면별 횟수만 저장한다. IP·쿠키·기기 정보·유입 경로는 저장하지 않는다.
 * - '방문자'는 브라우저가 "오늘 처음"이라고 알려 준 횟수다(하루·브라우저 단위). 같은 사람이 기기를 바꾸면 따로 센다.
 */
const DEFAULT_ORIGINS = "https://captaincatb-web.github.io";
const LIMIT = { perIpPerMinute: 120, dailyHits: 25000, pagesPerDay: 300 }; // 회사망은 여러 명이 IP 하나를 쓰므로 넉넉히 둔다
const SITES = { Sangsaengnews: "info", "sobujang-news": "news" };
const PATH = /^\/(Sangsaengnews|sobujang-news)\/((?:[a-z0-9-]{1,40}\/)?(?:[a-z0-9-]{1,60}\.html)?)$/;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|curl|python|wget/i;
const DAY = 86400000;

export const kstDay = (now) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);

export function parseHit(text) {
  let b;
  try { b = JSON.parse(text); } catch { return null; }
  const m = typeof b?.p === "string" && b.p.length <= 150 && PATH.exec(b.p);
  if (!m) return null;
  return { site: SITES[m[1]], page: `/${m[1]}/${m[2].replace(/(^|\/)index\.html$/, "$1")}`, a: b.a === 1 ? 1 : 0, s: b.s === 1 ? 1 : 0 };
}

/** 저장소. sql.exec(쿼리, ...값).toArray() 만 쓴다. */
export class Counter {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS days (day TEXT, scope TEXT, views INTEGER, visitors INTEGER, PRIMARY KEY (day, scope)) WITHOUT ROWID");
    this.sql.exec("CREATE TABLE IF NOT EXISTS pages (day TEXT, page TEXT, views INTEGER, PRIMARY KEY (day, page)) WITHOUT ROWID");
  }

  hit({ site, page, a, s }, now = Date.now()) {
    const day = kstDay(now);
    const today = this.sql.exec("SELECT views FROM days WHERE day = ? AND scope = 'all'", day).toArray()[0];
    if (today && today.views >= LIMIT.dailyHits) return false;
    const add = "INSERT INTO days VALUES (?, ?, 1, ?) ON CONFLICT (day, scope) DO UPDATE SET views = views + 1, visitors = visitors + excluded.visitors";
    this.sql.exec(add, day, "all", a);
    this.sql.exec(add, day, site, s);
    const known = this.sql.exec("SELECT 1 AS x FROM pages WHERE day = ? AND page = ?", day, page).toArray().length;
    if (known || this.sql.exec("SELECT COUNT(*) AS n FROM pages WHERE day = ?", day).toArray()[0].n < LIMIT.pagesPerDay)
      this.sql.exec("INSERT INTO pages VALUES (?, ?, 1) ON CONFLICT (day, page) DO UPDATE SET views = views + 1", day, page);
    return true;
  }

  stats(now = Date.now(), span = 30) {
    const from = kstDay(now - (span - 1) * DAY);
    const total = {};
    for (const r of this.sql.exec("SELECT scope, SUM(views) AS views, SUM(visitors) AS visitors, MIN(day) AS since FROM days GROUP BY scope").toArray())
      total[r.scope] = { views: r.views, visitors: r.visitors, since: r.since };
    return {
      today: kstDay(now), from, total,
      days: this.sql.exec("SELECT day, scope, views, visitors FROM days WHERE day >= ? ORDER BY day", from).toArray(),
      pages: this.sql.exec("SELECT page, SUM(views) AS views FROM pages WHERE day >= ? GROUP BY page ORDER BY views DESC, page LIMIT 40", from).toArray(),
    };
  }

  async fetch(request) {
    if (request.method === "POST") return Response.json({ ok: this.hit(await request.json()) });
    return Response.json(this.stats());
  }
}

const recent = new Map(); // IP별 최근 1분 횟수. 메모리에만 두고 저장하지 않는다
let windowStart = 0;
export function tooMany(ip, now = Date.now()) {
  if (now - windowStart > 60000) { recent.clear(); windowStart = now; }
  const n = (recent.get(ip) || 0) + 1;
  recent.set(ip, n);
  return n > LIMIT.perIpPerMinute;
}

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map((s) => s.trim());
    const origin = request.headers.get("Origin") || "";
    const headers = { "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0], Vary: "Origin", "Cache-Control": "no-store" };
    const path = new URL(request.url).pathname;
    const store = () => env.COUNTER.get(env.COUNTER.idFromName("site"));
    if (request.method === "GET" && path === "/stats") {
      const r = await store().fetch("https://counter/stats");
      return new Response(r.body, { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
    }
    if (request.method !== "POST" || path !== "/hit") return new Response(null, { status: 404, headers });
    if (!allowed.includes(origin)) return new Response(null, { status: 403, headers });
    const text = await request.text();
    const hit = text.length <= 300 && parseHit(text);
    if (!hit) return new Response(null, { status: 400, headers });
    if (BOT.test(request.headers.get("User-Agent") || "bot")) return new Response(null, { status: 204, headers });
    if (tooMany(request.headers.get("CF-Connecting-IP") || "unknown")) return new Response(null, { status: 429, headers });
    await store().fetch("https://counter/hit", { method: "POST", body: JSON.stringify(hit) });
    return new Response(null, { status: 204, headers });
  },
};
