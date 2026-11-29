(() => {
  "use strict";
  const $ = id => document.getElementById("atlas-" + id);
  const L = window.L;
  const geo = window.SobujangMapUtils;
  const displayNames = new Intl.DisplayNames(["ko"], {type:"region"});
  const countryName = iso => displayNames.of(iso);
  const count = value => value.toLocaleString("ko-KR");
  const {fold: normalize, terms, companyName, companyKey, siteRoles: roles, headquartersAddress, isAtlasCompany} = window.SemiconductorSearch;
  const roleIcons = {hq:"buildings",fab:"factory",packaging:"package",equipment:"gear-six",
    materials:"cube",research:"flask",other:"map-pin"};
  const iconHTML = icon => `<i class="ph ph-${icon}" aria-hidden="true"></i>`;
  const category = {장비:"equipment",부품:"materials",소재:"materials",O:"packaging",D:"other"};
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
    const clean = companyName(name);
    const key = companyKey(clean);
    if (!key) return null;
    if (!registry.has(key)) registry.set(key,{name:clean,countries:new Set(),roles:new Set(),names:new Set(),...options});
    const item = registry.get(key);
    item.names.add(clean);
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
      const included = isAtlasCompany(kind);
      const item = byId.get(row.c) || (included && company(row.n,"KR"));
      if (item) item.analysis = row.c;
      if (!included || !item) continue;
      if (category[kind]) item.roles.add(category[kind]);
      if (!row.ad) continue;
      const point = positions[row.c];
      const detail = point?.[0] === row.ad ? {lat:point[1],lng:point[2],positionSource:point[3]} : {};
      addSite({company:item.name,name:item.name+" 본사",country:"KR",type:"hq",
        address:headquartersAddress(row.ad),
        source:"https://dart.fss.or.kr/dsab001/main.do?autoSearch=Y&textCrpCik="+row.c,...detail});
    }
    for (const row of window.SEMI_MASTER?.rows || []) {
      const item = byId.get(row.corp) || company(row.n,"KR",{source:"domestic.html",ticker:row.c});
      if (category[row.k] || category[row.g]) item.roles.add(category[row.k] || category[row.g]);
    }
  }
  function details(node,row,item) {
    addLink(node,"기업 프로필",item.profile && "profile.html#"+item.profile);
    addLink(node,"경영분석",item.analysis && "dashboard.html?co="+item.analysis+"#company");
    addLink(node,"자료 출처",row?.source || item.source);
    if (row?.positionSource && row.positionSource !== row.source) addLink(node,"좌표 출처",row.positionSource);
  }
  function description(row) {
    return [roles[row.type],countryName(row.country),row.address,row.status].filter(Boolean).join(" · ");
  }
  function popup(row) {
    const card = element("div",null,"atlas-popup");
    const name = element("strong",row.name,"atlas-popup-title atlas-"+row.type);
    name.insertAdjacentHTML("afterbegin",iconHTML(roleIcons[row.type]));
    card.append(name,element("p",description(row)));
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
    layer = L.markerClusterGroup ? L.markerClusterGroup({maxClusterRadius:52,showCoverageOnHover:false,iconCreateFunction(cluster) {
      const total = count(cluster.getChildCount());
      const width = Math.max(44,28+total.length*8);
      return L.divIcon({className:"atlas-cluster",html:iconHTML("stack")+`<span aria-label="사업장 ${total}곳">${total}</span>`,
        iconSize:[width,32],iconAnchor:[width/2,16]});
    }}) : L.layerGroup();
    layer.addTo(map);
  }
  function updatePins() {
    if (!map) return;
    markers.clear();
    layer.clearLayers();
    for (const site of matches.filter(hasCoordinates)) {
      const marker = L.marker([site.lat,site.lng],{title:site.name,alt:roles[site.type]+" · "+site.name,
        icon:L.divIcon({className:"atlas-pin atlas-"+site.type,html:iconHTML(roleIcons[site.type]),iconSize:[30,30],iconAnchor:[15,34],popupAnchor:[0,-32]})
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
  function focusSite(row, scroll = true) {
    const marker = markers.get(row);
    if (!marker) return;
    if (scroll) $("map").scrollIntoView({block:"nearest"});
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
        title.classList.add("atlas-result-title","atlas-"+item.type);
        title.insertAdjacentHTML("afterbegin",iconHTML(roleIcons[item.type]));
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
    for (const key of $("legend").querySelectorAll("[data-role]")) {
      key.setAttribute("aria-pressed",String(key.dataset.role === role));
    }
    $("province-filter").hidden = iso !== "KR";
    const queryTerms = terms($("query").value);
    const matchesText = fields => {
      const haystack = normalize(fields.join(" "));
      return queryTerms.every(term => haystack.includes(term));
    };
    matches = sites.filter(site => (!iso || site.country === iso) && (!area || site.area === area) &&
      (!role || site.type === role) && matchesText([site.name,...site.owner.names,site.owner.ticker,site.address,countryName(site.country)]));
    displayedCompanies = new Map();
    const countries = new Set();
    for (const site of matches) {
      countries.add(site.country);
      displayedCompanies.set(site.owner,(displayedCompanies.get(site.owner) || 0)+1);
    }
    if (!area) for (const item of registry.values()) {
      if (displayedCompanies.has(item) || (iso && !item.countries.has(iso)) || (role && !item.roles.has(role))) continue;
      if (!matchesText([...item.names,item.ticker,...Array.from(item.countries,countryName)])) continue;
      displayedCompanies.set(item,0);
      for (const country of item.countries) if (!iso || iso === country) countries.add(country);
    }
    $("companies").textContent = count(displayedCompanies.size);
    $("sites").textContent = count(matches.length);
    const pinCount = matches.filter(hasCoordinates).length;
    $("pins").textContent = count(pinCount);
    $("position-status").textContent = matches.length
      ? "검색 범위 · 지도 표시 " + count(pinCount) + "곳 · 좌표 미확인 " + count(matches.length - pinCount) + "곳"
      : "";
    $("countries").textContent = count(countries.size);
    limit = 45;
    updatePins();
    $("results").scrollTop = 0;
    renderList();
  }
  function applyFilters() {
    clearTimeout(timeout);
    const url = new URL(location.href);
    for (const [key, id] of [["country","country"],["province","province"],["type","type"],["q","query"]]) {
      const value = id === "province" && $("country").value !== "KR" ? "" : $(id).value.trim();
      if (value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    url.searchParams.delete("focus");
    if (url.href !== location.href) history.replaceState(null,"",url);
    render();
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
    const params = new URLSearchParams(location.search);
    const initial = params.get("country");
    if (places.has(initial)) $("country").value = initial;
    if (initial === "KR" && geo?.regions.includes(params.get("province"))) $("province").value = params.get("province");
    if (Object.hasOwn(roles,params.get("type"))) $("type").value = params.get("type");
    $("query").value = (params.get("q") || "").slice(0,$("query").maxLength);
    for (const [name,url,note] of atlas.sources) {
      const li = element("li");
      addLink(li,name,url);
      li.append(" · "+note);
      $("sources").append(li);
    }
    for (const [id,label] of Object.entries(roles)) {
      const key = element("button",label,"atlas-"+id);
      key.type = "button";
      key.dataset.role = id;
      key.insertAdjacentHTML("afterbegin",iconHTML(roleIcons[id]));
      key.addEventListener("click",() => {
        $("type").value = $("type").value === id ? "" : id;
        applyFilters();
      });
      $("legend").append(key);
    }
    render();
    if (params.get("focus") === "1") {
      const target = matches.find(site => normalize(site.name+" "+(site.address || "")) === normalize($("query").value));
      if (target) focusSite(target,false);
    }
    for (const id of ["country","province","type"]) $(id).addEventListener("change",applyFilters);
    $("query").addEventListener("input",() => { clearTimeout(timeout); timeout = setTimeout(applyFilters,150); });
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
