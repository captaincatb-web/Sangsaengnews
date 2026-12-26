/* 의견 게시판 화면. 서버: feedback-board/. 받은 글은 모두 글자로만 그린다(HTML 로 해석하지 않음). */
(() => {
  "use strict";
  const ENDPOINT = "https://sobujang-board.captaincatb.workers.dev";
  const MINE = "sobujang:board-mine", KEY = "sobujang:board-admin", MAX = 1000;
  const STATE = ["확인 대기", "공개", "숨김"];
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const when = (ms) => new Date(ms).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric" });
  const say = (id, text, bad) => { $(id).textContent = text; $(id).classList.toggle("bad", !!bad); };
  const readMine = () => { try { const v = JSON.parse(localStorage.getItem(MINE) || "[]"); return Array.isArray(v) ? v : []; } catch (error) { return []; } };
  const saveMine = (v) => { try { localStorage.setItem(MINE, JSON.stringify(v.slice(-50))); return true; } catch (error) { return false; } };
  let adminKey = "", last = 0, reviewFirst = true;
  try { adminKey = sessionStorage.getItem(KEY) || ""; } catch (error) { /* 저장이 막히면 매번 입력 */ }

  async function call(path, body, admin) {
    const options = { signal: AbortSignal.timeout(15000), headers: {} };
    if (body) { options.method = "POST"; options.body = JSON.stringify(body); options.headers["Content-Type"] = "application/json"; }
    if (admin) options.headers.Authorization = "Bearer " + encodeURIComponent(adminKey);
    let response, data;
    try { response = await fetch(ENDPOINT + path, options); data = await response.json(); }
    catch (error) { throw new Error("게시판 서버에 연결하지 못했습니다. 회사망에서 막힐 수 있으니 휴대폰이나 다른 인터넷에서 다시 열어 주세요."); }
    if (!response.ok) throw Object.assign(new Error((data && data.error) || "처리하지 못했습니다. 잠시 뒤 다시 해 주세요."), { status: response.status });
    return data;
  }

  function item(post, showState) {
    const li = el("li", "bd-post"), meta = el("p", "bd-meta");
    meta.append(el("span", "bd-tag", post.kind), el("b", "", post.name), el("span", "", when(post.at)));
    if (showState) meta.append(el("span", "", STATE[post.state]));
    li.append(meta, el("p", "bd-text", post.text));
    if (post.reply) { const box = el("div", "bd-reply"); box.append(el("b", "", "운영자 답변"), el("p", "", post.reply)); li.append(box); }
    return li;
  }
  function button(text, act) {
    const b = el("button", "bd-btn small", text); b.type = "button";
    b.addEventListener("click", async () => { b.disabled = true; try { await act(b); } finally { b.disabled = false; } });
    return b;
  }
  // 지우기는 한 번 더 눌러야 실행된다
  function confirmButton(text, act) {
    let armed = 0;
    return button(text, async (b) => {
      if (Date.now() - armed > 5000) { armed = Date.now(); b.textContent = "한 번 더 누르면 지웁니다"; setTimeout(() => { b.textContent = text; }, 5000); return; }
      armed = 0; await act();
    });
  }

  async function load(more) {
    const list = $("bd-list");
    try {
      const data = await call("/posts" + (more ? "?before=" + last : ""));
      reviewFirst = data.reviewFirst;
      if (!more) list.replaceChildren();
      const at = list.children.length;
      list.append(...data.posts.map((p) => item(p)));
      if (data.posts.length) last = data.posts.at(-1).id;
      $("bd-more").hidden = !data.more;
      say("bd-status", list.children.length ? "" : "아직 공개된 글이 없습니다.");
      $("bd-submit").disabled = !data.open;
      if (!data.open) say("bd-form-msg", "게시판을 준비하고 있습니다. 곧 글을 올릴 수 있습니다.");
      $("bd-review").textContent = reviewFirst ? "올린 글은 운영자가 확인한 뒤 공개합니다." : "올린 글은 바로 모두에게 공개됩니다.";
      if (more && list.children[at]) { list.children[at].tabIndex = -1; list.children[at].focus(); }
    } catch (error) { say("bd-status", error.message, true); }
  }
  async function loadMine() {
    const items = readMine();
    $("bd-mine-card").hidden = !items.length;
    if (!items.length) return;
    try {
      const { posts } = await call("/mine", { items });
      const known = new Set(posts.map((p) => p.id)), kept = items.filter((x) => known.has(x.id));
      if (kept.length !== items.length) saveMine(kept);
      $("bd-mine-card").hidden = !posts.length;
      $("bd-mine").replaceChildren(...posts.reverse().map((p) => {
        const li = item(p, true), acts = el("div", "bd-acts");
        acts.append(confirmButton("지우기", async () => {
          try { await call("/delete", kept.find((x) => x.id === p.id)); saveMine(readMine().filter((x) => x.id !== p.id)); say("bd-mine-msg", "글을 지웠습니다."); await Promise.all([loadMine(), load()]); }
          catch (error) { say("bd-mine-msg", error.message, true); }
        }));
        li.append(acts); return li;
      }));
    } catch (error) { say("bd-mine-msg", error.message, true); }
  }

  const text = $("bd-text"), count = () => { $("bd-count").textContent = `${[...text.value].length} / ${MAX}자`; };
  text.addEventListener("input", count); count();
  $("bd-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget, body = Object.fromEntries(new FormData(form));
    if ([...body.text.trim()].length < 5) { say("bd-form-msg", "내용을 5자 이상 적어 주세요.", true); text.focus(); return; }
    $("bd-submit").disabled = true; say("bd-form-msg", "올리는 중입니다.");
    try {
      const made = await call("/posts", body);
      const kept = made.token && saveMine([...readMine(), { id: made.id, token: made.token }]);
      text.value = ""; count();
      say("bd-form-msg", (made.state === 1 ? "글을 올렸습니다." : "글을 받았습니다. 운영자가 확인하면 공개됩니다.") + (kept ? "" : " 이 브라우저에 저장할 수 없어 직접 지울 수는 없습니다."));
      await Promise.all([loadMine(), made.state === 1 ? load() : null]);
    } catch (error) { say("bd-form-msg", error.message, true); }
    $("bd-submit").disabled = false;
  });
  $("bd-more").addEventListener("click", () => load(true));

  // 관리자: 주소 끝에 #admin
  let adminLast = 0;
  async function loadAdmin(more) {
    try {
      const data = await call("/admin/list", more ? { before: adminLast } : {}, true);
      try { sessionStorage.setItem(KEY, adminKey); } catch (error) { /* 이번 화면에서만 쓴다 */ }
      $("bd-login").hidden = true; $("bd-admin-body").hidden = false;
      say("bd-admin-msg", `확인을 기다리는 글 ${data.waiting}건`);
      if (!more) $("bd-admin-list").replaceChildren();
      if (data.posts.length) adminLast = data.posts.at(-1).id;
      $("bd-admin-more").hidden = !data.more;
      $("bd-admin-list").append(...data.posts.map((p) => {
        const li = item(p, true), acts = el("div", "bd-acts"), reply = el("textarea");
        const act = (action, extra) => async () => {
          try { await call("/admin/act", { id: p.id, action, ...extra?.() }, true); await Promise.all([loadAdmin(), load()]); }
          catch (error) { say("bd-admin-msg", error.message, true); }
        };
        reply.value = p.reply || ""; reply.maxLength = MAX; reply.setAttribute("aria-label", `${p.name} 글에 답변`); reply.placeholder = "답변(비우고 저장하면 답변을 지웁니다)";
        acts.append(p.state === 1 ? button("숨기기", act("hide")) : button("공개하기", act("show")), confirmButton("지우기", act("delete")), reply, button("답변 저장", act("reply", () => ({ reply: reply.value }))));
        li.append(acts); return li;
      }));
    } catch (error) {
      if (error.status === 401) { adminKey = ""; try { sessionStorage.removeItem(KEY); } catch (e) { /* 없음 */ } $("bd-login").hidden = false; $("bd-admin-body").hidden = true; }
      say("bd-admin-msg", error.message, true);
    }
  }
  function admin(event) {
    const on = location.hash === "#admin";
    $("bd-admin").hidden = !on;
    if (!on) return;
    if (adminKey) loadAdmin(); else if (event) $("bd-key").focus();
  }
  $("bd-login").addEventListener("submit", (event) => { event.preventDefault(); adminKey = $("bd-key").value; $("bd-key").value = ""; if (adminKey) loadAdmin(); });
  $("bd-logout").addEventListener("click", () => { adminKey = ""; try { sessionStorage.removeItem(KEY); } catch (error) { /* 없음 */ } $("bd-admin-list").replaceChildren(); $("bd-admin-body").hidden = true; $("bd-login").hidden = false; say("bd-admin-msg", "관리 화면을 닫았습니다."); });
  $("bd-admin-more").addEventListener("click", () => loadAdmin(true));
  addEventListener("hashchange", admin);
  load(); loadMine(); admin();
})();
