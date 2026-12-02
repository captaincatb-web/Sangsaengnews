/* 연도·분기 실적 차트(소부장 경영 정보 dashboard.js 의 '연도별 실적 추이'·'분기 실적 추이'와 같은 그림).
   매출 막대(왼쪽 축) + 영업이익 막대(오른쪽 축) + 영업이익률 선(위쪽 띠) + 위 요약 띠(마우스 올림·누르면 고정) + 수치 표.
   window.ComboChart = { combo, yearTable, quarterTable, qShort, width } */
(() => {
  'use strict';
  const num = (v) => Math.round(v).toLocaleString('ko-KR');
  const won = (v) => (v == null || !isFinite(v) ? '-' : Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(1)}조` : `${num(v)}억`);
  const pc = (v, d = 1) => (v == null || !isFinite(v) ? '-' : `${v.toFixed(d)}%`);
  const sg = (v, d = 1) => (v == null || !isFinite(v) ? '-' : `${v > 0 ? '+' : ''}${v.toFixed(d)}%`);
  const pp = (v) => (v == null || !isFinite(v) ? '-' : Math.abs(v) < 0.05 ? '보합' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%p`);
  const tone = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const growth = (a, b) => (b > 0 && a != null ? (a / b - 1) * 100 : null);
  const share = (n, d) => (d ? (n / d) * 100 : null);
  const width = () => (window.innerWidth < 640 ? 380 : 520);
  const wonRow = (vals) => (Math.max(...vals.filter((v) => v != null).map(Math.abs), 0) >= 10000 ? (v) => (v == null ? '-' : `${(v / 10000).toFixed(1)}조`) : won);

  function fitAxes(...series) {
    const base = series.map((vals) => {
      const v = vals.filter((x) => x != null);
      if (!v.length) return { lo0: 0, top: 1 };
      const mn = Math.min(...v), mx = Math.max(...v), up = Math.max((mx - mn) * 0.12, Math.abs(mx) * 0.01, 1), down = Math.max((mx - mn) * 0.35, Math.abs(mx) * 0.03, 1);
      return { lo0: mn >= 0 ? Math.max(0, mn - down) : mn - down, top: mx + up };
    });
    const fit = (b, k) => {
      const e10 = Math.pow(10, Math.floor(Math.log10((b.top - b.lo0) / k || 1)));
      for (const f of [1, 2, 2.5, 5, 10, 20, 25, 50]) { const step = f * e10, lo = Math.floor(b.lo0 / step) * step; if (lo + step * k >= b.top) return { lo, step, waste: (step * k) / (b.top - b.lo0) }; }
      return null;
    };
    let best = null;
    [3, 4, 5, 6].forEach((k) => { const ax = base.map((b) => fit(b, k)); if (ax.every(Boolean)) { const w = ax.reduce((t, x) => t + x.waste, 0); if (!best || w < best.w) best = { k, ax, w }; } });
    return best;
  }

  function combo(labels, sales, ops, opt = {}) {
    const W = width(), n = labels.length, H = 300, L = 50, R = 50, T = 18, B = 28, pw = W - L - R, ph = H - T - B, band = 100;
    const margins = sales.map((v, i) => (v > 0 && ops[i] != null ? share(ops[i], v) : null));
    const { k, ax: [A] } = fitAxes(sales, ops);
    const O = (() => {
      const hs = (i) => Math.max(0.05, (sales[i] - A.lo) / (A.step * k));
      const req = Math.max(1, ...ops.map((o, i) => (o > 0 && sales[i] != null ? o / (0.9 * hs(i)) : 0)));
      const mn = Math.min(0, ...ops.filter((x) => x != null)), mx = Math.max(0, ...ops.filter((x) => x != null));
      const need = mn < 0 ? Math.max(req, -mn * 1.15 + mx) : req;
      const e10 = Math.pow(10, Math.floor(Math.log10(need / k)));
      for (let pass = 0; pass < 3; pass++) {
        for (const f of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
          const step = f * e10 * Math.pow(10, pass), lo = mn < 0 ? -Math.ceil((-mn * 1.15) / step) * step : 0;
          if (step * k >= need && lo + step * k >= mx) return { lo, step };
        }
      }
      return { lo: mn < 0 ? -Math.ceil(-mn * 1.15) : 0, step: Math.ceil(need / k) };
    })();
    const bh = ph - band, mk = (ax) => { const hi = ax.lo + ax.step * k; return (v) => T + band + bh - ((v - ax.lo) / (hi - ax.lo)) * bh; };
    const yS = mk(A), yO = mk(O), base = (ax) => (ax.lo < 0 ? 0 : ax.lo);
    const mv = margins.filter((v) => v != null), mn = mv.length ? Math.min(...mv) : 0, mx = mv.length ? Math.max(...mv) : 1, mpad = Math.max((mx - mn) * 0.2, 0.4), mLo = mn - mpad, span = (mx + mpad) - mLo || 1;
    const ym = (v) => T + 16 + (1 - (v - mLo) / span) * (band - 30);
    const slot = pw / n, bw = Math.min(opt.bw || 22, slot * 0.32), cx = (i) => L + slot * i + slot / 2;
    const full = opt.full || labels;
    const stripOf = (i) => `<b class="st-l">${esc(full[i])}</b><span class="st-b" style="--c:var(--blue)">매출 <b>${won(sales[i])}</b></span><span class="st-b" style="--c:var(--green)">영업이익 <b>${won(ops[i])}</b></span><span class="st-b" style="--c:var(--orange)">이익률 <b>${pc(margins[i])}</b></span>`;
    const lastI = (() => { for (let i = n - 1; i >= 0; i--) if (sales[i] != null) return i; return -1; })();
    const strip = lastI >= 0 ? `<div class="db-strip th-only" aria-live="polite">${stripOf(lastI)}</div>` : '';
    let g = `<text class="ax" x="${L - 6}" y="${T + 12}" text-anchor="end">이익률</text><line class="grid" x1="${L}" x2="${W - R}" y1="${T + band - 4}" y2="${T + band - 4}" stroke-dasharray="2 3"/>`;
    const fS = wonRow([A.lo, A.lo + A.step * k]), fO = wonRow([O.lo, O.lo + O.step * k]);
    for (let i = 0; i <= k; i++) {
      const vs = A.lo + A.step * i, vo = O.lo + O.step * i, yy = yS(vs);
      g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text class="ax axl" x="${L - 6}" y="${yy + 4}" text-anchor="end">${fS(vs)}</text><text class="ax axr" x="${W - R + 6}" y="${yy + 4}">${fO(vo)}</text>`;
    }
    if (O.lo < 0) g += `<line x1="${L}" x2="${W - R}" y1="${yO(0)}" y2="${yO(0)}" stroke="var(--text-3)" stroke-width="1"/>`;
    labels.forEach((l, i) => {
      const x = cx(i), s = sales[i], o = ops[i];
      if (s == null) { g += `<text class="ax" x="${x}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`; return; }
      g += `<g class="slot" style="--i:${i}" data-strip="${esc(stripOf(i))}"><rect class="colbg" x="${x - slot / 2 + 2}" y="${T}" width="${slot - 4}" height="${ph}" rx="10"/>`;
      g += `<rect class="bar${s < 0 ? ' neg' : ''}" x="${x - bw - 1}" y="${Math.min(yS(s), yS(base(A)))}" width="${bw}" height="${Math.max(1, Math.abs(yS(s) - yS(base(A))))}" rx="3" fill="var(--blue)"/>`;
      if (o != null) g += `<rect class="bar${o < 0 ? ' neg' : ''}" x="${x + 1}" y="${Math.min(yO(o), yO(base(O)))}" width="${bw}" height="${Math.max(1, Math.abs(yO(o) - yO(base(O))))}" rx="3" fill="${o < 0 ? 'var(--down)' : 'var(--green)'}"/>`;
      if (opt.values) g += `<text class="val" x="${x - bw / 2 - 1}" y="${yS(s) - 5}" text-anchor="middle">${won(s)}</text>`;
      g += `<text class="ax" x="${x}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`;
      g += `<rect class="hit" x="${x - slot / 2}" y="${T}" width="${slot}" height="${ph}" data-tip="${esc(full[i])} 매출 ${won(s)} · 영업이익 ${won(o)} · 이익률 ${pc(margins[i])}"/></g>`;
    });
    const pts = margins.map((m, i) => (m == null ? null : [cx(i), ym(m), m])).filter(Boolean);
    g += `<polyline points="${pts.map((p) => p[0] + ',' + p[1]).join(' ')}" fill="none" stroke="var(--orange)" stroke-width="2.2" stroke-linejoin="round"/>`;
    pts.forEach((p) => (g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--card)" stroke="var(--orange)" stroke-width="2"/><text class="mval" x="${p[0]}" y="${p[1] - 8}" text-anchor="middle">${pc(p[2])}</text>`));
    return `<div class="db-chart">${strip}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || '')}">${g}</svg></div>`;
  }

  // 연도별 표: 매출·영업이익·이익률, 마지막 열은 전년 대비
  function yearTable(years, s, o) {
    const n = years.length, last = n - 1, m = s.map((v, i) => (v > 0 && o[i] != null ? share(o[i], v) : null));
    const row = (k, vals, fmt, d) => `<tr><th scope="row">${k}</th>${vals.map((v) => `<td>${fmt(v)}</td>`).join('')}<td class="${d.cls || ''}">${d.txt}</td></tr>`;
    const gr = (a, b) => { const v = growth(a, b); return { txt: sg(v), cls: tone(v) }; };
    const sd = n > 1 ? gr(s[last], s[last - 1]) : { txt: '-' };
    const od = n < 2 || o[last] == null || o[last - 1] == null ? { txt: '-' }
      : o[last - 1] > 0 && o[last] < 0 ? { txt: '적자 전환', cls: 'down' } : o[last - 1] < 0 && o[last] > 0 ? { txt: '흑자 전환', cls: 'up' }
      : o[last - 1] < 0 ? { txt: '적자 지속', cls: 'down' } : gr(o[last], o[last - 1]);
    const md = n > 1 && m[last] != null && m[last - 1] != null ? { txt: pp(m[last] - m[last - 1]), cls: tone(m[last] - m[last - 1]) } : { txt: '-' };
    return `<div class="db-qwrap"><table class="db-tbl db-ytbl"><thead><tr><th scope="col">구분</th>${years.map((y) => `<th scope="col">${esc(y)}</th>`).join('')}<th scope="col">전년 대비</th></tr></thead><tbody>`
      + row('매출', s, wonRow(s), sd) + row('영업이익', o, wonRow(o), od) + row('영업이익률', m, (v) => pc(v), md) + '</tbody></table></div>';
  }

  // 분기 표: 매출·영업이익·이익률·매출 전년 동기 대비
  function quarterTable(labels, s, o) {
    const m = s.map((v, i) => (v > 0 && o[i] != null ? share(o[i], v) : null));
    const y = s.map((v, i) => (i >= 4 ? growth(v, s[i - 4]) : null));
    const row = (k, vals, fmt) => `<tr><th scope="row">${k}</th>${vals.map((v) => `<td${typeof v === 'number' && v < 0 ? ' class="down"' : ''}>${fmt(v)}</td>`).join('')}</tr>`;
    return `<div class="db-qwrap"><table class="db-tbl db-ytbl db-qtbl"><thead><tr><th scope="col">구분</th>${labels.map((l) => `<th scope="col">${esc(l)}</th>`).join('')}</tr></thead><tbody>`
      + row('매출', s, wonRow(s)) + row('영업이익', o, wonRow(o)) + row('영업이익률', m, (v) => pc(v)) + row('매출 전년 동기 대비', y, (v) => sg(v))
      + '</tbody></table></div>';
  }

  // 좁은 화면 분기 라벨: 해가 바뀌는 1Q와 첫 칸에만 연도를 남긴다
  const qShort = (labels) => labels.map((l, i) => l.replace(/^'(\d\d)\.(\d)Q$/, (mm, yy, q) => (i === 0 || q === '1' ? mm : `${q}Q`)));

  // 요약 띠: 마우스를 올린 칸 값을 보여 주고, 누르면 고정(한 번 더 누르면 해제)
  document.addEventListener('mouseover', (e) => {
    const g = e.target.closest && e.target.closest('g.slot'), st = g && g.closest('.db-chart') && g.closest('.db-chart').querySelector('.db-strip');
    if (!st) return;
    if (!st.dataset.def) st.dataset.def = st.innerHTML;
    st.innerHTML = g.dataset.strip;
  });
  document.addEventListener('mouseout', (e) => {
    const g = e.target.closest && e.target.closest('g.slot');
    if (!g || (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('g.slot'))) return;
    const st = g.closest('.db-chart') && g.closest('.db-chart').querySelector('.db-strip');
    if (st && st.dataset.def) st.innerHTML = st.classList.contains('pinned') ? st.dataset.pinHtml : st.dataset.def;
  });
  document.addEventListener('click', (e) => {
    const g = e.target.closest && e.target.closest('g.slot'), box = g && g.closest('.db-chart'), st = box && box.querySelector('.db-strip');
    if (!st) return;
    if (!st.dataset.def) st.dataset.def = st.innerHTML;
    const was = g.classList.contains('pin');
    box.querySelectorAll('g.slot.pin').forEach((x) => x.classList.remove('pin'));
    if (was) { st.classList.remove('pinned'); st.innerHTML = st.dataset.def; }
    else { g.classList.add('pin'); st.classList.add('pinned'); st.dataset.pinHtml = g.dataset.strip; st.innerHTML = g.dataset.strip; }
    st.classList.remove('pulse'); void st.offsetWidth; st.classList.add('pulse');
  });

  window.ComboChart = { combo, yearTable, quarterTable, qShort, width, won, sg, growth };
})();
