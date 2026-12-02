/* 8그룹 · 모아팹 기관: data/moafab.json('26.1월 정리 자료 + 이후 바뀐 점)을 그린다.
   1월 원본 대비 수정·추가한 문장만 파란색으로 표시하고 변경 근거를 함께 제공한다. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = (u) => /^https?:\/\/[a-z0-9.-]+(\/|$)/i.test(u || '') ? u : '';
  const link = (u, label) => safe(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : esc(label);
  const NUM = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  // '- ' 로 시작하는 줄은 항목, 아닌 줄은 앞 항목에 이어 붙는 설명(원문 줄바꿈 유지)
  const marked = (s, changed) => changed ? `<span class="mf-changed">${esc(s)}</span>` : esc(s);
  const kind = (u) => u.kind ? `<span class="mf-kind">${esc(u.kind)}</span> ` : '';
  const lines = (v, changed = []) => {
    const seg = [];
    v.forEach((l, i) => {
      const part = { text: /^- /.test(l) ? l.slice(2) : l, changed: changed.includes(i) };
      if (/^- /.test(l)) seg.push({ li: true, parts: [part] });
      else if (seg.length && seg[seg.length - 1].li) seg[seg.length - 1].parts.push(part);
      else seg.push({ li: false, parts: [part] });
    });
    let html = '', inUl = false;
    seg.forEach((g) => {
      if (g.li && !inUl) { html += '<ul>'; inUl = true; }
      if (!g.li && inUl) { html += '</ul>'; inUl = false; }
      html += g.li ? `<li>${g.parts.map(p => marked(p.text, p.changed)).join('<br>')}</li>` : `<p>${marked(g.parts[0].text, g.parts[0].changed)}</p>`;
    });
    return html + (inUl ? '</ul>' : '');
  };
  const joinDate = (x) => (x.join || '').replace(/에?\s*모아팹 참여/, '');
  const mobileList = $('mf-mobile-list');
  mobileList.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !e.target.closest('a')) return;
    mobileList.closest('details').open = false;
  });

  fetch('data/moafab.json', { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error('MoaFab data unavailable');
    return r.json();
  }).then((d) => {
    const I = d.institutions || [];
    $('mf-count').textContent = I.length;
    $('mf-basis').textContent = `('${d.basis} 기준)`;
    $('mf-checked').textContent = `확인일 ${d.updates.checked}`;
    $('mf-up').innerHTML = d.updates.summary.map((u) => `<li><b>${esc(u.date)}</b><span class="mf-changed">${kind(u)}${esc(u.text)}</span><small>${link(u.src, u.label)}</small></li>`).join('');
    $('mf-unchanged').textContent = d.updates.unchanged;
    $('mf-toc').innerHTML = I.map((x) => `<a href="#mf-${x.no}"><span class="mf-n">${NUM[x.no - 1]}</span>${marked(x.title, Boolean(x.original_title))}${x.updates.length ? '<i class="mf-dot" aria-label="변경 있음"></i>' : ''}</a>`).join('');
    mobileList.innerHTML = I.map((x) => {
      const changes = x.updates.length ? ` · 수정·확인 ${x.updates.length}건` : '';
      return `<li><a href="#mf-${x.no}"><span class="mf-n">${NUM[x.no - 1]}</span>
        <span class="mf-directory-info"><strong>${marked(x.name, Boolean(x.original_name))}</strong>
          <small>${esc(x.gov)} · ${esc(x.region)}</small>
          <small>${joinDate(x) ? `참여 ${esc(joinDate(x))}` : '참여 시점 미확인'}${changes}</small>
        </span><i class="ph ph-arrow-down-right" aria-hidden="true"></i></a></li>`;
    }).join('');
    $('mf-table').innerHTML = '<thead><tr><th scope="col">No.</th><th scope="col" class="text">기관명</th><th scope="col" class="text">정부기관</th><th scope="col" class="text">지역</th><th scope="col" class="text">모아팹 참여</th><th scope="col" class="text">수정·확인 건수</th></tr></thead><tbody>'
      + I.map((x) => `<tr><td>${x.no}</td><th scope="row" class="text"><a href="#mf-${x.no}">${marked(x.name, Boolean(x.original_name))}</a></th><td class="text">${esc(x.gov)}</td><td class="text">${esc(x.region)}</td><td class="text">${esc(joinDate(x))}</td><td class="text">${x.updates.length ? `<span class="mf-badge">${x.updates.length}건</span>` : '<span class="muted">-</span>'}</td></tr>`).join('') + '</tbody>';
    $('mf-cards').innerHTML = I.map((x) => {
      const pics = (x.images || []).map((p) => `<figure class="mf-fig mf-${p.kind}"><img src="${esc(p.src)}" alt="${esc(x.title)} ${p.kind === 'map' ? '위치 지도' : '전경'}" width="${p.w}" height="${p.h}" loading="lazy"></figure>`).join('');
      const ups = x.updates.length ? `<div class="mf-upd"><h4><i class="ph ph-arrows-clockwise" aria-hidden="true"></i>변경·정정 및 확인 근거</h4><ul>${x.updates.map((u) => `<li>${kind(u)}<b>${esc(u.date)}</b> <span class="mf-changed">${esc(u.text)}</span> <small>${link(u.src, u.label)}</small></li>`).join('')}</ul></div>` : '';
      return `<section class="mf-card" id="mf-${x.no}" aria-labelledby="mf-h-${x.no}" tabindex="-1">
        <h3 id="mf-h-${x.no}"><span class="mf-n">${NUM[x.no - 1]}</span>${marked(x.title, Boolean(x.original_title))}<small>${esc(x.gov)} · ${esc(x.region)}</small></h3>
        <div class="mf-body"><dl class="mf-dl">${x.items.map((it) => `<div><dt>${marked(it.k, Boolean(it.original_k))}</dt><dd>${lines(it.v, it.changed_lines)}${x.join && it === (x.items.find((k) => /설립|개소/.test(k.k)) || x.items[0]) ? `<p class="mf-join">※ ${esc(x.join)}</p>` : ''}</dd></div>`).join('')}</dl>
        <div class="mf-pics">${pics}${x.image_note ? `<p class="mf-note">${esc(x.image_note)}</p>` : ''}</div></div>${ups}</section>`;
    }).join('');
    const target = $(location.hash.slice(1));
    if (target) target.scrollIntoView();
  }).catch(() => {
    const message = '모아팹 기관 자료를 불러오지 못했습니다.';
    mobileList.innerHTML = `<li class="mf-directory-error">${message}</li>`;
    $('mf-cards').innerHTML = `<p class="mf-note">${message}</p>`;
  });
})();
