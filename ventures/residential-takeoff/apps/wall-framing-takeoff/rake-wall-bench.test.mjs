import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PITCHES, STOCK, WIDTHS, measure, pageRows, rakePlan, shortStock, studStep, steps, table, totals } from "./rake-wall-bench.mjs";
import { ftIn } from "./hip-rafter-bench.mjs";
import { layoutWall } from "../../../wall-framing-takeoff/engine.mjs";
import { layoutWall as paidLayoutWall } from "./engine.mjs";

const free = readFileSync(new URL("../../../wall-framing-takeoff/rake-wall-studs.html", import.meta.url), "utf8");
const paid = readFileSync(new URL("./rake-wall-studs.html", import.meta.url), "utf8");
const rows = table();

test("hand check: 28 ft gable end at 6:12, 8 ft eaves, 16 in centres", () => {
  const r = measure(28, 6);
  assert.equal(r.studs, 22);
  // corner stud: 92-5/8 precut + 1-1/2 in x 6/12 at its long point
  assert.equal(r.shortest, 92.625 + 0.75);
  // beside the peak: its high edge at 160-3/4 in, 80-3/8 in of rise
  assert.equal(r.longest, 92.625 + 80.375);
  assert.equal(ftIn(r.longest), `14' 5"`);
  assert.equal(r.peakRise, 84);
  // the sloped top and cap plates: 14 ft of run x sqrt(1.25), four of them
  assert.ok(Math.abs(r.slopedPlate - 4 * 168 * Math.sqrt(1.25)) < 1e-6);
  // every pair the solver cut sums to the same 23 ft 6 in
  const pairs = r.bars.filter((b) => b.cuts.length === 2).map((b) => b.cuts.reduce((s, c) => s + (c.length ?? c), 0));
  assert.deepEqual(new Set(pairs), new Set([282]));
});

test("the step table is the layout's own geometry", () => {
  assert.equal(studStep(6, 16), 8);
  for (const pitch of [3, 4, 5, 6, 7, 8, 9, 10, 12]) for (const spacing of [16, 24]) {
    const plan = rakePlan(28, pitch, spacing);
    const w = layoutWall(plan, plan.walls[0]);
    const studs = w.members.filter((m) => m.orient === "v").map((m) => m.length);
    // between the corner stud and the peak, consecutive studs differ by the step
    const half = studs.slice(1, Math.floor(studs.length / 2) - 1);
    for (let i = 1; i < half.length; i++) assert.ok(Math.abs(half[i] - half[i - 1] - studStep(pitch, spacing)) < 1e-9, `${pitch}:12 at ${spacing}`);
  }
  assert.equal(steps().length, 9);
});

test("the paid edition lays out the same gable walls", () => {
  for (const pitch of PITCHES) for (const w of WIDTHS) {
    const plan = rakePlan(w, pitch);
    const a = layoutWall(plan, plan.walls[0]), b = paidLayoutWall(plan, plan.walls[0]);
    assert.deepEqual(b.members.map((m) => [m.kind, m.x, m.length]), a.members.map((m) => [m.kind, m.x, m.length]));
  }
});

test("the three orders: tallest for all > one per stud >= paired, near the bound", () => {
  assert.equal(rows.length, 16);
  for (const r of rows) {
    assert.ok(r.tallest.feet > r.single.feet && r.paired.feet <= r.single.feet && r.paired.boards < r.single.boards);
    assert.ok(r.paired.feet >= r.studFeet && r.paired.feet - r.paired.bound <= 1 + 1e-9);
    assert.ok(STOCK.some((s) => s.length >= r.longest + 0.125));
  }
  const t = totals(rows);
  const p = (/** @type {number[]} */ a) => a.map((x) => (x * 100).toFixed(1));
  assert.deepEqual(p(t.tallestOver), ["24.5", "69.3"]);
  assert.deepEqual(p(t.singleOver), ["6.6", "9.5"]);
  assert.deepEqual(p(t.pairedOver), ["0.4", "4.8"]);
  assert.deepEqual([t.tallestFeet, t.singleFeet, t.pairedFeet, t.singleBoards, t.pairedBoards, t.proven], [6614, 4898, 4646, 376, 265, 15]);
  const s16 = shortStock(192, rows), s20 = shortStock(240, rows);
  assert.deepEqual([s16.walls, s16.single, s16.paired], [8, 2076, 2060]);
  assert.deepEqual([s20.walls, s20.single, s20.paired], [14, 4050, 3894]);
});

test("both editions serve the same page, and it quotes the bench", () => {
  const strip = (/** @type {string} */ s) => s.replace(/<nav class="more-tools"[\s\S]*?<\/nav>/, "");
  assert.equal(strip(paid), strip(free));
  const { stepRows, studRows, benchRows } = pageRows();
  for (const row of [...stepRows, ...studRows, ...benchRows]) assert.ok(free.includes(row), row);
  assert.match(free, /24\.5% to 69\.3% more than the studs' length/);
  assert.match(free, /265 boards instead of 376/);
  assert.match(free, /2,060 ft against 2,076 one per stud, 0\.8% less/);
  assert.match(free, /<link rel="canonical" href="\.\/rake-wall-studs\.html">/);
  assert.match(free, /No warranty/);
  const desc = free.match(/<meta name="description" content="([^"]*)"/);
  assert.ok(desc && desc[1].length <= 160);
});
