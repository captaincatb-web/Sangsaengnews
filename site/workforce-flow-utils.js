/* 인력 이동 흐름: 회사별 임직원 수 1년 증감 → 시·도 순증감 → 추정 흐름. 순수 계산만 (테스트 가능). */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.WorkforceFlow = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  // 시·도 대표 좌표 (도청·시청 부근, 흐름 선의 시작·끝점)
  const CENTERS = {
    "서울특별시": [37.5665, 126.978], "부산광역시": [35.1796, 129.0756], "대구광역시": [35.8714, 128.6014],
    "인천광역시": [37.4563, 126.7052], "광주광역시": [35.1595, 126.8526], "대전광역시": [36.3504, 127.3845],
    "울산광역시": [35.5384, 129.3114], "세종특별자치시": [36.48, 127.289], "경기도": [37.2752, 127.0095],
    "강원특별자치도": [37.8228, 128.1555], "충청북도": [36.6357, 127.4917], "충청남도": [36.5184, 126.8],
    "전북특별자치도": [35.8242, 127.148], "전라남도": [34.8161, 126.4629], "경상북도": [36.4919, 128.8889],
    "경상남도": [35.4606, 128.2132], "제주특별자치도": [33.4996, 126.5312],
  };
  const QRE = /^'(\d\d)\.(\d)Q$/;

  /** 회사 1곳의 최근 1년 임직원 증감. 같은 분기끼리(반기·사업보고서) 비교하고, 없으면 연간 사업보고서 두 해를 비교한다. */
  function yearChange(row) {
    const qe = row && row.qe;
    if (qe && typeof qe === "object") {
      const labels = Object.keys(qe).filter((k) => QRE.test(k) && Number(qe[k]) > 0)
        .sort((a, b) => a.replace(QRE, "$1$2").localeCompare(b.replace(QRE, "$1$2")));
      for (let i = labels.length - 1; i >= 0; i--) {
        const m = labels[i].match(QRE);
        const prev = "'" + String(Number(m[1]) - 1).padStart(2, "0") + "." + m[2] + "Q";
        if (qe[prev] > 0) return { from: qe[prev], to: qe[labels[i]], period: prev + "→" + labels[i] };
      }
    }
    const years = (row && row.y) || [], emp = (row && row.e) || [];
    const pairs = years.map((y, i) => [y, emp[i]]).filter((p) => Number(p[1]) > 0);
    if (pairs.length >= 2) {
      const [a, b] = pairs.slice(-2);
      if (b[0] - a[0] === 1) return { from: a[1], to: b[1], period: String(a[0]) + "→" + String(b[0]) };
    }
    return null;
  }

  /** rows: COMPANY_FINANCIALS, provinceOf: 주소 → 시·도 */
  function companies(rows, provinceOf) {
    const out = [];
    for (const row of rows || []) {
      const ch = yearChange(row);
      if (!ch) continue;
      const delta = ch.to - ch.from;
      out.push({ code: row.c, name: row.n, province: provinceOf(row.ad) || null, from: ch.from, to: ch.to,
        delta, rate: ch.from ? delta / ch.from : 0, period: ch.period });
    }
    return out;
  }

  function provinces(list) {
    const by = {};
    for (const c of list) {
      if (!c.province) continue;
      const p = by[c.province] || (by[c.province] = { province: c.province, from: 0, to: 0, up: 0, down: 0, gain: 0, loss: 0, n: 0 });
      p.from += c.from; p.to += c.to; p.n += 1;
      if (c.delta > 0) { p.up += 1; p.gain += c.delta; }
      if (c.delta < 0) { p.down += 1; p.loss -= c.delta; }
    }
    return Object.values(by).map((p) => ({ ...p, net: p.to - p.from, rate: p.from ? (p.to - p.from) / p.from : 0 }))
      .sort((a, b) => b.net - a.net);
  }

  /** 순감소 시·도 → 순증가 시·도로 비례 배분한 추정 흐름 (실제 이직 경로가 아님) */
  function flows(provs, limit) {
    const losers = provs.filter((p) => p.net < 0), gainers = provs.filter((p) => p.net > 0);
    const sumL = losers.reduce((a, p) => a - p.net, 0), sumG = gainers.reduce((a, p) => a + p.net, 0);
    const scale = Math.max(sumL, sumG);
    const out = [];
    if (!scale) return out;
    for (const l of losers) for (const g of gainers) {
      const v = Math.round((-l.net) * g.net / scale);
      if (v > 0) out.push({ from: l.province, to: g.province, value: v });
    }
    return out.sort((a, b) => b.value - a.value).slice(0, limit || 12);
  }

  /** 두 점 사이 휘어진 선(이차 베지어)의 점 목록 */
  function arc(a, b, steps) {
    const n = steps || 24;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const c = [mx - dy * 0.25, my + dx * 0.25];
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      pts.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
    }
    return pts;
  }

  function mainPeriod(list) {
    const count = {};
    for (const c of list) count[c.period] = (count[c.period] || 0) + 1;
    return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || "";
  }

  return { CENTERS, yearChange, companies, provinces, flows, arc, mainPeriod };
});
