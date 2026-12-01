/* 반도체 공급망 지도: 구조 → 공정별 공급기업 → 장비 부품 → HBM → 글로벌 점유율(CSET) → 공급 중단 영향 */
(() => {
  "use strict";
  const S = window.SUPPLY_CHAIN;
  const $ = (id) => document.getElementById(id);
  if (!S) { $("sc-stats").textContent = "공급망 자료를 불러오지 못했습니다."; return; }
  const C = S.cset;
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString("ko-KR");
  const norm = (t) => String(t || "").toLowerCase().replace(/\s|[()·.,-]/g, "");
  const input = Object.fromEntries(C.inputs.map((i) => [i.id, i]));
  const prov = Object.fromEntries(C.providers.map((p) => [p.id, p]));
  const COUNTRY_KO = { USA: "미국", CHN: "중국", KOR: "한국", JPN: "일본", TWN: "대만", NLD: "네덜란드", DEU: "독일", GBR: "영국", FRA: "프랑스", SGP: "싱가포르", ISR: "이스라엘", CHE: "스위스", AUT: "오스트리아", BEL: "벨기에", CAN: "캐나다", IND: "인도", MYS: "말레이시아", ITA: "이탈리아", IRL: "아일랜드", SWE: "스웨덴", FIN: "핀란드", DNK: "덴마크", RUS: "러시아" };
  const cname = (code) => COUNTRY_KO[code] || code || "기타";
  const pname = (p) => (p.ko && p.type !== "country" ? p.ko + " (" + p.en + ")" : p.type === "country" ? cname(p.en) : p.en);
  // 품목별 공급 점유율 (기업 단위 / 국가 단위가 섞여 있으면 기업 단위를 우선)
  const byInput = {};
  for (const [pid, iid, share, year] of C.provision) {
    if (share == null || !prov[pid]) continue;
    (byInput[iid] = byInput[iid] || []).push({ p: prov[pid], share, year });
  }
  const parentOf = {}, childrenOf = {}, goesInto = {}, fedBy = {};
  for (const [a, into, typeOf] of C.sequence) {
    if (typeOf) { parentOf[a] = typeOf; (childrenOf[typeOf] = childrenOf[typeOf] || []).push(a); }
    if (into) { (goesInto[a] = goesInto[a] || []).push(into); (fedBy[into] = fedBy[into] || []).push(a); }
  }
  const orgRows = (iid) => (byInput[iid] || []).filter((r) => r.p.type !== "country").sort((a, b) => b.share - a.share);
  const countryRows = (iid) => {
    const direct = (byInput[iid] || []).filter((r) => r.p.type === "country");
    if (direct.length) return direct.map((r) => ({ code: r.p.en, share: r.share })).sort((a, b) => b.share - a.share);
    const sum = {};
    for (const r of orgRows(iid)) sum[r.p.country || "기타"] = (sum[r.p.country || "기타"] || 0) + r.share;
    return Object.entries(sum).map(([code, share]) => ({ code, share })).sort((a, b) => b.share - a.share);
  };
  function concentration(rows) {
    if (!rows.length) return null;
    const top1 = rows[0].share, top3 = rows.slice(0, 3).reduce((t, r) => t + r.share, 0);
    const hhi = rows.reduce((t, r) => t + r.share * r.share, 0);
    const level = top1 >= 60 ? ["독점", "high"] : top3 >= 80 || hhi >= 2500 ? ["과점", "mid"] : ["분산", "low"];
    return { top1, top3, hhi, level };
  }
  const profileLink = (k) => (k.corp ? `<a class="sc-chip kr" href="profile.html#${esc(k.corp)}">${esc(k.n)}</a>` : `<span class="sc-chip kr off">${esc(k.n)}</span>`);
  const chips = (list, cls) => list.map((n) => `<span class="sc-chip ${cls}">${esc(n)}</span>`).join("");

  // ── 요약 수치 ─────────────────────────────────────────
  const orgs = C.providers.filter((p) => p.type !== "country");
  $("sc-stats").innerHTML = [
    ["공정 분류", S.processes.length + "개"], ["글로벌 품목(CSET)", C.inputs.length + "개"],
    ["공급기업", orgs.length.toLocaleString("ko-KR") + "곳"], ["국내 프로필 연결", (orgs.filter((p) => p.corp).length + S.processes.reduce((t, p) => t + p.kr.filter((k) => k.corp).length, 0)) + "건"],
  ].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("");

  // ── 구조 ─────────────────────────────────────────────
  const jump = { "소재 · 부품 · 장비": "#sc-process", "제조 공정": "#sc-global", "핵심 원재료": "#sc-parts" };
  $("sc-layers").innerHTML = S.layers.map((l, i) => `<li class="sc-layer l${i}">${jump[l.name] ? `<a href="${jump[l.name]}">` : "<div>"}<b>${esc(l.name)}</b><span>${esc(l.desc)}</span>${jump[l.name] ? "</a>" : "</div>"}</li>`).join("");

  // ── 공정별 공급기업 ─────────────────────────────────
  function renderProcs(q) {
    const t = norm(q);
    const cards = S.processes.filter((p) => !t || norm([p.name, p.items, p.layer, ...p.kr.map((k) => k.n), ...p.global].join(" ")).includes(t));
    $("sc-procs").innerHTML = cards.map((p) => {
      const g = p.cset.map((id) => concentration(orgRows(id))).find(Boolean);
      return `<article class="sc-proc"><header><h3>${esc(p.name)}</h3><span class="sc-layer-chip">${esc(p.layer)}</span></header>
        <p class="sc-items">${esc(p.items)}</p>
        <div class="sc-row"><span class="sc-lab">국내</span><div>${p.kr.length ? p.kr.map(profileLink).join("") : `<span class="sc-gap">${esc(p.note || "추가 조사 필요")}</span>`}</div></div>
        <div class="sc-row"><span class="sc-lab">해외</span><div>${chips(p.global, "gl")}</div></div>
        ${g ? `<button type="button" class="sc-more" data-input="${esc(p.cset[0])}">글로벌 점유율 · 상위 3사 ${fmt(g.top3)}% <span class="sc-risk ${g.level[1]}">${g.level[0]}</span></button>` : ""}
      </article>`;
    }).join("") || `<p class="sc-empty">찾는 공정·기업이 없습니다.</p>`;
  }
  $("sc-q").addEventListener("input", (e) => renderProcs(e.target.value));
  $("sc-procs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-input]");
    if (!b) return;
    select(b.dataset.input);
    $("sc-global").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  });
  renderProcs("");

  // ── 부품 · HBM · 국가 ───────────────────────────────
  $("sc-parts-body").innerHTML = S.parts.map((p) => `<tr><th scope="row">${esc(p.cat)}</th><td>${esc(p.items)}</td><td>${p.kr.map(profileLink).join("") || '<span class="sc-gap">—</span>'}</td><td>${chips(p.global, "gl") || '<span class="sc-gap">—</span>'}</td></tr>`).join("");
  $("sc-hbm-flow").innerHTML = S.hbmSteps.map((s, i) => `<li><span class="n">${i + 1}</span><b>${esc(s.name)}</b><span>${esc(s.desc)}</span></li>`).join("");
  $("sc-hbm-body").innerHTML = S.hbm.map((h) => `<tr><th scope="row">${esc(h.field)}</th><td>${h.kr.map(profileLink).join("") || `<span class="sc-gap">${esc(h.note || "—")}</span>`}</td><td>${chips(h.global, "gl")}</td></tr>`).join("");
  $("sc-countries").innerHTML = S.countries.map((c) => `<div><b>${esc(c.name)}</b><span>${esc(c.desc)}</span></div>`).join("");
  $("sc-src").innerHTML = S.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a> <span>${esc(s.use)}</span></li>`).join("");
  $("sc-refs").innerHTML = S.refs.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></li>`).join("");

  // ── 글로벌 점유율 탐색 ───────────────────────────────
  const TABS = [["tool_resource", "장비"], ["material_resource", "소재"], ["design_resource", "설계"], ["process", "공정"]];
  let tab = "tool_resource", current = null;
  $("sc-tabs").innerHTML = TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${l} <span>${C.inputs.filter((i) => i.type === k).length}</span></button>`).join("");
  function renderList() {
    const t = norm($("sc-iq").value);
    const rows = C.inputs.filter((i) => (t ? true : i.type === tab) && (!t || norm(i.ko + " " + i.en).includes(t)))
      .sort((a, b) => (orgRows(b.id).length ? 1 : 0) - (orgRows(a.id).length ? 1 : 0) || a.ko.localeCompare(b.ko, "ko"));
    $("sc-inputs").innerHTML = rows.map((i) => {
      const c = concentration(orgRows(i.id));
      return `<li><button type="button" data-input="${i.id}" aria-pressed="${current === i.id}"><span>${esc(i.ko)}</span>${c ? `<span class="sc-risk ${c.level[1]}">${c.level[0]}</span>` : '<span class="sc-nodata">자료 없음</span>'}</button></li>`;
    }).join("") || '<li class="sc-empty">찾는 품목이 없습니다.</li>';
  }
  $("sc-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    tab = b.dataset.tab;
    for (const x of $("sc-tabs").children) x.setAttribute("aria-selected", String(x === b));
    renderList();
  });
  $("sc-iq").addEventListener("input", renderList);
  $("sc-inputs").addEventListener("click", (e) => { const b = e.target.closest("[data-input]"); if (b) select(b.dataset.input); });
  $("sc-detail").addEventListener("click", (e) => { const b = e.target.closest("[data-input]"); if (b) select(b.dataset.input); });
  const bars = (rows, label) => rows.slice(0, 12).map((r) => `<li><span class="nm">${label(r)}</span><span class="bar"><i style="width:${Math.min(100, r.share)}%"></i></span><b>${fmt(r.share)}%</b></li>`).join("");
  const rel = (ids, title) => ids && ids.length ? `<div class="sc-rel"><span>${title}</span>${ids.filter((x) => input[x]).map((x) => `<button type="button" class="sc-chip" data-input="${x}">${esc(input[x].ko)}</button>`).join("")}</div>` : "";
  function select(id) {
    const i = input[id];
    if (!i) return;
    current = id;
    if (i.type !== tab && TABS.some(([k]) => k === i.type)) {
      tab = i.type;
      for (const x of $("sc-tabs").children) x.setAttribute("aria-selected", String(x.dataset.tab === tab));
    }
    renderList();
    const o = orgRows(id), cs = countryRows(id), c = concentration(o);
    const kr = o.filter((r) => r.p.country === "KOR");
    $("sc-detail").innerHTML = `<h3>${esc(i.ko)} <small>${esc(i.en)}</small></h3>
      <p class="sc-meta">${esc({ tool_resource: "장비", material_resource: "소재", design_resource: "설계", process: "공정", ultimate_output: "최종 산출물" }[i.type] || i.type)}${i.market ? " · 세계 시장 " + esc(i.market) : ""}${o[0] ? " · 기준 " + esc(o[0].year) + "년" : ""}</p>
      ${c ? `<div class="sc-conc"><span class="sc-risk ${c.level[1]}">${c.level[0]}</span> 1위 ${fmt(c.top1)}% · 상위 3사 ${fmt(c.top3)}% · HHI ${Math.round(c.hhi).toLocaleString("ko-KR")} · 국내 기업 ${kr.length ? kr.map((r) => esc(r.p.ko)).join("·") + " " + fmt(kr.reduce((t, r) => t + r.share, 0)) + "%" : "없음"}</div>` : '<p class="sc-sub">이 품목은 기업별 점유율 자료가 없습니다. 하위 품목을 눌러 보세요.</p>'}
      <div class="sc-cols">
        ${o.length ? `<div><h4>기업별 점유율</h4><ul class="sc-bars">${bars(o, (r) => r.p.corp ? `<a href="profile.html#${esc(r.p.corp)}">${esc(pname(r.p))}</a>` : esc(pname(r.p)))}</ul></div>` : ""}
        ${cs.length ? `<div><h4>국가별 점유율 <small>(본사 기준)</small></h4><ul class="sc-bars country">${bars(cs, (r) => esc(cname(r.code)))}</ul></div>` : ""}
      </div>
      ${rel(childrenOf[id], "세부 품목")}${rel(parentOf[id] ? [parentOf[id]] : [], "상위 분류")}${rel(goesInto[id], "투입되는 곳")}${rel(fedBy[id], "필요한 투입물")}
      <details class="sc-desc"><summary>CSET 설명 (영문)</summary><p>${esc(i.desc)}</p></details>`;
  }
  renderList();
  select("N20");

  // ── 공급 중단 영향 ──────────────────────────────────
  const curated = {};
  const addCur = (name, where, kind) => { const k = norm(name); (curated[k] = curated[k] || { name, where: [] }).where.push({ where, kind }); };
  for (const p of S.processes) { p.kr.forEach((k) => addCur(k.n, p.name, "공정")); p.global.forEach((g) => addCur(g, p.name, "공정")); }
  for (const p of S.parts) { p.kr.forEach((k) => addCur(k.n, p.cat + " 부품", "부품")); p.global.forEach((g) => addCur(g, p.cat + " 부품", "부품")); }
  for (const h of S.hbm) { h.kr.forEach((k) => addCur(k.n, "HBM " + h.field, "HBM")); h.global.forEach((g) => addCur(g, "HBM " + h.field, "HBM")); }
  const names = new Set([...orgs.map((p) => p.ko || p.en), ...Object.values(curated).map((c) => c.name)]);
  $("sc-companies").innerHTML = [...names].sort((a, b) => a.localeCompare(b, "ko")).map((n) => `<option value="${esc(n)}">`).join("");
  function impact(q) {
    const t = norm(q);
    if (!t) { $("sc-impact-out").innerHTML = ""; return; }
    const p = orgs.find((x) => norm(x.ko) === t || norm(x.en) === t) || orgs.find((x) => (x.ko && norm(x.ko).includes(t)) || norm(x.en).includes(t));
    const cur = curated[t] || Object.values(curated).find((c) => norm(c.name).includes(t) || (p && (norm(c.name) === norm(p.ko) || norm(c.name) === norm(p.en))));
    if (!p && !cur) { $("sc-impact-out").innerHTML = '<p class="sc-empty">이 이름의 기업이 자료에 없습니다.</p>'; return; }
    let h = `<h3>${esc(p ? pname(p) : cur.name)}${p && p.corp ? ` <a class="sc-chip kr" href="profile.html#${esc(p.corp)}">기업 프로필</a>` : ""}</h3>`;
    if (p) {
      const items = C.provision.filter(([pid, , s]) => pid === p.id && s != null).map(([, iid, s]) => ({ i: input[iid], s })).filter((x) => x.i)
        .sort((a, b) => b.s - a.s);
      if (items.length) {
        h += `<div class="sc-table" tabindex="0" role="region" aria-label="공급 중단 영향 표"><table><thead><tr><th scope="col">공급 품목</th><th scope="col">점유율</th><th scope="col">영향 정도</th><th scope="col">대체 공급기업 (상위)</th><th scope="col">투입되는 곳</th></tr></thead><tbody>`;
        for (const { i, s } of items) {
          const alt = orgRows(i.id).filter((r) => r.p.id !== p.id);
          const lv = s >= 50 ? ["매우 큼", "high"] : s >= 20 ? ["큼", "mid"] : ["제한적", "low"];
          h += `<tr><th scope="row"><button type="button" class="sc-linkbtn" data-goto="${i.id}">${esc(i.ko)}</button></th><td class="num">${fmt(s)}%</td><td><span class="sc-risk ${lv[1]}">${lv[0]}</span></td>
            <td>${alt.slice(0, 4).map((r) => esc(r.p.ko || r.p.en) + " " + fmt(r.share) + "%").join(", ") || "<span class='sc-gap'>없음 (단일 공급)</span>"}${alt.length > 4 ? ` 외 ${alt.length - 4}곳` : ""}</td>
            <td>${(goesInto[i.id] || []).map((x) => input[x] ? esc(input[x].ko) : "").filter(Boolean).join(", ") || (parentOf[i.id] && input[parentOf[i.id]] ? esc(input[parentOf[i.id]].ko) : "—")}</td></tr>`;
        }
        h += "</tbody></table></div>";
      } else h += '<p class="sc-sub">CSET 점유율 자료에는 이 기업의 공급 품목이 없습니다.</p>';
    }
    if (cur) {
      h += `<h4>국내 분류에서 연결된 공정·부품</h4><div class="sc-rel">${cur.where.map((w) => `<span class="sc-chip">${esc(w.where)}</span>`).join("")}</div>`;
      const alts = new Set();
      for (const w of cur.where) {
        const proc = S.processes.find((p2) => p2.name === w.where);
        const part = S.parts.find((p2) => p2.cat + " 부품" === w.where);
        const list = proc ? [...proc.kr.map((k) => k.n), ...proc.global] : part ? [...part.kr.map((k) => k.n), ...part.global] : [];
        list.filter((n) => norm(n) !== norm(cur.name)).forEach((n) => alts.add(n));
      }
      h += `<h4>같은 공정·부품의 다른 공급기업</h4><div class="sc-rel">${[...alts].map((n) => `<span class="sc-chip">${esc(n)}</span>`).join("") || '<span class="sc-gap">없음 — 대체 공급사 조사 필요</span>'}</div>`;
    }
    $("sc-impact-out").innerHTML = h;
  }
  $("sc-cq").addEventListener("change", (e) => impact(e.target.value));
  $("sc-cq").addEventListener("keydown", (e) => { if (e.key === "Enter") impact(e.target.value); });
  $("sc-impact-out").addEventListener("click", (e) => {
    const b = e.target.closest("[data-goto]");
    if (!b) return;
    select(b.dataset.goto);
    $("sc-global").scrollIntoView({ block: "start" });
  });
  // ── 장비 구성 해부도 · 원재료 → 소재 (SEMI ATLAS 분류, 일반 구성) ─────────
  const A = S.atlas;
  if (A && A.eq && A.eq.length) {
    $("sc-anatomy").hidden = false;
    let eqSel = (A.eq.find((e) => e.id === "EQ-ETCH") || A.eq[0]).id;
    $("sc-eqtabs").innerHTML = A.eq.map((e) => `<button type="button" role="tab" data-eq="${e.id}" aria-selected="${e.id === eqSel}">${esc(e.ko)}</button>`).join("");
    const hit = (it, t) => t && norm([it.n, ...(it.a || [])].join(" ")).includes(t);
    function renderEq() {
      const t = norm($("sc-pq").value);
      const users = t ? A.eq.filter((e) => e.parts.some((g) => g.items.some((it) => hit(it, t)))) : [];
      for (const b of $("sc-eqtabs").children) {
        b.setAttribute("aria-selected", String(b.dataset.eq === eqSel));
        b.classList.toggle("sc-uses", users.some((u) => u.id === b.dataset.eq));
      }
      const e = A.eq.find((x) => x.id === eqSel);
      const note = t ? `<p class="sc-hit">'${esc($("sc-pq").value)}' 부품이 쓰이는 장비 유형 ${users.length}종: ${users.map((u) => `<button type="button" class="sc-chip" data-eq="${u.id}">${esc(u.ko)}</button>`).join("") || "없음"}</p>` : "";
      $("sc-anatomy-out").innerHTML = note + `<div class="sc-anat">
        <div class="sc-anat-head"><h3>${esc(e.ko)} <span>${esc(e.en)}</span></h3><p>${esc(e.fn)}</p>
          ${e.kids.length ? `<p class="sc-anat-k"><b>세부 장비</b> ${e.kids.map((k) => esc(k)).join(" · ")}</p>` : ""}
          ${e.procs.length ? `<p class="sc-anat-k"><b>적용 공정</b> ${e.procs.map((k) => esc(k)).join(" · ")}</p>` : ""}</div>
        <div class="sc-rel"><span>구성 모듈 ${e.mods.length}</span>${chips(e.mods, "")}</div>
        <div class="sc-anat-grid">${e.parts.map((g) => `<div class="sc-anat-g"><h4>${esc(g.g)} <span>${g.items.length}</span></h4>${g.items.map((it) => `<span class="sc-chip${hit(it, t) ? " sc-on" : ""}" title="${esc((it.a || []).join(", "))}">${esc(it.n)}</span>`).join("")}</div>`).join("")}</div>
      </div>`;
    }
    const pickEq = (ev) => { const b = ev.target.closest("[data-eq]"); if (b) { eqSel = b.dataset.eq; renderEq(); } };
    $("sc-eqtabs").addEventListener("click", pickEq);
    $("sc-anatomy-out").addEventListener("click", pickEq);
    $("sc-pq").addEventListener("input", () => {
      const t = norm($("sc-pq").value);
      const first = t && A.eq.find((e) => e.parts.some((g) => g.items.some((it) => hit(it, t))));
      if (first && !A.eq.find((e) => e.id === eqSel).parts.some((g) => g.items.some((it) => hit(it, t)))) eqSel = first.id;
      renderEq();
    });
    renderEq();
  }
  if (A && A.raw && A.raw.length) {
    $("sc-raw").hidden = false;
    const renderRaw = () => {
      const t = norm($("sc-rq").value);
      const rows = A.raw.filter((r) => !t || norm([r.ko, r.en, r.cat, ...r.mats].join(" ")).includes(t));
      $("sc-raw-body").innerHTML = rows.map((r) => `<tr><th scope="row">${esc(r.ko)}<br><small>${esc(r.en)}</small></th><td>${esc(r.cat)}</td><td>${esc(r.stage)}${r.note ? `<br><small>${esc(r.note)}</small>` : ""}</td><td>${chips(r.mats, "")}</td></tr>`).join("")
        || '<tr><td colspan="4">찾는 원재료·소재가 없습니다.</td></tr>';
    };
    $("sc-rq").addEventListener("input", renderRaw);
    renderRaw();
  }

  const q = new URLSearchParams(location.search).get("company");
  if (q) { $("sc-cq").value = q; impact(q); }
})();
