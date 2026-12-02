/* 8그룹 · 모아팹 기관: data/moafab.json('26.1월 정리 자료 + 이후 바뀐 점)을 그린다.
   1월 자료 문구는 그대로 두고, 바뀐 점은 기관 카드 안에 따로 표시한다. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = (u) => /^https?:\/\/[a-z0-9.-]+(\/|$)/i.test(u || '') ? u : '';
  const link = (u, label) => safe(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : esc(label);
  const NUM = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  // '- ' 로 시작하는 줄은 항목, 아닌 줄은 앞 항목에 이어 붙는 설명(원문 줄바꿈 유지)
  const lines = (v) => {
    const seg = [];
    v.forEach((l) => {
      if (/^- /.test(l)) seg.push({ li: true, parts: [l.slice(2)] });
      else if (seg.length && seg[seg.length - 1].li) seg[seg.length - 1].parts.push(l);
      else seg.push({ li: false, parts: [l] });
    });
    let html = '', inUl = false;
    seg.forEach((g) => {
      if (g.li && !inUl) { html += '<ul>'; inUl = true; }
      if (!g.li && inUl) { html += '</ul>'; inUl = false; }
      html += g.li ? `<li>${g.parts.map(esc).join('<br>')}</li>` : `<p>${esc(g.parts[0])}</p>`;
    });
    return html + (inUl ? '</ul>' : '');
  };
  fetch('data/moafab.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
    const I = d.institutions || [];
    $('mf-count').textContent = I.length;
    $('mf-basis').textContent = `('${d.basis} 기준)`;
    $('mf-checked').textContent = `확인일 ${d.updates.checked}`;
    $('mf-up').innerHTML = d.updates.summary.map((u) => `<li><b>${esc(u.date)}</b><span>${esc(u.text)}</span><small>${link(u.src, u.label)}</small></li>`).join('');
    $('mf-unchanged').textContent = d.updates.unchanged;
    $('mf-toc').innerHTML = I.map((x) => `<a href="#mf-${x.no}"><span class="mf-n">${NUM[x.no - 1]}</span>${esc(x.title)}${x.updates.length ? '<i class="mf-dot" aria-label="변경 있음"></i>' : ''}</a>`).join('');
    $('mf-table').innerHTML = '<thead><tr><th scope="col">No.</th><th scope="col" class="text">기관명</th><th scope="col" class="text">정부기관</th><th scope="col" class="text">지역</th><th scope="col" class="text">모아팹 참여</th><th scope="col" class="text">1월 이후 변경</th></tr></thead><tbody>'
      + I.map((x) => `<tr><td>${x.no}</td><th scope="row" class="text"><a href="#mf-${x.no}">${esc(x.name)}</a></th><td class="text">${esc(x.gov)}</td><td class="text">${esc(x.region)}</td><td class="text">${esc((x.join || '').replace(/에?\s*모아팹 참여/, ''))}</td><td class="text">${x.updates.length ? `<span class="mf-badge">${x.updates.length}건</span>` : '<span class="muted">-</span>'}</td></tr>`).join('') + '</tbody>';
    $('mf-cards').innerHTML = I.map((x) => {
      const pics = (x.images || []).map((p) => `<figure class="mf-fig mf-${p.kind}"><img src="${esc(p.src)}" alt="${esc(x.title)} ${p.kind === 'map' ? '위치 지도' : '전경'}" width="${p.w}" height="${p.h}" loading="lazy"></figure>`).join('');
      const ups = x.updates.length ? `<div class="mf-upd"><h4><i class="ph ph-arrows-clockwise" aria-hidden="true"></i>1월 이후 바뀐 점${x.updates.some((u) => u.kind === '정정') ? ' · 1월 자료 정정' : ''}</h4><ul>${x.updates.map((u) => `<li>${u.kind === '정정' ? '<span class="mf-fix">정정</span> ' : ''}<b>${esc(u.date)}</b> ${esc(u.text)} <small>${link(u.src, u.label)}</small></li>`).join('')}</ul></div>` : '';
      return `<section class="mf-card" id="mf-${x.no}" aria-labelledby="mf-h-${x.no}">
        <h3 id="mf-h-${x.no}"><span class="mf-n">${NUM[x.no - 1]}</span>${esc(x.title)}<small>${esc(x.gov)} · ${esc(x.region)}</small></h3>
        <div class="mf-body"><dl class="mf-dl">${x.items.map((it) => `<div><dt>${esc(it.k)}</dt><dd>${lines(it.v)}${x.join && it === (x.items.find((k) => /설립|개소/.test(k.k)) || x.items[0]) ? `<p class="mf-join">※ ${esc(x.join)}</p>` : ''}</dd></div>`).join('')}</dl>
        <div class="mf-pics">${pics}${x.image_note ? `<p class="mf-note">${esc(x.image_note)}</p>` : ''}</div></div>${ups}</section>`;
    }).join('');
    if (location.hash) { const el = document.querySelector(location.hash); if (el) el.scrollIntoView(); }
  }).catch(() => { $('mf-cards').innerHTML = '<p class="mf-note">모아팹 기관 자료를 불러오지 못했습니다.</p>'; });
})();
