/* 기업·사업장 검색에 공통으로 사용하는 문자열과 지도 링크. */
window.SemiconductorSearch = (() => {
  "use strict";
  const fold = value => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const terms = value => String(value ?? "").trim().split(/\s+/).map(fold).filter(Boolean);
  const alias = new Map(Object.entries({
    samsungelectronics: "삼성전자",
    에스케이하이닉스: "sk하이닉스",
    skhynix: "sk하이닉스",
    디비하이텍: "db하이텍",
    dbhitek: "db하이텍",
    taiwansemiconductormanufacturingcompany: "tsmc",
    엘지이노텍: "lg이노텍",
  }));
  const companyName = value => String(value ?? "").replace(/\(\s*주\s*\)|주식회사/g,"")
    .replace(/[,\s]+(?:inc|llc|corporation|co\.?\s*ltd|corp|ltd)\.?$/i,"").trim();
  const companyKey = value => {
    const key = fold(companyName(value));
    return alias.get(key) || key;
  };
  const siteRoles = {
    hq: "본사", fab: "반도체·관련 소자 제조", packaging: "패키징·테스트",
    equipment: "장비", materials: "소재·부품", research: "연구·개발", other: "기타",
  };
  const headquartersAddress = address => String(address || "").replace(/(?:\s+-|\s*&nbsp;?)\s*$/, "").trim();
  const isAtlasCompany = kind => kind !== "수요" && kind !== "IT·서비스";
  function mapLink(query, options = {}) {
    const params = new URLSearchParams({q: query});
    for (const [name, value] of Object.entries(options)) if (value) params.set(name, value);
    return "semiconductor-map.html?" + params;
  }
  return {fold, terms, companyName, companyKey, siteRoles, headquartersAddress, isAtlasCompany, mapLink};
})();
