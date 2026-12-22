/* 오른쪽 '질문하기' 사이드바 — 무료 LLM(중계 서버 경유)에 지금 페이지 내용을 근거로 묻는다.
   키는 사이트에 두지 않는다. 중계 서버 주소(data/assistant-config.js)가 비어 있으면 '준비 중'으로만 보인다. */
(() => {
  "use strict";
  if (document.getElementById("ask-panel")) return;
  // 사내 데이터는 외부 AI에 보내지 않는다: 내부 정보 도구 화면에는 띄우지 않고, 내부 정보가 열려 있으면 전송을 막는다
  if (/internal-tool\.html$/.test(location.pathname) || document.body.dataset.noAssistant != null) return;
  const internalOpen = () => { try { return !!(window.InternalData && window.InternalData.get()); } catch { return false; } };
  const ENDPOINT = (window.ASSISTANT_ENDPOINT || "").replace(/\/$/, "");
  // 예비 중계(Google Apps Script). 회사망 등에서 기본 주소(workers.dev)가 막히면 이 주소로 다시 보낸다.
  const FALLBACK = (window.ASSISTANT_ENDPOINT_FALLBACK || "").trim();
  const ROUTES = [ENDPOINT && ENDPOINT + "/ask", FALLBACK].filter(Boolean);
  const PREF_KEY = "ask-route";
  const routeOrder = () => {
    let first = 0; try { first = Number(sessionStorage.getItem(PREF_KEY)) || 0; } catch {}
    return first && ROUTES[first] ? [ROUTES[first], ...ROUTES.filter((_, i) => i !== first)] : ROUTES;
  };
  async function post(body, signal) {
    let lastErr;
    for (const url of routeOrder()) {
      try {
        const r = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, signal, body, redirect: "follow" });
        try { sessionStorage.setItem(PREF_KEY, String(ROUTES.indexOf(url))); } catch {}
        return r;
      } catch (e) { if (signal.aborted) throw e; lastErr = e; }  // 연결 자체가 안 될 때만 다음 주소로
    }
    throw lastErr;
  }
  const TIMEOUT_MS = 45000;
  const providers = new Map([["groq", "Groq"], ["gemini", "Gemini"], ["nim", "NVIDIA NIM"], ["openrouter", "OpenRouter"], ["openai", "OpenAI"]]);
  const STORE = "ask-history:" + location.pathname;
  const load = () => { try { return JSON.parse(sessionStorage.getItem(STORE) || "[]"); } catch { return []; } };
  const save = (h) => { try { sessionStorage.setItem(STORE, JSON.stringify(h.slice(-12))); } catch { /* 저장 불가 환경 */ } };
  let history = load();

  const fab = document.createElement("button");
  fab.type = "button"; fab.className = "ask-fab"; fab.id = "ask-fab";
  fab.setAttribute("aria-controls", "ask-panel"); fab.setAttribute("aria-expanded", "false");
  fab.innerHTML = '<i class="ph ph-chat-circle-dots" aria-hidden="true"></i>질문하기';

  const panel = document.createElement("aside");
  panel.className = "ask-panel"; panel.id = "ask-panel";
  panel.setAttribute("aria-labelledby", "ask-title");
  panel.innerHTML = `
    <div class="ask-head"><h2 id="ask-title">AI에게 묻기<span>베타</span></h2>
      <button type="button" class="ask-close" aria-label="질문 창 닫기">×</button></div>
    <p class="ask-note">무료 AI가 <b>지금 보고 있는 페이지 내용</b>을 근거로 답합니다. 틀릴 수 있으니 원자료(DART 등)를 꼭 확인하세요. 투자 권유가 아닙니다. 질문과 페이지 내용이 AI 서버로 전송됩니다.</p>
    <div class="ask-log" id="ask-log" aria-live="polite"></div>
    <form class="ask-form" id="ask-form">
      <label class="sr-only" for="ask-q">질문</label>
      <textarea id="ask-q" maxlength="500" rows="2" placeholder="이 페이지에 대해 궁금한 점을 물어보세요"></textarea>
      <button type="submit" id="ask-send">보내기</button>
    </form>`;
  const launcher = document.querySelector("[data-ask-launcher]") || document.body;
  launcher.append(fab);
  document.body.append(panel);
  const log = panel.querySelector("#ask-log"), form = panel.querySelector("#ask-form"), q = panel.querySelector("#ask-q"), send = panel.querySelector("#ask-send");

  function bubble(cls, text, meta) {
    const d = document.createElement("div");
    d.className = "ask-msg " + cls;
    d.textContent = text;  // 답변은 글자로만 넣는다(HTML 주입 방지)
    if (meta) { const s = document.createElement("small"); s.textContent = meta; d.append(s); }
    log.append(d); log.scrollTop = log.scrollHeight;
    return d;
  }
  function pageContext() {
    const main = document.querySelector("main") || document.body;
    const clone = main.cloneNode(true);
    clone.querySelectorAll("script,style,nav,svg,canvas,#ask-panel,.ask-fab").forEach((n) => n.remove());
    const text = (clone.innerText || clone.textContent || "").replace(/\s+\n/g, "\n").replace(/[ \t]+/g, " ").trim().slice(0, 6000);
    return { title: document.title, url: location.pathname + location.search, text };
  }
  function examples() {
    const h1 = document.querySelector("main h1")?.textContent?.trim() || document.title;
    const chips = document.createElement("div");
    chips.className = "ask-chips";
    for (const t of [`이 화면(${h1.slice(0, 20)})은 무엇을 보여 주나요?`, "핵심 숫자 3가지를 요약해 줘", "용어를 쉽게 설명해 줘"]) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = t;
      b.addEventListener("click", () => { q.value = t; form.requestSubmit(); });
      chips.append(b);
    }
    log.append(chips);
  }
  function render() {
    log.textContent = "";
    if (!ROUTES.length) {
      bubble("err", "준비 중입니다. AI 중계 서버를 연결하면 이 창에서 바로 질문할 수 있습니다.");
      q.disabled = true; send.disabled = true;
      return;
    }
    if (!history.length) examples();
    for (const m of history) bubble(m.role === "user" ? "user" : "bot", m.content, m.meta);
  }
  function setOpen(open) {
    panel.classList.toggle("open", open);
    fab.setAttribute("aria-expanded", String(open));
    if (open) { render(); (q.disabled ? panel.querySelector(".ask-close") : q).focus(); } else fab.focus();
  }
  fab.addEventListener("click", () => setOpen(true));
  panel.querySelector(".ask-close").addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && panel.classList.contains("open")) setOpen(false); });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = q.value.trim();
    if (!text || !ROUTES.length || send.disabled) return;
    if (internalOpen()) { bubble("err", "이 화면에 내부 정보(비밀번호로 연 자료)가 열려 있어 AI로 보내지 않았습니다. 내부 정보를 잠근 뒤 다시 질문해 주세요."); return; }
    log.querySelector(".ask-chips")?.remove();
    bubble("user", text);
    q.value = ""; send.disabled = true;
    const wait = bubble("bot", "생각하는 중…");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      // JSON 본문은 그대로 보내고 CORS 사전 요청 없이 POST할 수 있는 타입을 사용한다.
      const r = await post(JSON.stringify({ q: text, page: pageContext(), history: history.slice(-4).map(({ role, content }) => ({ role, content })) }), controller.signal);
      const d = await r.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!r.ok || !d.answer) {
        if (!q.value) q.value = text;
        bubble("err", d.error || "답을 받지 못했습니다. 잠시 뒤 다시 보내 주세요.");
        return;
      }
      const meta = ["AI 참고 답변", providers.get(d.provider), d.model, "틀릴 수 있음"].filter(Boolean).join(" · ");
      bubble("bot", d.answer, meta);
      history.push({ role: "user", content: text }, { role: "assistant", content: d.answer, meta });
      save(history);
    } catch {
      if (!controller.signal.aborted) {
        if (!q.value) q.value = text;
        bubble("err", navigator.onLine === false
          ? "인터넷 연결이 끊겼습니다. 연결을 확인한 뒤 다시 보내 주세요."
          : "AI 중계 서버에 연결하지 못했습니다. 잠시 뒤 다시 보내 주세요.");
      }
    } finally {
      clearTimeout(timeout);
      wait.remove();
      if (controller.signal.aborted) {
        if (!q.value) q.value = text;
        bubble("err", "AI 응답 시간이 초과되었습니다. 잠시 뒤 다시 보내 주세요.");
      }
      send.disabled = false;
      q.focus();
    }
  });
})();
