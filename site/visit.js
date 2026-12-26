/* 방문 집계 신호. 화면 주소와 "오늘 처음인지"만 보낸다(IP·쿠키·기기 정보는 저장하지 않음). 서버: visit-counter/ */
(() => {
  "use strict";
  const ENDPOINT = "https://sobujang-visits.captaincatb.workers.dev";
  window.VISIT_ENDPOINT = ENDPOINT;
  if (location.hostname !== "captaincatb-web.github.io" || navigator.webdriver || !navigator.sendBeacon) return;
  if (/\/visitors\.html$/.test(location.pathname)) return; // 현황 화면을 보는 것은 세지 않는다
  const KEY = "sobujang:visit", day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), site = location.pathname.split("/")[1];
  let seen = null;
  try {
    if (localStorage.getItem("sobujang:visit-off") === "1") return;
    seen = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
    if (seen.day !== day) seen = { day, sites: [] };
    localStorage.setItem(KEY, JSON.stringify(seen)); // 저장이 막힌 브라우저는 매번 '처음'으로 세지 않도록 확인
  } catch (error) { seen = null; }
  const hit = { p: location.pathname, a: seen && !seen.sites.length ? 1 : 0, s: seen && !seen.sites.includes(site) ? 1 : 0 };
  if (!navigator.sendBeacon(ENDPOINT + "/hit", JSON.stringify(hit)) || !hit.s) return;
  seen.sites.push(site);
  try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch (error) { /* 다음 화면에서 다시 시도 */ }
})();
