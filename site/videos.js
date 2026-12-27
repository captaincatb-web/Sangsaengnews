/* 위쪽은 자동으로 넘어가고 아래 목록은 옆으로 넘긴다. 그림을 누르면 재생 창을 열고, 닫으면 멈춘다. 스크립트가 없으면 영상 파일로 바로 이동한다. */
(() => {
  "use strict";
  const links = [...document.querySelectorAll("[data-view]")];
  const ids = [...document.querySelectorAll(".v-view")].map(view => view.id.slice(0, -5));
  const viewOf = id => document.getElementById(id + "-view");
  if (!links.length || typeof HTMLDialogElement === "undefined") return;

  const setHash = id => history.replaceState(null, "", id ? "#" + id : location.pathname + location.search);
  const open = (id, play) => {
    const view = viewOf(id);
    if (!view || view.open) return;
    view.showModal();
    view.scrollTop = 0;
    setHash(id);
    document.documentElement.style.overflow = "hidden";
    if (play) view.querySelector("video").play().catch(() => {});
  };

  for (const link of links) link.addEventListener("click", event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    open(link.dataset.view, true);
  });
  ids.forEach((id, i) => {
    const view = viewOf(id);
    view.addEventListener("close", () => {
      view.querySelector("video").pause();
      document.documentElement.style.overflow = "";
      setHash("");
    });
    view.addEventListener("click", event => { if (event.target === view) view.close(); });
    view.querySelector(".v-close").addEventListener("click", () => view.close());
    view.querySelector(".v-next").addEventListener("click", () => {
      view.addEventListener("close", () => open(ids[(i + 1) % ids.length], true), { once: true });
      view.close();
    });
  });
  document.querySelectorAll(".v-chapters button").forEach(button => button.addEventListener("click", () => {
    const video = button.closest(".v-view").querySelector("video");
    const go = () => { video.currentTime = Number(button.dataset.t); video.play().catch(() => {}); };
    if (video.readyState) go();
    else { video.addEventListener("loadedmetadata", go, { once: true }); video.preload = "metadata"; video.load(); }
  }));
  const fromHash = () => { const id = location.hash.slice(1); if (ids.includes(id)) open(id, false); };
  addEventListener("hashchange", fromHash);

  /* 소리 없는 미리보기: 움직임 줄이기나 데이터 절약을 켰으면 재생하지 않는다 */
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const canPlay = () => !still.matches && !(navigator.connection && navigator.connection.saveData);
  const clip = (box, on) => {
    let video = box.querySelector("video");
    if (!on || !canPlay()) { if (video) { video.pause(); video.classList.remove("is-ready"); } return; }
    if (!video) {
      video = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, src: box.dataset.clip });
      video.setAttribute("aria-hidden", "true");
      video.tabIndex = -1;
      video.addEventListener("playing", () => { if (!video.paused) video.classList.add("is-ready"); });
      box.querySelector("img").after(video);
    } else if (!video.paused) return;
    video.play().catch(() => {});
  };

  /* 위쪽 넘김 화면 */
  const hero = document.querySelector(".v-hero");
  const deck = hero.querySelector(".v-deck");
  const items = [...deck.children], slides = [...hero.querySelectorAll(".v-slide")], dots = [...hero.querySelectorAll(".v-dot")];
  const autoButton = hero.querySelector(".v-auto");
  const total = items.length, WAIT = 7000;
  const narrow = matchMedia("(max-width: 760px)");
  let now = 0, auto = !still.matches, visible = true, over = false, focused = false, left = WAIT, started = 0, timer = 0;

  const offset = i => { let o = ((i - now) % total + total) % total; return o > total / 2 ? o - total : o; };
  const playing = () => visible && !document.hidden && !document.querySelector("dialog[open]");
  const run = () => {
    if (timer) { clearTimeout(timer); timer = 0; left = Math.max(400, left - (performance.now() - started)); }
    const go = auto && playing() && !over && !focused;
    hero.classList.toggle("is-auto", auto);
    hero.classList.toggle("is-hold", !go);
    if (go) { started = performance.now(); timer = setTimeout(() => { timer = 0; show(now + 1); }, left); }
    items.forEach((item, i) => clip(item.firstElementChild, playing() && Math.abs(offset(i)) <= (narrow.matches ? 0 : 1)));
  };
  const show = i => {
    now = (i % total + total) % total;
    items.forEach((item, k) => {
      const on = k === now;
      item.style.setProperty("--o", offset(k));
      item.classList.toggle("is-on", on);
      item.tabIndex = on ? 0 : -1;
      if (on) item.removeAttribute("aria-hidden"); else item.setAttribute("aria-hidden", "true");
    });
    slides.forEach((slide, k) => slide.classList.toggle("is-on", k === now));
    dots.forEach((dot, k) => { dot.classList.toggle("is-on", k === now); dot.setAttribute("aria-current", String(k === now)); });
    clearTimeout(timer); timer = 0; left = WAIT;
    run();
  };
  const setAuto = on => {
    auto = on;
    autoButton.setAttribute("aria-label", on ? "자동 넘김 멈추기" : "자동 넘김 시작");
    autoButton.firstElementChild.className = "ph " + (on ? "ph-pause" : "ph-play");
    left = WAIT;
    run();
  };

  hero.style.setProperty("--wait", WAIT + "ms");
  hero.querySelector(".v-ctrl").hidden = false;
  hero.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => show(now + Number(button.dataset.go))));
  dots.forEach((dot, i) => dot.addEventListener("click", () => show(i)));
  autoButton.addEventListener("click", () => setAuto(!auto));
  hero.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") { over = true; run(); } });
  hero.addEventListener("pointerleave", () => { over = false; run(); });
  hero.addEventListener("focusin", event => { focused = event.target.matches(":focus-visible"); run(); });
  hero.addEventListener("focusout", () => { focused = false; run(); });

  /* 밀어서 넘기기. 양옆 그림을 누르면 재생 대신 그 영상으로 넘어간다 */
  let startX = null, moved = false;
  deck.addEventListener("dragstart", event => event.preventDefault());
  deck.addEventListener("pointerdown", event => { if (event.button) return; startX = event.clientX; moved = false; });
  addEventListener("pointerup", event => {
    if (startX === null) return;
    const dx = event.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 36) { moved = true; show(now + (dx < 0 ? 1 : -1)); setTimeout(() => { moved = false; }, 60); }
  });
  addEventListener("pointercancel", () => { startX = null; });
  deck.addEventListener("click", event => {
    const i = items.indexOf(event.target.closest(".v-deck-item"));
    if (moved) { event.preventDefault(); event.stopPropagation(); return; }
    if (i >= 0 && i !== now) { event.preventDefault(); event.stopPropagation(); show(i); }
  }, true);

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); }, { threshold: .25 }).observe(hero);
  document.addEventListener("visibilitychange", run);
  still.addEventListener("change", () => setAuto(!still.matches));
  narrow.addEventListener("change", run);
  for (const id of ids) new MutationObserver(run).observe(viewOf(id), { attributeFilter: ["open"] });
  setAuto(auto);

  /* 아래 목록 */
  for (const group of document.querySelectorAll(".v-group")) {
    const rail = group.querySelector(".v-rail"), box = group.querySelector(".v-rail-ctrl"), [prev, next] = box.children;
    const update = () => {
      const max = rail.scrollWidth - rail.clientWidth;
      box.hidden = max < 8;
      prev.disabled = rail.scrollLeft < 8;
      next.disabled = rail.scrollLeft > max - 8;
    };
    for (const button of [prev, next]) button.addEventListener("click", () =>
      rail.scrollBy({ left: Number(button.dataset.go) * rail.clientWidth * .8, behavior: still.matches ? "auto" : "smooth" }));
    rail.addEventListener("scroll", update, { passive: true });
    new ResizeObserver(update).observe(rail);
    for (const card of rail.querySelectorAll(".v-card")) {
      const poster = card.querySelector(".v-poster");
      card.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") clip(poster, true); });
      card.addEventListener("pointerleave", () => clip(poster, false));
    }
  }
  fromHash();
})();
