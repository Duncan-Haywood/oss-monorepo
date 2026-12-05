import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CASES, PITCHES, WIDTHS, benchPlan, benchRoof, measure, pageRows, table, totals, worked } from "./gable-overhang-bench.mjs";
import { layoutRoof, roofCuts } from "../../../wall-framing-takeoff/roof.mjs";
import { layoutRoof as paidLayoutRoof, roofCuts as paidRoofCuts } from "./roof.mjs";

const free = readFileSync(new URL("../../../wall-framing-takeoff/gable-overhang-framing.html", import.meta.url), "utf8");
const paid = readFileSync(new URL("./gable-overhang-framing.html", import.meta.url), "utf8");
const rows = table();

test("hand check: 28 x 40 ft at 6:12, 12 in rake, ladder", () => {
  const m = measure(28, 6, 12, "ladder");
  // common rafter: (168 - 3/4 + 12) x sqrt(1 + (6/12)^2) = 200.408, 200-7/16 to the sixteenth
  assert.equal(m.barge, 200.4375);
  assert.equal(m.barges, 4); // two gable ends, two planes
  assert.equal(m.perBarge, Math.floor(200.4375 / 24) + 1);
  assert.equal(m.perBarge, 9);
  assert.equal(m.blocks, 36);
  assert.equal(m.blockLength, 10.5); // 12 - 1-1/2 barge
  assert.equal(m.blockSize, "2x8");
  assert.ok(Math.abs(m.pieceFeet - (4 * 200.4375 + 36 * 10.5) / 12) < 1e-9);
  // only the barges are new boards: the blocks come out of the rafters' offcuts
  assert.equal(m.boardsAdded, 4);
});

test("hand check: lookouts reach back to the first rafter at least twice their cantilever in", () => {
  // 16 in centres from the gable wall: rafter faces at 15-1/4, 31-1/4 and 47-1/4 in. A 12 in rake cantilevers
  // 10-1/2 in past the wall (needs 21 in back), a 24 in rake 22-1/2 in (needs 45 in back).
  const a = measure(28, 6, 12, "lookouts"), b = measure(28, 6, 24, "lookouts");
  assert.equal(a.backTo, 31.25);
  assert.equal(a.blockLength, 12 - 1.5 + 31.25);
  assert.equal(b.backTo, 47.25);
  assert.equal(b.blockLength, 24 - 1.5 + 47.25);
  assert.equal(b.blockSize, "2x4");
});

test("the paid edition frames the same rakes", () => {
  for (const pitch of PITCHES) for (const w of WIDTHS) for (const [rake, method] of CASES) {
    const r = benchRoof(w, pitch, rake, method), p = benchPlan();
    const a = roofCuts(layoutRoof(r, p)), b = paidRoofCuts(paidLayoutRoof(r, p));
    const pick = (/** @type {any[]} */ cs) => cs.filter((c) => /barge|rake/.test(c.kind)).map((c) => [c.kind, c.size, c.length, c.qty]);
    assert.deepEqual(pick(b), pick(a), `${w} ft at ${pitch}:12, ${rake} in ${method}`);
  }
});

test("the bench: ladder blocks from offcuts, lookouts dearer, rake never free", () => {
  assert.equal(rows.length, 12);
  for (const r of rows) for (const m of r.cases) {
    assert.ok(m.boardsAdded >= m.barges, "at least the barges are new boards");
    assert.ok(m.feetAdded > 0);
  }
  for (const r of rows) assert.ok(r.cases[2].feetAdded > r.cases[1].feetAdded, "lookouts buy more than a ladder at 24 in");
  const t = totals(rows);
  const p = (/** @type {number[]} */ a) => a.map((x) => (x * 100).toFixed(1));
  assert.deepEqual(p(t.cases[0].share), ["3.1", "4.8"]);
  assert.deepEqual(p(t.cases[1].share), ["3.3", "6.8"]);
  assert.deepEqual(p(t.cases[2].share), ["9.9", "12.9"]);
  assert.deepEqual(t.cases[0].feetAdded, [64, 116]);
  assert.deepEqual(t.cases[1].feetAdded, [96, 190]);
  assert.deepEqual(t.cases[2].feetAdded, [192, 372]);
  assert.equal(t.cases[0].onlyBarges, 8);
  assert.deepEqual(t.cases[0].bought.map((x) => x.toFixed(2)), ["0.72", "1.03"]);
  assert.deepEqual(t.lookoutExtra, [80, 252]);
  // the worked roof: up to 16 in the ladder adds only the barges
  assert.deepEqual(worked().filter((m) => m.method === "ladder").map((m) => [m.rake, m.boardsAdded, m.feetAdded]), [[6, 4, 72], [12, 4, 72], [16, 4, 72], [24, 13, 144]]);
});

test("both editions serve the same page, and it quotes the bench", () => {
  const strip = (/** @type {string} */ s) => s.replace(/<nav class="more-tools"[\s\S]*?<\/nav>/, "");
  assert.equal(strip(paid), strip(free));
  const { workedRows, benchRows } = pageRows();
  for (const row of [...workedRows, ...benchRows]) assert.ok(free.includes(row), row);
  assert.match(free, /A 12 in ladder added 3\.1% to 4\.8% to the roof framing lumber<\/strong> \(64 to 116 lineal feet\)/);
  assert.match(free, /On 8 of the 12 roofs the only new boards were the 4 barges/);
  assert.match(free, /192 to 372 ft \(9\.9% to 12\.9%\) against 96 to 190 ft for a ladder \(3\.3% to 6\.8%\), 80 to 252 ft more/);
  assert.match(free, /0\.72 to 1\.03 ft of lumber bought/);
  assert.match(free, /<link rel="canonical" href="\.\/gable-overhang-framing\.html">/);
  assert.match(free, /No warranty/);
  const desc = free.match(/<meta name="description" content="([^"]*)"/);
  assert.ok(desc && desc[1].length <= 160);
  const title = free.match(/<title>([^<]*)<\/title>/);
  assert.ok(title && title[1].length <= 70);
});
