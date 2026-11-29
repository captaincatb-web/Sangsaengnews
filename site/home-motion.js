(() => {
  "use strict";

  const motion = document.querySelector(".home-motion");
  if (!motion) return;
  const canvas = motion.querySelector("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;

  const hero = motion.closest(".home-hero");
  const stage = motion.querySelector(".home-motion-stage");
  const choices = [...motion.querySelectorAll("[data-motion]")];
  const play = motion.querySelector(".home-motion-play");
  const card = motion.querySelector(".home-motion-card");
  const flip = card.querySelector(".home-motion-flip");
  const cardStatus = card.querySelector("#home-motion-card-status");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const turn = Math.PI * 2;
  const degrees = Math.PI / 180;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  let width = 0;
  let height = 0;
  let scene = "globe";
  let seconds = 0;
  let rotation = 120 * degrees;
  let paused = false;
  let visible = true;
  let lastFrame;
  let frame;
  let drag;
  let particles;

  // Equal-area samples have the same indices as the Natural Earth land mask.
  const sampleCount = 2200;
  const dots = Array.from({ length: sampleCount }, (_, i) => {
    const y = 1 - 2 * (i + 0.5) / sampleCount;
    const radius = Math.sqrt(1 - y * y);
    return { x: radius * Math.sin(i * goldenAngle), y, z: radius * Math.cos(i * goldenAngle), land: false };
  });

  function coordinate(latitude, longitude) {
    const angle = longitude * degrees;
    const pitch = latitude * degrees;
    return { x: Math.cos(pitch) * Math.sin(angle), y: Math.sin(pitch), z: Math.cos(pitch) * Math.cos(angle) };
  }

  // City-level landmarks show geographic context.
  const korea = coordinate(37.24, 127.18);
  const places = [
    ["대만", 24.78, 121.0],
    ["일본", 32.89, 130.87],
    ["싱가포르", 1.35, 103.82],
    ["독일", 51.05, 13.74],
    ["미국", 33.45, -112.07]
  ].map(([name, latitude, longitude]) => {
    const destination = coordinate(latitude, longitude);
    const route = Array.from({ length: 40 }, (_, i) => {
      const fraction = i / 39;
      const x = korea.x + (destination.x - korea.x) * fraction;
      const y = korea.y + (destination.y - korea.y) * fraction;
      const z = korea.z + (destination.z - korea.z) * fraction;
      const raised = (1 + Math.sin(fraction * Math.PI) * 0.19) / Math.hypot(x, y, z);
      return { x: x * raised, y: y * raised, z: z * raised };
    });
    return { name, destination, route };
  });

  function drawGlobe(time) {
    const radius = Math.min(width, height) * 0.39;
    const centerX = width * 0.5;
    const centerY = height * 0.49;
    const yaw = rotation + time * 0.14;
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    const sinPitch = Math.sin(24 * degrees);
    const cosPitch = Math.cos(24 * degrees);

    function project(point, result) {
      const x = point.x * cosYaw - point.z * sinYaw;
      const z = point.x * sinYaw + point.z * cosYaw;
      result.x = centerX + radius * x;
      result.y = centerY - radius * (point.y * cosPitch - z * sinPitch);
      result.z = point.y * sinPitch + z * cosPitch;
      return result;
    }

    const halo = context.createRadialGradient(centerX, centerY, radius * .52, centerX, centerY, radius * 1.3);
    halo.addColorStop(0, "#1b392a");
    halo.addColorStop(.49, "#3d573236");
    halo.addColorStop(.72, "#6980473b");
    halo.addColorStop(1, "#69804700");
    context.fillStyle = halo;
    context.fillRect(0, 0, width, height);

    context.lineWidth = 1;
    context.strokeStyle = "#cadc8c42";
    context.beginPath();
    context.ellipse(centerX, centerY, radius * 1.28, radius * .29, -.29, 0, turn);
    context.stroke();

    const ocean = context.createRadialGradient(centerX - radius * .26, centerY - radius * .33, 0, centerX, centerY, radius);
    ocean.addColorStop(0, "#263e31");
    ocean.addColorStop(.78, "#10261e");
    ocean.addColorStop(1, "#0c1d17");
    context.fillStyle = ocean;
    context.strokeStyle = "#afcc8480";
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, turn);
    context.fill();
    context.stroke();

    const projected = {};
    const dotScale = Math.max(0.75, Math.min(1.35, radius / 137));
    for (const dot of dots) {
      project(dot, projected);
      if (projected.z < 0) continue;
      context.fillStyle = dot.land ? "#ddf19e" : "#6caa96";
      context.globalAlpha = dot.land ? 0.34 + projected.z * .63 : .13 + projected.z * .24;
      const size = dotScale * (dot.land ? 1.1 + projected.z * .9 : 1.0 + projected.z * .48);
      context.fillRect(projected.x - size / 2, projected.y - size / 2, size, size);
    }
    context.globalAlpha = 1;

    const activeRoute = Math.floor(time / 4.5) % places.length;
    places.forEach((place, index) => {
      const active = index === activeRoute;
      context.strokeStyle = active ? "#efc67c" : "#eac1685e";
      context.lineWidth = active ? 1.45 : .9;
      context.beginPath();
      let drawing = false;
      for (const point of place.route) {
        project(point, projected);
        if (projected.z < 0) drawing = false;
        else if (drawing) context.lineTo(projected.x, projected.y);
        else {
          context.moveTo(projected.x, projected.y);
          drawing = true;
        }
      }
      context.stroke();

      if (active) {
        const step = Math.floor((time * 0.65 % 1) * place.route.length);
        project(place.route[step], projected);
        if (projected.z > 0) {
          context.fillStyle = "#fff0a9";
          context.beginPath();
          context.arc(projected.x, projected.y, 2.2, 0, turn);
          context.fill();
        }
      }
    });

    function marker(point, label, primary) {
      project(point, projected);
      if (projected.z < .03) return;
      const size = primary ? 3.6 : 2.5;
      context.fillStyle = primary ? "#f0f7bf" : "#ffd48a";
      context.globalAlpha = .2;
      context.beginPath();
      context.arc(projected.x, projected.y, size * 2.2, 0, turn);
      context.fill();
      context.globalAlpha = 1;
      context.beginPath();
      context.arc(projected.x, projected.y, size, 0, turn);
      context.fill();

      if (!label) return;
      context.font = '700 12px "Pretendard GOV", sans-serif';
      const textWidth = context.measureText(label).width;
      const x = Math.min(width - textWidth - 13, projected.x + 10);
      const y = projected.y + (primary ? -8 : 18);
      context.lineWidth = 3;
      context.lineJoin = "round";
      context.strokeStyle = "#0b1a16";
      context.strokeText(label, x, y);
      context.fillStyle = "#f0f7df";
      context.fillText(label, x, y);
    }

    places.forEach((place, index) => marker(place.destination, index === activeRoute ? place.name : "", false));
    marker(korea, "한국", true);
    context.lineWidth = 1;
    context.strokeStyle = "#cadc8c50";
    context.beginPath();
    context.ellipse(centerX, centerY, radius * 1.28, radius * .29, -.29, 0, Math.PI);
    context.stroke();
  }

  function textParticles() {
    const buffer = document.createElement("canvas");
    buffer.width = 600;
    buffer.height = 220;
    const mask = buffer.getContext("2d", { willReadFrequently: true });
    mask.font = '900 159px "Pretendard GOV", "Noto Sans CJK KR", sans-serif';
    mask.textAlign = "center";
    mask.textBaseline = "middle";
    mask.fillText("소부장", 300, 116, 540);
    const pixels = mask.getImageData(0, 0, buffer.width, buffer.height).data;
    const points = [];
    let seed = 89;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let y = 0; y < buffer.height; y += 3) {
      for (let x = 0; x < buffer.width; x += 3) {
        if (pixels[(y * buffer.width + x) * 4 + 3] < 120 || random() < .15) continue;
        const angle = random() * turn;
        const distance = .30 + random() * .20;
        points.push({
          x: (x + random() * 2 - 300) / 600,
          y: (y + random() * 2 - 110) / 600,
          startX: Math.cos(angle) * distance,
          startY: Math.sin(angle) * distance * .56,
          angle,
          delay: random() * .66,
          size: .85 + random() * 1.1,
          color: random() < .39 ? "#ffd595" : random() < .5 ? "#d3ef9d" : "#fbf7ce"
        });
      }
    }
    return points;
  }

  function drawParticles(time) {
    if (!particles) particles = textParticles();
    const scale = Math.min(width, height * 1.48);
    const centerX = width * .5;
    const centerY = height * .49;
    const phase = time % 9;
    for (const dot of particles) {
      const progress = Math.min(1, Math.max(0, (phase - dot.delay) / 2.1));
      const spread = Math.min(1, Math.max(0, (phase - 7.35) / 1.65));
      const amount = (1 - (1 - progress) ** 3) * (1 - spread ** 2);
      const swirl = (1 - amount) * Math.sin(dot.angle + time * .8);
      const x = centerX + scale * (dot.startX * (1 - amount) + dot.x * amount + .072 * swirl);
      const y = centerY + scale * (dot.startY * (1 - amount) + dot.y * amount + .043 * swirl);
      const size = dot.size * Math.max(.66, Math.min(1, scale / 530));
      context.fillStyle = dot.color;
      context.globalAlpha = .38 + .6 * amount;
      if (amount < .68 && dot.size > 1.4) {
        context.fillRect(x, y, size, .8);
        context.globalAlpha *= .35;
        context.fillRect(x - (1 - amount) * 8, y, (1 - amount) * 8, .6);
      } else {
        context.fillRect(x, y, size, size);
      }
    }
    context.globalAlpha = 1;
  }

  function paint() {
    if (!width || !height || scene === "card") return;
    context.clearRect(0, 0, width, height);
    if (scene === "globe") drawGlobe(seconds);
    else drawParticles(reduced.matches ? 3.5 : seconds);
  }

  function canPlay() {
    return visible && !document.hidden && !paused && !reduced.matches && scene !== "card" && !drag;
  }

  function tick(time) {
    frame = undefined;
    if (!canPlay()) return;
    if (lastFrame === undefined) lastFrame = time;
    const elapsed = time - lastFrame;
    if (elapsed >= 32) {
      seconds += Math.min(elapsed, 96) / 1000;
      lastFrame = time;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }

  function syncAnimation() {
    if (canPlay()) {
      if (frame === undefined) frame = requestAnimationFrame(tick);
    } else if (frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
      lastFrame = undefined;
    }
  }

  function updateControls() {
    play.hidden = scene === "card" || reduced.matches;
    play.querySelector("span").textContent = paused ? "재생" : "일시 정지";
    play.querySelector("i").className = paused ? "ph ph-play" : "ph ph-pause";
  }

  function selectScene(next) {
    if (scene !== next) {
      scene = next;
      seconds = paused ? 3.5 : 0;
      lastFrame = undefined;
    }
    motion.dataset.scene = scene;
    for (const choice of choices) choice.setAttribute("aria-pressed", String(choice.dataset.motion === scene));
    canvas.hidden = scene === "card";
    canvas.tabIndex = scene === "globe" ? 0 : -1;
    canvas.setAttribute("aria-label", scene === "globe"
      ? "점으로 그린 세계 지도와 대표 반도체 거점. 좌우 화살표로 회전"
      : "입자가 모여 소부장 글자를 만듭니다");
    card.hidden = scene !== "card";
    updateControls();
    paint();
    syncAnimation();
  }

  function resize() {
    const bounds = stage.getBoundingClientRect();
    width = Math.max(1, bounds.width - 2);
    height = Math.max(1, bounds.height - 2);
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint();
  }

  for (const choice of choices) choice.addEventListener("click", () => selectScene(choice.dataset.motion));
  play.addEventListener("click", () => {
    paused = !paused;
    updateControls();
    syncAnimation();
  });
  flip.addEventListener("click", () => {
    const flipped = flip.getAttribute("aria-pressed") !== "true";
    flip.setAttribute("aria-pressed", String(flipped));
    cardStatus.textContent = flipped ? "공시와 재무 · 매출, 영업이익, 순이익" : "기업 프로필 · 소재, 부품, 장비";
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (scene !== "globe" || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
    syncAnimation();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    rotation -= (event.clientX - drag.x) * .009;
    drag.x = event.clientX;
    paint();
  });
  canvas.addEventListener("lostpointercapture", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    drag = undefined;
    syncAnimation();
  });
  canvas.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    rotation += (event.key === "ArrowRight" ? 1 : -1) * Math.PI / 12;
    paint();
  });

  reduced.addEventListener("change", () => {
    updateControls();
    paint();
    syncAnimation();
  });
  document.addEventListener("visibilitychange", syncAnimation);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncAnimation();
    });
    observer.observe(motion);
  }

  motion.hidden = false;
  hero.classList.add("has-motion");
  selectScene("globe");
  resize();
  if ("ResizeObserver" in window) {
    new ResizeObserver(resize).observe(stage);
  } else {
    window.addEventListener("resize", resize);
  }

  if (document.fonts) {
    document.fonts.ready.then(() => {
      particles = undefined;
      paint();
    });
  }

  fetch("data/geo/home-globe-land.json")
    .then((response) => response.ok ? response.json() : null)
    .then((mask) => {
      if (!mask || mask.sampleCount !== dots.length) return;
      for (const index of mask.land) dots[index].land = true;
      paint();
    })
    .catch(() => { /* The globe remains usable while the land mask is unavailable. */ });
})();
