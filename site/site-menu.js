/* 모바일 전체 메뉴와 주 메뉴의 하위 항목을 제어한다. */
(() => {
  "use strict";
  const head = document.querySelector(".krds-header");
  const nav = head?.querySelector("nav.gnb");
  if (!nav) return;
  if (!nav.id) nav.id = "site-gnb";
  let button = document.getElementById("site-menu");
  if (!button) {
    const host = head.querySelector(".head-actions");
    if (!host) return;
    button = document.createElement("button");
    button.type = "button";
    button.id = "site-menu";
    button.className = "btn-navi site-menu";
    button.setAttribute("aria-expanded","false");
    button.setAttribute("aria-controls",nav.id);
    button.innerHTML = '<i class="ph ph-list" aria-hidden="true"></i>메뉴';
    host.insertBefore(button,host.querySelector(".btn-navi"));
  }
  const sections = [...nav.querySelectorAll(".site-menu-section details")];
  const mobile = matchMedia("(max-width: 860px)");
  function closeSections(except) {
    for (const section of sections) if (section !== except) section.open = false;
  }
  function setMenu(open) {
    head.classList.toggle("open",open);
    button.setAttribute("aria-expanded",String(open));
    if (!open) closeSections();
  }
  button.addEventListener("click",() => setMenu(!head.classList.contains("open")));
  for (const section of sections) section.addEventListener("toggle",() => { if (section.open) closeSections(section); });
  document.addEventListener("click", event => {
    if (!head.contains(event.target)) setMenu(false);
    else if (!nav.contains(event.target) && !button.contains(event.target)) closeSections();
  });
  nav.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || !mobile.matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (nav.contains(document.activeElement)) button.focus({ preventScroll: true });
    setMenu(false);
  });
  mobile.addEventListener("change", () => {
    if (mobile.matches && nav.contains(document.activeElement)) button.focus();
    else if (!mobile.matches && document.activeElement === button) head.querySelector(".brand")?.focus();
    setMenu(false);
  });
  const search = head.querySelector(".site-search-link");
  document.addEventListener("keydown",event => {
    if (search && !event.defaultPrevented && !event.altKey && !event.shiftKey &&
      (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" &&
      !(event.target.isContentEditable || event.target.closest?.("input, textarea, select"))) {
      event.preventDefault();
      const input = document.querySelector("#site-query, #home-query");
      if (input) { input.focus(); input.select(); }
      else location.assign(search.href + "#site-query");
      return;
    }
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const opened = sections.find(section => section.open);
    if (opened) { event.preventDefault(); opened.open = false; opened.querySelector("summary").focus(); }
    else if (head.classList.contains("open")) { event.preventDefault(); setMenu(false); button.focus(); }
  });
})();
/* 왼쪽 메뉴 접기·펼치기 (넓은 화면). 상태는 같은 주소(github.io)의 뉴스레터·실리콘 서재와 함께 기억한다. */
(() => {
  "use strict";
  const KEY = "sobujang:side-collapsed";
  const sides = [...document.querySelectorAll("aside.site-side, aside.local-side")];
  if (!sides.length) return;
  const root = document.documentElement;
  const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } };
  function apply(collapsed) {
    root.classList.toggle("side-collapsed", collapsed);
    for (const b of document.querySelectorAll(".side-toggle")) {
      b.setAttribute("aria-expanded", String(!collapsed));
      b.setAttribute("aria-label", collapsed ? "왼쪽 메뉴 펼치기" : "왼쪽 메뉴 접기");
      b.title = collapsed ? "왼쪽 메뉴 펼치기" : "왼쪽 메뉴 접기";
      b.textContent = collapsed ? "»" : "«";
    }
  }
  for (const side of sides) {
    if (!side.id) side.id = "site-side-" + sides.indexOf(side);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "side-toggle";
    b.setAttribute("aria-controls", side.id);
    b.addEventListener("click", () => {
      const next = !root.classList.contains("side-collapsed");
      apply(next);
      try { localStorage.setItem(KEY, next ? "1" : "0"); } catch (e) { /* 저장 못 해도 이 화면에서는 동작 */ }
    });
    side.prepend(b);
  }
  // 손잡이를 메뉴 오른쪽 가장자리에 붙인다 (메뉴 폭이 화면마다 달라 위치를 재서 맞춘다)
  function place() {
    for (const b of document.querySelectorAll(".side-toggle")) {
      const r = b.parentElement.getBoundingClientRect();
      b.style.left = Math.round(r.left + r.width - 1) + "px";
    }
  }
  document.addEventListener("click", (e) => { if (e.target.closest(".side-toggle")) requestAnimationFrame(place); });
  addEventListener("resize", place);
  apply(read());
  place();
})();

/* 모든 화면 공통: 오른쪽 '질문하기' 사이드바를 불러온다(중계 서버 주소가 없으면 '준비 중'으로만 표시) */
(() => {
  if (document.getElementById("ask-loader")) return;
  const loader = document.currentScript;
  if (document.documentElement.dataset.assistant === "off") return; // 하위 폴더 화면(SEMI ATLAS)에서는 띄우지 않는다
  const v = (loader && new URL(loader.src).searchParams.get("v")) || "20261206a";
  const css = document.createElement("link");
  css.rel = "stylesheet"; css.href = "assistant.css?v=" + v; css.id = "ask-loader";
  document.head.append(css);
  const cfg = document.createElement("script");
  cfg.src = "data/assistant-config.js?v=" + v;
  // 예비 중계 주소(data/assistant-fallback.js)는 자동 배포가 덮어쓰지 않도록 따로 둔다.
  cfg.onload = cfg.onerror = () => {
    const fb = document.createElement("script");
    fb.src = "data/assistant-fallback.js?v=" + v;
    fb.onload = fb.onerror = () => { const s = document.createElement("script"); s.src = "assistant.js?v=" + v; document.body.append(s); };
    document.body.append(fb);
  };
  document.body.append(cfg);
})();
