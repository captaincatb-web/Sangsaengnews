/* 여러 회사 조회(lookup.html): 목록 읽기·회사 찾기 규칙과 화면·엑셀. 실제 업체 명단이 아닌 예시 자료를 쓴다. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../site/lookup-core.js');
const PER = [[2025, 1], [2025, 2], [2025, 3], [2025, 4], [2026, 1], [2026, 2], [2026, 3], [2023, 0], [2024, 0], [2025, 0]];
const F = [[5000, 5000, 5000, 5000, 10000, 20000, 30000, null, 10000, 20000], [50, 50, 50, 50, 100, -300, 500, null, 100, 200]];
const mk = (n, full, cls, stock, no, h, q, b, e) => [n, full, cls, stock, no, q || [F, F.map((a) => a.map((v) => v && v * 2))], h, '00000000', '12', '20260101000001', b || '', e || ''];
const DATA = { updated: '2026-12-31', periods: PER, rows: [
  mk('LG가나', '엘지가나(주)', 'Y', '111110', '1101111111111', ['㈜다라', 40.8, '2026.09', '20260101000002'], undefined, '1234567890', 'LG GANA Co.,Ltd.'),
  mk('마바', '(주)마바', 'K', '222220', '1101112222222', ['개인', 30, '2026.09', '20260101000003'], undefined, '', 'MABA HOLDINGSCO.,LTD.'),
  mk('같은이름', '(주)같은이름', 'K', '333330', '1101113333333', ['다라홀딩스', 60, '2026.09', '1'], undefined, '', 'SAME NAME CORP'),
  mk('같은이름', '같은이름(주)', 'E', '', '1101114444444', null),
  mk('사아제련', '사아제련(주)', 'Y', '555550', '1101115555555', null, [null, null]),
] };
// 비상장사 연간 자료: [이름, 법인등록번호, 개별 [매출 3년, 영업이익 3년] | 0, 연결 | 0, 결산월, 접수번호]
const MORE = { updated: '2026-12-30', years: [2023, 2024, 2025], rows: [['차카서비스', '1101116666666', [1000, 2000, 3000, 10, null, -30], 0, '12', '20260401000009', 2025, '', '', '1234567891'], ['같은이름', '1101117777777', 0, 0, '03', '']] };
const ix = L.indexer(DATA.rows), one = (t) => { const o = L.parse(t)[0]; return { ...o, ...L.find(o, ix) }; };

test('엑셀에서 복사한 줄: 번호 칸·이름 칸을 나누고 머리글은 뺀다', () => {
  const a = L.parse('No\t협력사명(Local)\t법인등록번호\n1\t엘지가나(주)\t110111-1111111\n\n2. (주)마바\n(주)마바 1101112222222');
  assert.deepEqual(a.map((x) => [x.name, x.no]), [['엘지가나(주)', '1101111111111'], ['(주)마바', ''], ['(주)마바', '1101112222222']]);
  const m = (t) => L.parse(t).map((x) => x.name || x.no || x.stock);
  assert.deepEqual(m('엘지가나, 마바,사아제련'), ['엘지가나', '마바', '사아제련']);
  assert.deepEqual(m('엘지가나\t마바\t사아제련'), ['엘지가나', '마바', '사아제련']);
  assert.deepEqual(m('1101111111111, 222220'), ['1101111111111', '222220']);
  assert.deepEqual(L.parse('엘지가나, 1101111111111, 마바, 1101112222222').map((x) => [x.name, x.no]), [['엘지가나', '1101111111111'], ['마바', '1101112222222']]);
  assert.deepEqual(m('ABC CO., LTD.'), ['ABC CO., LTD.']);
  assert.deepEqual(m('1\t엘지가나\t경기 수원\n2\t마바\t충남 천안'), ['엘지가나', '마바']);
  assert.match(L.parse('가나다\t1.10111E+12')[0].warn, /줄어든/);
});
test('정기보고서 자료와 비상장사 자료에 다 있는 회사는 한 줄만 둔다', () => {
  const both = { ...MORE, rows: [['LG가나', '1101111111111', [1, 1, 1, 1, 1, 1], 0, '12', '9', 2025], ['사아제련', '1101115555555', [1000, 2000, 3000, 1, 2, 3], 0, '12', '8', 2025], ['같은이름', '1101114444444', 0, 0, '12', '7', -2025]] };
  const d = L.merge(JSON.parse(JSON.stringify(DATA)), both); assert.equal(d.rows.length, DATA.rows.length);
  assert.deepEqual(d.rows.map((r) => r[2]), ['Y', 'K', 'K', 'E', 'A']); assert.equal(d.rows[4][5][0][0][9], 3000); assert.equal(d.rows[0][9], '20260101000001');
});
test('번호·코드·이름으로 찾고 애매하면 고르게 한다', () => {
  assert.deepEqual([one('아무이름\t1101111111111').i, one('222220').i, one('LG 가나').i, one('엘지가나 주식회사').i], [0, 1, 0, 0]);
  assert.deepEqual([one('같은이름').i, one('같은이름').cand], [-1, [2, 3]]);
  assert.deepEqual([one('사아제련(주) 온산공장').i, one('사아제련(주)온산공장').how, one('사아제련 온산공장').cand], [4, '이름(공장·지점 이름은 뺌)', [4]]);  // (주) 뒤의 공장 이름만 뗀다
  const w = one('마바\t9999999999999'); assert.deepEqual([w.i, w.how, w.cand], [-1, '번호가 다름', [1]]);
  assert.deepEqual([one('123-45-67890').i, one('1234567890').how, one('마바\t1234567890').i, one('엘지가나\t999-99-99999').how, one('마바\t999-99-99999').how, one('999-99-99999').i], [0, '사업자등록번호', 0, '이름(사업자번호는 본사와 다름)', '이름', -1]);
  assert.deepEqual(L.parse('123-45-67890, 999-99-99999').map((x) => x.biz), ['1234567890', '9999999999']);
  // 영문 이름: 법인 형태·띄어쓰기 차이, 한글·영문이 나란한 줄, 같은 한글 이름을 영문으로 구분
  assert.deepEqual(['Lg Gana', 'MABA HOLDINGS CO,.LTD', 'Maba Holdings Limited'].map((t) => one(t)).map((x) => [x.i, x.how]), [[0, '영문 이름'], [1, '영문 이름'], [1, '영문 이름']]);
  assert.deepEqual(L.parse('없는표기\tMABA HOLDINGS CO., LTD').map((x) => [x.name, x.alt, L.find(x, ix).i]), [['없는표기', 'MABA HOLDINGS CO., LTD', 1]]);
  assert.deepEqual([one('같은이름(주)\tSame Name Corp.').i, one('Maba').i, one('Maba').cand], [2, -1, [1]]);
  assert.deepEqual(L.parse('없는표기\tMABA').map((x) => [L.find(x, ix).i, L.find(x, ix).cand]), [[-1, [1]]]);  // 짧은 영문은 후보로만
  assert.deepEqual(L.parse('국문명\t영문명\n가나\tGANA CO.,LTD.\n다라\tDARA').map((x) => x.name), ['가나', '다라']);
  assert.deepEqual([one('없는회사').i, one('없는회사').cand], [-1, []]);
});
test('이름이 같은 다른 회사를 알려 준다', () => {
  const rows = [...DATA.rows, mk('엘지가나', '엘지가나(주)', 'E', '', '1101118888888', null), mk('엘지앤가나', '엘지앤가나(주)', 'E', '', '1101119999999', null)], jx = L.indexer(rows);
  assert.deepEqual([0, 1, 2, 3, 5, 6].map((i) => L.twins(i, jx)), [[5], [], [3], [2], [0], []]);  // 한글·영문 표기만 다른 곳은 넣고, '앤'이 더 있는 이름은 뺀다
});
test('고른 기간의 값·합계·전년 대비와 모기업 구분', () => {
  const v = L.values(DATA.rows[0], PER, [4, 5, 6], 'OFS');
  assert.deepEqual([v.per.map((x) => x.s), v.total], [[100, 200, 300], { s: 600, o: 3 }]); assert.equal(v.g, 5);
  assert.deepEqual(L.values(DATA.rows[0], PER, [7, 8], 'CFS').per.map((x) => x.s), [null, 200]);
  assert.equal(L.values(DATA.rows[0], PER, [7, 8], 'CFS').total.s, null);
  assert.deepEqual([L.values(DATA.rows[4], PER, [4], 'OFS').any, L.label(PER[3]), L.label(PER[7])], [false, '2025년 4분기', '2023년 연간']);
  assert.deepEqual([0, 1, 2, 3].map((i) => L.parent(DATA.rows[i]).kind), ['최대주주(50% 이하)', '모회사 없음(개인이 최대주주)', '모회사(지분 50% 초과)', '확인 필요']);
});
test('비상장사 연간 자료를 붙이면 연간만 나오고 빈 값은 비워 둔다', () => {
  const d = L.merge(JSON.parse(JSON.stringify(DATA)), MORE), jx = L.indexer(d.rows), o = L.parse('(주)차카서비스')[0], f = L.find(o, jx);
  assert.deepEqual([d.rows.length, f.i, f.how, d.rows[5][2]], [7, 5, '이름', 'A']);
  const v = L.values(d.rows[5], PER, [6, 7, 8, 9], 'OFS'); assert.deepEqual([v.per.map((x) => x.s), v.per.map((x) => x.o), v.g], [[null, 10, 20, 30], [null, 0.1, null, -0.3], 0.5]);
  assert.equal(L.values(d.rows[5], PER, [9], 'CFS').any, false); assert.match(L.parent(d.rows[5]).kind, /^보고서에서 확인$/);
  assert.deepEqual(L.find(L.parse('같은이름')[0], jx).cand, [2, 3, 6]);
  // 원문과 비교하지 않은 금융위원회 값에는 표시를 붙인다. 감사보고서 한 건(2025)은 2025·2024년만 확인된 것이다
  const u = (at, pick, r = d.rows[5]) => { const x = [...r]; x[12] = at; return L.unread(x, PER, pick, 'OFS'); };
  assert.deepEqual([u(-2025, [7, 8, 9]), u(2025, [8, 9]), u(2025, [7, 8, 9]), u(1, [9]), u(0, [9]), u(-2025, [0, 1])], ['금융위원회 값, 원문 확인 전', '', '2023년은 금융위원회 값, 원문 확인 전', '금융위원회 값, 원문에서 읽지 못함(보고서 확인)', '금융위원회 값, 원문 확인 전', '']);
  assert.deepEqual([u(-2025, [9], d.rows[6]), L.unread(d.rows[0], PER, [9], 'OFS'), d.rows[5][12]], ['', '', 2025]);
  assert.deepEqual(['123-45-67891', '1234567891'].map((t) => L.find(L.parse(t)[0], jx)).map((x) => [x.i, x.how]), [[5, '사업자등록번호'], [5, '사업자등록번호']]);
});
test('붙여 넣은 목록을 저장하거나 보내는 코드가 없다', () => {
  for (const n of ['lookup.js', 'lookup-core.js']) {
    const s = fs.readFileSync(path.join(__dirname, '../site', n), 'utf8');
    assert.doesNotMatch(s, /localStorage|sessionStorage|sendBeacon|XMLHttpRequest|WebSocket|method\s*:/);
    assert.ok([...s.matchAll(/fetch\(([^)]*)\)/g)].every((m) => /^'data\/lookup(-more)?\.json'$/.test(m[1])));
  }
});
test('화면: 조회·직접 고르기·연결 전환·엑셀 내려받기, 외부 전송 없음', async (t) => {
  const { chromium } = require('playwright');
  const http = require('node:http'), root = path.join(__dirname, '../site');
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
  const srv = http.createServer((q, s) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/data/lookup.json') { s.setHeader('content-type', T['.json']); return s.end(JSON.stringify(DATA)); }
    if (p === '/data/lookup-more.json') { if (q.headers.referer.includes('nomore')) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', T['.json']); return s.end(JSON.stringify(MORE)); }
    const file = path.join(root, p); if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { s.statusCode = 404; return s.end(); }
    s.setHeader('content-type', T[path.extname(file)] || 'application/octet-stream'); return s.end(fs.readFileSync(file));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  t.after(async () => { await b.close(); srv.close(); });
  for (const width of [360, 768, 1440]) {
    const c = await b.newContext({ viewport: { width, height: 900 }, acceptDownloads: true }), p = await c.newPage(), errs = [], sent = [];
    await p.route(/^https:/, (r) => r.abort());
    p.on('pageerror', (e) => errs.push(e.message)); p.on('request', (r) => sent.push(decodeURIComponent(r.url()) + (r.postData() || '')));
    await p.goto(`http://127.0.0.1:${srv.address().port}/lookup.html`);
    // PC 는 입력과 기간이 좌우 반반, 좁은 화면은 위아래
    await p.waitForSelector('#lk-per input'); const [bi, bp] = [await p.locator('#lk-in').boundingBox(), await p.locator('.lk-pick').boundingBox()];
    if (width >= 1000) assert.ok(bp.x >= bi.x + bi.width && Math.abs(bp.width - bi.width) < 40 && Math.abs(bi.y + bi.height - bp.y - bp.height) < 4, '좌우 반반'); else assert.ok(bp.y >= bi.y + bi.height, '위아래');
    await p.fill('#lk-in', '1\t엘지가나(주)\t1101111111111\n2\t같은이름\n3\t<img src=x onerror=alert(1)>'); await p.click('#lk-run');
    await p.waitForSelector('#lk-tbl tbody tr:nth-child(3)');
    assert.match(await p.textContent('#lk-count'), /입력 3곳 · 찾음 1곳 · 확인 필요 2곳/);
    assert.equal(await p.locator('#lk-tbl img').count(), 0);
    await p.selectOption('#lk-tbl select', '2'); assert.match(await p.textContent('#lk-count'), /찾음 2곳 .*번호 확인이 필요한 회사 1곳/);
    assert.match(await p.textContent('#lk-tbl tbody tr:nth-child(2) .lk-un'), /이름이 같은 다른 회사 2곳 있음.*1101113333333/); assert.doesNotMatch(await p.textContent('#lk-tbl tbody tr:first-child'), /이름이 같은/);
    assert.match(await p.textContent('#lk-tip'), /이름보다 법인등록번호나 사업자등록번호가 정확/);
    const cell = () => p.locator('#lk-tbl tbody tr:first-child td').first().textContent();
    assert.equal(await cell(), '100'); await p.check('input[value=CFS]'); assert.equal(await cell(), '200');
    assert.equal(await p.locator('#lk-tbl thead .g').count(), 4);
    // 작년 연간: 가장 최근 연간 하나만 고르고, 단추에 연도를 적는다. 해가 바뀌어 작년 실적이 아직 없으면 '최근'으로 적는다
    assert.equal(await p.textContent('#lk-y1'), `${new Date().getFullYear() === 2026 ? '작년' : '최근'} 연간(2025년)`); await p.click('#lk-y1');
    assert.deepEqual(await p.locator('#lk-tbl thead .g').allTextContents(), ['2025년 연간']); assert.equal(await p.getAttribute('#lk-y1', 'aria-pressed'), 'true');
    assert.equal(await p.textContent('#lk-now'), '2026년 분기');
    await p.click('[data-pre=yr]'); assert.deepEqual(await p.locator('#lk-tbl thead .g').allTextContents(), ['2023년 연간', '2024년 연간', '2025년 연간']);
    await p.click('[data-pre=yr]'); await p.locator('#lk-per input').first().uncheck(); await p.locator('#lk-per input').nth(2).check();
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#lk-xlsx')]);
    const buf = fs.readFileSync(await d.path()); assert.equal(buf.subarray(0, 4).toString('latin1'), 'PK\u0003\u0004'); assert.match(d.suggestedFilename(), /^기업조회_3곳_2026-12-31\.xlsx$/);
    if (process.env.LOOKUP_OUT) fs.writeFileSync(path.join(process.env.LOOKUP_OUT, `t${width}.xlsx`), buf);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px 가로 넘침`);
    // 결과 없는 회사 빼기: 못 찾은 회사와 값이 없는 회사가 표와 엑셀에서 빠지고, 끄면 돌아온다
    const names = () => p.locator('#lk-tbl tbody th b').allTextContents();
    await p.check('input[value=OFS]'); await p.fill('#lk-in', '사아제련\n없는회사\n같은이름\n마바'); await p.click('#lk-run'); await p.waitForFunction(() => /입력 4곳/.test(document.getElementById('lk-count').textContent));
    assert.equal(await p.locator('#lk-tbl tbody tr').count(), 4); await p.check('#lk-only');
    assert.deepEqual(await names(), ['마바']); assert.match(await p.textContent('#lk-count'), /뺀 회사 3곳/);
    const [d2] = await Promise.all([p.waitForEvent('download'), p.click('#lk-xlsx')]); const x2 = fs.readFileSync(await d2.path()).toString('utf8');
    assert.match(d2.suggestedFilename(), /_1곳_/); assert.ok(x2.includes('결과 없는 회사 3곳 제외') && x2.includes('마바') && !x2.includes('사아제련'));
    // 번호로 찾은 회사에는 같은 이름 알림이 나오지 않는다. 모두 찾으면 못 찾은 회사 단추도 없다
    await p.uncheck('#lk-only'); await p.fill('#lk-in', '1101113333333'); await p.click('#lk-run'); await p.waitForFunction(() => /입력 1곳/.test(document.getElementById('lk-count').textContent));
    assert.doesNotMatch(await p.textContent('#lk-out'), /이름이 같은|번호 확인/); assert.equal(await p.locator('#lk-miss').isHidden(), true);
    // 못 찾은 회사만 내려받기: 찾은 회사는 넣지 않고 이유와 후보를 적는다
    await p.fill('#lk-in', '엘지가나\n없는회사\n같은이름\n999-99-99999'); await p.click('#lk-run'); await p.waitForFunction(() => /입력 4곳/.test(document.getElementById('lk-count').textContent));
    assert.match(await p.textContent('#lk-miss'), /못 찾은 회사만 내려받기\(3곳\)/); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const [d3] = await Promise.all([p.waitForEvent('download'), p.click('#lk-miss')]); const x3 = fs.readFileSync(await d3.path()).toString('utf8');
    assert.equal(d3.suggestedFilename(), '못찾은회사_3곳_2026-12-31.xlsx'); assert.ok(['없는회사', '9999999999', '같은이름(1101113333333), 같은이름(1101114444444)', '조회 목록에 없습니다'].every((w) => x3.includes(w)) && !/엘지가나|LG가나/.test(x3));
    if (process.env.LOOKUP_OUT) fs.writeFileSync(path.join(process.env.LOOKUP_OUT, `miss${width}.xlsx`), fs.readFileSync(await d3.path()));
    await p.fill('#lk-in', '사아제련\n없는회사\n같은이름\n마바'); await p.click('#lk-run'); await p.waitForFunction(() => /입력 4곳/.test(document.getElementById('lk-count').textContent));
    await p.selectOption('#lk-tbl select', '3'); await p.check('#lk-only'); assert.deepEqual(await names(), ['같은이름', '마바']);
    await p.fill('#lk-in', '없는회사'); await p.click('#lk-run'); await p.waitForFunction(() => /실적이 있는 회사가 없습니다/.test(document.getElementById('lk-tbl').textContent)); assert.ok(await p.isDisabled('#lk-xlsx')); await p.uncheck('#lk-only');
    await p.fill('#lk-in', Array.from({ length: 1001 }, (_, i) => `없는회사${i}`).join('\n')); await p.click('#lk-run'); await p.waitForFunction(() => /입력 1000곳/.test(document.getElementById('lk-count').textContent)); assert.match(await p.textContent('#lk-msg'), /1,?000곳까지/);
    await p.fill('#lk-in', '123-45-67890'); await p.click('#lk-run'); await p.waitForFunction(() => /사업자등록번호로 찾음/.test(document.getElementById('lk-tbl').textContent));
    assert.ok(!sent.some((u) => /엘지가나|1101111111111|같은이름|123-?45-?67890/.test(u)), '입력한 내용이 요청에 들어감'); assert.deepEqual(errs, []);
    await p.fill('#lk-in', '차카서비스'); await p.click('[data-pre=now]'); await p.click('#lk-run'); await p.waitForFunction(() => /입력 1곳/.test(document.getElementById('lk-count').textContent));
    await p.check('input[value=OFS]'); assert.match(await p.textContent('#lk-year'), /비상장사 1곳은 분기 실적을 공시하지 않아/); await p.click('#lk-year-b');
    assert.equal(await p.locator('#lk-year').isHidden(), true); assert.match(await p.textContent('#lk-tbl tbody tr'), /비상장\(연간만\)/);
    assert.ok((await p.locator('#lk-tbl tbody tr td.s').allTextContents()).includes('30'));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px 가로 넘침(비상장)`);
    // 6개월마다 결산하는 회사: 연간 칸은 비우고 이유를 적는다. 분기를 달력 기준으로 넣으므로 결산월 안내는 적지 않는다
    DATA.rows[1][8] = '03'; DATA.rows[1][12] = 6; DATA.rows[1][5] = [F.map((a) => a.map((v, i) => (i > 6 ? null : v))), null]; await p.reload(); await p.waitForSelector('#lk-per input');
    await p.fill('#lk-in', '222220'); await p.click('#lk-y1'); await p.click('#lk-run'); await p.waitForSelector('#lk-tbl tbody tr');
    const six = await p.textContent('#lk-tbl tbody tr'); assert.match(six, /6개월마다 결산하는 회사\. 1년치 연간 실적은 공시에 없고/); assert.doesNotMatch(six, /3월 결산|원문 확인/); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    DATA.rows[1].length = 12; DATA.rows[1][8] = '12'; DATA.rows[1][5] = [F, F.map((a) => a.map((v) => v && v * 2))];
    await p.goto(`http://127.0.0.1:${srv.address().port}/lookup.html?nomore`); await p.fill('#lk-in', '마바'); await p.click('#lk-run'); await p.waitForSelector('#lk-tbl tbody tr');
    assert.match(await p.textContent('#lk-msg'), /비상장사 연간 자료를 불러오지 못해/); assert.deepEqual(errs, []);
    await c.close();
  }
});
