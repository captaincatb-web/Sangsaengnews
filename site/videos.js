/* 한 영상을 재생하면 다른 영상은 멈춘다. */
(() => {
  "use strict";
  const videos = [...document.querySelectorAll(".video-item video")];
  for (const video of videos) video.addEventListener("play", () => { for (const other of videos) if (other !== video) other.pause(); });
})();
