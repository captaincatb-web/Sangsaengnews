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

  const qkey = (label) => label.replace(QRE, "$1$2");
  const prevLabel = (label) => {
    const m = label.match(QRE);
    return "'" + String(Number(m[1]) - 1).padStart(2, "0") + "." + m[2] + "Q";
  };

  /** 회사 1곳의 1년 임직원 증감. end(예: "'26.2Q")를 주면 그 시점과 1년 전을 비교한다.
   *  주지 않으면 가장 최근 같은 분기끼리(반기·사업보고서) 비교하고, 없으면 연간 사업보고서 두 해를 비교한다. */
  /** 연간 임직원 수 {결산연도: 명} — 최근 6개년 기록(eh)과 실적 연도(y·e)를 합친다 */
  function annual(row) {
    const out = {};
    const eh = (row && row.eh) || {};
    for (const k of Object.keys(eh)) if (Number(eh[k]) > 0) out[Number(k)] = Number(eh[k]);
    const years = (row && row.y) || [], emp = (row && row.e) || [];
    years.forEach((y, i) => { if (Number(emp[i]) > 0) out[Number(y)] = Number(emp[i]); });
    return out;
  }

  /** 연간 비교 끝 연도 목록: span 년 전 값이 함께 있는 회사가 가장 많은 해의 minShare 이상인 해 (오래된 순) */
  function annualYears(rows, span, minShare) {
    const count = {};
    for (const row of rows || []) {
      const a = annual(row);
      for (const y of Object.keys(a)) if (a[Number(y) - (span || 1)]) count[y] = (count[y] || 0) + 1;
    }
    const top = Math.max(0, ...Object.values(count));
    return Object.keys(count).map(Number).filter((y) => count[y] >= top * (minShare == null ? 0.3 : minShare)).sort((a, b) => a - b);
  }

  /** 연도별 합계: 모든 해에 값이 있는 회사만 더해 같은 회사끼리 비교한다 */
  function yearlyTotals(rows, years) {
    const keep = (rows || []).map(annual).filter((a) => years.every((y) => a[y]));
    return { companies: keep.length, totals: years.map((y) => keep.reduce((t, a) => t + a[y], 0)) };
  }

  function yearChange(row, end, span) {
    const qe = (row && row.qe) || {};
    if (typeof end === "number") {
      const a = annual(row), from = a[end - (span || 1)], to = a[end];
      return from && to ? { from, to, period: String(end - (span || 1)) + "→" + String(end) } : null;
    }
    if (end) {
      const prev = prevLabel(end);
      return qe[end] > 0 && qe[prev] > 0 ? { from: qe[prev], to: qe[end], period: prev + "→" + end } : null;
    }
    const labels = Object.keys(qe).filter((k) => QRE.test(k) && Number(qe[k]) > 0).sort((a, b) => qkey(a).localeCompare(qkey(b)));
    for (let i = labels.length - 1; i >= 0; i--) {
      const prev = prevLabel(labels[i]);
      if (qe[prev] > 0) return { from: qe[prev], to: qe[labels[i]], period: prev + "→" + labels[i] };
    }
    const years = (row && row.y) || [], emp = (row && row.e) || [];
    const pairs = years.map((y, i) => [y, emp[i]]).filter((p) => Number(p[1]) > 0);
    if (pairs.length >= 2) {
      const [a, b] = pairs.slice(-2);
      if (b[0] - a[0] === 1) return { from: a[1], to: b[1], period: String(a[0]) + "→" + String(b[0]) };
    }
    return null;
  }

  /** 재생용 비교 시점: 1년 전 값이 함께 있는 회사가 가장 많은 시점의 minShare 이상인 분기 라벨 (오래된 순) */
  function periods(rows, minShare) {
    const count = {};
    for (const row of rows || []) {
      const qe = (row && row.qe) || {};
      for (const k of Object.keys(qe)) if (QRE.test(k) && qe[k] > 0 && qe[prevLabel(k)] > 0) count[k] = (count[k] || 0) + 1;
    }
    const top = Math.max(0, ...Object.values(count));
    return Object.keys(count).filter((k) => count[k] >= top * (minShare == null ? 0.3 : minShare)).sort((a, b) => qkey(a).localeCompare(qkey(b)));
  }

  /** rows: COMPANY_FINANCIALS, provinceOf: 주소 → 시·도 */
  function companies(rows, provinceOf, end, span) {
    const out = [];
    for (const row of rows || []) {
      const ch = yearChange(row, end, span);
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

  /** 발산 색 계급: 증가(빨강) ↔ 변화 없음(회색) ↔ 감소(파랑). 반환: -3..3 */
  function classOf(rate) {
    const a = Math.abs(rate), k = a >= 0.1 ? 3 : a >= 0.04 ? 2 : a >= 0.01 ? 1 : 0;
    return rate < 0 ? -k : k;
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

  return { CENTERS, annual, annualYears, yearlyTotals, yearChange, periods, companies, provinces, flows, classOf, arc, mainPeriod };
});
