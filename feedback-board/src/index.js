/**
 * 의견 게시판 서버 (Cloudflare Worker + Durable Object, 무료 요금제)
 * - 저장: 분류, 별명, 내용, 작성 시각, 답변, 삭제용 표의 해시. IP·이메일·기기 정보는 저장하지 않는다.
 * - 관리 기능은 BOARD_ADMIN_KEY(Worker 비밀값)를 아는 사람만 쓴다. 키가 없거나 짧으면 관리 기능과 글쓰기를 모두 닫는다.
 */
const DEFAULT_ORIGINS = "https://captaincatb-web.github.io";
export const KINDS = ["의견", "오류 신고", "기능 요청", "질문"];
export const LIMIT = { name: 20, text: 1000, reply: 1000, body: 8000, page: 20, perDay: 100, stored: 5000, writesPer10Min: 5, keyFailsPer10Min: 10, mine: 50 };
const MIN_KEY = 12;

export const kstDay = (now) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
const tidy = (v) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(HIDDEN, "").replace(/\n{3,}/g, "\n\n").trim() : "");

/** 공개되면 곤란한 정보. 걸리면 저장하지 않고 이유를 알려 준다. */
export function privateInfo(text) {
  const t = text.normalize("NFKC");
  if (/(?<!\d)\d{6}\s*-\s*[1-8]\d{6}(?!\d)/.test(t)) return "주민등록번호로 보이는 숫자가 있습니다";
  if (/(?<!\d)\d{3}\s*-\s*\d{2}\s*-\s*\d{5}(?!\d)/.test(t)) return "사업자번호로 보이는 숫자가 있습니다";
  if (/(?<!\d)01[016789][\s.-]*\d{3,4}[\s.-]*\d{4}(?!\d)/.test(t)) return "휴대폰 번호로 보이는 숫자가 있습니다";
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(t)) return "이메일 주소가 있습니다";
  return "";
}

export function checkPost(b) {
  const kind = KINDS.includes(b?.kind) ? b.kind : "";
  const name = tidy(b?.name).replace(/\s+/g, " ") || "익명", text = tidy(b?.text);
  if (!kind) return { error: "분류를 골라 주세요" };
  if ([...name].length > LIMIT.name) return { error: `별명은 ${LIMIT.name}자까지 쓸 수 있습니다` };
  if (/관리자|운영자|admin/i.test(name.normalize("NFKC").replace(/\s/g, ""))) return { error: "관리자로 보이는 별명은 쓸 수 없습니다" };
  if ([...text].length < 5) return { error: "내용을 5자 이상 적어 주세요" };
  if ([...text].length > LIMIT.text) return { error: `내용은 ${LIMIT.text}자까지 쓸 수 있습니다` };
  if (/https?:\/\/|www\./i.test(text + name)) return { error: "광고 글을 막기 위해 링크는 쓸 수 없습니다. 화면 이름을 적어 주세요" };
  const found = privateInfo(`${name}\n${text}`);
  return found ? { error: `${found}. 지우고 다시 올려 주세요` } : { kind, name, text };
}

const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const digest = async (v) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
const sameHash = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length); return d === 0; };

/** 저장소. state: 0 확인 대기, 1 공개, 2 숨김 */
export class Board {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, kind TEXT, name TEXT, text TEXT, state INTEGER, hash TEXT, reply TEXT, reply_at INTEGER)");
  }
  rows(q, ...v) { return this.sql.exec(q, ...v).toArray(); }

  add({ kind, name, text, hash, state }, now = Date.now()) {
    const start = Date.parse(kstDay(now) + "T00:00:00+09:00");
    if (this.rows("SELECT COUNT(*) AS n FROM posts WHERE at >= ?", start)[0].n >= LIMIT.perDay) return { error: "오늘 받을 수 있는 글이 모두 찼습니다. 내일 다시 올려 주세요" };
    if (this.rows("SELECT COUNT(*) AS n FROM posts")[0].n >= LIMIT.stored) return { error: "게시판이 가득 찼습니다" };
    if (this.rows("SELECT 1 AS x FROM posts WHERE text = ? AND at > ?", text, now - 86400000).length) return { error: "같은 내용의 글이 이미 있습니다" };
    return { id: this.rows("INSERT INTO posts (at, kind, name, text, state, hash) VALUES (?, ?, ?, ?, ?, ?) RETURNING id", now, kind, name, text, state, hash)[0].id, state };
  }
  list(before, all) {
    const rows = this.rows(`SELECT id, at, kind, name, text, state, reply, reply_at AS replyAt FROM posts WHERE id < ? ${all ? "" : "AND state = 1"} ORDER BY id DESC LIMIT ?`, before || Number.MAX_SAFE_INTEGER, LIMIT.page + 1);
    const posts = rows.slice(0, LIMIT.page);
    const out = { posts: all ? posts : posts.map(({ state, ...p }) => p), more: rows.length > LIMIT.page };
    if (all) out.waiting = this.rows("SELECT COUNT(*) AS n FROM posts WHERE state = 0")[0].n;
    return out;
  }
  mine(items) {
    return items.map(({ id, hash }) => this.rows("SELECT id, at, kind, name, text, state, reply, reply_at AS replyAt FROM posts WHERE id = ? AND hash = ?", id, hash)[0]).filter(Boolean);
  }
  remove(id, hash) { return this.rows("DELETE FROM posts WHERE id = ? AND hash = ? RETURNING id", id, hash).length > 0; }
  manage({ id, action, reply }, now = Date.now()) {
    if (action === "delete") return this.rows("DELETE FROM posts WHERE id = ? RETURNING id", id).length > 0;
    if (action === "reply") return this.rows("UPDATE posts SET reply = ?, reply_at = ? WHERE id = ? RETURNING id", reply || null, reply ? now : null, id).length > 0;
    return this.rows("UPDATE posts SET state = ? WHERE id = ? RETURNING id", action === "show" ? 1 : 2, id).length > 0;
  }
  async fetch(request) {
    const { op, args } = await request.json();
    return Response.json({ value: this[op](...args) });
  }
}

