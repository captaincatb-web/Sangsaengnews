// node feedback-board/test.mjs — 네트워크 없이 게시판 규칙 점검(실제 SQLite 사용)
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { Board, LIMIT, checkPost, limiter, privateInfo } from "./src/index.js";

export const memory = () => {
  const db = new DatabaseSync(":memory:");
  return { storage: { sql: { exec: (q, ...v) => { const rows = db.prepare(q).all(...v); return { toArray: () => rows.map((r) => ({ ...r })) }; } } } };
};
const KEY = "시험용-관리자-키-123456";
export const makeEnv = (over = {}) => { const board = new Board(memory()); return { BOARD_ADMIN_KEY: KEY, REVIEW_FIRST: "1", BOARD: { idFromName: () => 1, get: () => ({ fetch: (u, i) => board.fetch(new Request(u, i)) }) }, ...over }; };
let ip = 0;
const call = async (env, path, body, h = {}) => {
  const r = await worker.fetch(new Request("https://w" + path, { method: body === undefined ? "GET" : "POST", body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body), headers: { Origin: "https://captaincatb-web.github.io", "CF-Connecting-IP": `ip${++ip}`, ...h } }), env);
  return { status: r.status, headers: r.headers, ...(await r.json()) };
};
const admin = { Authorization: "Bearer " + encodeURIComponent(KEY) };
const good = { kind: "의견", name: "반도체팬", text: "공정 지도가 보기 좋습니다." };

// 공개되면 안 되는 정보·광고·사칭
for (const t of ["010-1234-5678", "01012345678", "０１０-1234-5678", "a@b.co.kr", "123-45-67890", "900101-1234567"]) assert.ok(privateInfo(t), t);
for (const t of ["2025년 매출 1,234억 원", "종목코드 005930", "2026-12-26 기준", "전년 대비 12.3%"]) assert.equal(privateInfo(t), "", t);
for (const bad of [{ kind: "광고" }, { text: "짧다" }, { text: "가".repeat(1001) }, { name: "가".repeat(21) }, { name: "관 리 자" }, { text: "여기 보세요 https://x.y" }, { name: "010-1234-5678" }, { text: null }]) assert.ok(checkPost({ ...good, ...bad }).error, JSON.stringify(bad));
assert.equal(checkPost({ ...good, name: " " }).name, "익명");
assert.equal(checkPost({ ...good, text: "줄\u202e바꿈\r\n\n\n\n시험" }).text, "줄바꿈\n\n시험");

// 확인 후 공개
const env = makeEnv();
const made = await call(env, "/posts", good);
assert.equal(made.status, 201); assert.equal(made.state, 0); assert.match(made.token, /^[0-9a-f]{32}$/);
assert.deepEqual((await call(env, "/posts")).posts, []); // 확인 전에는 아무에게도 안 보인다
assert.equal((await call(env, "/mine", { items: [made] })).posts[0].text, good.text); // 쓴 사람은 본다
assert.deepEqual((await call(env, "/mine", { items: [{ id: made.id, token: "0".repeat(32) }] })).posts, []);
assert.equal((await call(env, "/posts", good)).status, 429); // 같은 글 반복
assert.equal((await call(env, "/admin/list", {})).status, 401);
assert.equal((await call(env, "/admin/act", { id: made.id, action: "show" }, { Authorization: "Bearer x" })).status, 401);
assert.equal((await call(env, "/admin/list", {}, admin)).waiting, 1);
assert.equal((await call(env, "/admin/act", { id: made.id, action: "show" }, admin)).ok, true);
assert.equal((await call(env, "/admin/act", { id: made.id, action: "reply", reply: "고맙습니다." }, admin)).ok, true);
const shown = (await call(env, "/posts")).posts;
assert.equal(shown[0].reply, "고맙습니다."); assert.ok(!("hash" in shown[0]) && !("state" in shown[0]));
assert.equal((await call(env, "/admin/act", { id: made.id, action: "hide" }, admin)).ok, true);
assert.equal((await call(env, "/posts")).posts.length, 0);
assert.equal((await call(env, "/admin/act", { id: made.id, action: "drop" }, admin)).status, 400);

// 본인 삭제
assert.equal((await call(env, "/delete", { id: made.id, token: "0".repeat(32) })).status, 404);
assert.equal((await call(env, "/delete", made)).ok, true);
assert.equal((await call(env, "/delete", made)).status, 404);

// 거절: 다른 사이트, 큰 본문, 깨진 본문, 없는 주소, 자동 등록 칸
assert.equal((await call(env, "/posts", good, { Origin: "https://evil.example" })).status, 403);
assert.equal((await call(env, "/posts", "x".repeat(9000))).status, 400);
assert.equal((await call(env, "/posts", "{")).status, 400);
assert.equal((await call(env, "/nope", {})).status, 404);
assert.equal((await call(env, "/posts", { ...good, site: "spam" })).id, 0);
assert.equal((await call(env, "/admin/list", {}, admin)).posts.length, 0);
const pre = await worker.fetch(new Request("https://w/admin/list", { method: "OPTIONS", headers: { Origin: "https://captaincatb-web.github.io" } }), env);
assert.equal(pre.status, 204); assert.match(pre.headers.get("Access-Control-Allow-Headers"), /Authorization/);

// 관리자 키가 없거나 짧으면 글쓰기도 닫는다
for (const k of [undefined, "short"]) { const e = makeEnv({ BOARD_ADMIN_KEY: k }); assert.equal((await call(e, "/posts")).open, false); assert.equal((await call(e, "/posts", good)).status, 503); }
// 바로 공개로 바꾼 경우
const live = makeEnv({ REVIEW_FIRST: "0" }); await call(live, "/posts", good); assert.equal((await call(live, "/posts")).posts.length, 1);

// 횟수 제한과 쪽 넘김
const many = makeEnv({ REVIEW_FIRST: "0" });
for (let i = 0; i < 25; i++) assert.equal((await call(many, "/posts", { ...good, text: `${i}번째 의견입니다` })).status, 201);
const p1 = await call(many, "/posts"), p2 = await call(many, "/posts?before=" + p1.posts.at(-1).id);
assert.equal(p1.posts.length, 20); assert.equal(p1.more, true); assert.equal(p2.posts.length, 5); assert.equal(p2.more, false);
for (let i = 25; i < LIMIT.perDay; i++) await call(many, "/posts", { ...good, text: `${i}번째 의견입니다` });
assert.equal((await call(many, "/posts", { ...good, text: "하루 한도를 넘는 글" })).status, 429);
const same = { "CF-Connecting-IP": "one" }, e2 = makeEnv(); let last;
for (let i = 0; i < 6; i++) last = await call(e2, "/posts", { ...good, text: `한 사람 ${i}번째` }, same);
assert.equal(last.status, 429);
for (let i = 0; i < 10; i++) await call(e2, "/admin/list", {}, { ...same, Authorization: "Bearer no" });
assert.equal((await call(e2, "/admin/list", {}, { ...same, ...admin })).status, 429); // 틀린 뒤에는 맞는 키도 잠시 막는다
const l = limiter(1, 1000); assert.equal(l("a", 5000), false); assert.equal(l("a", 5001), true); assert.equal(l("a", 7000), false);
console.log("의견 게시판 규칙 점검 통과");
