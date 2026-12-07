(() => {
  "use strict";

  const industries = {
    semiconductor: {name: "반도체", oem: "삼성전자 DS", slug: "samsung-ds"},
    automotive: {name: "자동차", oem: "현대자동차", slug: "hyundai"},
  };
  const slug = new URLSearchParams(location.search).get("oem");
  const industryKeys = Object.keys(industries);
  const selectedIndustry = industryKeys.find(key => industries[key].slug === slug);
  const visibleIndustries = selectedIndustry ? [selectedIndustry] : industryKeys;
  const byId = id => document.getElementById(id);
  const normalize = value => value.normalize("NFKC").toLowerCase().replace(/\s/g, "");
  const precise = new Intl.NumberFormat("ko-KR", {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const compact = new Intl.NumberFormat("ko-KR", {maximumFractionDigits: 1});
  const shareFormat = new Intl.NumberFormat("ko-KR", {maximumFractionDigits: 2});
  const won = (value, format = precise) => format.format(value / 100_000_000);
  const rate = oem => oem.percent === null ? "N/A" : precise.format(oem.percent) + "%";

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function sourceLinks(sources) {
    const group = element("ul", "scm-sources");
    for (const source of sources) {
      const url = new URL(source.url);
      if (url.protocol !== "https:") continue;
      const row = element("li");
      const label = [source.publisher, source.section].filter(Boolean).join(" · ");
      const link = element("a", "", label);
      link.href = url.href;
      row.append(link, element("small", "", [source.document, source.disclosed_on === "N/A" ? "" : source.disclosed_on].filter(Boolean).join(" · ")));
      group.append(row);
    }
    return group;
  }

  function dataPair(label, value) {
    const block = element("div");
    block.append(element("dt", "", label), element("dd", "", value));
    return block;
  }

  function evidence(label, text, sources) {
    const section = element("section", "scm-evidence");
    section.append(element("h4", "", label), element("p", "", text), sourceLinks(sources));
    return section;
  }

  function coverage(companies, asOf) {
    const summary = byId("scm-industry-summary");
    const counts = visibleIndustries.map(key => companies.filter(company => company.industry === key).length);
    const maximum = Math.max(...counts, 1);
    visibleIndustries.forEach((key, index) => {
      const industry = industries[key];
      const row = element("div", "scm-industry-row");
      row.append(element("span", "", industry.name + " · " + industry.oem), element("strong", "", counts[index] + "개"));
      summary.append(row);
      if (selectedIndustry) return;
      const meter = element("div", "scm-industry-track");
      meter.setAttribute("aria-hidden", "true");
      const fill = element("span", "scm-industry-fill scm-industry-" + key);
      fill.style.width = counts[index] * 100 / maximum + "%";
      meter.append(fill);
      summary.append(meter);
    });
    byId("scm-asof").textContent = asOf + " 확인";
  }

  function measurementCard(company) {
    const card = element("article", "scm-measurement");
    const heading = element("div", "scm-measurement-title");
    heading.append(element("h3", "", company.name), element("span", "scm-grade", company.oem.grade + "등급"));
    const value = element("strong", "scm-rate", rate(company.oem));
    const values = element("dl", "scm-measurement-values");
    values.append(
      dataPair("확인된 OEM 매출", won(company.oem.amount) + "억 원"),
      dataPair("의존도 계산 분모", won(company.oem.base) + "억 원"),
    );
    const sources = [...new Map([...company.oem.sources, ...company.oem.baseSources].map(source => [source.source_id, source])).values()];
    card.append(heading, value, element("p", "scm-scope", company.oem.scope), values,
      element("p", "scm-measurement-note", company.oem.note), sourceLinks(sources));
    return card;
  }

  function summaryValue(label, value, className = "") {
    const wrapper = element("span", "scm-cell " + className);
    wrapper.append(element("span", "scm-cell-label", label), element("strong", "", value));
    return wrapper;
  }

  function companyRow(company, relationships) {
    const li = element("li");
    const details = element("details");
    const summary = element("summary");
    const identity = element("span", "scm-company-identity");
    identity.append(element("strong", "", company.name), element("small", "", industries[company.industry].name + " · " + company.ticker));
    const chevron = element("i", "ph ph-caret-down scm-chevron");
    chevron.setAttribute("aria-hidden", "true");
    summary.append(identity,
      summaryValue("2025년 연결 매출", won(company.financials["2025"], compact), "scm-cell-current"),
      summaryValue("2024년 연결 매출", won(company.financials["2024"], compact), "scm-cell-previous"),
      summaryValue("2025년 OEM 비중", rate(company.oem), company.oem.percent === null ? "scm-cell-unavailable" : "scm-cell-confirmed"),
      chevron);

    const body = element("div", "scm-company-body");
    const reference = company.reference;
    const observation = reference.amount === null ? reference.note
      : reference.label + " " + won(reference.amount) + "억 원. " + reference.note;
    const financialScope = company.financialScope === "continuing_operations" ? "계속영업 기준" : "기업 전체 기준";
    body.append(
      evidence("공급 관계", company.products + " · " + company.evidence, company.supplySources),
      evidence("금액의 범위", (company.oem.percent === null ? "N/A · " + company.oem.grade + "등급. " + observation
        : company.oem.grade + "등급. " + company.oem.note), company.oem.percent === null ? reference.sources : company.oem.sources),
      evidence("연결 매출 원문", financialScope + " · 2025년 및 2024년 사업연도", company.financialSources),
    );
    const upstream = relationships.filter(edge => edge.buyerTicker === company.ticker);
    if (upstream.length) {
      const related = element("div", "scm-company-related");
      related.append(element("strong", "", "확인된 공급사"));
      for (const edge of upstream) {
        const link = element("a", "", edge.supplier);
        link.href = "#scm-edge-" + edge.supplierTicker + "-" + edge.buyerTicker;
        related.append(link);
      }
      body.append(related);
    }
    details.append(summary, body);
    li.append(details);
    return li;
  }

  function relationshipRow(edge) {
    const li = element("li");
    li.id = "scm-edge-" + edge.supplierTicker + "-" + edge.buyerTicker;
    const details = element("details", "scm-relationship");
    const summary = element("summary");
    const title = element("span", "scm-relationship-title");
    title.append(element("strong", "", edge.supplier + " → " + edge.buyer),
      element("small", "", edge.product));
    const amount = edge.amount === null ? "금액 미확보" : won(edge.amount) + "억 원";
    const chevron = element("i", "ph ph-caret-down scm-chevron");
    chevron.setAttribute("aria-hidden", "true");
    summary.append(title, element("span", "scm-edge-amount", amount), chevron);

    const body = element("div", "scm-relationship-body");
    const measures = element("dl", "scm-edge-measures");
    measures.append(dataPair("검증 근거", edge.evidenceType));
    if (edge.amount !== null) measures.append(dataPair("공시 금액 범위", edge.amountScope));
    if (edge.share !== null) {
      measures.append(dataPair("구매사 비중", shareFormat.format(edge.share) + "% · " + edge.shareScope));
    }
    measures.append(dataPair("최종 OEM 귀속", "N/A"));
    body.append(measures, element("p", "", edge.note), sourceLinks(edge.sources));
    details.append(summary, body);
    li.append(details);
    return li;
  }

  function renderRelationships(relationships) {
    const query = byId("scm-relationship-query");
    const groups = byId("scm-relationship-groups");
    const viewGroups = [];
    for (const key of visibleIndustries) {
      const industry = industries[key];
      const group = element("section", "scm-relationship-group scm-group-" + key);
      const title = element("h3", "", industry.oem + " 거래 관계");
      title.id = "scm-relationships-" + key;
      group.setAttribute("aria-labelledby", title.id);
      const list = element("ul", "scm-relationship-list");
      const rows = relationships.filter(edge => edge.industry === key).map(edge => ({
        node: relationshipRow(edge),
        terms: [edge.supplier, edge.buyer, edge.supplierTicker, edge.buyerTicker].map(normalize),
      }));
      list.append(...rows.map(row => row.node));
      const heading = element("div", "scm-relationship-heading");
      heading.append(title);
      if (!selectedIndustry) {
        const link = element("a", "", industry.oem + "만 보기");
        link.href = "scm.html?oem=" + industry.slug + "#relationships";
        heading.append(link);
      }
      group.append(heading, list);
      groups.append(group);
      viewGroups.push({group, rows});
    }
    const counts = element("dl", "scm-relationship-stats");
    counts.append(
      dataPair("공급 기업", new Set(relationships.map(edge => edge.supplierTicker)).size + "개사"),
      dataPair("확인된 거래 관계", relationships.length + "건"),
      dataPair("거래 금액 확인", relationships.filter(edge => edge.amount !== null).length + "건"),
    );
    byId("scm-relationship-summary").append(counts);

    function filter() {
      const keyword = normalize(query.value);
      let count = 0;
      for (const {group, rows} of viewGroups) {
        let matches = 0;
        for (const {node, terms} of rows) {
          node.hidden = !terms.some(term => term.includes(keyword));
          matches += Number(!node.hidden);
        }
        group.hidden = matches === 0;
        count += matches;
      }
      byId("scm-relationship-count").textContent = "전체 " + relationships.length + "건 중 " + count + "건";
      byId("scm-relationship-empty").hidden = count > 0;
    }
    function revealRelationship() {
      if (!location.hash.startsWith("#scm-edge-")) return;
      const node = byId(location.hash.slice(1));
      if (!node) return;
      query.value = "";
      filter();
      node.querySelector("details").open = true;
      node.scrollIntoView();
    }
    query.addEventListener("input", filter);
    addEventListener("hashchange", revealRelationship);
    filter();
    byId("relationships").hidden = false;
    revealRelationship();
  }

  // ① 산업별 공급망 구조: 단계(1차 / 2·3차 / 관리·지원 범위 / 생태계)별로 산업을 나란히 놓는다
  const structureTiers = [
    {key: "1", label: "1차 협력사 규모", match: tier => tier === "1"},
    {key: "23", label: "2·3차 협력사 규모", match: tier => tier === "2-3" || tier === "1-3"},
    {key: "managed", label: "관리·지원 범위", match: tier => tier === "1+2" || tier === "1 vs 2-3"},
    {key: "eco", label: "생태계·네트워크", match: tier => tier === "전체" || tier === "1-2"},
  ];
  const integer = new Intl.NumberFormat("ko-KR");

  function structureCard(row) {
    const card = element("details", "scm-structure-card");
    const summary = element("summary");
    const value = row.values === null ? "N/A" : row.values.map(number => integer.format(number)).join(" / ");
    summary.append(element("span", "scm-structure-metric", row.metric),
      element("strong", row.values === null ? "scm-structure-na" : "", value + (row.values === null ? "" : " " + row.unit)),
      element("small", "", [row.scope, row.year + "년", row.verification].join(" · ")));
    card.append(summary);
    const body = element("div", "scm-structure-body");
    body.append(element("p", "", row.definition));
    if (row.note) body.append(element("p", "scm-structure-note", row.note));
    body.append(sourceLinks(row.sources));
    card.append(body);
    return card;
  }

  function renderStructure(rows) {
    if (!rows || !rows.length) return;
    const grid = byId("scm-structure-grid");
    grid.style.setProperty("--scm-structure-columns", String(visibleIndustries.length));
    const head = element("div", "scm-structure-row scm-structure-head");
    head.append(element("span", "", "단계"), ...visibleIndustries.map(key => element("span", "", industries[key].name + " 산업")));
    grid.append(head);
    for (const tier of structureTiers) {
      const row = element("div", "scm-structure-row");
      row.append(element("h3", "scm-structure-tier", tier.label));
      for (const key of visibleIndustries) {
        const cell = element("div", "scm-structure-cell");
        cell.dataset.industry = industries[key].name + " 산업";
        const items = rows.filter(item => item.industry === key && tier.match(item.tier));
        if (items.length) cell.append(...items.map(structureCard));
        else cell.append(element("p", "scm-structure-empty", "공개 수치 없음"));
        row.append(cell);
      }
      grid.append(row);
    }
    byId("structure").hidden = false;
  }

  function render(data) {
    const companies = data.companies.filter(company => visibleIndustries.includes(company.industry));
    const relationships = data.relationships.filter(edge => visibleIndustries.includes(edge.industry));
    const confirmed = companies.filter(company => company.oem.percent !== null);
    coverage(companies, data.asOf);
    const missing = companies.length - confirmed.length;
    byId("scm-confirmed-note").textContent = "검증된 " + companies.length + "개사 중 " + confirmed.length
      + "개사에서 비중을 산출했습니다. 나머지 " + missing + "개사는 N/A로 표시하며 추정치는 사용하지 않았습니다.";
    byId("scm-confirmed").append(...confirmed.map(measurementCard));

    const list = byId("scm-company-list");
    const query = byId("scm-query");
    const industry = byId("scm-industry");
    const measurement = byId("scm-measurement");
    const rows = companies.map(company => ({company, node: companyRow(company, relationships)}));
    list.append(...rows.map(row => row.node));

    function filter() {
      const keyword = normalize(query.value);
      let count = 0;
      for (const {company, node} of rows) {
        const hasRatio = company.oem.percent !== null;
        const visible = (!industry.value || company.industry === industry.value)
          && (!measurement.value || hasRatio === (measurement.value === "measured"))
          && (normalize(company.name).includes(keyword) || company.ticker.includes(keyword));
        node.hidden = !visible;
        count += Number(visible);
      }
      byId("scm-result-count").textContent = "전체 " + companies.length + "개사 중 " + count + "개사";
      byId("scm-empty").hidden = count > 0;
    }

    query.addEventListener("input", filter);
    industry.addEventListener("change", filter);
    measurement.addEventListener("change", filter);
    filter();
    byId("scm-load").hidden = true;
    byId("dependence").hidden = false;
    byId("suppliers").hidden = false;
    renderRelationships(relationships);
    renderStructure(data.structure);
    if (["#suppliers", "#dependence", "#relationships", "#structure"].includes(location.hash)) {
      document.getElementById(location.hash.slice(1)).scrollIntoView();
    }
  }

  if (selectedIndustry === "automotive") {
    const report = byId("hyundai-report");
    report.hidden = false;
    byId("scm-hyundai-report-link").hidden = false;
    if (location.hash === "#hyundai-report") report.scrollIntoView();
  }

  if (selectedIndustry) {
    const industry = industries[selectedIndustry];
    document.title = industry.oem + " 공급망 | 소부장 분석";
    byId("scm-title").textContent = industry.oem + " 공급망";
    byId("scm-intro-description").textContent = industry.oem
      + "의 국내 상장 1차 협력사와 해당 협력사의 공개 거래 자료를 확인할 수 있습니다.";
    byId("scm-industry-field").hidden = true;
    const analysisNav = byId("scm-analysis-nav");
    analysisNav.setAttribute("aria-label", industry.oem + " SCM 분석 메뉴");
    for (const link of analysisNav.querySelectorAll("a")) {
      const url = new URL(link.href);
      url.searchParams.set("oem", industry.slug);
      link.href = url.href;
    }
    const nav = byId("scm-oem-nav");
    nav.querySelector("[aria-current]").removeAttribute("aria-current");
    nav.querySelector('[data-oem="' + industry.slug + '"]').setAttribute("aria-current", "page");
  }

  fetch("data/scm-pilot.json")
    .then(response => {
      if (!response.ok) throw new Error("SCM HTTP " + response.status);
      return response.json();
    })
    .then(render)
    .catch(() => {
      byId("scm-load").textContent = "기업별 데이터를 불러오지 못했습니다. 아래 원본 검증 보고서에서 확인할 수 있습니다.";
    });
})();
