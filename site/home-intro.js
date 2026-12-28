/* 홈 시작 화면: 흩어진 빛 → 웨이퍼 → 회로 → 지구본 → 홈. 처음 한 번만 나온다(index.html 머리의 조건). */
(() => {
  "use strict";
  const root = document.documentElement;
  if (!root.classList.contains("intro-on")) return;
  const END = 5400, TURN = Math.PI * 2, GOLD = Math.PI * (3 - Math.sqrt(5));
  const box = document.createElement("div");
  box.className = "intro"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "시작 화면");
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d");
  if (!g) { root.classList.remove("intro-on"); return; }
  canvas.setAttribute("aria-hidden", "true");
  const copy = document.createElement("p");
  copy.className = "intro-copy"; copy.setAttribute("aria-label", "반도체 산업을 지도와 숫자로.");
  let n = 0;
  ["반도체 산업을", "지도와 숫자로."].forEach((line, i) => {
    if (i) copy.append(document.createElement("br"));
    for (const c of line) { const s = document.createElement("span"); s.setAttribute("aria-hidden", "true"); s.style.setProperty("--i", n++); s.textContent = c; copy.append(s); }
  });
  const bar = document.createElement("div"), skip = document.createElement("button");
  bar.className = "intro-bar"; skip.type = "button"; skip.className = "intro-skip"; skip.textContent = "건너뛰기";
  box.append(canvas, copy, bar, skip);
  document.body.append(box);
  root.classList.add("intro-run");
  const outside = [...document.body.children].filter((e) => e !== box && !e.inert && !/^(SCRIPT|STYLE|LINK)$/.test(e.tagName));
  outside.forEach((e) => { e.inert = true; });
  skip.focus({ preventScroll: true });

  let w, h, size;
  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    w = innerWidth; h = innerHeight; size = Math.min(w * .4, h * .33);
    canvas.width = w * ratio; canvas.height = h * ratio; g.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  resize(); addEventListener("resize", resize);

  // 홈 지구본과 같은 점(육지 표시 포함)을 쓴다
  const globe = window.HOME_GLOBE_DOTS || Array.from({ length: 2200 }, (_, i) => { const y = 1 - 2 * (i + .5) / 2200, r = Math.sqrt(1 - y * y); return { x: r * Math.sin(i * GOLD), y, z: r * Math.cos(i * GOLD), land: i % 3 === 0 }; });
  const N = globe.length, side = Math.ceil(Math.sqrt(N * 4 / Math.PI));
  const wafer = [];
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const a = (x + .5) / side * 2 - 1, b = (y + .5) / side * 2 - 1; if (a * a + b * b < 1) wafer.push([a, b]); }
  const COLORS = ["#c9ee7f", "#7ddcc6", "#f2c479", "#f4f8e8"];
  const dots = globe.map((d, i) => {
    const s = wafer[i % wafer.length], lane = i % 44, a = i * GOLD, far = 1.6 + (i * 7919 % 1000) / 420;
    const step = ((i * 31) % 100) / 50 - 1, y = (lane - 21.5) / 21.5; // 회로: 가로 배선에 계단을 한 번 준다
    return { d, wafer: s, line: [step * 1.75, y * .92 + (step > ((lane * 13) % 20) / 10 - 1 ? .07 : 0)], from: [Math.cos(a) * far * 1.5, Math.sin(a) * far, (i * 104729 % 1000) / 1000], late: (i * 7907 % 1000) / 1000, i };
  });
  const ease = (v) => { v = Math.min(1, Math.max(0, v)); return v < .5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2; };
  const mix = (a, b, k) => a + (b - a) * k;
  let start, frame, done = false;
  function draw(now) {
    start ??= now;
    const t = now - start, cx = w / 2, cy = h * .4, spin = t / 2400 - 3.75, tilt = mix(1.15, 0, ease((t - 200) / 1300));
    g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, size * 1.9);
    glow.addColorStop(0, `rgba(95,184,168,${.26 + .08 * Math.sin(t / 260)})`); glow.addColorStop(1, "rgba(95,184,168,0)");
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    // 처음: 가운데에서 뻗어 나오는 빛줄기
    if (t < 1300) for (let i = 0; i < 150; i++) {
      const a = i * GOLD, k = ((i * 7919 % 1000) / 1000 + t / 900) % 1, far = k * k * Math.hypot(w, h) * .62, fade = Math.min(1, t / 200) * Math.min(1, (1300 - t) / 500);
      g.globalAlpha = k * .8 * fade; g.lineWidth = 1 + k * 2.4; g.strokeStyle = COLORS[i % 4]; g.beginPath();
      g.moveTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far); g.lineTo(cx + Math.cos(a) * far * (1 + k * .32), cy + Math.sin(a) * far * (1 + k * .32)); g.stroke();
    }
    // 회로: 배선을 따라 달리는 빛
    const wire = ease((t - 1700) / 400) * (1 - ease((t - 2500) / 600));
    if (wire > 0) for (let i = 0; i < 44; i++) {
      const y = cy + ((i - 21.5) / 21.5) * .92 * size, turn = ((i * 13) % 20) / 10 - 1, x0 = cx - size * 1.75, x1 = cx + size * 1.75, xt = cx + turn * size * 1.75, y2 = y + size * .07;
      const head = x0 + (x1 - x0) * (((i * 37 % 100) / 100 + t / 620) % 1.3), run = g.createLinearGradient(head - size * .7, 0, head + 2, 0);
      run.addColorStop(0, "rgba(125,220,198,.12)"); run.addColorStop(.98, i % 3 ? "rgba(201,238,127,1)" : "rgba(242,196,121,1)"); run.addColorStop(1, "rgba(125,220,198,.12)");
      g.globalAlpha = wire; g.lineWidth = i % 5 ? 1.2 : 2.4; g.strokeStyle = run; g.beginPath(); g.moveTo(x0, y); g.lineTo(xt, y); g.lineTo(xt + size * .05, y2); g.lineTo(x1, y2); g.stroke();
    }
    const toLine = t > 1500, toGlobe = t > 2350;
    for (const p of dots) {
      const k1 = ease((t - p.late * 450) / 1050), k2 = toLine ? ease((t - 1500 - p.late * 250) / 600) : 0, k3 = toGlobe ? ease((t - 2350 - p.late * 450) / 1000) : 0;
      const a = t / 900, wx = p.wafer[0] * Math.cos(a) - p.wafer[1] * Math.sin(a), wy = (p.wafer[0] * Math.sin(a) + p.wafer[1] * Math.cos(a)) * Math.cos(tilt);
      let x = mix(p.from[0] * 1.6, wx, k1), y = mix(p.from[1] * 1.6, wy, k1), light = mix(p.from[2], .8 + .2 * Math.sin(p.wafer[0] * 5 + t / 140), k1);
      if (k2) { x = mix(x, p.line[0], k2); y = mix(y, p.line[1], k2); light = mix(light, .25 + .75 * Math.max(0, Math.cos((p.line[0] - ((t / 330) % 4) + 2) * 2.6)) ** 6, k2); }
      if (k3) { const gx = p.d.x * Math.cos(spin) + p.d.z * Math.sin(spin), gz = p.d.z * Math.cos(spin) - p.d.x * Math.sin(spin); x = mix(x, gx, k3); y = mix(y, -p.d.y, k3); light = mix(light, gz < 0 ? .06 : p.d.land ? .65 + gz * .35 : .26, k3); }
      const r = (p.d.land ? mix(3, 4.4, k3) : 2.6) * Math.max(.75, size / 260) * (1 + (1 - k1) * p.from[2] * 2);
      g.globalAlpha = Math.min(1, light) * Math.min(1, t / 300); g.fillStyle = COLORS[p.d.land ? p.i % 2 * 2 : p.i % 9 === 0 ? 2 : p.i % 5 === 0 ? 3 : 1];
      g.fillRect(cx + x * size - r / 2, cy + y * size - r / 2, r, r);
    }
    // 한국에서 세계의 반도체 거점으로 뻗는 선
    const place = (lat, lon, up) => { const q = lat * Math.PI / 180, l = lon * Math.PI / 180 + spin; return [Math.cos(q) * Math.sin(l) * up, -Math.sin(q) * up, Math.cos(q) * Math.cos(l)]; };
    [[35.7, 139.7], [24.8, 121], [31.2, 121.5], [1.35, 103.8], [51.4, 5.5], [37.4, -122], [33.4, -112], [28.6, 77.2], [51, 13.7]].forEach(([lat, lon], i) => {
      const k = ease((t - 3150 - i * 90) / 900);
      if (k <= 0) return;
      const from = 37.3, dl = ((lon - 127 + 540) % 360) - 180;
      g.globalAlpha = .95; g.lineWidth = 2; g.strokeStyle = COLORS[i % 3]; g.beginPath();
      let on = false, tip;
      for (let s = 0; s <= 28; s++) { const u = s / 28 * k, q = place(mix(from, lat, u), 127 + dl * u, 1 + Math.sin(u * Math.PI) * Math.min(.32, Math.abs(dl) / 260)); if (q[2] < -.12) { on = false; tip = null; continue; } tip = [cx + q[0] * size, cy + q[1] * size]; on ? g.lineTo(...tip) : g.moveTo(...tip); on = true; }
      g.stroke();
      if (tip) { g.fillStyle = "#fff"; g.beginPath(); g.arc(tip[0], tip[1], 3, 0, TURN); g.fill(); }
    });
    // 완성되는 순간의 빛 고리와 궤도
    for (const at of [1450, 3500]) { const k = (t - at) / 900; if (k > 0 && k < 1) { g.globalAlpha = (1 - k) ** 2; g.lineWidth = 2; g.strokeStyle = "#c9ee7f"; g.beginPath(); g.arc(cx, cy, size * (1 + k * 1.6), 0, TURN); g.stroke(); } }
    const orbit = ease((t - 2900) / 1200);
    if (orbit > 0) for (const [rot, tone, speed] of [[-.35, "#f2c479", 700], [.5, "#7ddcc6", 940]]) {
      g.globalAlpha = .55 * orbit; g.lineWidth = 1.2; g.strokeStyle = tone; g.beginPath(); g.ellipse(cx, cy, size * 1.34, size * .42, rot, 0, TURN * orbit); g.stroke();
      const u = t / speed, ex = Math.cos(u) * size * 1.34, ey = Math.sin(u) * size * .42;
      g.globalAlpha = orbit; g.fillStyle = "#fff"; g.beginPath(); g.arc(cx + ex * Math.cos(rot) - ey * Math.sin(rot), cy + ex * Math.sin(rot) + ey * Math.cos(rot), 3.2, 0, TURN); g.fill();
    }
    g.globalAlpha = 1;
    if (t >= END) finish();
    if (box.isConnected) frame = requestAnimationFrame(draw);
  }
  function finish() {
    if (done) return;
    done = true;
    const had = box.contains(document.activeElement);
    outside.forEach((e) => { e.inert = false; });
    root.classList.remove("intro-on", "intro-run"); root.classList.add("intro-out");
    removeEventListener("keydown", key); removeEventListener("wheel", finish); removeEventListener("touchmove", finish); removeEventListener("resize", resize);
    box.classList.add("leaving");
    if (had) document.activeElement.blur();
    setTimeout(() => { cancelAnimationFrame(frame); box.remove(); root.classList.remove("intro-out"); }, 1000);
  }
  function key(event) { if (["Escape", "Enter", " "].includes(event.key)) { event.preventDefault(); finish(); } }
  box.addEventListener("click", finish);
  addEventListener("keydown", key); addEventListener("wheel", finish, { passive: true }); addEventListener("touchmove", finish, { passive: true });
  setTimeout(finish, END + 1500); // 화면이 가려져 그림이 멈춰도 끝낸다
  frame = requestAnimationFrame(draw);
})();
