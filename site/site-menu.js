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
  document.addEventListener("click",event => { if (!nav.contains(event.target)) closeSections(); });
  document.addEventListener("keydown",event => {
    if (event.key !== "Escape") return;
    const opened = sections.find(section => section.open);
    if (opened) { opened.open = false; opened.querySelector("summary").focus(); }
    else if (head.classList.contains("open")) { setMenu(false); button.focus(); }
  });
})();
