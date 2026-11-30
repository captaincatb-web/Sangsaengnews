const assert = require("node:assert/strict");
const test = require("node:test");
const W = require("../site/workforce-flow-utils.js");
const U = require("../site/dashboard-map-utils.js");

test("same-quarter comparison one year apart", () => {
  const r = W.yearChange({ qe: { "'25.2Q": 100, "'25.4Q": 110, "'26.2Q": 120 } });
  assert.deepEqual(r, { from: 100, to: 120, period: "'25.2Q→'26.2Q" });
});

test("falls back to consecutive annual reports", () => {
  assert.deepEqual(W.yearChange({ y: [2023, 2024, 2025], e: [50, null, 40] }), null);
  assert.deepEqual(W.yearChange({ y: [2024, 2025], e: [50, 45] }), { from: 50, to: 45, period: "2024→2025" });
});

test("province totals and proportional flows", () => {
  const rows = [
    { c: "1", n: "A", ad: "경기도 화성시", qe: { "'25.2Q": 100, "'26.2Q": 160 } },
    { c: "2", n: "B", ad: "충청남도 천안시", qe: { "'25.2Q": 100, "'26.2Q": 70 } },
    { c: "3", n: "C", ad: "서울특별시 강남구", y: [2024, 2025], e: [200, 170] },
    { c: "4", n: "D", ad: "경기도 용인시" },
  ];
  const list = W.companies(rows, U.provinceOf);
  assert.equal(list.length, 3);
  const provs = W.provinces(list);
  assert.equal(provs[0].province, "경기도");
  assert.equal(provs[0].net, 60);
  const flows = W.flows(provs);
  assert.equal(flows.reduce((a, f) => a + f.value, 0), 60);
  assert.ok(flows.every((f) => f.to === "경기도"));
  assert.equal(W.arc([0, 0], [1, 1]).length, 25);
});

test("playback periods and fixed-end comparison", () => {
  const rows = [
    { qe: { "'24.2Q": 10, "'25.2Q": 12, "'25.4Q": 13, "'26.2Q": 11 } },
    { qe: { "'25.2Q": 5, "'26.2Q": 6 } },
  ];
  assert.deepEqual(W.periods(rows), ["'25.2Q", "'26.2Q"]);
  assert.deepEqual(W.yearChange(rows[0], "'25.2Q"), { from: 10, to: 12, period: "'24.2Q→'25.2Q" });
  assert.equal(W.yearChange(rows[1], "'25.2Q"), null);
});

test("diverging classes", () => {
  assert.deepEqual([0.2, 0.05, 0.02, 0.001, -0.02, -0.05, -0.2].map(W.classOf), [3, 2, 1, 0, -1, -2, -3]);
});

test("five-year annual history", () => {
  const rows = [
    { c: "1", n: "A", ad: "경기도 x", eh: { 2020: 100, 2021: 110, 2022: 120, 2023: 130, 2024: 140 }, y: [2025], e: [150] },
    { c: "2", n: "B", ad: "충청남도 x", eh: { 2021: 50, 2022: 45 }, y: [2023, 2024, 2025], e: [40, 38, 30] },
  ];
  assert.deepEqual(W.annual(rows[0])[2025], 150);
  assert.deepEqual(W.yearChange(rows[0], 2025, 5), { from: 100, to: 150, period: "2020→2025" });
  assert.equal(W.yearChange(rows[1], 2025, 5), null);
  assert.deepEqual(W.annualYears(rows, 1), [2021, 2022, 2023, 2024, 2025]);
  assert.deepEqual(W.annualYears(rows, 5), [2025]);
  assert.deepEqual(W.yearlyTotals(rows, [2021, 2025]), { companies: 2, totals: [160, 180] });
  assert.equal(W.companies(rows, () => "경기도", 2025, 5).length, 1);
});
