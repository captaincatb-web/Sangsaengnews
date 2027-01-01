/* 여러 회사 한꺼번에 조회: 붙여 넣은 목록 읽기·회사 찾기·엑셀 만들기. 화면(lookup.js)과 테스트가 함께 쓴다.
   모든 처리는 브라우저 안에서 한다. 붙여 넣은 내용을 저장하거나 보내는 코드를 넣지 않는다. */
(function (root) {
  'use strict';
  // 한글로 풀어 쓴 영문 이름을 맞춘다: 엘지이노텍 = LG이노텍
  const LET = { 에이치: 'h', 더블유: 'w', 에이: 'a', 비: 'b', 씨: 'c', 시: 'c', 디: 'd', 이: 'e', 에프: 'f', 지: 'g', 아이: 'i', 제이: 'j', 케이: 'k', 엘: 'l', 엠: 'm', 엔: 'n', 오: 'o', 피: 'p', 큐: 'q', 알: 'r', 에스: 's', 티: 't', 유: 'u', 브이: 'v', 엑스: 'x', 와이: 'y', 제트: 'z', 앤: '&' };
  const KEYS = Object.keys(LET).sort((a, b) => b.length - a.length).join('|');
  const RUN = new RegExp(`(?:${KEYS}){2,}`, 'g'), ONE = new RegExp(KEYS, 'g');
  const strict = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/\(주\)|\(유\)|주식회사|유한회사|유한책임회사/g, '').replace(/[\s.,()'"·\-_/]/g, '');
  const spell = (s) => strict(s).replace(RUN, (m) => m.replace(ONE, (k) => LET[k]));
  const loose = (s) => spell(s).replace(/&/g, '');

  // 영문 이름: 띄어쓰기·문장부호와 Co., Ltd. 같은 법인 형태를 떼고 맞춘다
  const FORM = /^(co|company|ltd|limited|inc|incorporated|incorporation|corp|corporation|llc|plc|yh|yuhan|hoesa|the|coltd)$/;
  const latin = (s) => /[A-Za-z]/.test(s) && !/[가-힣]/.test(s);
  const eng = (s) => (latin(String(s || '')) ? String(s).normalize('NFKC').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').split(/[^a-z0-9]+/).filter((w) => w && !FORM.test(w)).join('') : '');

  // 'TESCO.,LTD.' 처럼 Co. 가 이름에 붙은 표기는 뗀 이름으로도 찾는다
  const engs = (s) => { const k = eng(s), m = /[A-Za-z]co\W*\s*(ltd|limited|inc)\b/i.test(String(s || '')) && /..co$/.test(k); return !k ? [] : m ? [k, k.slice(0, -2)] : [k]; };
  // DART 영문 등록명과 다르게 널리 쓰는 이름: 영문 → 한글 회사명
  const ALIAS = { semes: '세메스' };

  function parse(text) {
    const out = [], lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
    const isNo = (c) => /^\d{6}-?\d{7}$/.test(c) || /^\d{3}-?\d{2}-?\d{5}$/.test(c) || /^[0-9][0-9A-Z]{4}[0-9]$/.test(c), isName = (c) => /[가-힣A-Za-z]/.test(c) && !isNo(c) && !/^\d(\.\d+)?E\+\d+$/i.test(c);
    lines.flatMap((line) => {
      const cells = (line.includes('\t') ? line.split('\t') : line.split(/\s{2,}|[,;|](?=\s*\S)(?!\s*[.,]*\s*(?:co|ltd|limited|inc|llc|corp)\b)/i)).map((c) => c.trim()).filter(Boolean);
      // 한 줄에 여러 회사(쉼표로 나열하거나 엑셀에서 가로로 복사): 이름만 또는 번호만 여럿이면 하나씩 나눈다
      const no = cells.filter(isNo).length, nm = cells.filter(isName).length;
      // 한글 이름 옆 칸의 영문 이름은 같은 회사다
      const both = line.includes('\t') && nm === 2 && cells.filter(isName).filter(latin).length === 1;
      const many = !both && ((no > 1 && !nm) || (nm > 1 && !no && cells.length === nm && (!line.includes('\t') || lines.length === 1)));
      if (many) return cells.map((c) => [c, [c]]);
      if (no > 1 && nm === no && cells.length === no * 2 && isName(cells[0])) return Array.from({ length: no }, (_, i) => cells.slice(i * 2, i * 2 + 2)).map((c) => [c.join('\t'), c]);
      return [[line, cells]];
    }).forEach(([line, cells]) => {
      const o = { raw: line.trim(), name: '', no: '', stock: '', biz: '', alt: '', warn: '' };
      const rest = [];
      cells.forEach((c) => {
        const m = c.match(/(?:^|\D)(\d{6}-?\d{7})(?!\d)/);
        if (m && !o.no) { o.no = m[1].replace('-', ''); const t = c.replace(m[1], '').trim(); if (/[가-힣A-Za-z]/.test(t)) rest.push(t); return; }
        if (/^\d(\.\d+)?E\+\d+$/i.test(c)) { o.warn = '번호가 엑셀에서 줄어든 모양(1.1E+12)으로 복사됐습니다'; return; }
        if (/^\d{3}-?\d{2}-?\d{5}$/.test(c)) { o.biz = o.biz || c.replace(/-/g, ''); return; }
        if (/^[0-9][0-9A-Z]{4}[0-9]$/.test(c)) { o.stock = c; return; }
        if (/[가-힣A-Za-z]/.test(c)) rest.push(c);
      });
      o.name = (rest[0] || '').replace(/^\d{1,4}[.)]?\s+(?=\S)/, '');
      o.alt = latin(o.name) ? '' : rest.slice(1).find((c) => latin(c)) || '';
      const head = /^(no\.?|번호|순번|연번|업체명?|회사명?|기업명?|협력사명?.*|상호|법인등록번호.*|법인번호|법인명|영문.*|국문.*|(company|english|vendor)?\s*name|사업자(등록)?번호.*)$/i;
      if (!o.no && !o.stock && (!o.name || rest.every((c) => head.test(c)))) { if (!o.warn && !o.biz) return; }
      out.push(o);
    });
    return out;
  }

  function indexer(rows) {
    const ix = { no: new Map(), stock: new Map(), biz: new Map(), strict: new Map(), loose: new Map(), eng: new Map(), rows };
    const add = (m, k, i) => { if (!k) return; const a = m.get(k); if (!a) m.set(k, [i]); else if (!a.includes(i)) a.push(i); };
    rows.forEach((r, i) => {
      add(ix.no, r[4], i); add(ix.stock, r[3], i); add(ix.biz, r[10], i); engs(r[11]).forEach((k) => add(ix.eng, k, i));
      [r[0], r[1]].forEach((n) => { add(ix.strict, strict(n), i); add(ix.loose, loose(n), i); });
    });
    return ix;
  }

  /* 결과: {i: 찾은 행 또는 -1, how, cand: 후보}. 확실할 때만 고르고, 애매하면 후보로 보여 사람이 고르게 한다 */
  function find(o, ix) {
    if (o.no) {
      const a = ix.no.get(o.no);
      if (a) return { i: a[0], how: '법인등록번호', cand: [] };
    }
    if (o.stock) {
      const a = ix.stock.get(o.stock);
      if (a) return { i: a[0], how: '종목코드', cand: [] };
    }
    if (o.biz) {
      const a = ix.biz.get(o.biz);
      if (a && a.length === 1) return { i: a[0], how: '사업자등록번호', cand: [] };
    }
    const s = strict(o.name), l = loose(o.name);
    if (!s) return { i: -1, how: '', cand: [] };
    let a = ix.strict.get(s) || ix.loose.get(l) || [];
    if (a.length !== 1) {  // 이름으로 하나를 못 정하면 영문 이름으로 찾는다. 한글 이름과 겹치는 후보가 있으면 그 안에서만 고른다
      const e = [o.name, o.alt].flatMap(engs).map((k) => ix.eng.get(k) || ix.strict.get(ALIAS[k]) || []).find((x) => x.length) || [], b = a.length ? e.filter((i) => a.includes(i)) : e;
      // 한글 이름이 목록에 없는데 짧은 영문(HS 등)만 같으면 다른 회사일 수 있어 후보로만 보여 준다
      const sure = a.length || !o.alt || eng(o.alt).length >= 6;
      if (b.length === 1 && sure && !o.no && !o.stock) return { i: b[0], how: '영문 이름', cand: [] };
      if (!a.length && b.length) return { i: -1, how: '영문 이름이 같은 회사', cand: b.slice(0, 8) };
    }
    if (a.length === 1 && !o.no && !o.stock) return { i: a[0], how: o.biz && ix.rows[a[0]][10] ? '이름(사업자번호는 본사와 다름)' : '이름', cand: [] };
    if (a.length) return { i: -1, how: o.no ? '번호가 다름' : a.length > 1 ? '같은 이름 여러 곳' : '코드가 다름', cand: a.slice(0, 20) };
    // '회사(주)○○공장': 뒤의 공장·지점 이름을 떼면 딱 한 곳일 때만 본사로 찾는다
    const site = o.name.normalize('NFKC').match(/^(.*(?:\(주\)|주식회사))\s*[^()]{0,15}(?:공장|사업장|지점|연구소|캠퍼스)$/), hq = site ? ix.strict.get(strict(site[1])) || [] : [];
    if (hq.length === 1 && !o.no && !o.stock) return { i: hq[0], how: '이름(공장·지점 이름은 뺌)', cand: [] };
    const c = [], el = eng(o.name) || eng(o.alt);
    if (l.length >= 2 && !ix.near) ix.near = ix.rows.map((r) => [[loose(r[0]), loose(r[1])], eng(r[11])]);  // 1,000곳을 찾아도 느려지지 않게 한 번만 다듬어 둔다
    if (l.length >= 2) ix.near.forEach(([k, en], i) => {
      const w = k.some((x) => x.startsWith(l)) ? 0 : k.some((x) => x.length >= 3 && l.startsWith(x)) ? 1 : k.some((x) => l.length >= 3 && x.includes(l)) ? 2 : el.length >= 4 && en.startsWith(el) ? 1 : -1;
      if (w >= 0) c.push([w, Math.abs(k[0].length - l.length), i]);
    });
    c.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    return { i: -1, how: c.length ? '비슷한 이름' : '', cand: c.slice(0, 8).map((x) => x[2]) };
  }

  /* 이름이 같은 다른 회사의 순번. 'SKC'와 '에스케이씨'처럼 한글·영문 표기만 다른 곳도 넣는다 */
  function twins(i, ix) {
    const r = ix.rows[i], k = spell(r[0]);
    return (ix.loose.get(loose(r[0])) || []).filter((j) => j !== i && ix.rows[j][4] !== r[4] && spell(ix.rows[j][0]) === k);
  }

  /* 비상장사(외부감사 대상) 연간 자료를 공시 회사 자료와 같은 모양으로 붙인다.
     more.rows: [이름, 법인등록번호, 개별 [매출…, 영업이익…] | 0, 연결 | 0, 결산월, 감사보고서 접수번호, [6] 원문을 읽은 결산 연도(음수·0 = 아직 안 읽음, 1 = 원문에서 표를 읽지 못함), …, [8] 영문 이름, [9] 사업자등록번호] · 값은 백만 원, 연도는 more.years 순서 */
  function merge(d, more) {
    const at = more.years.map((y) => d.periods.findIndex((p) => p[0] === y && !p[1])), n = more.years.length, m = d.periods.length;
    const wide = (f) => { if (!f) return null; const o = [Array(m).fill(null), Array(m).fill(null)]; at.forEach((i, k) => { if (i >= 0) { o[0][i] = f[k]; o[1][i] = f[n + k]; } }); return o; };
    // 두 자료에 다 있는 회사(정기보고서를 그만 낸 곳 등)는 한 줄만 둔다. 정기보고서에 최근 연간 실적이 없고 비상장사 자료에 값이 있으면 비상장사 자료를 쓴다
    const own = new Map(d.rows.map((r, i) => [r[4], i])), ly = at[n - 1], year = (r) => r[5].some((t) => t && ly >= 0 && (t[0][ly] != null || t[1][ly] != null));
    more.rows.forEach((r) => {
      const j = r[1] ? own.get(r[1]) : undefined;
      if (j !== undefined && (year(d.rows[j]) || !(r[2] || r[3]))) return;
      d.rows[j === undefined ? d.rows.length : j] = [r[0], r[0], 'A', '', r[1], [wide(r[2]), wide(r[3])], null, '', r[4], r[5], r[9] || '', r[8] || '', r[6] || 0];
    });
    return d;
  }

  // 기간 [연도, 분기]: 분기 0 은 연간. 고른 기간(pick: periods 의 순번)만 억 원으로 돌려준다. basis: 'OFS' 개별 / 'CFS' 연결
  const label = (p) => (p[1] ? `${p[0]}년 ${p[1]}분기` : `${p[0]}년 연간`);
  function values(r, periods, pick, basis) {
    const f = r[5][basis === 'CFS' ? 1 : 0], at = (k, i) => (f && i >= 0 && f[k][i] != null ? f[k][i] / 100 : null);
    const per = pick.map((i) => ({ p: periods[i], s: at(0, i), o: at(1, i) }));
    const q = per.filter((x) => x.p[1]), sum = (k) => (q.length > 1 && q.every((x) => x[k] != null) ? q.reduce((t, x) => t + x[k], 0) : null);
    const total = { s: sum('s'), o: sum('o') };
    // 전년 같은 기간 대비: 고른 기간 중 가장 최근 것
    const last = pick.length ? pick[pick.length - 1] : -1, lp = periods[last];
    const prev = lp ? periods.findIndex((p) => p[0] === lp[0] - 1 && p[1] === lp[1]) : -1, a = at(0, last), b = at(0, prev);
    return { per, total, g: a != null && b > 0 ? a / b - 1 : null, any: per.some((x) => x.s != null || x.o != null), rcp: r[9] || '' };
  }
  /* 비상장사 값 중 감사보고서 원문과 맞춰 보지 않은 금융위원회 값의 안내문. 감사보고서 한 건에는 그해와 전년 값이 있다 */
  function unread(r, periods, pick, basis) {
    if (r[2] !== 'A') return '';
    const f = r[5][basis === 'CFS' ? 1 : 0], at = r[12] || 0, has = pick.filter((i) => f && !periods[i][1] && (f[0][i] != null || f[1][i] != null)).map((i) => periods[i][0]);
    const no = has.filter((y) => !(at > 1 && (y === at || y === at - 1)));
    if (!no.length) return '';
    return `${no.length < has.length ? `${no.join('·')}년은 ` : ''}금융위원회 값, ${at === 1 ? '원문에서 읽지 못함(보고서 확인)' : '원문 확인 전'}`;
  }
  function parent(r) {
    const h = r[6];
    if (!h) return { name: '', pct: null, kind: r[2] === 'A' ? '보고서에서 확인' : '확인 필요', at: '', rcp: '' };
    const [n, p, at, rcp] = h;
    if (n === '개인') return { name: '개인', pct: p, kind: '모회사 없음(개인이 최대주주)', at, rcp };
    if (n === '?') return { name: '원문 확인', pct: p, kind: '확인 필요', at, rcp };
    return { name: n, pct: p, kind: p > 50 ? '모회사(지분 50% 초과)' : '최대주주(50% 이하)', at, rcp };
  }

  /* ---------- 엑셀(xlsx) 만들기: 라이브러리 없이 압축하지 않은 zip 으로 쓴다 ---------- */
  const xe = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = (n) => { let s = ''; for (n += 1; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
  const CRC = (() => { const t = []; for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i += 1) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const te = new TextEncoder(), parts = [], dir = []; let off = 0;
    const le = (v, n) => Array.from({ length: n }, (_, i) => (v >>> (8 * i)) & 255);
    files.forEach(([name, body]) => {
      const n = te.encode(name), b = te.encode(body), h = [...le(20, 2), ...le(0x800, 2), 0, 0, 0, 0, ...le(0x21, 2), ...le(crc(b), 4), ...le(b.length, 4), ...le(b.length, 4), ...le(n.length, 2), 0, 0];
      parts.push(new Uint8Array([0x50, 0x4b, 3, 4, ...h]), n, b);
      dir.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, ...h, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(off, 4)]), n);
      off += 30 + n.length + b.length;
    });
    const size = dir.reduce((t, d) => t + d.length, 0);
    const all = [...parts, ...dir, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...le(files.length, 2), ...le(files.length, 2), ...le(size, 4), ...le(off, 4), 0, 0])];
    const out = new Uint8Array(all.reduce((t, a) => t + a.length, 0)); let p = 0;
    all.forEach((a) => { out.set(a, p); p += a.length; });
    return out;
  }
  // sheets: [{name, widths, freeze, rows: [[값 | {v, s, href}]]}], s: 0 기본 1 머리글 2 억원 3 비율 4 지분율 5 제목 6 링크 7 설명
  function xlsx(sheets) {
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const files = [];
    sheets.forEach((sh, si) => {
      const links = [];
      const body = sh.rows.map((row, y) => `<row r="${y + 1}">` + row.map((c, x) => {
        const o = c && typeof c === 'object' ? c : { v: c }, ref = col(x) + (y + 1), s = o.s || 0;
        if (o.href) links.push([ref, o.href]);
        if (o.v == null || o.v === '') return s ? `<c r="${ref}" s="${s}"/>` : '';
        return typeof o.v === 'number' ? `<c r="${ref}" s="${s}"><v>${o.v}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xe(o.v)}</t></is></c>`;
      }).join('') + '</row>').join('');
      const fz = sh.freeze ? `<pane xSplit="${sh.freeze[0]}" ySplit="${sh.freeze[1]}" topLeftCell="${col(sh.freeze[0])}${sh.freeze[1] + 1}" activePane="bottomRight" state="frozen"/>` : '';
      files.push([`xl/worksheets/sheet${si + 1}.xml`, `${H}<worksheet xmlns="${M}" xmlns:r="${R}"><sheetViews><sheetView showGridLines="0" workbookViewId="0"${si ? '' : ' tabSelected="1"'}>${fz}</sheetView></sheetViews><cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData>${sh.filter ? `<autoFilter ref="${sh.filter}"/>` : ''}${links.length ? `<hyperlinks>${links.map((l, i) => `<hyperlink ref="${l[0]}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''}</worksheet>`]);
      if (links.length) files.push([`xl/worksheets/_rels/sheet${si + 1}.xml.rels`, `${H}<Relationships xmlns="${P}">${links.map((l, i) => `<Relationship Id="rId${i + 1}" Type="${R}/hyperlink" Target="${xe(l[1])}" TargetMode="External"/>`).join('')}</Relationships>`]);
    });
    const f = (x) => `<font>${x}<name val="맑은 고딕"/><family val="3"/></font>`, n = sheets.length;
    const xf = (num, font, fill, al) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${fill || num || al ? 1 : 0}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al || ''}</xf>`;
    const mid = '<alignment vertical="center"/>', ctr = '<alignment horizontal="center" vertical="center" wrapText="1"/>';
    files.push(['xl/styles.xml', `${H}<styleSheet xmlns="${M}"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0;[Red]\\-#,##0;0"/><numFmt numFmtId="165" formatCode="0.0%;[Red]\\-0.0%"/><numFmt numFmtId="166" formatCode="0.00"/></numFmts><fonts count="5">${f('<sz val="10"/>')}${f('<b/><sz val="10"/><color rgb="FFFFFFFF"/>')}${f('<b/><sz val="14"/>')}${f('<u/><sz val="10"/><color rgb="FF0563C1"/>')}${f('<sz val="10"/><color rgb="FF555555"/>')}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F6F66"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map((b) => `<${b} style="thin"><color rgb="FFD0D5DD"/></${b}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">${xf(0, 0, 0, mid)}${xf(0, 1, 2, ctr)}${xf(164, 0, 0, mid)}${xf(165, 0, 0, mid)}${xf(166, 0, 0, mid)}${xf(0, 2, 0)}${xf(0, 3, 0, ctr)}${xf(0, 4, 0)}</cellXfs></styleSheet>`]);
    files.push(['xl/workbook.xml', `${H}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${xe(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`]);
    files.push(['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`]);
    files.push(['_rels/.rels', `${H}<Relationships xmlns="${P}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`]);
    const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
    files.unshift(['[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join('')}</Types>`]);
    return zip(files);
  }
  const api = { strict, loose, eng, parse, indexer, merge, find, twins, label, values, unread, parent, xlsx, col };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LookupCore = api;
})(typeof window === 'undefined' ? globalThis : window);
