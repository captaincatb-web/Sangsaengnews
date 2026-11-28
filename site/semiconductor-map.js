(() => {
  "use strict";
  const $ = id => document.getElementById("atlas-" + id);
  const L = window.L;
  const geo = window.SobujangMapUtils;
  const displayNames = new Intl.DisplayNames(["ko"], {type:"region"});
  const countryName = iso => displayNames.of(iso);
  const count = value => value.toLocaleString("ko-KR");
  const roles = {hq:"본사",fab:"반도체·관련 소자 제조",packaging:"패키징·테스트",equipment:"장비",
    materials:"소재·부품",research:"연구·개발",other:"기타"};
  const category = {장비:"equipment",부품:"materials",소재:"materials",O:"packaging",D:"other"};
  const normalize = value => String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
  const aliases = {samsungelectronics:"삼성전자",에스케이하이닉스:"sk하이닉스",디비하이텍:"db하이텍",
    dbhitek:"db하이텍",taiwansemiconductormanufacturingcompany:"tsmc",엘지이노텍:"lg이노텍"};
  const registry = new Map();
  const sites = [], siteKeys = new Set(), markers = new Map();
  let map, layer, listMode = "site", limit = 45, matches, displayedCompanies, timeout;
  const hasCoordinates = row => Number.isFinite(row.lat) && Number.isFinite(row.lng) &&
    Math.abs(row.lat) <= 90 && Math.abs(row.lng) <= 180;
  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }
  function addLink(node, label, url) {
    if (!url || !/^(?:https?:\/\/|[\w-]+\.html(?:[?#]|$))/.test(url)) return;
    const a = element("a",label);
    a.href = url;
    if (/^https?:/.test(url)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
    node.append(a);
  }
  function company(name, iso, options = {}) {
    const clean = String(name || "").replace(/\(\s*주\s*\)|주식회사/g,"").replace(/[,\s]+(?:inc|llc|corporation|co\.?\s*ltd|corp|ltd)\.?$/i,"").trim();
    const token = normalize(clean);
    if (!token) return null;
    const key = aliases[token] || token;
    if (!registry.has(key)) registry.set(key,{name:clean,countries:new Set(),roles:new Set(),...options});
    const item = registry.get(key);
    item.countries.add(iso);
    if (options.category) item.roles.add(options.category);
    return item;
  }
  function addSite(row) {
    if (!row.name || !roles[row.type] || !/^[A-Z]{2}$/.test(row.country)) return;
    const owner = company(row.company,row.country,{category:row.type,source:row.source});
    if (!owner) return;
    const key = [owner.name,row.country,row.type,normalize(row.name),normalize(row.address)].join("|");
    if (siteKeys.has(key)) return;
    siteKeys.add(key);
    sites.push({...row, owner, area:row.country === "KR" ? geo?.provinceOf(row.address) : null});
  }
  function loadDomestic(positions) {
    const byId = new Map();
    for (const group of window.COMPANY_GROUPS || []) {
      for (const [name,code,ticker] of group.companies) byId.set(code,company(name,"KR",{profile:code,ticker}));
    }
    for (const row of window.COMPANY_FINANCIALS || []) {
      const {kind} = window.classifyCompany(row,window.COMPANY_SEGMENTS);
      if (kind === "수요" || kind === "IT·서비스") continue;
      const item = byId.get(row.c) || company(row.n,"KR");
      if (category[kind]) item.roles.add(category[kind]);
      if (!row.ad) continue;
      const point = positions[row.c];
      const detail = point?.[0] === row.ad ? {lat:point[1],lng:point[2],positionSource:point[3]} : {};
      addSite({company:item.name,name:item.name+" 본사",country:"KR",type:"hq",
        address:row.ad.replace(/(?:\s+-|\s*&nbsp;?)\s*$/,""),
        source:"https://dart.fss.or.kr/dsab001/main.do?autoSearch=Y&textCrpCik="+row.c,...detail});
    }
    for (const row of window.SEMI_MASTER?.rows || []) {
      const item = byId.get(row.corp) || company(row.n,"KR",{source:"domestic.html",ticker:row.c});
      if (category[row.k] || category[row.g]) item.roles.add(category[row.k] || category[row.g]);
    }
  }
  function details(node,row,item) {
    addLink(node,"기업 프로필",item.profile && "profile.html#"+item.profile);
    addLink(node,"자료 출처",row?.source || item.source);
    if (row?.positionSource && row.positionSource !== row.source) addLink(node,"좌표 출처",row.positionSource);
  }
  function description(row) {
    return [roles[row.type],countryName(row.country),row.address,row.status].filter(Boolean).join(" · ");
  }
  function popup(row) {
    const card = element("div",null,"atlas-popup");
    card.append(element("strong",row.name),element("p",description(row)));
    details(card,row,row.owner);
    return card;
  }
  function makeMap() {
    if (!L) {
      $("map").textContent = "지도를 불러오지 못했습니다. 사업장 목록을 이용할 수 있습니다.";
      return;
    }
    map = L.map($("map"),{minZoom:1,maxZoom:18,scrollWheelZoom:false,worldCopyJump:true,zoomControl:false}).setView([24,14],2);
    L.control.zoom({zoomInTitle:"확대",zoomOutTitle:"축소"}).addTo(map);
    map.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
      attribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap 기여자</a>'
    }).addTo(map);
    layer = L.markerClusterGroup ? L.markerClusterGroup({maxClusterRadius:42,iconCreateFunction(cluster) {
      return L.divIcon({className:"atlas-dot atlas-cluster",html:count(cluster.getChildCount()),iconSize:[32,32],iconAnchor:[16,16]});
    }}) : L.layerGroup();
    layer.addTo(map);
  }
  function updatePins() {
    if (!map) return;
    markers.clear();
    layer.clearLayers();
    for (const site of matches.filter(hasCoordinates)) {
      const marker = L.marker([site.lat,site.lng],{title:site.name,
        icon:L.divIcon({className:"atlas-dot atlas-"+site.type,iconSize:[16,16],iconAnchor:[8,8]})
      }).bindPopup(() => popup(site),{maxWidth:310});
      markers.set(site,marker);
    }
    if (layer.addLayers) layer.addLayers([...markers.values()]);
    else markers.forEach(marker => layer.addLayer(marker));
    if (!$("country").value && !$("query").value.trim() && !$("type").value) {
      map.setView([24,14],$("map").clientWidth < 500 ? 1 : 2,{animate:false});
    } else if ($("country").value === "KR" && !$("province").value && !$("query").value.trim() && !$("type").value) {
      map.fitBounds([[33.1,124.7],[38.6,131.25]],{padding:[20,20],animate:false});
    } else if (markers.size) {
      map.fitBounds([...markers.values()].map(marker => marker.getLatLng()),{padding:[20,20],maxZoom:12,animate:false});
    }
  }
  function focusSite(row) {
    const marker = markers.get(row);
    if (!marker) return;
    $("map").scrollIntoView({block:"nearest"});
    if (layer.zoomToShowLayer) layer.zoomToShowLayer(marker,() => marker.openPopup());
    else { map.setView(marker.getLatLng(),Math.max(map.getZoom(),13)); marker.openPopup(); }
  }
  function renderList() {
    const list = listMode === "site" ? matches : [...displayedCompanies.keys()].sort((a,b) => a.name.localeCompare(b.name,"ko"));
    const fragment = document.createDocumentFragment();
    for (const item of list.slice(0,limit)) {
      const li = element("li");
      if (listMode === "site") {
        const title = element(markers.has(item) ? "button" : "strong",item.name);
        if (markers.has(item)) { title.type = "button"; title.addEventListener("click",() => focusSite(item)); }
        li.append(title,element("p",description(item)+(hasCoordinates(item) ? "" : " · 좌표 미확인")));
        details(li,item,item.owner);
      } else {
        li.append(element("strong",item.name),element("p",Array.from(item.countries,countryName).join(", ") +
          " · 등록 사업장 "+count(displayedCompanies.get(item))+"곳"));
        details(li,null,item);
      }
      fragment.append(li);
    }
    $("results").replaceChildren(fragment);
    $("more").hidden = limit >= list.length;
    $("status").textContent = list.length ? count(list.length)+(listMode === "site" ? "개 사업장" : "개 기업·기관") : "검색 결과가 없습니다.";
  }
  function render() {
    const iso = $("country").value;
    const area = iso === "KR" ? $("province").value : "";
    const role = $("type").value;
    $("province-filter").hidden = iso !== "KR";
    const terms = $("query").value.trim().split(/\s+/).map(normalize).filter(Boolean);
    const matchesText = fields => {
      const haystack = normalize(fields.join(" "));
      return terms.every(term => haystack.includes(term));
    };
    matches = sites.filter(site => (!iso || site.country === iso) && (!area || site.area === area) &&
      (!role || site.type === role) && matchesText([site.name,site.owner.name,site.owner.ticker,site.address,countryName(site.country)]));
    displayedCompanies = new Map();
    const countries = new Set();
    for (const site of matches) {
      countries.add(site.country);
      displayedCompanies.set(site.owner,(displayedCompanies.get(site.owner) || 0)+1);
    }
    if (!area) for (const item of registry.values()) {
      if (displayedCompanies.has(item) || (iso && !item.countries.has(iso)) || (role && !item.roles.has(role))) continue;
      if (!matchesText([item.name,item.ticker,...Array.from(item.countries,countryName)])) continue;
      displayedCompanies.set(item,0);
      for (const country of item.countries) if (!iso || iso === country) countries.add(country);
    }
    $("companies").textContent = count(displayedCompanies.size);
    $("sites").textContent = count(matches.length);
    $("pins").textContent = count(matches.filter(hasCoordinates).length);
    $("countries").textContent = count(countries.size);
    limit = 45;
    updatePins();
    $("results").scrollTop = 0;
    renderList();
  }
  async function getJSON(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("HTTP "+response.status);
    return response.json();
  }
  async function start() {
    makeMap();
    const [atlas,points] = await Promise.all([getJSON("data/geo/semiconductor-sites.json"),
      getJSON("data/geo/company-locations.json").catch(() => ({locations:{}}))]);
    loadDomestic(points.locations);
    for (const row of atlas.companies) company(row.name,row.country,row);
    for (const site of atlas.sites) addSite(site);
    sites.sort((a,b) => Number(hasCoordinates(b))-Number(hasCoordinates(a)) || a.name.localeCompare(b.name,"ko"));
    const places = new Set([...registry.values()].flatMap(item => [...item.countries]));
    for (const iso of [...places].filter(iso => iso !== "KR").sort((a,b) => countryName(a).localeCompare(countryName(b),"ko"))) {
      $("country").append(new Option(countryName(iso),iso));
    }
    for (const area of geo?.regions || []) $("province").append(new Option(area,area));
    const initial = new URLSearchParams(location.search).get("country");
    if (places.has(initial)) $("country").value = initial;
    for (const [name,url,note] of atlas.sources) {
      const li = element("li");
      addLink(li,name,url);
      li.append(" · "+note);
      $("sources").append(li);
    }
    for (const [id,label] of Object.entries(roles)) $("legend").append(element("span",label,"atlas-"+id));
    render();
    for (const id of ["country","province","type"]) $(id).addEventListener("change",render);
    $("query").addEventListener("input",() => { clearTimeout(timeout); timeout = setTimeout(render,150); });
    $("more").addEventListener("click",() => { limit += 45; renderList(); });
    for (const mode of ["site","company"]) $("by-"+mode).addEventListener("click",() => {
      listMode = mode;
      limit = 45;
      for (const id of ["site","company"]) $("by-"+id).setAttribute("aria-pressed",String(mode === id));
      $("results").scrollTop = 0;
      renderList();
    });
  }
  start().catch(() => { $("status").textContent = "사업장 자료를 불러오지 못했습니다. 잠시 후 다시 열어 주세요."; });
})();
