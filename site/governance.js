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
    const rows = t.rows.map((r, ri) => `<tr${total.has(ri) ? ' class="gv-total"' : ""}>${r.map((v, i) => `<td${num.has(i) ? ' class="num"' : ""}>${star(v)}</td>`).join("")}</tr>`).join("");
    return `<h4 class="gv-h">${esc(t.title)}</h4><div class="gv-tw"><table class="gv-tbl"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`
      + (t.notes || []).map((n) => `<p class="gv-n">${esc(n)}</p>`).join("");
  }

  function sources(src) {
    return Object.entries(src || {}).map(([k, items]) => `<p class="gv-src"><b>${esc(k)}</b>`
      + items.map((s) => (safe(s.url) ? `<a href="${safe(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>` : `<span>${esc(s.label)}</span>`)).join("")
      + "</p>").join("");
  }

  function render(el, d) {
    const chart = `<div class="gv-canvas gv-chart">${d.chart.boxes.map((b) => boxHtml(b, true)).join("")}<svg class="gv-svg" aria-hidden="true"></svg></div>`;
    const fam = `<div class="gv-canvas gv-fam" style="--cols:${d.family.cols || 2}">${d.family.boxes.map((b) => boxHtml(b, false)).join("")}<svg class="gv-svg" aria-hidden="true"></svg></div>`;
    el.innerHTML = `<div class="gv-top"><span class="gv-kick">${esc(d.company)}  ${esc(d.market || "")}  ${esc(d.stock_code || "")}</span><span>지분 기준일  <b>${esc(d.asof)}</b></span></div>`
      + `<p class="gv-legend"><b class="gv-star">★</b> 국내 상장사 · 별표가 없는 회사는 비상장사</p>`
      + `<p class="gv-owner"><b>오너 지분</b>${esc(d.owner_line)}</p>`
      + `<div class="gv-grid">${panel("gv-left", "지분 계통도", d.chart.caption, chart)}${panel("gv-right", "오너 가족관계도", d.family.caption, fam)}</div>`
      + (d.notes || []).map((n) => `<p class="gv-n">${esc(n)}</p>`).join("")
      + sources(d.sources)
      + (d.tables || []).map(table).join("")
      + `<p class="gv-n gv-auto">* 지분율·주식 수는 DART 정기보고서(최대주주 및 특수관계인 현황)를 매일 확인해 새 보고서가 나오면 바뀝니다. 가족관계·직함·출자 구조는 공시·보도를 확인해 정리한 값입니다.</p>`;
    const draw = () => { el.querySelectorAll(".gv-canvas").forEach((c, i) => lines(c, i === 0 ? d.chart.links : d.family.links)); };
    draw();
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(draw).observe(el);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  }

  function rect(canvas, id) {
    const n = canvas.querySelector(`[data-id="${id}"]`);
    if (!n) return null;
    const r = canvas.getBoundingClientRect(), b = n.getBoundingClientRect();
    const x = b.left - r.left, y = b.top - r.top;
    return { l: x, t: y, r: x + b.width, b: y + b.height, w: b.width, h: b.height, cx: x + b.width / 2, cy: y + b.height / 2 };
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

  window.renderGovernance = render;
})();
