/* 경영분석: 국내·글로벌 경쟁력 지표(가중·평균·중앙값 영업이익률, 성장률, CAGR), 국가별 비교, 기업 순위, 매출–영업이익률 산점도.
   pair-compare.js 가 보내는 'pc:render'(지금 필터에 보이는 업체와 비교 기준 실적)를 받아 그린다. 같은 실적(key)은 한 번만 센다. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const box = $('bs-body'), ysel = $('bs-year'), rsel = $('bs-rank');
  if (!box) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const Y = [2023, 2024, 2025];
  const money = (v) => v == null || !Number.isFinite(v) ? '–' : Math.abs(v) >= 10000 ? (v / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '조' : Math.round(v).toLocaleString('ko-KR') + '억';
  const pc = (v) => v == null || !Number.isFinite(v) ? '–' : v.toFixed(1) + '%';
  const sg = (v) => v == null || !Number.isFinite(v) ? '–' : (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  const sum = (a) => a.reduce((t, v) => t + v, 0);
  const median = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const mean = (a) => { const s = a.filter(Number.isFinite); return s.length ? sum(s) / s.length : null; };
  const m = (o, r) => r > 0 && Number.isFinite(o) ? o / r * 100 : null;
  const cagr = (r) => r[0] > 0 && r[2] > 0 ? (Math.pow(r[2] / r[0], 1 / 2) - 1) * 100 : null;
  let ROWS = [];

  // 같은 실적(같은 본사 등)은 한 번만
  const uniq = (rows) => { const seen = new Set(); return rows.filter((x) => x.row && !seen.has(x.key) && seen.add(x.key)); };

  function stats(rows, yi) {
    const u = uniq(rows), op = u.filter((x) => Number.isFinite(x.row.o[yi]));
    const R = sum(u.map((x) => x.row.r[yi])), Ro = sum(op.map((x) => x.row.r[yi])), O = sum(op.map((x) => x.row.o[yi]));
    const ms = op.map((x) => m(x.row.o[yi], x.row.r[yi]));
    const prev = yi > 0 ? sum(u.map((x) => x.row.r[yi - 1])) : null;
    const R0 = sum(u.map((x) => x.row.r[0])), R2 = sum(u.map((x) => x.row.r[2]));
    return {
      n: rows.length, k: u.length, R, O, wm: m(O, Ro), am: mean(ms), md: median(ms),
      g: prev > 0 ? (R / prev - 1) * 100 : null, gmd: yi > 0 ? median(u.map((x) => x.row.r[yi - 1] > 0 ? (x.row.r[yi] / x.row.r[yi - 1] - 1) * 100 : null)) : null,
      cg: R0 > 0 && R2 > 0 ? (Math.pow(R2 / R0, 1 / 2) - 1) * 100 : null, cmd: median(u.map((x) => cagr(x.row.r))),
    };
  }

  function sideTable(yi) {
    const d = stats(ROWS.filter((x) => x.side === 'dom'), yi), g = stats(ROWS.filter((x) => x.side === 'glo'), yi);
    const tr = (h, f, tip) => `<tr><th scope="row"${tip ? ` title="${esc(tip)}"` : ''}>${h}</th><td>${f(d)}</td><td>${f(g)}</td></tr>`;
    return `<div class="db-tbl-wrap"><table class="db-tbl bs-tbl"><thead><tr><th scope="col">${Y[yi]}년 지표</th><th scope="col">국내업체</th><th scope="col">글로벌업체</th></tr></thead><tbody>`
      + tr('실적 확인 업체', (s) => `${s.k}곳 / ${s.n}곳`)
      + tr('매출 합계', (s) => money(s.R)) + tr('영업이익 합계', (s) => money(s.O))
      + tr('가중 영업이익률', (s) => pc(s.wm), '영업이익 합계 ÷ 매출 합계 × 100 (영업이익 미공시 업체 제외)')
      + tr('기업 평균 영업이익률', (s) => pc(s.am), '업체별 영업이익률의 산술평균')
      + tr('영업이익률 중앙값', (s) => pc(s.md), '대기업·극단값 영향 확인용')
      + (yi > 0 ? tr('매출 성장률(합계, 전년 대비)', (s) => sg(s.g)) + tr('매출 성장률 중앙값', (s) => sg(s.gmd)) : '')
      + tr("매출 CAGR('23→'25, 합계)", (s) => sg(s.cg)) + tr('매출 CAGR 중앙값', (s) => sg(s.cmd))
      + '</tbody></table></div>';
  }

  function countryTable(yi) {
    const cs = [...new Set(ROWS.map((x) => x.ct || '미확인'))];
    const body = cs.map((c) => ({ c, s: stats(ROWS.filter((x) => (x.ct || '미확인') === c), yi) })).filter((o) => o.s.k).sort((a, b) => b.s.R - a.s.R)
      .map(({ c, s }) => `<tr><th scope="row">${esc(c)}</th><td>${s.k}</td><td>${money(s.R)}</td><td>${pc(s.wm)}</td><td>${pc(s.md)}</td><td>${sg(s.cg)}</td></tr>`).join('');
    return `<h3 class="pc-h3">국가별 (${Y[yi]}년, 본사 소재국)</h3><div class="db-tbl-wrap"><table class="db-tbl bs-tbl"><thead><tr><th scope="col">국가</th><th scope="col">업체</th><th scope="col">매출 합계</th><th scope="col">가중 영업이익률</th><th scope="col">영업이익률 중앙값</th><th scope="col">매출 CAGR</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function rank(yi) {
    const k = rsel ? rsel.value : 'm';
    const val = (x) => k === 'r' ? x.row.r[yi] : k === 'c' ? cagr(x.row.r) : m(x.row.o[yi], x.row.r[yi]);
    const list = uniq(ROWS).filter((x) => Number.isFinite(val(x))).sort((a, b) => val(b) - val(a));
    const fmt = (v) => k === 'r' ? money(v) : k === 'c' ? sg(v) : pc(v);
    const li = list.slice(0, 15).map((x, i) => `<tr><td>${i + 1}</td><th scope="row">${esc(x.n)}</th><td>${x.side === 'dom' ? '국내' : '글로벌'}</td><td>${esc(x.ct || '미확인')}</td><td>${esc([x.i, x.s].filter(Boolean).join(' › '))}</td><td>${fmt(val(x))}</td><td>${money(x.row.r[yi])}</td></tr>`).join('');
    return `<h3 class="pc-h3">기업별 순위 (상위 15곳, ${list.length}곳 중)</h3><div class="db-tbl-wrap"><table class="db-tbl bs-tbl"><thead><tr><th scope="col">순위</th><th scope="col">업체</th><th scope="col">구분</th><th scope="col">국가</th><th scope="col">분류</th><th scope="col">${k === 'r' ? '매출' : k === 'c' ? "매출 CAGR('23→'25)" : '영업이익률'}</th><th scope="col">${Y[yi]} 매출</th></tr></thead><tbody>${li}</tbody></table></div>`;
  }

  function scatter(yi) {
    const pts = uniq(ROWS).map((x) => ({ x, r: x.row.r[yi], mg: m(x.row.o[yi], x.row.r[yi]) })).filter((p) => p.r > 0 && Number.isFinite(p.mg));
    if (!pts.length) return '';
    const W = 760, H = 320, L = 52, R = 16, T = 16, B = 270;
    const lx = pts.map((p) => Math.log10(p.r)), x0 = Math.floor(Math.min(...lx)), x1 = Math.ceil(Math.max(...lx));
    const ms = pts.map((p) => Math.max(-30, Math.min(60, p.mg))), y0 = Math.floor(Math.min(0, ...ms) / 10) * 10, y1 = Math.ceil(Math.max(10, ...ms) / 10) * 10;
    const sx = (v) => L + (Math.log10(v) - x0) / ((x1 - x0) || 1) * (W - L - R), sy = (v) => B - (Math.max(-30, Math.min(60, v)) - y0) / ((y1 - y0) || 1) * (B - T);
    let g = '';
    for (let v = y0; v <= y1; v += 10) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}"/><text class="ax" x="${L - 6}" y="${sy(v) + 4}" text-anchor="end">${v}%</text>`;
    for (let e = x0; e <= x1; e++) g += `<text class="ax" x="${sx(Math.pow(10, e))}" y="${B + 18}" text-anchor="middle">${money(Math.pow(10, e))}</text>`;
    pts.forEach((p) => { g += `<circle cx="${sx(p.r).toFixed(1)}" cy="${sy(p.mg).toFixed(1)}" r="5" fill="${p.x.side === 'dom' ? 'var(--gc-ink-1,var(--blue))' : 'var(--gc-ink-2,var(--orange))'}" fill-opacity=".75" stroke="var(--card,#fff)"><title>${esc(p.x.n)} · 매출 ${money(p.r)} · 영업이익률 ${pc(p.mg)}</title></circle>`; });
    return `<h3 class="pc-h3">매출(로그 눈금) × 영업이익률 (${Y[yi]}년)</h3><ul class="db-legend"><li><i class="sq" style="background:var(--gc-ink-1,var(--blue))"></i>국내업체</li><li><i class="sq" style="background:var(--gc-ink-2,var(--orange))"></i>글로벌업체</li></ul><div class="db-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="매출과 영업이익률 산점도" style="width:100%;height:auto">${g}</svg></div><p class="gc-note">영업이익률은 −30%~60% 범위로 잘라 표시합니다(점에 마우스를 올리면 실제 값).</p>`;
  }

  function draw() {
    const yi = ysel ? +ysel.value : 2;
    if (!uniq(ROWS).length) { box.innerHTML = '<p class="gc-empty">선택한 조건에 실적이 확인된 업체가 없습니다.</p>'; return; }
    box.innerHTML = sideTable(yi) + '<p class="gc-note">모든 수치는 같은 업체군의 2023~2025년 3개년 실적이 모두 확인된 업체만 씁니다(동일 기업 기준). 같은 본사 실적이 여러 분류에 등록되어 있으면 한 번만 셉니다. 글로벌업체는 원화 환산 값입니다.</p>'
      + countryTable(yi) + rank(yi) + scatter(yi);
  }
  document.addEventListener('pc:render', (e) => { ROWS = (e.detail && e.detail.rows) || []; draw(); });
  [ysel, rsel].forEach((el) => el && el.addEventListener('change', draw));
})();
