// 협력사 프로필 '지분·지배구조' 한 페이지.
// 왼쪽 지분 계통도(남색 머리띠) + 오른쪽 오너 가족관계도(청록 머리띠), 아래에 주주별 지분 표.
// 상자 위치(r 행, c 열, s 칸)는 data/governance/<고유번호>.json 에 적은 그대로 놓고, 선은 그린 뒤 이어 붙인다.
// 숫자는 scripts/build_governance.py 가 DART 최대주주 현황으로 채운 값이다. 여기서 값을 만들지 않는다.
(function () {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safe = (u) => (/^https?:\/\//i.test(u || "") ? esc(u) : "");
  const star = (t) => esc(t).replace(/^★/, '<b class="gv-star">★</b>');

  function boxHtml(b, grid) {
    const kind = b.kind || "plain";
    const col = grid ? `grid-row:${b.r + 1};grid-column:${b.c + 1} / span ${b.s || 1}` : `grid-row:${b.r + 1};grid-column:${b.c + 1}`;
    if (kind === "heading") return `<div class="gv-box gv-k-heading" data-id="${esc(b.id)}" style="${col}">${star(b.title)}</div>`;
    if (kind === "note") return `<div class="gv-box gv-k-note" data-id="${esc(b.id)}" style="${col}">${(b.lines || []).map(esc).join("<br>")}</div>`;
    return `<div class="gv-box gv-k-${esc(kind)}" data-id="${esc(b.id)}" style="${col}">`
      + (b.title ? `<b class="gv-t">${star(b.title)}</b>` : "")
      + (b.title2 ? `<b class="gv-t">${star(b.title2)}</b>` : "")
      + (b.pct ? `<span class="gv-p">${esc(b.pct)}</span>` : "")
      + (b.em ? `<span class="gv-em">${esc(b.em)}</span>` : "")
      + (b.lines || []).map((l) => `<span class="gv-l">${esc(l)}</span>`).join("")
      + "</div>";
  }

  function panel(cls, title, caption, body) {
    return `<section class="gv-panel ${cls}"><header><h3>${esc(title)}</h3><span>${esc(caption || "")}</span></header>${body}</section>`;
  }

  function table(t) {
    const num = new Set(t.num || []), total = new Set(t.total || []);
    const head = t.header.map((h, i) => `<th${num.has(i) ? ' class="num"' : ""}>${star(h)}</th>`).join("");
    const rows = t.rows.map((r, ri) => `<tr${total.has(ri) ? ' class="gv-total"' : ""}>${r.map((v, i) => `<td class="${num.has(i) ? "num" : "text"}" data-label="${esc(t.header[i] || "")}">${star(v)}</td>`).join("")}</tr>`).join("");
    return `<h4 class="gv-h">${esc(t.title)}</h4><div class="gv-tw"><table class="gv-tbl"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`
      + (t.notes || []).map((n) => `<p class="gv-n">${esc(n)}</p>`).join("");
  }

  // Word 로 복사·저장할 때는 그림 대신 같은 내용을 표로 넣는다 (화면에는 보이지 않는다)
  function wordTables(d) {
    const text = (b) => [b.title, b.title2, b.pct, b.em, ...(b.lines || [])].filter(Boolean).join(" · ");
    const byId = (boxes) => Object.fromEntries(boxes.map((b) => [b.id, b]));
    const cb = byId(d.chart.boxes);
    const edges = (d.chart.links || []).filter((k) => (k.kind || "arrow") === "arrow" && cb[k.from] && cb[k.to])
      .map((k) => [text(cb[k.from]), text(cb[k.to]), k.label || ""]);
    const people = d.family.boxes.filter((b) => b.kind !== "note" && b.kind !== "heading").map((b) => [b.title || "", (b.lines || []).join(" · ")]);
    const others = d.chart.boxes.filter((b) => b.kind === "note" || b.kind === "heading" || !(d.chart.links || []).some((k) => k.from === b.id || k.to === b.id))
      .map((b) => [text(b) || (b.lines || []).join(" · ")]);
    const tbl = (title, header, rows) => (rows.length ? table({ title, header, rows }) : "");
    return `<div data-wordonly data-gvimg hidden></div><div data-wordonly data-gvtables hidden>`
      + tbl("지분 계통도(출자 관계)", ["출자자", "출자 대상", "지분"], edges)
      + tbl("지분 계통도(기타)", ["내용"], others)
      + tbl("오너 가족관계도", ["인물", "직함·관계"], people)
      + `</div>`;
  }

  function sources(src) {
    return Object.entries(src || {}).map(([k, items]) => `<p class="gv-src"><b>${esc(k)}</b>`
      + items.map((s) => (safe(s.url) ? `<a href="${safe(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>` : `<span>${esc(s.label)}</span>`)).join("")
      + "</p>").join("");
  }

  // 보고서형 카드(지분 계통도 + 오너 가족관계도 + 보유 현황, 2026.9.30 공시 기준). scripts/gov3/infographic2.py 로 만든 그림.
  // 그림을 못 불러오면 아래의 기존 계통도를 다시 보여 준다.
  const REPORTS = new Set(["00118804", "01478712", "00484682", "01135941", "00521390", "01109539", "01489648", "00569691", "00223434", "01261893"]);
  const hasReport = (d) => REPORTS.has(d.corp_code) || !!d.report_only;
  function report(d) {
    if (!hasReport(d)) return "";
    const f = `data/gov-report/${esc(d.corp_code)}`;
    return `<figure class="gv-report" data-nocopy><a href="${f}.png" target="_blank" rel="noopener"><img src="${f}.png?v=20261222" alt="${esc(d.company)} 지배구조 및 계열사 지분 계통도" loading="lazy"`
      + ` onerror="var g=this.closest('.gv').querySelector('.gv-grid');if(g)g.hidden=false;this.closest('figure').remove();"></a>`
      + `<figcaption>보고서 형식 · ${esc(d.asof)} 공시 기준 <a href="${f}.png" download>PNG 저장</a><a href="${f}.pdf" download>PDF 저장</a></figcaption></figure>`;
  }

  // 수작업 외 회사: 공시로 자동 생성한 카드 그림과 출처만 보여 준다
  function renderReportOnly(el, d) {
    const note = d.audit
      ? "* 비상장사는 분기·반기보고서가 없어 DART 감사보고서 주석(회사의 개요·주주현황·특수관계자·종속기업)을 옮겼습니다. 가족관계·직함은 보도로 확인된 것만 출처와 함께 표시하고, 확인되지 않은 관계는 선을 긋지 않았습니다."
      : "* DART 정기보고서(최대주주 및 특수관계인·임원 현황·타법인출자)로 자동 생성했습니다. 가족관계는 공시 '관계' 칸에 배우자·자녀로 적힌 경우만 선으로 잇고, 추정하지 않았습니다.";
    el.innerHTML = `<div class="gv-top"><span class="gv-kick">${esc(d.company)}  ${esc(d.market || "")}  ${esc(d.stock_code || "")}</span><span>기준  <b>${esc(d.asof)}</b></span></div>`
      + `<p class="gv-owner"><b>최대주주</b>${esc(d.owner_line)}</p>`
      + report(d).replace(" onerror=", " data-x=")
      + sources(d.sources)
      + `<p class="gv-n gv-auto">${note}</p>`;
  }

  function render(el, d) {
    if (d.report_only) return renderReportOnly(el, d);
    const chart = `<div class="gv-fit"><div class="gv-canvas gv-chart">${d.chart.boxes.map((b) => boxHtml(b, true)).join("")}<svg class="gv-svg" aria-hidden="true"></svg></div></div>`;
    const fam = `<div class="gv-fit"><div class="gv-canvas gv-fam" style="--cols:${d.family.cols || 2}">${d.family.boxes.map((b) => boxHtml(b, false)).join("")}<svg class="gv-svg" aria-hidden="true"></svg></div></div>`;
    el.innerHTML = `<div class="gv-top"><span class="gv-kick">${esc(d.company)}  ${esc(d.market || "")}  ${esc(d.stock_code || "")}</span><span>지분 기준일  <b>${esc(d.asof)}</b></span></div>`
      + `<p class="gv-legend"><b class="gv-star">★</b> 국내 상장사 · 별표가 없는 회사는 비상장사</p>`
      + `<p class="gv-owner"><b>오너 지분</b>${esc(d.owner_line)}</p>`
      + wordTables(d)
      + report(d)
      + `<div class="gv-grid" data-nocopy${REPORTS.has(d.corp_code) ? " hidden" : ""}>${panel("gv-left", "지분 계통도", d.chart.caption, chart)}${panel("gv-right", "오너 가족관계도", d.family.caption, fam)}</div>`
      + (d.notes || []).map((n) => `<p class="gv-n">${esc(n)}</p>`).join("")
      + sources(d.sources)
      + (d.tables || []).map(table).join("")
      + `<p class="gv-n gv-auto">* 지분율·주식 수는 DART 정기보고서(최대주주 및 특수관계인 현황)를 매일 확인해 새 보고서가 나오면 바뀝니다. 가족관계·직함·출자 구조는 공시·보도를 확인해 정리한 값입니다.</p>`;
    const draw = () => { el.querySelectorAll(".gv-canvas").forEach((c, i) => { fit(c); lines(c, i === 0 ? d.chart.links : d.family.links); }); };
    draw();
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(draw).observe(el);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  }

  // 칸이 그림의 최소 폭보다 좁으면 가로 스크롤 대신 그림 전체를 비율대로 줄인다
  function fit(canvas) {
    const wrap = canvas.parentElement;
    canvas.style.transform = ""; canvas.style.width = ""; wrap.style.height = "";
    const min = parseFloat(getComputedStyle(canvas).minWidth) || 0;
    const avail = wrap.clientWidth;
    const k = min && avail && avail < min ? avail / min : 1;
    canvas.dataset.k = k;
    if (k < 1) {
      canvas.style.width = `${min}px`;
      canvas.style.transform = `scale(${k})`;
      wrap.style.height = `${canvas.offsetHeight * k}px`;
    }
  }

  function rect(canvas, id) {
    const n = canvas.querySelector(`[data-id="${id}"]`);
    if (!n) return null;
    const r = canvas.getBoundingClientRect(), b = n.getBoundingClientRect();
    const k = parseFloat(canvas.dataset.k) || 1; // 줄인 그림은 화면 좌표를 원래 크기로 되돌린다
    const x = (b.left - r.left) / k, y = (b.top - r.top) / k, w = b.width / k, h = b.height / k;
    return { l: x, t: y, r: x + w, b: y + h, w, h, cx: x + w / 2, cy: y + h / 2 };
  }

  function lines(canvas, links) {
    const svg = canvas.querySelector(".gv-svg");
    svg.setAttribute("width", canvas.scrollWidth); svg.setAttribute("height", canvas.scrollHeight);
    let out = '<defs><marker id="gv-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z"/></marker></defs>';
    const label = (x, y, text, anchor = "start") => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="gv-lb">${esc(text)}</text>`;
    (links || []).forEach((k) => {
      const kind = k.kind || "arrow";
      let a;
      if (k.from.includes("+")) { // 부부 사이 한가운데에서 자녀로 내려간다
        const [p, q] = k.from.split("+").map((id) => rect(canvas, id));
        if (!p || !q) return;
        const left = p.l < q.l ? p : q, right = p.l < q.l ? q : p;
        const x = (left.r + right.l) / 2;
        a = { cx: x, l: x, r: x, w: 0, t: left.cy, b: left.cy };
      } else a = rect(canvas, k.from);
      const b = rect(canvas, k.to);
      if (!a || !b) return;
      const cls = kind === "arrow" ? "gv-ar" : "gv-ln";
      const mk = kind === "arrow" ? ' marker-end="url(#gv-ah)"' : "";
      if (kind === "couple") {
        const y = Math.min(a.cy, b.cy);
        out += `<path class="${cls}" d="M${Math.min(a.r, b.r)},${y} H${Math.max(a.l, b.l)}"/>`;
        return;
      }
      if (b.t < a.b - 4 || kind === "side") { // 옆으로 가는 선
        const y = (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2;
        out += `<path class="${cls}" d="M${a.r},${y} H${b.l - 2}"${mk}/>`;
        if (k.label) out += label((a.r + b.l) / 2, y - 7, k.label, "middle");
        return;
      }
      let x1 = k.fx != null ? a.l + a.w * k.fx : a.cx;
      let x2 = k.tx != null ? b.l + b.w * k.tx : b.cx;
      if (k.fx == null && k.tx == null && a.w > 0) {
        // 곧은 선: 좁은 상자 → 그 아래 넓은 상자, 또는 넓은 상자 → 같은 줄에 하나뿐인 좁은 상자
        const fan = links.filter((o) => o.from === k.from && (o.kind || "arrow") === kind).map((o) => rect(canvas, o.to)).filter((o) => o && Math.abs(o.t - b.t) < 4).length;
        if (k.straight && b.cx > a.l && b.cx < a.r) x1 = x2 = b.cx;
        else if (a.cx > b.l + 8 && a.cx < b.r - 8 && b.w >= a.w) x1 = x2 = a.cx;
        else if (fan === 1 && b.cx > a.l + 8 && b.cx < a.r - 8) x1 = x2 = b.cx;
      } else if (k.fx != null && k.tx == null && x1 > b.l + 8 && x1 < b.r - 8) x2 = x1;
      const end = kind === "arrow" ? b.t - 2 : b.t;
      const midY = kind === "arrow" ? a.b + Math.min(24, (b.t - a.b) / 2) : b.t - Math.min(22, (b.t - a.b) / 2);
      const straight = Math.abs(x1 - x2) < 1.5;
      out += `<path class="${cls}" d="${straight ? `M${x1},${a.b} V${end}` : `M${x1},${a.b} V${midY} H${x2} V${end}`}"${mk}/>`;
      if (k.label) {
        const segTop = straight ? a.b : midY;
        out += kind === "arrow"
          ? (k.side === "left" ? label(x2 - 8, (segTop + end) / 2 + 5, k.label, "end") : label(x2 + 8, (segTop + end) / 2 + 5, k.label))
          : label(x1, midY + 5, k.label, "middle");
      }
    });
    svg.innerHTML = out;
  }

  // ── Word 저장용 그림: 화면과 같은 계통도·가족관계도를 밝은 색으로 다시 그려 PNG 로 만든다 ──
  const LIGHT = "--gv-navy:#153454;--gv-navy-ink:#172d41;--gv-teal:#00746d;--gv-sub:#435f78;--gv-link:#145b86;"
    + "--gv-box:#f4f7fa;--gv-box-line:#c9d6e2;--gv-owner:#eaf2fa;--gv-fam:#f3f8f6;--gv-fam-line:#bfdcd3;"
    + "--gv-famown:#e4f3ee;--gv-row2:#f1f6fa;--gv-total:#e6f4ef;--gv-wire:#4b5d70;--gv-bg:#fff;color:#172d41;background:#fff;";

  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  const visible = (c) => c && c !== "transparent" && !/rgba\(.*,\s*0\)$/.test(c);

  // 글자는 줄바꿈된 모양 그대로: 글자마다 위치를 재서 같은 줄끼리 묶어 쓴다
  function drawText(g, node, origin) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const cs = getComputedStyle(t.parentElement);
      g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      g.fillStyle = cs.color; g.textBaseline = "alphabetic";
      const runs = [];
      for (let i = 0; i < t.length; i++) {
        range.setStart(t, i); range.setEnd(t, i + 1);
        const r = range.getClientRects()[0];
        if (!r) continue;
        const last = runs[runs.length - 1];
        if (last && Math.abs(last.top - r.top) < 2) last.text += t.data[i];
        else runs.push({ text: t.data[i], left: r.left, top: r.top, h: r.height });
      }
      const fs = parseFloat(cs.fontSize);
      runs.forEach((u) => g.fillText(u.text.replace(/\s+$/, ""), u.left - origin.left, u.top - origin.top + u.h / 2 + fs * 0.36));
    }
  }

  function drawSvg(g, svg) {
    svg.querySelectorAll("path").forEach((p) => {
      if (p.closest("marker")) return;
      const cs = getComputedStyle(p);
      const pts = []; let x = 0, y = 0;
      (p.getAttribute("d").match(/[MHV][^MHV]*/g) || []).forEach((cmd) => {
        const v = cmd.slice(1).split(/[ ,]+/).filter(Boolean).map(Number);
        if (cmd[0] === "M") { x = v[0]; y = v[1]; } else if (cmd[0] === "H") x = v[0]; else y = v[0];
        pts.push([x, y]);
      });
      if (pts.length < 2) return;
      g.strokeStyle = cs.stroke; g.lineWidth = parseFloat(cs.strokeWidth) || 1.6;
      g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke();
      if (p.getAttribute("marker-end")) {
        const [x1, y1] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1];
        const ang = Math.atan2(y2 - y1, x2 - x1), L = 9, W = 4.5;
        g.fillStyle = cs.stroke; g.beginPath(); g.moveTo(x2 + 2 * Math.cos(ang), y2 + 2 * Math.sin(ang));
        g.lineTo(x2 - L * Math.cos(ang) + W * Math.sin(ang), y2 - L * Math.sin(ang) - W * Math.cos(ang));
        g.lineTo(x2 - L * Math.cos(ang) - W * Math.sin(ang), y2 - L * Math.sin(ang) + W * Math.cos(ang)); g.closePath(); g.fill();
      }
    });
    svg.querySelectorAll("text").forEach((t) => {
      const cs = getComputedStyle(t);
      g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      g.textAlign = { middle: "center", end: "right" }[t.getAttribute("text-anchor")] || "left";
      const x = +t.getAttribute("x"), y = +t.getAttribute("y");
      g.lineWidth = 4; g.strokeStyle = "#fff"; g.strokeText(t.textContent, x, y);
      g.fillStyle = cs.fill; g.fillText(t.textContent, x, y); g.textAlign = "left";
    });
  }

  function snapshot(canvasEl, title, caption, color) {
    const S = 2, head = 40;
    const w = canvasEl.scrollWidth, h = canvasEl.scrollHeight + head;
    const cv = document.createElement("canvas"); cv.width = w * S; cv.height = h * S;
    const g = cv.getContext("2d"); g.scale(S, S);
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
    const font = getComputedStyle(canvasEl).fontFamily;
    rr(g, 0, 0, w, 34, 4); g.fillStyle = color; g.fill();
    g.fillStyle = "#fff"; g.font = `700 17px ${font}`; g.fillText(title, 14, 23);
    if (caption) { g.font = `400 12px ${font}`; g.textAlign = "right"; g.fillText(caption, w - 14, 22); g.textAlign = "left"; }
    g.translate(0, head);
    const origin = canvasEl.getBoundingClientRect();
    canvasEl.querySelectorAll(".gv-box").forEach((b) => {
      const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
      const x = r.left - origin.left, y = r.top - origin.top, rad = parseFloat(cs.borderTopLeftRadius) || 0;
      if (visible(cs.backgroundColor)) { rr(g, x, y, r.width, r.height, rad); g.fillStyle = cs.backgroundColor; g.fill(); }
      if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none") {
        rr(g, x + 0.5, y + 0.5, r.width - 1, r.height - 1, rad); g.strokeStyle = cs.borderTopColor; g.lineWidth = parseFloat(cs.borderTopWidth); g.stroke();
      }
    });
    drawSvg(g, canvasEl.querySelector(".gv-svg"));
    canvasEl.querySelectorAll(".gv-box").forEach((b) => drawText(g, b, origin));
    return { title, data: cv.toDataURL("image/png"), w, h };
  }

  // 반환: [{title, data(PNG dataURL), w, h}] — 실패하면 빈 배열(그때는 표로 대신 넣는다)
  async function images(d) {
    if (!d) return [];
    if (hasReport(d)) {
      // 보고서형 카드 그림을 그대로 넣는다(PNG는 2배 해상도). 못 받으면 아래 방식으로 그린다.
      try {
        const res = await fetch(`data/gov-report/${d.corp_code}.png?v=20261222`);
        if (res.ok) {
          const blob = await res.blob();
          const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
          const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = data; });
          return [{ title: "지배구조 및 계열사 지분 계통도", data, w: im.naturalWidth / 2, h: im.naturalHeight / 2 }];
        }
      } catch (e) { /* 아래 방식으로 */ }
    }
    if (d.report_only) return [];
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const host = document.createElement("div");
    host.className = "gv";
    host.setAttribute("style", `${LIGHT}position:fixed;left:-20000px;top:0;width:960px;`);
    host.innerHTML = `<div class="gv-canvas gv-chart" style="width:960px">${d.chart.boxes.map((b) => boxHtml(b, true)).join("")}<svg class="gv-svg"></svg></div>`
      + `<div class="gv-canvas gv-fam" style="--cols:${d.family.cols || 2};width:${Math.max(420, 190 * (d.family.cols || 2))}px">${d.family.boxes.map((b) => boxHtml(b, false)).join("")}<svg class="gv-svg"></svg></div>`;
    document.body.appendChild(host);
    try {
      const [c1, c2] = host.querySelectorAll(".gv-canvas");
      lines(c1, d.chart.links); lines(c2, d.family.links);
      return [snapshot(c1, "지분 계통도", d.chart.caption, "#153454"), snapshot(c2, "오너 가족관계도", d.family.caption, "#00746d")];
    } catch (e) {
      return [];
    } finally {
      host.remove();
    }
  }

  window.renderGovernance = render;
  window.governanceImages = images;
})();
