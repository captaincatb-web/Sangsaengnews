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
