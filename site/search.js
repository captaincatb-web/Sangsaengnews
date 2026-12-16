(() => {
  "use strict";
  const {fold, terms, companyKey, siteRoles, mapLink, headquartersAddress, isAtlasCompany} = window.SemiconductorSearch;
  const input = document.getElementById("site-query");
  const status = document.getElementById("search-status");
  const format = new Intl.NumberFormat("ko-KR");
  const regions = new Intl.DisplayNames(["ko"], {type: "region"});
  const collator = new Intl.Collator("ko");
  const query = new URLSearchParams(location.search).get("q")?.slice(0, input.maxLength) || "";
  input.value = query;
  if (location.hash === "#site-query") input.focus();
  if (!terms(query).length) return;

  const parts = terms(query);
  const whole = fold(query);
  function score(names, fields) {
    const primary = names.map(fold).filter(Boolean);
    if (primary.includes(whole)) return 3;
    if (primary.some(name => name.startsWith(whole))) return 2;
    const text = fields.concat(names).map(fold);
    return parts.every(part => text.some(field => field.includes(part))) ? 1 : 0;
  }

  function element(tag, value) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    return node;
  }
  function link(label, href) {
    const a = element("a", label);
    a.href = href;
    return a;
  }

  function companyRow(item) {
    const li = element("li");
    li.append(element("h3", item.name));
    const info = [item.ticker, item.group, item.address, [...item.countries].map(code => regions.of(code)).join(", ")].filter(Boolean).join(" · ");
    if (info) li.append(element("p", info));
    const links = element("div");
    links.className = "search-result-links";
    if (item.profile) links.append(link("기업 프로필", "profile.html#" + item.profile));
    if (item.analysis) links.append(link("경영분석", "dashboard.html?co=" + item.analysis + "#company"));
    if (item.hasSites) links.append(link("사업장 지도", mapLink(item.mapName || item.name)));
    if (links.childElementCount) li.append(links);
    return li;
  }

  function siteRow(item) {
    const li = element("li");
    li.append(element("h3", item.name), element("p",
      [regions.of(item.country), siteRoles[item.type], item.address].filter(Boolean).join(" · ")));
    const links = element("div");
    links.className = "search-result-links";
    links.append(link("지도에서 보기", mapLink([item.name, item.address].filter(Boolean).join(" "), {
      country: item.country, type: item.type, focus: "1",
    })));
    if (item.owner.profile) links.append(link("기업 프로필", "profile.html#" + item.owner.profile));
    li.append(links);
    return li;
  }

  function showSection(id, title, rows, renderer) {
    const section = document.getElementById(id);
    if (!rows.length) return;
    section.hidden = false;
    section.querySelector("h2").textContent = title + " " + format.format(rows.length);
    const list = section.querySelector("ul");
    const more = section.querySelector("button");
    let shown = 0;
    function page() {
      const batch = rows.slice(shown, shown + 20);
      const first = list.childElementCount;
      list.append(...batch.map(renderer));
      shown += batch.length;
      return first;
    }
    page();
    more.hidden = shown >= rows.length;
    more.addEventListener("click", () => {
      const first = page();
      more.hidden = shown >= rows.length;
      const heading = list.children[first].querySelector("h3");
      heading.tabIndex = -1;
      heading.focus();
    });
  }

  function collect(atlas) {
    const companies = new Map();
    const byCorp = new Map();
    const siteRows = [];
    function company(name, country) {
      const key = companyKey(name);
      if (!companies.has(key)) companies.set(key, {name, names: new Set(), countries: new Set()});
      const item = companies.get(key);
      item.names.add(name);
      item.countries.add(country);
      return item;
    }
    function addSite(row, item) {
      item.hasSites = true;
      item.mapName ||= row.company;
      item.names.add(row.company);
      siteRows.push({...row, owner: item});
    }
    const profiles = window.COMPANY_PROFILES || {};
    for (const group of window.COMPANY_GROUPS || []) for (const [name, corp, ticker] of group.companies) {
      const item = company(name, "KR");
      const profile = profiles[corp];
      Object.assign(item, {profile: corp, ticker, group: group.label, address: profile?.hq_doc?.address || profile?.adres});
      for (const alias of [profile?.corp_name, profile?.corp_name_eng, profile?.stock_name]) if (alias) item.names.add(alias);
      byCorp.set(corp, item);
    }
    for (const row of window.COMPANY_FINANCIALS || []) {
      const item = byCorp.get(row.c) || company(row.n, "KR");
      item.names.add(row.n);
      item.analysis = row.c;
      item.address ||= row.ad;
      const address = headquartersAddress(row.ad);
      if (address && isAtlasCompany(window.classifyCompany(row, window.COMPANY_SEGMENTS).kind)) {
        addSite({company: item.name, name: item.name + " 본사", address, type: "hq", country: "KR"}, item);
      }
    }
    for (const row of atlas.companies) {
      const item = company(row.name, row.country);
      item.ticker ||= row.ticker;
    }
    for (const row of atlas.sites) addSite(row, company(row.company, row.country));
    return {companies: [...companies.values()], sites: siteRows};
  }

  function findMatches(items, getScore) {
    return items.map(item => ({item, rank: getScore(item)})).filter(row => row.rank)
      .sort((a, b) => b.rank - a.rank || collator.compare(a.item.name, b.item.name)).map(row => row.item);
  }
  async function start() {
    status.textContent = "검색 자료를 불러오는 중…";
    let atlas = {companies: [], sites: []};
    let atlasFailed = false;
    try {
      const response = await fetch("data/geo/semiconductor-sites.json");
      if (!response.ok) throw new Error("HTTP " + response.status);
      atlas = await response.json();
    } catch {
      atlasFailed = true;
    }
    const data = collect(atlas);
    const companies = findMatches(data.companies,
      item => score([...item.names, item.ticker, item.profile, item.analysis], [item.address, ...[...item.countries].map(code => regions.of(code))]));
    const sites = findMatches(data.sites,
      item => score([item.name], [item.address, regions.of(item.country), ...item.owner.names, item.owner.ticker]));
    const summary = companies.length || sites.length
      ? "기업 " + format.format(companies.length) + "곳 · 사업장 " + format.format(sites.length) + "곳"
      : "검색 결과가 없습니다. 회사명이나 도로명의 일부로 다시 검색해 보세요.";
    status.textContent = summary + (atlasFailed ? " 세계 사업장 자료를 불러오지 못했습니다." : "");
    showSection("search-companies", "기업", companies, companyRow);
    showSection("search-sites", "사업장", sites, siteRow);
  }
  start().catch(() => { status.textContent = "검색 자료를 불러오지 못했습니다. 다시 시도해 주세요."; });
})();