/** 최근 10분 횟수. 메모리에만 두고 저장하지 않는다. */
export function limiter(max, span = 600000) {
  const seen = new Map(); let start = 0;
  return (key, now = Date.now(), add = 1) => {
    if (now - start > span) { seen.clear(); start = now; }
    const n = (seen.get(key) || 0) + add; seen.set(key, n);
    return add ? n > max : n >= max;
  };
}
const writes = limiter(LIMIT.writesPer10Min), fails = limiter(LIMIT.keyFailsPer10Min);
const id = (v) => (Number.isSafeInteger(v) && v > 0 ? v : 0);
const token = (v) => typeof v === "string" && /^[0-9a-f]{32}$/.test(v);

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map((s) => s.trim());
    const origin = request.headers.get("Origin") || "";
    const headers = { "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0], Vary: "Origin", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
    const send = (body, status = 200) => Response.json(body, { status, headers });
    const url = new URL(request.url), path = url.pathname;
    const store = async (op, ...args) => (await (await env.BOARD.get(env.BOARD.idFromName("board")).fetch("https://board/", { method: "POST", body: JSON.stringify({ op, args }) })).json()).value;
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...headers, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "86400" } });

    const key = env.BOARD_ADMIN_KEY || "", open = key.length >= MIN_KEY;
    if (request.method === "GET" && path === "/posts") return send({ open, reviewFirst: env.REVIEW_FIRST !== "0", ...(await store("list", id(Number(url.searchParams.get("before"))), false)) });
    if (request.method !== "POST" || !["/posts", "/mine", "/delete", "/admin/list", "/admin/act"].includes(path)) return send({ error: "없는 주소입니다" }, 404);
    if (!allowed.includes(origin)) return send({ error: "허용하지 않은 사이트입니다" }, 403);
    if (!open) return send({ error: "게시판을 준비하고 있습니다" }, 503);
    const raw = await request.text();
    let b = null;
    if (raw.length <= LIMIT.body) try { b = JSON.parse(raw); } catch { /* 아래에서 거절 */ }
    if (!b || typeof b !== "object") return send({ error: "보낸 내용을 읽지 못했습니다" }, 400);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";

    if (path === "/posts") {
      if (b.site) return send({ id: 0, state: 0 }); // 사람에게 안 보이는 칸을 채우면 자동 등록으로 보고 버린다
      const post = checkPost(b);
      if (post.error) return send(post, 400);
      if (writes(ip)) return send({ error: "짧은 시간에 글을 너무 많이 올렸습니다. 10분 뒤에 다시 올려 주세요" }, 429);
      const secret = hex(crypto.getRandomValues(new Uint8Array(16)));
      const made = await store("add", { ...post, hash: await digest(secret), state: env.REVIEW_FIRST === "0" ? 1 : 0 });
      return made.error ? send(made, 429) : send({ ...made, token: secret }, 201);
    }
    if (path === "/mine") {
      const items = (Array.isArray(b.items) ? b.items : []).slice(-LIMIT.mine).filter((x) => id(x?.id) && token(x?.token));
      return send({ posts: await store("mine", await Promise.all(items.map(async (x) => ({ id: x.id, hash: await digest(x.token) })))) });
    }
    if (path === "/delete") {
      if (!id(b.id) || !token(b.token)) return send({ error: "지울 글을 찾지 못했습니다" }, 400);
      return (await store("remove", b.id, await digest(b.token))) ? send({ ok: true }) : send({ error: "지울 글을 찾지 못했습니다" }, 404);
    }
    // 관리: 키 비교는 해시로 하고, 틀린 횟수를 제한한다
    if (fails(ip, Date.now(), 0)) return send({ error: "관리자 키를 여러 번 틀렸습니다. 10분 뒤에 다시 해 주세요" }, 429);
    const given = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
    if (!sameHash(await digest(given), await digest(encodeURIComponent(key)))) { fails(ip); return send({ error: "관리자 키가 맞지 않습니다" }, 401); }
    if (path === "/admin/list") return send(await store("list", id(b.before), true));
    if (!id(b.id) || !["show", "hide", "delete", "reply"].includes(b.action)) return send({ error: "할 일을 알 수 없습니다" }, 400);
    const reply = tidy(b.reply);
    if ([...reply].length > LIMIT.reply) return send({ error: `답변은 ${LIMIT.reply}자까지 쓸 수 있습니다` }, 400);
    return (await store("manage", { id: b.id, action: b.action, reply })) ? send({ ok: true }) : send({ error: "글을 찾지 못했습니다" }, 404);
  },
};
