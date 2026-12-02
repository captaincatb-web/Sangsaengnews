/* 경영분석: 국내업체 분기별 실적(소부장 경영 정보의 '분기 실적 추이'와 같은 구성)
   자료: data/biz-quarters.json (scripts/build_biz_quarters.py, DART 분기·반기·사업보고서, 개별(별도), 상장사만)
   pair-compare.js 가 필터를 바꿀 때마다 보내는 'pc:render' 이벤트로 지금 보이는 국내업체 명단을 받는다. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const box = $('bq-body'), sel = $('bq-co');
  if (!box || !sel) return;
  let Q = null, DOM = null;
  const money = (v) => v == null || !Number.isFinite(v) ? '–' : Math.abs(v) >= 10000 ? (v / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '조' : Math.round(v).toLocaleString('ko-KR') + '억';
  const pct = (v) => v == null || !Number.isFinite(v) ? '–' : (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  const margin = (o, s) => s > 0 && o != null ? o / s * 100 : null;
  const yoy = (a, i) => i >= 4 && a[i] != null && a[i - 4] > 0 ? (a[i] / a[i - 4] - 1) * 100 : null;
  const axis = (vals, k) => {
    const mn = Math.min(0, ...vals), mx = Math.max(0, ...vals), rg = (mx - mn) || 1, e = Math.pow(10, Math.floor(Math.log10(rg / k)));
    for (const f of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 100]) { const st = f * e, lo = mn < 0 ? -Math.ceil(-mn / st) * st : 0; if (lo + st * k >= mx) return { lo, st }; }
    return { lo: 0, st: rg / k };
  };

  // 같은 분기가 모두 있는 회사만 더한다(빠진 분기가 있으면 합계가 들쭉날쭉해진다)
  function total(names) {
    const L = Q.labels, P = [], X = [];
    names.forEach((n) => {
      const r = Q.rows[n];
      if (!r) return;
      const ok = L.every((l) => { const i = r.labels.indexOf(l); return i >= 0 && r.sales[i] != null && r.op[i] != null; });
      ok ? P.push(r) : X.push(n);
    });
    const at = (r, k, l) => r[k][r.labels.indexOf(l)];
    return { labels: L, sales: L.map((l) => P.reduce((t, r) => t + at(r, 'sales', l), 0)), op: L.map((l) => P.reduce((t, r) => t + at(r, 'op', l), 0)), n: P.length, X };
  }

  function chart(labels, S, O) {
    const W = 760, H = 270, Lp = 58, Rp = 58, top = 26, bot = 222, k = 4, n = labels.length, slot = (W - Lp - Rp) / n, bw = Math.min(14, slot / 3);
    const as = axis(S.filter(Number.isFinite), k), ao = axis(O.filter(Number.isFinite), k);
    const sy = (v) => bot - (v - as.lo) / (as.st * k) * (bot - top), oy = (v) => bot - (v - ao.lo) / (ao.st * k) * (bot - top);
    const M = S.map((s, i) => margin(O[i], s)), mf = M.filter(Number.isFinite), mlo = Math.min(0, ...mf), mhi = Math.max(1, ...mf);
    const my = (v) => bot - (v - mlo) / ((mhi - mlo) || 1) * (bot - top - 14) - 7;
    const cx = (i) => Lp + slot * (i + 0.5);
    let g = '';
    for (let i = 0; i <= k; i++) {
      const y = sy(as.lo + as.st * i);
      g += `<line class="grid" x1="${Lp}" x2="${W - Rp}" y1="${y}" y2="${y}"/><text class="ax" x="${Lp - 6}" y="${y + 4}" text-anchor="end">${money(as.lo + as.st * i)}</text>`
        + `<text class="ax" x="${W - Rp + 6}" y="${oy(ao.lo + ao.st * i) + 4}">${money(ao.lo + ao.st * i)}</text>`;
    }
    labels.forEach((l, i) => {
      const x = cx(i), s0 = sy(0), o0 = oy(0);
      if (Number.isFinite(S[i])) g += `<rect x="${x - bw - 1}" y="${Math.min(s0, sy(S[i]))}" width="${bw}" height="${Math.max(1, Math.abs(sy(S[i]) - s0))}" rx="2" fill="var(--blue)"><title>${esc(l)} 매출 ${money(S[i])}</title></rect>`;
      if (Number.isFinite(O[i])) g += `<rect x="${x + 1}" y="${Math.min(o0, oy(O[i]))}" width="${bw}" height="${Math.max(1, Math.abs(oy(O[i]) - o0))}" rx="2" fill="var(--green)"><title>${esc(l)} 영업이익 ${money(O[i])}</title></rect>`;
      const short = i === 0 || /\.1Q$/.test(l) ? l : l.slice(-2);
      g += `<text class="ax" x="${x}" y="${bot + 18}" text-anchor="middle">${esc(short)}</text>`;
    });
    const pts = M.map((m, i) => Number.isFinite(m) ? `${cx(i)},${my(m)}` : null).filter(Boolean);
    if (pts.length > 1) g += `<polyline points="${pts.join(' ')}" fill="none" stroke="var(--orange)" stroke-width="2"/>`;
    M.forEach((m, i) => { if (Number.isFinite(m)) g += `<circle cx="${cx(i)}" cy="${my(m)}" r="3" fill="var(--orange)"><title>${esc(labels[i])} 영업이익률 ${m.toFixed(1)}%</title></circle>`; });
    return `<div class="db-chart bq-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="분기 매출·영업이익·영업이익률">${g}</svg></div>`;
  }

  function table(labels, S, O) {
    const th = labels.map((l) => `<th scope="col">${esc(l)}</th>`).join('');
    const row = (h, f) => `<tr><th scope="row">${h}</th>${labels.map((_, i) => `<td>${f(i)}</td>`).join('')}</tr>`;
    const tone = (v) => v == null ? '' : v < 0 ? ' class="bq-neg"' : '';
    return `<div class="db-tbl-wrap bq-tbl-wrap"><table class="db-tbl bq-tbl"><thead><tr><th scope="col">구분</th>${th}</tr></thead><tbody>`
      + row('매출', (i) => money(S[i]))
      + row('영업이익', (i) => `<span${tone(O[i])}>${money(O[i])}</span>`)
      + row('영업이익률', (i) => { const m = margin(O[i], S[i]); return `<span${tone(m)}>${m == null ? '–' : m.toFixed(1) + '%'}</span>`; })
      + row('매출 전년 동기 대비', (i) => { const v = yoy(S, i); return `<span${tone(v)}>${pct(v)}</span>`; })
      + '</tbody></table></div>';
  }

  function draw() {
    if (!Q || !DOM) return;
    const names = [...new Set(DOM.map((x) => x.n))];
    const have = names.filter((n) => Q.rows[n]), none = names.filter((n) => !Q.rows[n]);
    const cur = sel.value;
    sel.length = 1;
    have.forEach((n) => sel.add(new Option(n, n)));
    sel.value = have.includes(cur) ? cur : '';
    const L = Q.labels;
    $('bq-range').textContent = L.length ? `${L[0]}~${L[L.length - 1]}` : '';
    if (!have.length) { box.innerHTML = '<p class="gc-empty">이 조건에는 분기 실적을 공시한 국내 상장사가 없습니다. 비상장사는 분기 실적을 공시하지 않습니다.</p>'; return; }
    let S, O, labels, note = '';
    if (sel.value) {
      const r = Q.rows[sel.value];
      labels = r.labels; S = r.sales; O = r.op;
      note = `${esc(sel.value)} 단독 · ` + (r.note ? esc(r.note) : '개별(별도) 기준.');
    } else {
      const t = total(have);
      labels = t.labels; S = t.sales; O = t.op;
      note = `같은 분기가 모두 있는 상장사 ${t.n}곳 합계.` + (t.X.length ? ` 일부 분기가 없어 합계에서 뺀 곳: ${t.X.map(esc).join(', ')}.` : '');
    }
    const n = labels.length, last = n - 1, ltm = S.slice(-4).reduce((a, b) => a + (b || 0), 0), prev = n >= 8 ? S.slice(-8, -4).reduce((a, b) => a + (b || 0), 0) : 0;
    const y = yoy(S, last);
    box.innerHTML = chart(labels, S, O) + table(labels, S, O)
      + `<p class="gc-note">최근 분기(${esc(labels[last])}) 매출 전년 동기 대비 <b>${pct(y)}</b> · 최근 4분기 합계 ${money(ltm)} 원${prev > 0 ? `, 직전 4분기 대비 <b>${pct((ltm / prev - 1) * 100)}</b>` : ''}. ${note}</p>`
      + (none.length ? `<p class="gc-note">분기 실적 없음 ${none.length}곳: ${none.map((x) => `${esc(x)}${Q.none[x] ? `(${esc(Q.none[x])})` : ''}`).join(', ')}</p>` : '');
  }

  document.addEventListener('pc:render', (e) => { DOM = (e.detail && e.detail.dom) || []; draw(); });
  sel.addEventListener('change', draw);
  fetch('data/biz-quarters.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
    const all = Object.values(d.rows || {}), cnt = {};
    all.forEach((r) => r.labels.forEach((l) => { cnt[l] = (cnt[l] || 0) + 1; }));
    // 표시할 분기: 상장사 절반 이상이 공시한 분기(시간 순)
    const labels = Object.keys(cnt).filter((l) => cnt[l] >= all.length / 2).sort((a, b) => a.slice(1, 3) - b.slice(1, 3) || a.slice(-2, -1) - b.slice(-2, -1));
    Q = { labels, rows: d.rows || {}, none: d.none || {} };
    $('bq-src').textContent = `자료: 금융감독원 전자공시(DART) 분기·반기·사업보고서, 개별(별도) 재무제표, 단위 억 원. 4분기 = 연간 − 3분기 누적. ${d.updated ? d.updated + ' 수집.' : ''}`;
    draw();
  }).catch(() => { box.innerHTML = '<p class="gc-empty">분기 실적 자료를 불러오지 못했습니다.</p>'; });
})();
