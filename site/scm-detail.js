(() => {
  "use strict";

  const samsung = new URLSearchParams(location.search).get("oem") === "samsung-ds";
  const oem = samsung ? "samsung-ds" : "hyundai";
  const name = samsung ? "삼성전자 DS" : "현대자동차";
  const main = document.getElementById("content");

  for (const link of main.querySelectorAll(".scm-oem-nav [data-oem]")) {
    if (link.dataset.oem === oem) link.setAttribute("aria-current", "page");
  }

  if (samsung) {
    const template = document.getElementById("scm-samsung-content");
    document.getElementById("scm-oem-content").replaceChildren(template.content.cloneNode(true));
    const pageTitle = main.querySelector("h1").textContent;
    document.title = pageTitle + " | 소부장 분석";
    main.querySelector(".scm-path [aria-current]").textContent = pageTitle;
    main.querySelector(".scm-analysis-nav").setAttribute("aria-label", name + " SCM 분석 메뉴");

    for (const link of main.querySelectorAll(".scm-analysis-nav a, .scm-path [data-scm-overview]")) {
      const url = new URL(link.href);
      url.searchParams.set("oem", oem);
      link.href = url.href;
    }

    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  const directory = document.getElementById("scm-tier-directory-list");
  const dartRows = document.getElementById("scm-dart-rows");
  if (!directory && !dartRows) return;
  const query = document.getElementById("scm-tier-search");
  const status = document.getElementById("scm-tier-status");
  const normalize = text => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
  const tiers = ["직접 납품", "1차사에 납품", "2차사에 납품"];

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function companyRow(company) {
    const card = element("details", "scm-tier-company");
    const row = element("summary");
    row.append(element("strong", "", company.name), element("span", "", company.ticker),
      element("small", "", company.paths.length + "개 경로"));
    card.append(row);
    for (const path of company.paths) {
      const group = element("div", "scm-tier-path");
      group.append(element("h4", "", [path[0].from, ...path.map(edge => edge.to)].join(" → ")));
      if (path.length > 1) {
        group.append(element("p", "scm-footnote", "개별 거래 확인 · 동일 품목의 최종 차량 투입 미확인"));
      }
      const edges = element("ul", "scm-sources");
      for (const edge of path) {
        const item = element("li");
        item.append(element("strong", "", edge.from + " → " + edge.to + " · " + edge.product),
          element("small", "", edge.note));
        for (const source of edge.sources) {
          const url = new URL(source.url);
          if (url.protocol !== "https:") continue;
          const link = element("a", "", source.document + " · " + source.section);
          link.href = url.href;
          item.append(link);
        }
        if (edge.dartText) {
          const check = element("small", "scm-dart-check", "2025 사업보고서 대조 · " + edge.dartText.result);
          item.append(check);
          if (edge.dartText.note) item.append(element("small", "", edge.dartText.note));
          for (const [url, label] of [[edge.dartText.supplierUrl, edge.from], [edge.dartText.buyerUrl, edge.to]]) {
            if (url) item.append(financialLink(url, label + " 사업보고서"));
          }
        }
        edges.append(item);
      }
      group.append(edges);
      card.append(group);
    }
    return card;
  }

  function financialLink(url, label) {
    const parsed = new URL(url);
    if (parsed.origin !== "https://dart.fss.or.kr") throw new Error("Invalid DART source");
    const link = element("a", "", label);
    link.href = parsed.href;
    return link;
  }

  function renderDart(rows) {
    const format = new Intl.NumberFormat("ko-KR", {maximumFractionDigits: 1});
    for (const company of rows) {
      const row = element("tr");
      const nameCell = element("th", "", company.name);
      nameCell.scope = "row";
      const revenue = element("td");
      if (company.revenue === null) revenue.textContent = "N/A";
      else revenue.append(financialLink(company.financialUrl, format.format(company.revenue / 100_000_000)));
      const filing = element("td");
      if (company.filingListed) filing.append(financialLink(company.annualUrl, "사업보고서"));
      else filing.textContent = "미확보";
      row.append(nameCell, revenue, filing);
      dartRows.append(row);
    }
    const count = rows.filter(company => company.filingListed).length;
    document.getElementById("scm-dart-status").textContent = "사업보고서 접수번호 " + count + " / " + rows.length + "개사 · 연결 매출 " + rows.filter(company => company.revenue !== null).length + "개사";
    document.getElementById("scm-dart-table").hidden = false;
  }

  fetch("data/scm-pilot.json")
    .then(response => {
      if (!response.ok) throw new Error("SCM HTTP " + response.status);
      return response.json();
    })
    .then(data => {
      if (dartRows) {
        renderDart(data.hyundaiOpenDart);
        return;
      }
      const groups = data.hyundaiDirectory.map(({tier, companies}) => {
        const section = element("section", "scm-tier-group");
        const heading = element("h3", "", tier + "차 · " + tiers[tier - 1]);
        heading.id = "scm-tier-" + tier;
        section.setAttribute("aria-labelledby", heading.id);
        const count = element("span", "scm-label");
        const header = element("div", "scm-tier-heading");
        header.append(heading, count);
        section.append(header);
        const rows = companies.map(company => {
          const node = companyRow(company);
          const pathNames = company.paths.flatMap(path => path.flatMap(edge => [edge.from, edge.to === name ? "" : edge.to]));
          const keywords = [company.name, company.ticker, ...pathNames].map(normalize);
          section.append(node);
          return {node, keywords, ticker: company.ticker};
        });
        const empty = element("p", "scm-footnote", "검색 조건에 맞는 회사가 없습니다.");
        section.append(empty);
        directory.append(section);
        return {rows, count, empty};
      });
      const filter = () => {
        const term = normalize(query.value);
        let total = 0;
        const unique = new Set();
        for (const {rows, count, empty} of groups) {
          let matches = 0;
          for (const {node, keywords, ticker} of rows) {
            const visible = keywords.some(keyword => keyword.includes(term));
            node.hidden = !visible;
            if (visible) {
              matches++;
              unique.add(ticker);
            }
          }
          count.textContent = matches + " / " + rows.length + "개사";
          empty.hidden = matches > 0;
          total += matches;
        }
        status.textContent = "고유 회사 " + unique.size + "개사 · 단계 중복 포함 " + total + "개사";
      };
      query.addEventListener("input", filter);
      query.disabled = false;
      filter();
    })
    .catch(() => {
      if (dartRows) document.getElementById("scm-dart-status").textContent = "OpenDART 확인 결과를 불러오지 못했습니다.";
      else status.textContent = "회사 목록을 불러오지 못했습니다. 아래 납품 경로의 공시 근거를 확인할 수 있습니다.";
    });
})();
