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
