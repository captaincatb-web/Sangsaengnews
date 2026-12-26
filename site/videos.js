/* 그림을 누르면 재생 창을 열고, 닫으면 멈춘다. 스크립트가 없으면 영상 파일로 바로 이동한다. */
(() => {
  "use strict";
  const links = [...document.querySelectorAll("[data-view]")];
  const ids = links.map(link => link.dataset.view);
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
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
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
  const fromHash = () => { const id = location.hash.slice(1); if (ids.includes(id)) open(id, false); };
  addEventListener("hashchange", fromHash);
  fromHash();
})();
