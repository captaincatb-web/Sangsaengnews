/* 분기 실적(국내업체) 화면: 경영분석 명단(data/biz-roster.json)의 국내업체를 구분1›구분2›구분3·업체명으로 골라
   분기 합계·업체별 차트(biz-quarters.js)와 업체별 최근 분기 표를 보여 준다. 자료: data/biz-quarters.json(DART, 개별) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v) => v == null || !Number.isFinite(v) ? '–' : Math.abs(v) >= 10000 ? (v / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '조' : Math.round(v).toLocaleString('ko-KR') + '억';
  const pct = (v) => v == null || !Number.isFinite(v) ? '–' : (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  let DOM = [], Q = { rows: {} }, R = null;
  const st = () => ({ g: $('f-grp').value, i: $('f-item').value, s: $('f-sub').value, q: ($('f-q').value || '').trim().toLowerCase() });
  const vis = () => { const s = st(); return DOM.filter((x) => (!s.g || x.g === s.g) && (!s.i || x.i === s.i) && (!s.s || x.s === s.s) && (!s.q || x.n.toLowerCase().includes(s.q))); };
  const opts = (el, vals) => { const cur = el.value; el.length = 1; vals.forEach((v) => el.add(new Option(v, v))); el.value = vals.includes(cur) ? cur : ''; };
  function fill() {
    const g = $('f-grp').value, i = $('f-item').value;
    opts($('f-item'), [...new Set(DOM.filter((x) => !g || x.g === g).map((x) => x.i))]);
    opts($('f-sub'), [...new Set(DOM.filter((x) => (!g || x.g === g) && (!$('f-item').value || x.i === $('f-item').value)).map((x) => x.s))]);
    if (i && !$('f-item').value) $('f-sub').value = '';
  }
  function table(list) {
    const rows = list.map((x) => ({ x, r: Q.rows[x.n] })).filter((o) => o.r);
    const body = rows.map(({ x, r }) => {
      const n = r.labels.length - 1, s = r.sales[n], o = r.op[n], y = n >= 4 && r.sales[n - 4] > 0 ? (s / r.sales[n - 4] - 1) * 100 : null;
      const l4 = n >= 3 ? r.sales.slice(-4).reduce((a, b) => a + b, 0) : null;
      return `<tr><th scope="row"><button type="button" class="qp-pick" data-n="${esc(x.n)}">${esc(x.n)}</button></th><td class="l">${esc([x.i, x.s].join(' › '))}</td><td>${esc(r.labels[n])}</td><td>${money(s)}</td><td>${money(o)}</td><td>${s > 0 ? (o / s * 100).toFixed(1) + '%' : '–'}</td><td>${pct(y)}</td><td>${money(l4)}</td></tr>`;
    }).join('');
    $('qp-tbl').innerHTML = `<thead><tr><th scope="col">업체</th><th scope="col" class="l">분류</th><th scope="col">최근 분기</th><th scope="col">매출</th><th scope="col">영업이익</th><th scope="col">영업이익률</th><th scope="col">매출 전년 동기 대비</th><th scope="col">최근 4분기 매출</th></tr></thead><tbody>${body || '<tr><td colspan="8">조건에 맞는 업체가 없습니다.</td></tr>'}</tbody>`;
    $('qp-count').textContent = `${rows.length}곳`;
  }
  function render() {
    const list = vis();
    document.dispatchEvent(new CustomEvent('pc:render', { detail: { dom: list } }));
    table(list);
    try { const s = st(), h = []; ['g', 'i', 's', 'q'].forEach((k) => s[k] && h.push(k + '=' + encodeURIComponent(s[k]))); history.replaceState(null, '', h.length ? '#' + h.join('&') : location.pathname); } catch (e) { /* 주소 갱신 실패는 무시 */ }
  }
  const get = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  Promise.all([get('data/biz-roster.json'), get('data/biz-quarters.json')]).then(([roster, q]) => {
    R = roster; Q = q;
    R.groups.forEach((g) => g.items.forEach((it) => (it.dom || []).forEach((e) => DOM.push({ n: e.n, g: g.g, i: it.i, s: e.s || '' }))));
    opts($('f-grp'), [...new Set(DOM.map((x) => x.g))]);
    try { const p = new URLSearchParams(location.hash.slice(1)); if (p.get('g')) $('f-grp').value = p.get('g'); fill(); if (p.get('i')) $('f-item').value = p.get('i'); fill(); if (p.get('s')) $('f-sub').value = p.get('s'); if (p.get('q')) $('f-q').value = p.get('q'); } catch (e) { fill(); }
    $('updated').textContent = q.updated || '-';
    $('f-grp').addEventListener('change', () => { $('f-item').value = ''; $('f-sub').value = ''; fill(); render(); });
    $('f-item').addEventListener('change', () => { $('f-sub').value = ''; fill(); render(); });
    $('f-sub').addEventListener('change', render);
    $('f-q').addEventListener('input', render);
    $('qp-tbl').addEventListener('click', (e) => { const b = e.target.closest('.qp-pick'); if (!b) return; const s = $('bq-co'); s.value = b.dataset.n; s.dispatchEvent(new Event('change')); $('quarter-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    render();
  }).catch(() => { $('bq-body').innerHTML = '<p class="gc-empty">분기 실적 자료를 불러오지 못했습니다. 다시 열어 주세요.</p>'; });
})();
