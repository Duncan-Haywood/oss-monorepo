// Pins every figure how-many-rafters.html quotes to how-many-rafters-bench.mjs: a change to roof.mjs
// that moves a count or a length fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { benchPlan, sweep, SPACINGS, rulePairs, enginePairs, chartCell, shortBoards, orders, pageRows, ftIn } from "./how-many-rafters-bench.mjs";

const html = readFileSync(new URL("./how-many-rafters.html", import.meta.url), "utf8");
const plan = benchPlan();

test("the rule is length / spacing rounded up plus one, and the layout drops a mark within 5-1/4 in of the end rafter", () => {
  assert.equal(rulePairs(480, 16), 31);
  assert.equal(enginePairs(480, 16, plan), 31);
  // 40 ft 4 in: the 31st mark is 4 in from the far end, so the layout leaves it out
  assert.equal(rulePairs(484, 16), 32);
  assert.equal(enginePairs(484, 16, plan), 31);
  // 40 ft 6 in: 6 in past, the mark is kept
  assert.equal(enginePairs(486, 16, plan), 32);
});

test("the sweep table equals the benchmark, and the rule is never under or more than one pair over", () => {
  const rows = pageRows(plan);
  for (const row of rows.sweepRows) assert.ok(html.includes(row), row);
  for (const s of SPACINGS) {
    const r = sweep(s, plan);
    assert.equal(r.under, 0);
    assert.equal(r.maxOver, 1);
    assert.deepEqual(r.past, s === 19.2 ? [0.2, 5.2] : [1, 5]);
  }
  const s16 = sweep(16, plan);
  assert.ok(html.includes(`at 16 in it matched on ${s16.match} of 481 lengths and was one pair over on the other ${s16.over}`));
  assert.ok(html.includes("on lengths 1 to 5 in (0.2 to 5.2 in at 19.2 in) past a multiple"));
});

test("the length chart and the short-board count equal the benchmark", () => {
  const rows = pageRows(plan);
  for (const row of rows.chartRows) assert.ok(html.includes(row), row);
  const sb = shortBoards(plan);
  assert.equal(html.split(`${sb.short} of the ${sb.cells}`).length - 1, 3); // body, FAQ, FAQ schema
  const c = chartCell(28, 6, plan);
  assert.equal(ftIn(c.length), `16' 8-7/16"`);
  assert.equal(c.board, 216);
  assert.equal(c.naiveBoard, 192);
  assert.equal(ftIn(c.naive), `15' 7-13/16"`);
  assert.ok(html.includes(`it says 15 ft 7-13/16 in and a 16 footer, where the rafter is 16 ft 8-7/16 in and needs an 18`));
});

test("the order table and its summary equal the benchmark", () => {
  const rows = pageRows(plan);
  for (const row of rows.orderRows) assert.ok(html.includes(row), row);
  const o = orders(plan);
  assert.equal(o.length, 12);
  for (const x of o) {
    assert.equal(x.rule, x.rafters);
    assert.equal(x.barges, 4);
    assert.ok([0, 4].includes(x.boards - x.rafters - x.barges));
  }
  const free = o.filter((x) => x.boards === x.rafters + x.barges).length;
  assert.ok(html.includes(`out of the rafters' offcuts on ${free} of the 12 roofs</strong>; on the other ${12 - free} they took 4 boards more`));
  assert.ok(html.includes(`that is ${o.reduce((t, x) => t + x.boards, 0)} boards against ${o.reduce((t, x) => t + x.rafters + x.barges, 0)} for rafters and barges alone`));
});
