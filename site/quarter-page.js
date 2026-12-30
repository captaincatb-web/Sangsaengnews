/* 연도·분기 실적(국내업체) 화면: 경영분석 명단(data/biz-roster.json)의 국내업체를 구분1›구분2›구분3·업체로 골라
   소부장 경영 정보와 같은 '연도별 실적 추이'('23~'25년)와 '분기 실적 추이'('24.1Q~)를 보여 준다.
   연간: 경영분석과 같은 비교 자료(data/growth-companies.json·pair-extra.json, 국내 개별(별도) / 한화비전은 data/biz-overrides.json)
   분기: data/biz-quarters.json (DART 분기·반기·사업보고서, 개별(별도)) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const C = window.ComboChart;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { won, sg, growth } = C;
  const YRS = [2023, 2024, 2025];
  let DOM = [], Q = { rows: {} }, A = {}, OV = {};
  // 매출액 구간: '25년 전사 매출(억 원). BIG 이상은 반도체 외 사업이 함께 잡혀 합계를 크게 흔들 수 있어 따로 빼고 볼 수 있게 한다
  const BIG = 30000;
  const rev = (n) => (A[n] && Number.isFinite(A[n].r[2]) && A[n].r[2] > 0 ? A[n].r[2] : null);
  const isBig = (n) => rev(n) != null && rev(n) >= BIG;
  const bigNames = () => [...new Set(DOM.map((x) => x.n))].filter(isBig);
  const band = (a, b) => (n) => rev(n) != null && rev(n) >= a && rev(n) < b;
  const REV = [['x', '3조 원 이상 제외', (n) => !isBig(n)], ['5', '1조 원 이상', band(10000, Infinity)], ['4', '3,000억~1조 원', band(3000, 10000)],
    ['3', '1,000억~3,000억 원', band(1000, 3000)], ['2', '500억~1,000억 원', band(500, 1000)], ['1', '500억 원 미만', band(0, 500)], ['0', '매출 미확인', (n) => rev(n) == null]];
  // 기업 규모(data/biz-size.json): DART 정기보고서 '중소기업 등 해당 여부', 없으면 공정위 기업집단 명단·중견기업 확인서·감사보고서 주석·이노비즈 등 중소기업 인증 명단·금융위 기업기본정보. 규모 자료가 없고 감사보고서에 외국 회사가 최대주주·지배기업인 곳은 '외국계'. 확인되지 않은 곳은 추정하지 않고 '규모 미확인'
  let Z = {};
  let RG = {};  // 사업자등록번호: DART 기업개황 공시 값(data/biz-regno.json)
  const size = (n) => (Z[n] ? Z[n].size : '');
  const SIZE = [['대', '대기업', (n) => size(n) === '대기업'], ['견', '중견기업', (n) => size(n) === '중견'], ['소', '중소기업', (n) => size(n) === '중소'],
    ['견소', '중견·중소기업', (n) => size(n) === '중견' || size(n) === '중소'], ['외', '외국계(규모 미공시)', (n) => size(n) === '외국계'], ['0', '규모 미확인', (n) => !size(n)]];
  const pass = (defs, v, n) => { const d = v && defs.find((x) => x[0] === v); return !d || d[2](n); };
  const st = () => ({ g: $('f-grp').value, i: $('f-item').value, s: $('f-sub').value, co: $('f-co').value, rv: $('f-rev').value, sz: $('f-size').value });
  const vis = () => { const s = st(); return DOM.filter((x) => (!s.g || x.g === s.g) && (!s.i || x.i === s.i) && (!s.s || x.s === s.s) && pass(REV, s.rv, x.n) && pass(SIZE, s.sz, x.n)); };
  const opts = (el, vals) => { const cur = el.value; el.length = 1; vals.forEach((v) => el.add(new Option(v, v))); el.value = vals.includes(cur) ? cur : ''; };
  const note = (html) => `<p class="db-note"><i class="ph ph-info" aria-hidden="true"></i><span>${html}</span></p>`;
  function fill() {
    const g = $('f-grp').value;
    opts($('f-item'), [...new Set(DOM.filter((x) => !g || x.g === g).map((x) => x.i))]);
    opts($('f-sub'), [...new Set(DOM.filter((x) => (!g || x.g === g) && (!$('f-item').value || x.i === $('f-item').value)).map((x) => x.s))]);
    opts($('f-co'), vis().map((x) => x.n));
  }

  // 연간: 3개년 실적이 모두 있는 업체 합계(같은 실적 1회) 또는 선택한 업체
  function yearly(list, co) {
    const has = (n) => A[n] && A[n].r.every((v) => v > 0) && A[n].o.every(Number.isFinite);
    const P = co ? (has(co) ? [co] : []) : [...new Set(list.map((x) => x.n))].filter(has);
    $('year-sub').textContent = P.length ? (co ? `${co} · ${A[co].basis}` : `3년 실적이 모두 있는 ${P.length}곳`) : '';
    if (!P.length) return `<p class="db-empty">${co ? '이 업체는 3개년 연간 실적이 확인되지 않았습니다.' : '이 조건에는 3개년 실적이 모두 있는 업체가 없습니다.'}</p>`;
    const s = YRS.map((_, i) => P.reduce((t, n) => t + A[n].r[i], 0)), o = YRS.map((_, i) => P.reduce((t, n) => t + A[n].o[i], 0));
    const yrs = YRS.map((y) => `${y}년`);
    const ov = P.filter((n) => A[n].ov);
    return C.combo(yrs, s, o, { values: true, bw: 34, label: '연도별 매출·영업이익·영업이익률' }) + C.yearTable(yrs, s, o)
      + (ov.length ? `<p class="db-mini">${ov.map((n) => `${esc(n)}: ${esc(A[n].basis)}(법인 분할·합병으로 동일 사업 기준 실적 사용, 영상보안 사업 전체)`).join(' / ')}</p>` : '')
      + '<p class="db-mini">자료: 경영분석(구분별 비교)과 같은 비교 자료 · 국내업체 개별(별도) 재무, 단위 억 원.</p>';
  }

  // 분기: 같은 분기가 모두 있는 업체만 합산(빠진 곳은 이름 표시) 또는 선택한 업체
  function quarterly(list, co) {
    const rows = co ? (Q.rows[co] ? [[co, Q.rows[co]]] : []) : list.map((x) => [x.n, Q.rows[x.n]]).filter((p) => p[1]);
    if (!rows.length) { $('q-sub').textContent = ''; return `<p class="db-empty">${co ? '이 업체는 분기 실적이 없습니다(비상장사는 분기 실적을 공시하지 않습니다).' : '이 조건에는 분기 실적이 있는 업체가 없습니다.'}</p>`; }
    let labels, s, o, X = [];
    if (co) { ({ labels } = rows[0][1]); s = rows[0][1].sales; o = rows[0][1].op; }
    else {
      const cnt = {};
      rows.forEach(([, r]) => r.labels.forEach((l) => { cnt[l] = (cnt[l] || 0) + 1; }));
      labels = Object.keys(cnt).filter((l) => cnt[l] >= rows.length / 2).sort((a, b) => a.slice(1, 3) - b.slice(1, 3) || a[4] - b[4]);
      const P = rows.filter(([, r]) => labels.every((l) => r.labels.includes(l)));
      X = rows.filter((p) => !P.includes(p)).map(([n, r]) => `${n}(${r.labels[0]}부터)`);
      const at = (r, k, l) => r[k][r.labels.indexOf(l)];
      s = labels.map((l) => P.reduce((t, [, r]) => t + at(r, 'sales', l), 0));
      o = labels.map((l) => P.reduce((t, [, r]) => t + at(r, 'op', l), 0));
      rows.length = 0; P.forEach((p) => rows.push(p));
    }
    const n = labels.length;
    $('q-sub').textContent = `${co ? co : `상장 ${rows.length}곳`} · ${labels[0]}~${labels[n - 1]}`;
    const yoy = n >= 5 ? growth(s[n - 1], s[n - 5]) : null, ltm = n >= 8 ? growth(s.slice(-4).reduce((a, b) => a + b, 0), s.slice(-8, -4).reduce((a, b) => a + b, 0)) : null;
    const short = C.width() < 450 || n > 8 ? C.qShort(labels) : labels;
    return C.combo(short, s, o, { bw: n > 8 ? 9 : 12, full: labels, label: '분기 매출·영업이익·영업이익률' }) + C.quarterTable(labels, s, o)
      + (X.length ? `<p class="db-mini">같은 분기가 모두 있는 ${rows.length}곳만 합산했습니다. 제외 ${X.length}곳: ${X.map(esc).join(', ')}</p>` : '')
      + (co && Q.rows[co].note ? `<p class="db-mini">${esc(Q.rows[co].note)}</p>` : '')
      + note(`최근 분기(${esc(labels[n - 1])}) 매출 전년 동기 대비 <b>${sg(yoy)}</b> · 최근 4분기 합계 ${won(s.slice(-4).reduce((a, b) => a + b, 0))}원${ltm == null ? '' : `, 직전 4분기 대비 <b>${sg(ltm)}</b>`}.`)
      + `<p class="db-mini">자료: 금융감독원 전자공시(DART) 분기·반기·사업보고서, 개별(별도) 재무제표. 4분기 = 연간 − 3분기 누적. ${esc(Q.updated || '')} 기준.</p>`;
  }

  // 업체별 표·내려받기: 올해(YR) 분기 매출·영업이익만. 새 분기가 자료에 들어오면 열이 자동으로 늘어난다
  const YR = 26, cm = (v) => (v == null ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const TBL = { q: [], rows: [] };
  const narrow = () => window.matchMedia('(max-width: 640px)').matches;
  function table(list) {
    const seen = new Set(Object.values(Q.rows).flatMap((r) => r.labels));
    const q = [1, 2, 3, 4].map((k) => `'${YR}.${k}Q`).filter((l) => seen.has(l));
    const total = (v) => (v.length && v.every((a) => a != null) ? v.reduce((a, b) => a + b, 0) : null);
    const rows = list.filter((x) => Q.rows[x.n] || A[x.n]).map((x) => {  // 분기 공시가 없는(비상장) 곳도 연간 실적이 있으면 표에 둔다
      const r = Q.rows[x.n], pick = (f) => q.map((l) => { const k = r ? r.labels.indexOf(l) : -1, v = k < 0 ? null : r[f][k]; return Number.isFinite(v) ? v : null; });
      const v = pick('sales'), o = pick('op');
      return { x, v: [...v, total(v)], o: [...o, total(o)], any: v.some((a) => a != null) };
    });
    rows.sort((a, b) => b.any - a.any);  // 분기 실적이 있는 곳을 먼저(그 안에서는 명단 순서 유지)
    TBL.q = q; TBL.rows = rows;
    const cols = [...q, `'${YR}년 누적`], N = cols.length, nw = narrow();
    const cell = (a, k, c) => { const t = k === N - 1 ? `<b>${cm(a)}</b>` : cm(a), cls = [c, a < 0 ? 'down' : ''].filter(Boolean).join(' '); return `<td${cls ? ` class="${cls}"` : ''}>${t}</td>`; };
    // 넓은 화면: 매출 열 묶음 + 영업이익 열 묶음 / 좁은 화면: 분기마다 한 칸(위 매출, 아래 영업이익)
    const head = nw
      ? `<tr><th scope="col">업체</th>${cols.map((l) => `<th scope="col">${esc(l)}<small>매출<br>영업이익</small></th>`).join('')}</tr>`
      : `<tr><th scope="col" rowspan="2">업체</th><th scope="col" rowspan="2" class="l">사업자등록번호</th><th scope="col" rowspan="2" class="l">분류</th><th scope="colgroup" colspan="${N}" class="qp-g">매출</th><th scope="colgroup" colspan="${N}" class="qp-g qp-op">영업이익</th></tr><tr>${[0, 1].map((g) => cols.map((l, k) => `<th scope="col"${g && !k ? ' class="qp-op"' : ''}>${esc(l)}</th>`).join('')).join('')}</tr>`;
    $('qp-tbl').innerHTML = `<thead>${head}</thead><tbody>` + rows.map(({ x, v, o, any }) => {
      const name = `<tr><th scope="row"><button type="button" class="qp-pick" data-n="${esc(x.n)}">${esc(x.n)}</button>${nw && RG[x.n] ? `<span class="qp-rg">${esc(RG[x.n])}</span>` : ''}</th>` + (nw ? '' : `<td class="l">${esc(RG[x.n] || '-')}</td><td class="l">${esc([x.i, x.s].filter(Boolean).join(' › '))}${size(x.n) ? ` <span class="qp-sz">${esc(size(x.n))}</span>` : ''}</td>`);
      if (!any) return name + `<td colspan="${nw ? N : 2 * N}" class="l qp-none">분기 공시 없음</td></tr>`;
      return name + (nw ? v.map((a, k) => `<td><b>${cm(a)}</b><span class="qp-o${o[k] < 0 ? ' down' : ''}">${cm(o[k])}</span></td>`).join('')
        : v.map((a, k) => cell(a, k, '')).join('') + o.map((a, k) => cell(a, k, k ? '' : 'qp-op')).join('')) + '</tr>';
    }).join('') + '</tbody>';
    $('qp-count').textContent = `${rows.length}곳 · 분기 실적 있음 ${rows.filter((r) => r.any).length}곳`;
    $('qp-csv').disabled = !rows.length;
  }
  function csv() {
    const cell = (v) => { let t = String(v == null ? '' : v); if (/^[=+@\t\r-]/.test(t) && typeof v !== 'number') t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const names = (k) => [...TBL.q.map((l) => `20${l.slice(1, 3)}년 ${l[4]}분기 ${k}(억 원)`), `20${YR}년 누적 ${k}(억 원)`];
    const out = [['업체', '사업자등록번호', '구분1', '구분2', '구분3', '기업 규모', '2025년 매출(억 원)', ...names('매출'), ...names('영업이익'), '비고']]
      .concat(TBL.rows.map(({ x, v, o, any }) => [x.n, RG[x.n], x.g, x.i, x.s, size(x.n) || '미확인', rev(x.n), ...v, ...o, any ? ([...v, ...o].includes(null) ? '일부 분기 공시 없음' : '') : '분기 공시 없음']));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + out.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `업체별_분기실적_20${YR}년_${Q.updated || ''}.csv`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function render() {
    const list = vis(), co = $('f-co').value;
    const f = st(), mini = (t) => `<p class="db-mini">${t}</p>`;
    const exNote = (f.rv === 'x' ? mini(`3조 원 이상 제외: ${bigNames().map(esc).join(', ')}('25년 전사 매출 기준 · 반도체 외 사업 포함 실적)`) : '')
      + (f.sz ? mini('기업 규모는 DART 정기보고서의 중소·중견기업 해당 여부 공시 값입니다(둘 다 미해당이면 대기업). 정기보고서가 없는 곳은 공정위 기업집단 계열회사 명단, 중견기업 확인서 발급 명단, 감사보고서 주석, 이노비즈·메인비즈·벤처기업(중소기업 인증) 명단, 금융위 기업기본정보로 확인했습니다. 이 자료들에 없는 ' + Object.values(Z).filter((z) => z.src === '운영자 확인').length + '곳은 운영자가 직접 확인한 값입니다. 외국계는 규모 자료가 없고 감사보고서에 외국 회사가 최대주주·지배기업으로 적힌 곳이며, 대기업·중견 여부는 본사 자산을 확인해야 해 단정하지 않았습니다. 그래도 확인되지 않으면 규모 미확인입니다.') : '');
    $('year-body').innerHTML = yearly(list, co) + exNote;
    $('q-body').innerHTML = quarterly(list, co) + exNote;
    table(list);
    try { const s = st(), h = []; ['g', 'i', 's', 'co', 'rv', 'sz'].forEach((k) => s[k] && h.push(k + '=' + encodeURIComponent(s[k]))); history.replaceState(null, '', h.length ? '#' + h.join('&') : location.pathname); } catch (e) { /* 무시 */ }
  }

  const get = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  Promise.all([get('data/biz-roster.json'), get('data/biz-quarters.json'), get('data/growth-companies.json'), get('data/pair-extra.json').catch(() => ({ rows: [] })), get('data/biz-overrides.json').catch(() => ({ companies: {} })), get('data/biz-profile-fin.json').catch(() => ({ rows: [] })), get('data/biz-size.json').catch(() => ({ rows: {} })), get('data/biz-regno.json').catch(() => ({ rows: {} }))]).then(([R, q, G, X, O, PF, SZ, RN]) => {
    Q = q; Z = SZ.rows || {}; RG = RN.rows || {}; OV = O.companies || {};
    // 경영분석과 같은 규칙: 이름이 같은 행 중 개별(별도) 3개년(공개 성장 비교 자료 우선, 없으면 별도 수집 값)
    const sep = {};
    (G.modes || []).filter((m) => m.id === 'blend' || m.id === 'cons_listed').forEach((m) => m.rows.forEach((r) => { if (r.s !== '연결' && !sep[r.n]) sep[r.n] = r; }));
    (X.rows || []).forEach((r) => { if (r.s !== '연결' && (r.ov || !sep[r.n])) sep[r.n] = r; });
    // 기업 프로필 개별 실적(배포 때 생성): 위 자료에 같은 이름이 없을 때만
    (PF.rows || []).forEach((r) => { if (!sep[r.n]) sep[r.n] = r; });
    R.groups.forEach((g) => g.items.forEach((it) => (it.dom || []).forEach((e) => {
      DOM.push({ n: e.n, g: g.g, i: it.i, s: e.s || '' });
      const ov = OV[e.n];
      if (ov) { const v = (k) => YRS.map((y) => { const r = (ov.years || []).find((o) => o.y === y); return r ? r[k] : null; }); A[e.n] = { r: v('rev'), o: v('op'), basis: ov.basis, ov: 1 }; }
      else { const r = sep[e.m || e.n]; if (r) A[e.n] = { r: r.r, o: r.o, basis: '개별(별도)' }; }
    })));
    opts($('f-grp'), [...new Set(DOM.map((x) => x.g))]);
    [['f-rev', REV], ['f-size', SIZE]].forEach(([id, defs]) => defs.forEach(([v, t, ok]) => $(id).add(new Option(`${t}(${DOM.filter((x) => ok(x.n)).length}곳)`, v))));
    $('f-rev').title = "'25년 전사 매출(개별) 기준";
    $('f-size').title = 'DART 공시·공정위 기업집단 명단·중견기업 확인서·감사보고서·중소기업 인증 명단·금융위 기업기본정보 기준';
    try { const p = new URLSearchParams(location.hash.slice(1)); if (p.get('g')) $('f-grp').value = p.get('g'); fill(); if (p.get('i')) $('f-item').value = p.get('i'); fill(); if (p.get('s')) $('f-sub').value = p.get('s'); fill(); if (p.get('ex')) $('f-rev').value = 'x'; [['rv', 'f-rev', REV], ['sz', 'f-size', SIZE]].forEach(([k, id, defs]) => { if (defs.some((d) => d[0] === p.get(k))) $(id).value = p.get(k); }); fill(); if (p.get('co')) $('f-co').value = p.get('co'); } catch (e) { fill(); }
    $('updated').textContent = q.updated || '-';
    const ds = document.querySelector('.site-data-status__date'); if (ds && q.updated) ds.textContent = `${q.updated} 기준 · 분기 ${Object.keys(q.rows).length}곳`;
    $('f-grp').addEventListener('change', () => { $('f-item').value = ''; $('f-sub').value = ''; $('f-co').value = ''; fill(); render(); });
    $('f-item').addEventListener('change', () => { $('f-sub').value = ''; $('f-co').value = ''; fill(); render(); });
    $('f-sub').addEventListener('change', () => { $('f-co').value = ''; fill(); render(); });
    ['f-rev', 'f-size'].forEach((id) => $(id).addEventListener('change', () => { fill(); render(); }));
    $('f-co').addEventListener('change', render);
    $('qp-csv').addEventListener('click', csv);
    $('qp-tbl').addEventListener('click', (e) => { const b = e.target.closest('.qp-pick'); if (!b) return; $('f-co').value = b.dataset.n; render(); $('year-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    let lastW = C.width();
    window.addEventListener('resize', () => { if (C.width() !== lastW) { lastW = C.width(); render(); } });
    // 좁은 화면: 대시보드처럼 '필터' 버튼으로 조건을 펼친다(고른 조건 수 표시)
    const tg = $('filter-toggle'), tgLabel = () => { const k = ['f-grp', 'f-item', 'f-sub', 'f-co', 'f-rev', 'f-size'].filter((id) => $(id).value).length; tg.innerHTML = `<i class="ph ph-sliders-horizontal" aria-hidden="true"></i>필터${k ? ` <b>${k}</b>` : ''}`; };
    tg.addEventListener('click', () => tg.setAttribute('aria-expanded', $('filters').classList.toggle('open')));
    $('filters').addEventListener('change', tgLabel); tgLabel();
    render();
  }).catch(() => { $('q-body').innerHTML = '<p class="gc-empty">실적 자료를 불러오지 못했습니다. 다시 열어 주세요.</p>'; });
})();
