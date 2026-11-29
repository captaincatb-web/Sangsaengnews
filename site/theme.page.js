/* 화면 모드는 소부장 분석과 같은 도메인의 실리콘 서재에서 공유한다. */
(() => {
  "use strict";
  const root = document.documentElement;
  const themeKey = "sobujang:theme";
  const systemTheme = matchMedia("(prefers-color-scheme: dark)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function restoreTheme() {
    try {
      const stored = localStorage.getItem(themeKey);
      if (stored === "dark" || stored === "light") root.dataset.theme = stored;
      else delete root.dataset.theme;
    } catch (error) { /* Keep the in-memory setting. */ }
  }
  restoreTheme();

  function mount() {
    const host = document.querySelector(".head-actions");
    if (!host) return;
    let button = host.querySelector("#theme-btn, .th-btn");
    if (!button) {
      button = document.createElement("button");
      button.className = "th-btn";
      host.prepend(button);
    }
    button.type = "button";
    button.setAttribute("aria-label", "색상 모드 전환");
    const icon = document.createElement("i");
    icon.setAttribute("aria-hidden", "true");
    button.replaceChildren(icon);

    function paint() {
      const dark = (root.dataset.theme || (systemTheme.matches ? "dark" : "light")) === "dark";
      icon.className = dark ? "ph ph-sun" : "ph ph-moon";
      button.setAttribute("aria-pressed", String(dark));
      button.title = dark ? "밝은 화면으로 전환" : "어두운 화면으로 전환";
    }
    function syncTheme() {
      restoreTheme();
      paint();
    }

    let transitionTimer;
    button.addEventListener("click", () => {
      const next = button.getAttribute("aria-pressed") === "true" ? "light" : "dark";
      if (!reducedMotion.matches) {
        root.classList.add("th-switch");
        clearTimeout(transitionTimer);
        transitionTimer = setTimeout(() => root.classList.remove("th-switch"), 600);
      }
      root.dataset.theme = next;
      try { localStorage.setItem(themeKey, next); } catch (error) { /* Keep the in-memory setting. */ }
      paint();
    });
    window.addEventListener("storage", (event) => {
      if (event.key === themeKey || event.key === null) syncTheme();
    });
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) syncTheme();
    });
    systemTheme.addEventListener("change", paint);
    paint();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
