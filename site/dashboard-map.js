/* Regional map: reads only existing, already-filtered SB.panel rows.
 * Independent province drill-down; does not mutate the existing 6-region filter.
 */
(() => {
  "use strict";
  const root = document.getElementById("sb-map");
  if (!root || !window.SB) return;
  const SB = window.SB;
  const U = window.SobujangMapUtils;
  if (!U) return;
  const mapEl = document.getElementById("sb-map-svg");
  const details = document.getElementById("sb-map-details");
  const metricSel = document.getElementById("sb-map-metric");
  const resetBtn = document.getElementById("sb-map-reset");
  const coverage = document.getElementById("sb-map-coverage");
  const legend = document.getElementById("sb-map-legend");
  const pinHint = document.getElementById("sb-map-pin-hint");
  const pinMode = document.getElementById("sb-map-pins");
  const pinLayer = document.createElement("div");
  pinLayer.className = "sb-map-pin-layer";
  pinLayer.setAttribute("aria-label", "시·도별 집계 핀");
  const regionNames = U.regions;
  const metricNames = { count:"기업 수", sales:"매출 합계", growth:"매출 성장률", cap:"시가총액" };
  const fmtNum = n => Number(n || 0).toLocaleString("ko-KR");
  const esc = SB.fmt.esc;
  const money = SB.fmt.won;
  const pct = SB.fmt.sg;
  const groupOf = (r) => U.provinceOf(r.ad);
  let rows = [], fy = null, selected = "", metric = "count", svg = null, loaded = false;
  let pinStats = [], pinFrame = 0, baseMap = null, initialBounds = null;
  let locations = null, loadingLocations = false, companyLayer;
  const boundsByRegion = new Map();
  const companyMarkers = new Map();
  const countryBounds = [[33.05, 124.5], [38.65, 131.95]];
  const anchors = {
    "서울특별시": [37.566, 126.978], "부산광역시": [35.179, 129.075],
    "대구광역시": [35.872, 128.601], "인천광역시": [37.456, 126.705],
    "광주광역시": [35.160, 126.852], "대전광역시": [36.350, 127.385],
    "울산광역시": [35.539, 129.311], "세종특별자치시": [36.504, 127.266],
    "경기도": [37.290, 127.257], "강원특별자치도": [37.742, 128.182],
    "충청북도": [36.817, 127.787], "충청남도": [36.492, 126.865],
    "전북특별자치도": [35.818, 127.153], "전라남도": [34.982, 126.785],
    "경상북도": [36.569, 128.729], "경상남도": [35.322, 128.266],
    "제주특별자치도": [33.398, 126.542]
  };
  function grouped() {
    const { byProvince, unknown } = U.group(rows);
    return { groups: byProvince, missing: unknown };
  }
  const marketList = () => (window.MARKET && window.MARKET.list) || {};
  const marketAsOf = () => (window.MARKET && window.MARKET.updated) || "기준일 미확인";
  const metricValue = (list) => U.metric(list, metric, marketList());
  function valueText(v) {
    if (v==null) return "자료 없음";
    if (metric==="count") return fmtNum(v)+"곳";
    if (metric==="sales" || metric==="cap") return money(v);
    return pct(v);
  }
  const fillFor = (value, max, hasRows) => U.color(value, metric, max, hasRows);
  function anchorOnProvince(path, region) {
    const b = path.getBBox();
    if (!(b.width > 0 && b.height > 0)) return null;
    // Incheon contains far-west islands, so target its mainland section.
    const target = {x:b.x + b.width * (region === "인천광역시" ? .90 : .50),
      y:b.y + b.height * (region === "인천광역시" ? .55 : .50)};
    let best = null;
    for (let i=0;i<=15;i++) for(let j=0;j<=15;j++){
      const p={x:b.x+b.width*(i+.5)/16,y:b.y+b.height*(j+.5)/16};
      if (path.isPointInFill && !path.isPointInFill(new DOMPoint(p.x,p.y))) continue;
      const d=Math.hypot(p.x-target.x,p.y-target.y);
      if (!best || d<best.d) best={...p,d};
    }
    return best || target;
  }
  function renderPins() {
    if (!loaded || !svg || !pinMode || !mapEl.isConnected) return;
    const box = mapEl.getBoundingClientRect();
    if (box.width < 150 || box.height < 150) return;
    if (baseMap) {
      baseMap.invalidateSize({pan: false});
      if (initialBounds) {
        initialBounds = null;
        fitSelection();
      }
    }
    pinLayer.replaceChildren();
    if ((baseMap && selected) || pinMode.value === "none" || !pinStats.length) return;
    const summaries = U.pinSummaries(pinStats, metric, pinMode.value, selected, box.width < 470 ? 6 : 8);
    const candidates = [];
    for (const item of summaries) {
      if (baseMap) {
        const { x, y } = baseMap.latLngToContainerPoint(anchors[item.name]);
        if (x >= 0 && y >= 0 && x <= box.width && y <= box.height) candidates.push({...item, x, y});
        continue;
      }
      const p = [...svg.querySelectorAll("path[data-region]")].find(el=>el.dataset.region===item.name);
      if (!p || !p.getScreenCTM()) continue;
      const anchor = anchorOnProvince(p,item.name);
      if (!anchor) continue;
      const point = new DOMPoint(anchor.x,anchor.y).matrixTransform(p.getScreenCTM());
      candidates.push({...item,x:point.x-box.left,y:point.y-box.top});
    }
    const placed = U.layoutPins(candidates,box.width,box.height);
    const ns = "http://www.w3.org/2000/svg";
    const wires = document.createElementNS(ns,"svg");
    wires.classList.add("sb-map-pin-wires");
    wires.setAttribute("viewBox","0 0 "+box.width+" "+box.height);
    wires.setAttribute("aria-hidden","true");
    for (const pin of placed) {
      if (pin.displaced) {
        const line=document.createElementNS(ns,"line");
        line.setAttribute("x1",String(pin.anchorX));line.setAttribute("y1",String(pin.anchorY));
        line.setAttribute("x2",String(pin.x));line.setAttribute("y2",String(pin.y));
        wires.appendChild(line);
      }
    }
    pinLayer.appendChild(wires);
    for(const pin of placed) {
      const button = document.createElement("button");
      button.type="button";
      button.className="sb-map-pin";
      button.dataset.sbPin=pin.name;
      button.style.left=pin.x+"px";
      button.style.top=pin.y+"px";
      button.setAttribute("aria-pressed",String(pin.selected));
      const detail = pin.name + " · " + metricNames[metric] + " " + valueText(pin.value) + " · 분석 기업 " + fmtNum(pin.n) + "곳";
      button.title=detail+" (지역 집계 핀; 기업 위치 아님)";
      button.setAttribute("aria-label",detail+" · 지역 상세 보기");
      const symbol = document.createElement("i");
      symbol.className = "ph ph-stack";
      symbol.setAttribute("aria-hidden","true");
      button.append(symbol,pin.label);
      pinLayer.appendChild(button);
    }
  }
  function schedulePins() {
    cancelAnimationFrame(pinFrame);
    pinFrame=requestAnimationFrame(renderPins);
  }
  // Initial dashboard view is hidden. Reposition when it becomes visible or resized.
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(schedulePins).observe(mapEl);
  const industryView=document.getElementById("v-industry");
  if (industryView && typeof MutationObserver !== "undefined")
    new MutationObserver(schedulePins).observe(industryView,{attributes:true,attributeFilter:["hidden"]});
  window.addEventListener("resize",schedulePins);
  pinMode.addEventListener("change",schedulePins);
  function exactLocation(row) {
    const point = locations?.[row.c];
    return point?.[0] === row.ad && Number.isFinite(point[1]) && Number.isFinite(point[2]) ? point : null;
  }
  function fitSelection() {
    if (!baseMap || initialBounds) return;
    const region = boundsByRegion.get(selected);
    const bounds = region ? window.L.latLngBounds(region.getSouthWest(), region.getNorthEast()) : countryBounds;
    if (region) {
      for (const row of pinStats.find(stat => stat.name === selected)?.rows || []) {
        const point = exactLocation(row);
        if (point) bounds.extend([point[1], point[2]]);
      }
    }
    baseMap.fitBounds(bounds, {padding:[24,24], animate:false, maxZoom:12});
  }
  function renderCompanies(focus) {
    if (!companyLayer) return;
    companyLayer.clearLayers();
    companyMarkers.clear();
    if (!focus) {
      pinHint.textContent = "시·도나 집계 핀을 누르면 해당 지역으로 확대되고 기업 본사 위치가 표시됩니다.";
      return;
    }
    const byPoint = new Map();
    let located = 0;
    for (const row of focus.rows) {
      const point = exactLocation(row);
      if (!point) continue;
      located++;
      const key = [point[1], point[2]].join(",");
      if (!byPoint.has(key)) byPoint.set(key, {point, rows:[]});
      byPoint.get(key).rows.push(row);
    }
    const markers = [];
    for (const {point, rows: companies} of byPoint.values()) {
      const names = companies.map(row => row.n).join(", ");
      const marker = window.L.marker([point[1], point[2]], {
        title:names, companyCount:companies.length,
        icon:window.L.divIcon({className:"sb-map-company-pin",
          html:companies.length > 1 ? String(companies.length) : '<i class="ph ph-buildings" aria-hidden="true"></i>',
          iconSize:[26,26], iconAnchor:[13,13]})
      });
      const popup = document.createElement("div");
      popup.className = "sb-map-company-popup";
      for (const row of companies) {
        const entry = document.createElement("div");
        const link = document.createElement("a");
        const params = new URLSearchParams(location.search);
        params.set("co", row.c);
        link.href = "?" + params + "#company";
        link.textContent = row.n;
        const address = document.createElement("p");
        address.textContent = row.ad.replace(/(?:\s+-|\s*&nbsp;?)\s*$/, "");
        entry.append(link, address);
        popup.appendChild(entry);
        companyMarkers.set(row.c, marker);
      }
      marker.bindPopup(popup);
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", names + " 본사 위치"));
      markers.push(marker);
    }
    if (companyLayer.addLayers) companyLayer.addLayers(markers);
    else markers.forEach(marker => companyLayer.addLayer(marker));
    const missing = focus.rows.length - located;
    pinHint.textContent = loadingLocations ? "기업 본사 위치를 불러오는 중…" :
      !locations ? "기업 본사 위치를 불러오지 못했습니다." :
      "본사 위치 " + fmtNum(located) + "곳 표시" + (missing ? " · 좌표 미확인 " + fmtNum(missing) + "곳" : "") +
      (located ? " · 숫자 핀은 가까운 본사를 묶어 표시합니다." : "");
  }
  async function loadCompanyLocations() {
    loadingLocations = true;
    try {
      const response = await fetch("data/geo/company-locations.json");
      if (!response.ok) throw new Error("HTTP " + response.status);
      locations = (await response.json()).locations;
    } catch {
      locations = null;
    } finally {
      loadingLocations = false;
      redraw();
      if (selected && locations) fitSelection();
    }
  }
  function redraw() {
    if (!loaded) return;
    const { groups, missing } = grouped();
    const stats = regionNames.map(n => ({name:n, rows:groups[n], v:metricValue(groups[n])}));
    pinStats = stats;
    const mx=Math.max(.01,...stats.map(r=>Math.abs(r.v||0)));
    svg.querySelectorAll("path[id]").forEach(p=>{
      const raw=p.id;
      const name=U.canonical(raw);
      const st=stats.find(s=>s.name===name);
      if (!st) { p.style.fill="#dfe6e2"; return; }
      p.style.fill=fillFor(st.v,mx,st.rows.length > 0);
      if (baseMap) p.style.fillOpacity = selected === name ? ".72" : ".45";
      p.classList.toggle("is-selected",selected===name);
      p.setAttribute("role","button");
      p.setAttribute("tabindex","0");
      p.setAttribute("aria-pressed",String(selected===name));
      p.setAttribute("aria-label",name+" "+metricNames[metric]+" "+valueText(st.v));
      p.dataset.region=name;
      let title=p.querySelector("title");
      if (!title) { title=document.createElementNS("http://www.w3.org/2000/svg","title"); p.prepend(title); }
      title.textContent=name+": "+valueText(st.v);
    });
    const mapped = rows.length - missing.length;
    const caps = U.capCoverage(rows.filter(r => U.provinceOf(r.ad)), marketList());
    coverage.textContent = "주소 확인 " + fmtNum(mapped) + " / 분석 " + fmtNum(rows.length) +
      "곳 · 소재지 미확인 " + fmtNum(missing.length) + "곳" +
      (metric === "cap" ? " · 시총 확인 " + fmtNum(caps.known) + " / 상장 " + fmtNum(caps.listed) +
      "곳" + (caps.unlisted ? " · 비상장 " + fmtNum(caps.unlisted) + "곳 제외" : "") : "");
    legend.textContent = metric === "growth"
      ? "청록: 성장 · 적색: 감소 · 회색: 미집계"
      : metric === "cap"
      ? "상장사 시가총액 합계(억원) · 진할수록 큼 · 회색: 미확인/해당 없음 · 네이버증권 " + marketAsOf() + " 수집"
      : "색이 진할수록 " + metricNames[metric] + "가 큼 · 회색: 0 또는 미집계";
    const yearEl = document.getElementById("sb-map-year");
    if (yearEl) yearEl.textContent = metric === "cap"
      ? "시총 " + marketAsOf() + " 수집 · 기업 표본 " + String(fy || "-") + "년 재무"
      : String(fy || "-") + "년 재무 · 본사 소재지 기준";
    const focus = selected ? stats.find(s=>s.name===selected) : null;
    renderCompanies(focus);
    const ranked = stats.filter(s => s.rows.length && (metric !== "cap" || s.v != null))
      .sort((a,b) => (b.v ?? -Infinity) - (a.v ?? -Infinity));
    const display = focus ? focus.rows.slice().sort((a,b) =>
      metric === "cap"
        ? (U.capOf(b, marketList()) ?? -1) - (U.capOf(a, marketList()) ?? -1)
        : b.s1 - a.s1) : [];
    const metricCaption = focus ? metricNames[metric] + ": " + valueText(focus.v)
      : metric === "cap" ? "시가총액 합계: " + valueText(metricValue(rows.filter(r => U.provinceOf(r.ad))))
      : "전국 현황";
    details.innerHTML =
      '<div class="sb-map-panel-title"><div><span class="sb-map-eyebrow">'+(selected?"선택 지역":"지역 순위")+'</span><h3>'+esc(selected||"전국 17개 시·도")+'</h3></div><strong>'+esc(metricCaption)+'</strong></div>'
      +(focus ?
        '<div class="sb-map-subinfo">해당 지역 분석 기업 ' + fmtNum(display.length) +
          '곳 · 본사 소재지 기준' +
          (metric === "cap" ? ' · 시총 확인 ' + fmtNum(U.capCoverage(display, marketList()).known) + '곳(상장사만 합산)' : '') +
          '</div>'+
        (display.length ? '<div class="sb-map-company-list">'+display.slice(0,10).map(r =>
          '<div class="sb-map-company-row"><a href="#company" data-co="' + esc(r.c) + '"><span><b>' + esc(r.n) +
          '</b><small>' + esc(r.kind) + (metric === "cap" && !r.l ? ' · 비상장' : '') +
          '</small></span><span>' + (metric === "cap" ? (U.capOf(r, marketList()) == null ? '시총 미확인' : money(U.capOf(r, marketList()))) : money(r.s1)) +
          '</span></a>' + (companyMarkers.has(r.c)
            ? '<button type="button" data-sb-company="' + esc(r.c) + '" title="지도에서 보기" aria-label="' + esc(r.n) +
              ' 본사 지도에서 보기"><i class="ph ph-map-pin" aria-hidden="true"></i></button>' : "") +
          '</div>').join("")+'</div>'+
          (display.length>10?'<p class="sb-map-fine">' + (metric === "cap" ? "시총 확인 기업 우선 상위 10곳만 표시" : "매출 상위 10곳만 표시") + '</p>':'') :
          '<p class="sb-map-no-data">이 지역은 현재 필터 조건에서 분석 가능한 기업이 없습니다.</p>')
        :
        '<div class="sb-map-ranks">'+ranked.slice(0,10).map((s,i)=>
          '<button type="button" data-sb-region="'+esc(s.name)+'"><span><em>'+String(i+1).padStart(2,"0")+'</em> '+esc(s.name)+'</span><strong>'+valueText(s.v)+'</strong></button>'
        ).join("")+'</div>'+(ranked.length===0?'<p class="sb-map-no-data">현재 조건에서 집계할 기업이 없습니다.</p>':'')
      );
    resetBtn.disabled=!selected;
    schedulePins();
  }
  function pick(name) {
    selected = selected === name ? "" : name;
    if (baseMap && selected && !locations && !loadingLocations) loadCompanyLocations();
    redraw();
    fitSelection();
  }
  metricSel.addEventListener("change",()=>{
    metric=metricSel.value; redraw();
  });
  resetBtn.addEventListener("click",()=>{selected="";redraw();fitSelection();});
  root.addEventListener("click",e=>{
    const company = e.target.closest("[data-sb-company]");
    if (company) {
      const marker = companyMarkers.get(company.dataset.sbCompany);
      if (!marker) return;
      mapEl.scrollIntoView({block:"nearest"});
      if (companyLayer.zoomToShowLayer) companyLayer.zoomToShowLayer(marker, () => marker.openPopup());
      else { baseMap.setView(marker.getLatLng(), 15); marker.openPopup(); }
      return;
    }
    const pin=e.target.closest("[data-sb-pin]");
    if(pin){
      pick(pin.dataset.sbPin);
      // On narrow screens the detail card sits below the map.
      if (!baseMap && window.innerWidth < 900 && typeof details.scrollIntoView === "function")
        details.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"nearest"});
      return;
    }
    const btn=e.target.closest("[data-sb-region]");
    if (btn) { pick(btn.dataset.sbRegion); return; }
    const path=e.target.closest("path[data-region]");
    if (path) pick(path.dataset.region);
  });
  root.addEventListener("keydown",e=>{
    const path=e.target.closest && e.target.closest("path[data-region]");
    if (!path) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); pick(path.dataset.region); return; }
    const directions = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1};
    if (Object.prototype.hasOwnProperty.call(directions, e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const paths=[...svg.querySelectorAll("path[data-region]")];
      const idx=paths.indexOf(path);
      const next=paths[(idx+directions[e.key]+paths.length)%paths.length];
      if (next) next.focus();
    }
  }, true);

  async function loadBaseMap() {
    const L = window.L;
    const response = await fetch("data/geo/korea-sido.geojson");
    if (!response.ok) throw new Error("HTTP " + response.status);
    const geo = await response.json();
    const names = geo.features.map(feature => U.canonical(feature.properties.title));
    if (names.length !== regionNames.length || names.some(name => !name) ||
        new Set(names).size !== regionNames.length) throw new Error("17개 시·도 경계 검증 실패");

    const canvas = document.createElement("div");
    canvas.className = "sb-map-canvas";
    canvas.setAttribute("aria-label", "도로와 지명이 표시된 대한민국 지도");
    mapEl.classList.add("has-basemap");
    mapEl.replaceChildren(canvas, pinLayer);
    baseMap = L.map(canvas, {
      scrollWheelZoom: false, zoomSnap: .25, minZoom: 5, maxZoom: 17
    }).setView([36.2, 127.8], 6);
    baseMap.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 17,
      attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap 기여자</a>'
    }).addTo(baseMap);
    companyLayer = L.markerClusterGroup ? L.markerClusterGroup({
      maxClusterRadius:30,showCoverageOnHover:false,
      iconCreateFunction(cluster) {
        const count = cluster.getAllChildMarkers().reduce((sum, marker) => sum + marker.options.companyCount, 0);
        return L.divIcon({className:"sb-map-company-pin sb-map-company-cluster",
          html:String(count), iconSize:[30,30], iconAnchor:[15,15]});
      }
    }) : L.layerGroup();
    companyLayer.addTo(baseMap);
    const renderer = L.svg({padding: .25}).addTo(baseMap);
    L.geoJSON(geo, {
      renderer,
      style: {className: "sb-map-province"},
      onEachFeature(feature, layer) {
        // Fit the largest part of the province and extend the view to any nearby company sites.
        const shape = feature.geometry;
        const polygons = shape.type === "MultiPolygon" ? shape.coordinates : [shape.coordinates];
        const boxes = polygons.map(polygon => L.latLngBounds(polygon[0].map(([lng, lat]) => [lat, lng])));
        const size = box => (box.getEast() - box.getWest()) * (box.getNorth() - box.getSouth());
        boundsByRegion.set(U.canonical(feature.properties.title),
          boxes.reduce((largest, box) => size(box) > size(largest) ? box : largest));
        layer.once("add", () => {
          const path = layer.getElement();
          path.id = feature.properties.title;
          svg = path.ownerSVGElement;
        });
      }
    }).addTo(baseMap);
    if (!svg) throw new Error("시·도 경계를 표시할 수 없습니다.");
    svg.setAttribute("aria-label", "대한민국 시·도별 기업 분포");
    svg.setAttribute("role", "group");
    // Fit the mainland, Jeju and the outlying east and west islands on first display.
    initialBounds = countryBounds;
    baseMap.on("movestart", () => { pinLayer.hidden = true; });
    baseMap.on("moveend", () => { pinLayer.hidden = false; schedulePins(); });
    loaded = true;
    redraw();
  }

  function loadOutline() {
    return fetch("data/geo/korea-sido.svg").then(r=>{
      if(!r.ok) throw new Error("HTTP "+r.status);
      return r.text();
    }).then(t=>{
      const doc = new DOMParser().parseFromString(t, "image/svg+xml");
      const original = doc.documentElement;
      const paths = [...original.querySelectorAll("path[id]")];
      const mapped = paths.map(p => U.canonical(p.id));
      if (original.localName !== "svg" || paths.length !== 17 ||
          mapped.some(n => !n) || new Set(mapped).size !== 17 ||
          paths.some(p => !p.getAttribute("d"))) {
        throw new Error("17개 시·도 경계 검증 실패");
      }
      // Import only a viewBox and geometry paths. Never inject upstream XML into the DOM.
      const ns = "http://www.w3.org/2000/svg";
      svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", original.getAttribute("viewBox") || "0 0 800 759");
      const g = document.createElementNS(ns, "g");
      paths.forEach(p => {
        const copy = document.createElementNS(ns, "path");
        copy.setAttribute("id", p.id);
        copy.setAttribute("d", p.getAttribute("d"));
        if (p.hasAttribute("fill-rule")) copy.setAttribute("fill-rule", p.getAttribute("fill-rule"));
        g.appendChild(copy);
      });
      svg.appendChild(g);
      svg.classList.add("sb-map-shape");
      svg.setAttribute("aria-label", "대한민국 시·도별 기업 분포");
      svg.setAttribute("role", "group");
      mapEl.replaceChildren(svg,pinLayer); loaded=true; redraw();
    });
  }

  const loadMap = window.L ? loadBaseMap().catch(() => {
    if (baseMap) baseMap.remove();
    baseMap = null;
    svg = null;
    companyLayer = null;
    mapEl.classList.remove("has-basemap");
    return loadOutline();
  }) : loadOutline();
  loadMap.catch(err=>{
    mapEl.textContent="지도를 불러오지 못했습니다: "+err.message;
    mapEl.classList.add("sb-map-error");
  });
  window.SobujangMap={
    render(nextRows,year) {
      rows=Array.isArray(nextRows)?nextRows:[];
      fy=year;
      redraw();
    },
    regionOf:groupOf
  };
})();
