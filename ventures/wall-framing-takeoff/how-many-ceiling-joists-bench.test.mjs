// Pins every figure how-many-ceiling-joists.html quotes to how-many-ceiling-joists-bench.mjs: a change to
// roof.mjs that moves a count, a piece or a board fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { benchPlan } from "./how-many-rafters-bench.mjs";
import { sweep, engineJoists, widthRow, bearingRow, orders, pageRows, WIDTHS } from "./how-many-ceiling-joists-bench.mjs";

const html = readFileSync(new URL("./how-many-ceiling-joists.html", import.meta.url), "utf8");
const plan = benchPlan();

test("a joist line beside each rafter pair: 31 on a 40 ft house at 16 in, never more than the rule", () => {
  assert.equal(engineJoists(480, 16, plan), 31);
  assert.equal(engineJoists(484, 16, plan), 31); // the mark 4 in from the far end is left out
  for (const s of [16, 24]) {
    const r = sweep(s, plan);
    assert.equal(r.under, 0);
    assert.equal(r.match + r.over, 481);
  }
  for (const row of pageRows(plan).sweepRows) assert.ok(html.includes(row), row);
  const s16 = sweep(16, plan);
  assert.ok(html.includes(`at 16 in it matched on ${s16.match} of 481 lengths and was one joist over on the other ${s16.over}`));
});

test("a lapped piece is half the width plus 3 in, and on 28, 32, 36 and 40 ft it takes the next board up", () => {
  const w28 = widthRow(28, plan);
  assert.equal(w28.pieces, 2);
  assert.equal(w28.piece, 171); // 14 ft 3 in
  assert.equal(w28.boardFt, 16);
  assert.equal(w28.feet, 32);
  assert.equal(widthRow(24, plan).pieces, 1);
  const over4 = WIDTHS.filter((w) => w >= 26 && widthRow(w, plan).over === 4);
  assert.deepEqual(over4, [28, 32, 36, 40]);
  assert.ok(html.includes(`On ${over4.length} of the 8 lapped widths here the centred line buys 4 ft more than the width`));
  for (const w of over4) assert.equal(bearingRow(w, plan).best, w + 2);
  for (const w of [26, 30, 34, 38]) { const b = bearingRow(w, plan); assert.equal(b.best, b.centred); }
  for (const row of pageRows(plan).widthRows) assert.ok(html.includes(row), row);
});

test("the order table and its totals equal the benchmark", () => {
  for (const row of pageRows(plan).orderRows) assert.ok(html.includes(row), row);
  const o = orders(plan);
  assert.equal(o.length, 8);
  for (const x of o) assert.equal(x.pieces, x.wFt > 24 ? 2 * x.rule : x.rule);
  const sum = (/** @type {number} */ sp, /** @type {"feet" | "widthFeet"} */ k) => o.filter((x) => x.spacing === sp).reduce((t, x) => t + x[k], 0);
  assert.equal(sum(16, "feet"), 4836);
  assert.equal(sum(16, "widthFeet"), 4380);
  assert.ok(html.includes("The lap cost 456 ft of 2x6 at 16 in</strong> (4,836 ft bought against 4,380 ft of lines x width), and 308 ft at 24 in (3,268 against 2,960)"));
  assert.equal(html.split("took 4,836 ft of 2x6 at 16 in where width times joist lines is 4,380").length - 1, 2); // FAQ and FAQ schema
});
