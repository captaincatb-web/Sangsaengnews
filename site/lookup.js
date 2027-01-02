/* 여러 회사 한꺼번에 조회 화면. 자료는 data/lookup.json(정기보고서 회사)과 data/lookup-more.json(비상장사 연간)을 한 번 받고, 붙여 넣은 목록은 이 브라우저 안에서만 맞춰 본다. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), L = window.LookupCore;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MK = { Y: '코스피', K: '코스닥', N: '코넥스', E: '비상장·기타', A: '비상장(연간만)' }, DART = 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=', MAX = 1000;
  const nf = (v) => (v == null ? '-' : Math.round(v).toLocaleString('ko-KR').replace(/^-0$/, '0'));
  const pf = (v) => (v == null ? '-' : `${(v * 100).toFixed(1)}%`);
  const rate = (s, o) => (s > 0 && o != null ? o / s : null);
  const neg = (v) => (v < 0 ? ' class="down"' : '');
  let D = null, IX = null, loading = null, LIST = [];
  const get = (q) => q.then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  let MORE = null;  // 비상장사 연간 자료의 기준일. 이 자료만 못 받으면 나머지로 조회하고 그 사실을 알린다
  const load = () => loading || (loading = Promise.all([get(fetch('data/lookup.json')), get(fetch('data/lookup-more.json')).catch(() => null)])
    .then(([d, m]) => { const n = d.rows.length; if (m) { L.merge(d, m); MORE = m.updated; } D = d; IX = L.indexer(d.rows); $('updated').textContent = d.updated; $('lk-total').textContent = n.toLocaleString('ko-KR'); if (m) $('lk-total2').textContent = `, 비상장사 연간 ${m.rows.length.toLocaleString('ko-KR')}곳`; $('lk-y1').textContent = `${lastYear() === new Date().getFullYear() - 1 ? '작년' : '최근'} 연간(${lastYear()}년)`; setPick(PRE.now()); })
    .catch((e) => { loading = null; throw e; }));
  const basis = () => (document.querySelector('input[name=lk-basis]:checked') || {}).value || 'OFS';
  const { label } = L;
  let PICK = [];  // 고른 기간(D.periods 의 순번)
  const latest = (n) => D.periods.map((p, i) => (p[1] ? i : -1)).filter((i) => i >= 0).slice(-n);
  // 실적이 있는 가장 최근 연간. 새해 초에는 작년 사업보고서가 아직 없어 재작년이므로, 단추에 연도를 적고 그때는 '작년'이라고 하지 않는다
  const lastYear = () => Math.max(...D.periods.filter((p) => !p[1]).map((p) => p[0]));
  const PRE = { now: () => latest(20).filter((i) => D.periods[i][0] === nowYear()), q4: () => latest(4), q8: () => latest(8), y1: () => PRE.yr().filter((i) => D.periods[i][0] === lastYear()), yr: () => D.periods.map((p, i) => (p[1] ? -1 : i)).filter((i) => i >= 0) };
  // 해가 바뀌어도 새 분기 실적이 나올 때까지는 작년 분기다. 그래서 '올해' 대신 연도를 적는다
  const nowYear = () => Math.max(...D.periods.filter((p) => p[1]).map((p) => p[0]));
  function drawPick() {
    $('lk-now').textContent = `${nowYear()}년 분기`;
    const ys = [...new Set(D.periods.map((p) => p[0]))].sort();
    $('lk-per').innerHTML = ys.map((y) => `<div class="lk-y" role="group" aria-label="${y}년"><b>${y}년</b>${[1, 2, 3, 4, 0].map((q) => { const i = D.periods.findIndex((p) => p[0] === y && p[1] === q); return i < 0 ? '' : `<label><input type="checkbox" value="${i}"${PICK.includes(i) ? ' checked' : ''}><span>${q ? `${q}분기` : '연간'}</span></label>`; }).join('')}</div>`).join('');
    document.querySelectorAll('[data-pre]').forEach((b) => b.setAttribute('aria-pressed', String(PRE[b.dataset.pre]().join() === PICK.join())));
  }
  function setPick(a) { PICK = [...a].sort((x, y) => x - y); drawPick(); if (LIST.length) draw(); }

  function rowOf(o) {
    const r = o.i < 0 ? null : D.rows[o.i];
    return r && { r, v: L.values(r, D.periods, PICK, basis()), p: L.parent(r) };
  }
  const reason = (o) => (o.warn ? `${o.warn}. 엑셀에서 셀 서식을 '텍스트'나 '숫자'로 바꾼 뒤 다시 복사해 주세요.`
    : o.cand.length ? (o.no ? '이 번호의 회사는 조회 목록에 없습니다. 아래는 이름만 비슷한 다른 회사일 수 있으니 확실할 때만 골라 주세요.'
      : `${o.how}. 맞는 회사가 있으면 골라 주세요. 없으면 감사보고서를 공시하지 않는 회사일 수 있습니다.`)
      : o.biz && !o.name && !o.no ? '이 사업자등록번호의 회사가 목록에 없습니다. 비상장사는 번호가 공개되지 않은 곳이 있고, 공장·지점은 본사와 번호가 다를 수 있습니다. 회사 이름이나 법인등록번호를 함께 넣어 주세요.'
        : '조회 목록에 없습니다. 최근 2년 안에 DART에 정기보고서나 감사보고서를 내지 않은 회사입니다.');
  function status(o) {
    if (o.i < 0) return reason(o);
    const x = rowOf(o), n = [];
    const term = x.r[2] !== 'A' && x.r[12];
    if (term) n.push(`${term}개월마다 결산하는 회사. 1년치 연간 실적은 공시에 없고, 분기는 1~3월이 1분기인 달력 기준`);
    else if (x.r[8] && x.r[8] !== '12') n.push(`${Number(x.r[8])}월 결산(분기 기간이 다름)`);
    if (x.r[2] === 'A' && !PICK.some((i) => !D.periods[i][1])) n.push('분기 실적을 공시하지 않는 회사. 연간을 고르면 나옵니다');
    else if (PICK.length && !x.v.any && !(term && PICK.every((i) => !D.periods[i][1]))) n.push(x.r[2] === 'A' ? `고른 연도의 ${basis() === 'CFS' ? '연결' : '개별'} 실적을 아직 채우지 못했거나 보고서에 없음(보고서 확인)` : basis() === 'CFS' ? '고른 기간의 연결 실적이 DART 자료에 없음(원문 확인)' : '고른 기간의 개별 실적이 DART 자료에 없음(원문 확인)');
    return n.join(' · ');
  }

  const origin = (o) => (o.i < 0 ? '' : L.unread(D.rows[o.i], D.periods, PICK, basis()));

  // 이름으로 찾았거나 직접 고른 회사에만, 이름이 같은 다른 회사가 있다고 알린다. 번호로 찾은 회사는 이미 확실하다
  const byNo = (o) => /^(법인등록번호|사업자등록번호|종목코드)$/.test(o.how);
  function twin(o) {
    const n = o.i < 0 || byNo(o) ? 0 : L.twins(o.i, IX).length;
    return n ? `이름이 같은 다른 회사 ${n}곳 있음. 법인등록번호 확인: ${D.rows[o.i][4]}` : '';
  }

  function shape() {
    const pp = PICK.map((i) => D.periods[i]), nq = pp.filter((p) => p[1]).length, sum = nq > 1, last = pp[pp.length - 1];
    return { cols: [...pp.map(label), ...(sum ? [`고른 ${nq}개 분기 합계`] : [])], sum, yoy: last ? `${label(last)} 매출` : '매출' };
  }
  // 결과 없는 회사 = 못 찾은 회사 + 고른 기간의 매출·영업이익이 하나도 없는 회사. 화면과 엑셀에 똑같이 적용한다
  const hasValue = (o) => o.i >= 0 && L.values(D.rows[o.i], D.periods, PICK, basis()).any;
  const shown = () => ($('lk-only').checked ? LIST.filter(hasValue) : LIST);
  function draw() {
    const ok = LIST.filter((o) => o.i >= 0).length, SHOW = shown();
    $('lk-out').hidden = !LIST.length;
    $('lk-count').textContent = LIST.length ? `입력 ${LIST.length}곳 · 찾음 ${ok}곳${LIST.length - ok ? ` · 확인 필요 ${LIST.length - ok}곳` : ''}${LIST.length - SHOW.length ? ` · 뺀 회사 ${LIST.length - SHOW.length}곳` : ''}${SHOW.some(origin) ? ` · 원문 확인이 필요한 회사 ${SHOW.filter(origin).length}곳` : ''}${SHOW.some(twin) ? ` · 같은 이름이 있어 번호 확인이 필요한 회사 ${SHOW.filter(twin).length}곳` : ''}` : '';
    $('lk-xlsx').disabled = !ok || !PICK.length || !SHOW.length;
    $('lk-miss').hidden = ok === LIST.length; $('lk-miss').textContent = `못 찾은 회사만 내려받기(${LIST.length - ok}곳)`;
    const un = LIST.filter((o) => o.i >= 0 && D.rows[o.i][2] === 'A').length, noYear = !PICK.some((i) => !D.periods[i][1]);
    $('lk-year').hidden = !(un && noYear);
    if (un && noYear) $('lk-year-t').textContent = `비상장사 ${un}곳은 분기 실적을 공시하지 않아 연간 실적만 있습니다.`;
    const { cols, sum, yoy } = shape();
    $('lk-tbl').innerHTML = `<thead><tr><th rowspan="2" scope="col">회사</th>${cols.map((c) => `<th colspan="3" scope="colgroup" class="g">${esc(c)}</th>`).join('')}<th rowspan="2" scope="col">${esc(yoy)}<br>전년 대비</th><th rowspan="2" scope="col" class="l">모기업·최대주주</th><th rowspan="2" scope="col">지분율</th><th rowspan="2" scope="col" class="l">구분</th><th rowspan="2" scope="col" class="l">원문</th></tr><tr>${cols.map(() => '<th scope="col" class="s">매출</th><th scope="col">영업이익</th><th scope="col">이익률</th>').join('')}</tr></thead><tbody>`
      + (LIST.length && !SHOW.length ? `<tr class="miss"><td colspan="${cols.length * 3 + 6}" class="l"><span>고른 기간에 실적이 있는 회사가 없습니다. '결과 없는 회사 빼기'를 끄거나 기간을 바꿔 보세요.</span></td></tr>` : '')
      + SHOW.map((o) => {
        const k = LIST.indexOf(o), x = rowOf(o), given = o.name || o.no || o.stock || o.biz || o.raw;
        if (!x) return `<tr class="miss"><th scope="row">${esc(given)}</th><td colspan="${cols.length * 3 + 5}" class="l"><span>${esc(reason(o))}</span>${o.cand.length ? ` <select data-k="${k}" aria-label="${esc(given)}에 맞는 회사 고르기"><option value="">회사 고르기</option>${o.cand.map((i) => `<option value="${i}">${esc(D.rows[i][0])} (${MK[D.rows[i][2]]}${D.rows[i][3] ? ` ${esc(D.rows[i][3])}` : ''}${o.cand.some((j) => j !== i && D.rows[j][0] === D.rows[i][0]) ? ` · 법인번호 ${esc(D.rows[i][4])}` : ''})</option>`).join('')}</select>` : ''}</td></tr>`;
        const { r, v, p } = x, two = (s, op) => `<td class="s">${nf(s)}</td><td><span${neg(op)}>${nf(op)}</span></td><td><span${neg(rate(s, op))}>${pf(rate(s, op))}</span></td>`, st = status(o);
        return `<tr><th scope="row"><b>${esc(r[0])}</b><small>${MK[r[2]]}${r[3] ? ` ${esc(r[3])}` : ''} · ${esc(o.how)}${/(번호|코드)$/.test(o.how) ? '로' : '으로'} 찾음${L.loose(given) !== L.loose(r[0]) && o.name ? `<br>입력: ${esc(o.name)}` : ''}${st ? `<br>${esc(st)}` : ''}${twin(o) ? `<br><em class="lk-un">${esc(twin(o))}</em>` : ''}${origin(o) ? `<br><em class="lk-un">${esc(origin(o))}</em>` : ''}</small></th>${v.per.map((q) => two(q.s, q.o)).join('')}${sum ? two(v.total.s, v.total.o) : ''}<td><span${neg(v.g)}>${pf(v.g)}</span></td><td class="l">${esc(p.name || '-')}</td><td>${p.pct == null ? '-' : `${p.pct.toFixed(2)}%`}</td><td class="l">${esc(p.kind)}</td><td class="l">${v.rcp ? `<a href="${DART}${esc(v.rcp)}" target="_blank" rel="noopener">보고서</a>` : ''}${p.rcp ? ` <a href="${DART}${esc(p.rcp)}" target="_blank" rel="noopener">주주</a>` : ''}</td></tr>`;
      }).join('') + '</tbody>';
  }

  async function run() {
    const items = L.parse($('lk-in').value), msg = $('lk-msg');
    if (!items.length) { msg.textContent = '회사 이름이나 번호를 한 줄에 하나씩 넣어 주세요.'; LIST = []; if (D) draw(); return; }
    msg.textContent = '자료를 불러오는 중입니다.'; $('lk-run').disabled = true;
    try {
      await load();
      LIST = items.slice(0, MAX).map((o) => ({ ...o, ...L.find(o, IX) }));
      msg.textContent = !MORE ? '비상장사 연간 자료를 불러오지 못해 정기보고서를 내는 회사만 찾았습니다. 새로 고침해 다시 시도해 주세요.' : items.length > MAX ? `한 번에 ${MAX}곳까지 조회합니다. 앞의 ${MAX}곳만 보여 드립니다.` : '';
      draw(); $('lk-out').scrollIntoView({ block: 'start' });
    } catch (e) { msg.textContent = '자료를 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; } finally { $('lk-run').disabled = false; }
  }

  function download() {
    const LS = shown(), cut = LIST.length - LS.length, { cols, sum, yoy } = shape(), b = basis() === 'CFS' ? '연결' : '개별(별도)';
    const h = (v) => ({ v, s: 1 }), w = (v) => ({ v: v == null ? '-' : Math.round(v * 100) / 100, s: 2 }), pc = (v) => ({ v: v == null ? '-' : v, s: 3 }), t = (v) => ({ v: v || '', s: 0 }), a = (v, id) => (id ? { v, s: 6, href: DART + id } : t(''));
    const three = (x) => [w(x.s), w(x.o), pc(rate(x.s, x.o))];
    const head = ['No', '입력한 이름', '찾은 회사', '시장', '법인등록번호', ...cols.flatMap((c) => [`${c} 매출`, `${c} 영업이익`, `${c} 영업이익률`]), `${yoy} 전년 대비`, '모기업·최대주주', '지분율(%)', '구분', '지분 기준', '찾은 방법', '비고', '최근 보고서', '주주 원문'];
    const rows = LS.map((o, k) => {
      const x = rowOf(o), base = [{ v: k + 1, s: 0 }, t(o.name || o.no || o.stock || o.biz || o.raw)];
      if (!x) return [...base, t('못 찾음'), t(''), t(o.no), ...Array(head.length - 8).fill(t('')), t(reason(o)), t(''), t('')];
      const { r, v, p } = x;
      return [...base, t(r[0]), t(MK[r[2]]), t(r[4]), ...v.per.flatMap(three), ...(sum ? three(v.total) : []), pc(v.g), t(p.name), { v: p.pct == null ? '' : p.pct, s: 4 }, t(p.kind), t(p.at), t(o.how), t([status(o), twin(o), origin(o)].filter(Boolean).join(' · ')), a('DART', v.rcp), a('DART', p.rcp)];
    });
    const wd = [5, 26, 24, 11, 16, ...cols.flatMap(() => [13, 13, 10]), 13, 28, 10, 26, 10, 14, 34, 10, 10];
    const guide = [[{ v: '기준과 주의할 점', s: 5 }], ...[`단위는 억 원, 실적은 ${b} 재무 기준입니다.`, '"-"는 공시에서 값을 찾지 못한 칸이며 0이 아닙니다.', '회사는 이름보다 법인등록번호나 사업자등록번호로 찾는 것이 정확합니다. 비고에 "이름이 같은 다른 회사"가 있다고 적힌 회사는 법인등록번호가 맞는지 확인해 주세요.', '4분기는 연간 실적에서 3분기 누적을 뺀 값입니다. 합계는 고른 분기 값이 모두 있을 때만 계산합니다.', '비고에 "금융위원회 값, 원문 확인 전"이라고 적힌 비상장사는 감사보고서 원문과 아직 비교하지 않은 숫자입니다. 원문과 다를 수 있으니 보고서로 확인해 주세요.', '전년 대비는 고른 기간 중 가장 최근 기간의 매출을 전년 같은 기간과 비교한 값입니다.', '재작년 이전 값은 다음 해 보고서의 전년 비교 값이라, 처음 공시한 값과 다를 수 있습니다.', '모기업·최대주주는 최대주주 본인의 의결권 있는(보통주) 지분입니다. 특수관계인 지분은 더하지 않았습니다.', '지분이 50% 이하여도 실제로 지배하는 회사일 수 있습니다. 정확한 관계는 주주 원문에서 확인해 주세요.', '최대주주가 개인이면 이름을 적지 않습니다.', '은행·보험·증권사는 매출액 계정이 없어 영업이익만 나올 수 있습니다.', '공장·사업장 이름으로 찾은 경우에도 실적은 법인 전체 기준입니다.', '비상장사(연간만)는 DART 감사보고서 원문에서 읽은 값이고, 원문에서 읽지 못한 연도는 금융위원회 기업 재무정보의 값입니다. 감사보고서가 없는 일부 회사는 대규모기업집단 공시 값입니다. 최근 보고서 링크는 그 회사의 가장 최근 감사보고서(또는 해당 공시)입니다. 중요한 숫자는 보고서와 대조해 주세요.', `자료: 금융감독원 전자공시(DART) ${D.updated} 수집${MORE ? `, 금융위원회 기업 재무정보(공공데이터포털) ${MORE} 수집` : ''}`].map((s) => [{ v: s, s: 7 }])];
    const bytes = L.xlsx([{ name: '조회 결과', widths: wd, freeze: [3, 4], filter: `A4:${L.col(head.length - 1)}${4 + rows.length}`, rows: [[{ v: '여러 회사 분기 실적·모기업 조회 결과', s: 5 }], [{ v: `단위: 억 원 | ${b} 기준 | 자료: DART(${D.updated} 수집)${MORE ? `, 비상장사 연간은 DART 감사보고서·금융위원회(${MORE} 수집)` : ''}${cut ? ` | 결과 없는 회사 ${cut}곳 제외` : ''}`, s: 7 }], [], head.map(h), ...rows] }, { name: '기준·주의', widths: [110], rows: guide }]);
    save(bytes, `기업조회_${LS.length}곳_${D.updated}.xlsx`);
  }
  function save(bytes, name) {
    const u = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), el = document.createElement('a');
    el.href = u; el.download = name; document.body.append(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  }

  // 못 찾은 회사만: 번호를 찾아 채운 뒤 표를 그대로 복사해 다시 조회할 수 있게 입력한 내용과 이유, 후보를 적는다
  function downloadMiss() {
    const M = LIST.filter((o) => o.i < 0), t = (v) => ({ v: v || '', s: 0 }), head = ['No', '입력한 이름', '법인등록번호', '사업자등록번호', '종목코드', '못 찾은 이유', '이름이 같거나 비슷한 회사(법인등록번호)'];
    const rows = M.map((o, k) => [{ v: k + 1, s: 0 }, t(o.name || (o.no || o.biz || o.stock ? '' : o.raw)), t(o.no), t(o.biz), t(o.stock), t(reason(o)), t(o.cand.map((i) => `${D.rows[i][0]}(${D.rows[i][4]})`).join(', '))]);
    save(L.xlsx([{ name: '못 찾은 회사', widths: [5, 28, 16, 15, 10, 70, 60], freeze: [2, 4], filter: `A4:G${4 + rows.length}`, rows: [[{ v: '못 찾은 회사 목록', s: 5 }], [{ v: `입력 ${LIST.length}곳 중 ${M.length}곳 | 자료: DART(${D.updated} 수집) | 법인등록번호나 사업자등록번호를 채워 다시 조회하면 더 정확합니다.`, s: 7 }], [], head.map((v) => ({ v, s: 1 })), ...rows] }]), `못찾은회사_${M.length}곳_${D.updated}.xlsx`);
  }

  $('lk-miss').addEventListener('click', downloadMiss);
  $('lk-run').addEventListener('click', run);
  $('lk-in').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run(); });
  $('lk-ex').addEventListener('click', () => { $('lk-in').value = '삼성전자\nLG이노텍\n에스케이하이닉스\n005380'; run(); });
  $('lk-clear').addEventListener('click', () => { $('lk-in').value = ''; LIST = []; $('lk-msg').textContent = ''; $('lk-out').hidden = true; $('lk-in').focus(); });
  $('lk-per').addEventListener('change', () => setPick([...document.querySelectorAll('#lk-per input:checked')].map((e) => Number(e.value))));
  document.querySelectorAll('[data-pre]').forEach((b) => b.addEventListener('click', () => { if (D) setPick(PRE[b.dataset.pre]()); }));
  $('lk-year-b').addEventListener('click', () => setPick([...new Set([...PICK, ...PRE.yr()])]));
  $('lk-xlsx').addEventListener('click', download);
  document.querySelectorAll('input[name=lk-basis]').forEach((e) => e.addEventListener('change', () => { if (LIST.length) draw(); }));
  $('lk-only').addEventListener('change', () => { if (LIST.length) draw(); });
  $('lk-tbl').addEventListener('change', (e) => { const k = e.target.dataset.k; if (k && e.target.value) { LIST[k].i = Number(e.target.value); LIST[k].how = '직접 선택'; draw(); } });
  load().catch(() => { $('lk-per').textContent = '기간 자료를 불러오지 못했습니다. 조회하기를 누르면 다시 받습니다.'; });
})();
