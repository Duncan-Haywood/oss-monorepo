// Pins every figure how-many-roofing-nails.html quotes to roofing-nails-bench.mjs: a change to the
// shingle layout or roof.mjs's nail order that moves a count fails here, and so does a page that
// drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENGINE, SHINGLES, nail, pageSummaryRows, pageWorkedRows, pieceNails, summary, table } from "./roofing-nails-bench.mjs";
import { layoutRoof, sampleRoof } from "./roof.mjs";
import { samplePlan } from "./engine.mjs";

const html = readFileSync(new URL("./how-many-roofing-nails.html", import.meta.url), "utf8");
const rows = table();

/** The sample plan's boards plus 20 to 32 ft lengths, so long hip rafters lay out (as shingle-bench.test.mjs). */
function benchPlan() {
  const plan = samplePlan();
  const sizes = [...new Set(plan.stock.map((s) => s.size))];
  return { ...plan, stock: [...plan.stock, ...sizes.flatMap((size) => [240, 288, 384].map((length) => ({ size, length, price: 30 })))] };
}

test("shingles a square by hand: 80 three-tab, 65 laminated; 320 is 3-tab at 4 nails", () => {
  const per = (/** @type {{ length: number, exposure: number }} */ s) => 14400 / (s.length * s.exposure);
  assert.equal(per(SHINGLES.threeTab), 80);
  assert.ok(Math.abs(per(SHINGLES.laminated) - 65.02) < 0.01);
  assert.equal(per(SHINGLES.threeTab) * 4, ENGINE.nailsPerSquare);
});

test("a cut piece's nails: its share by length, rounded up, at least 2", () => {
  assert.equal(pieceNails(39.375, 39.375, 6), 6);
  assert.equal(pieceNails(20, 39.375, 6), 4); // 3.05
  assert.equal(pieceNails(20, 39.375, 4), 3); // 2.03
  assert.equal(pieceNails(6, 39.375, 6), 2); // 0.91, floor of 2
});

test("roof.mjs's default roofing nails are the bench's '320 a square + waste' on every roof", () => {
  const plan = benchPlan();
  for (const r of rows.filter((x) => x.kind === "laminated" && x.n === 4)) {
    const l = /** @type {any} */ (layoutRoof({ ...sampleRoof(), width: r.w * 12, length: r.len * 12, pitch: r.pitch, overhang: 12, gableOverhang: 12, shape: r.shape }, plan));
    assert.ok(l.ok, `${r.w} x ${r.len} at ${r.pitch}, ${r.shape}: ${l.errors?.[0]}`);
    assert.equal(l.roofing.nails, r.engine, `${r.w} x ${r.len} at ${r.pitch}, ${r.shape}`);
    assert.equal(l.roofing.assumptions.nailsPerLb, ENGINE.nailsPerLb);
  }
});

test("the page's tables equal the bench", () => {
  for (const row of [...pageSummaryRows(rows), ...pageWorkedRows()]) assert.ok(html.includes(row), row);
});

test("the page's claims: waste covers the laid count; 320 fits 3-tab at 4 only; pitch moves little", () => {
  // shingles a square x nails x the takeoff's waste is never under the laid count (the advice on the page)
  for (const r of rows) assert.ok(Math.ceil(r.areaRule * ENGINE.waste[r.shape]) >= r.nails, `${r.kind} ${r.n} ${r.shape} ${r.w}x${r.len}@${r.pitch}`);
  const s = Object.fromEntries(summary(rows).map((x) => [`${x.kind}${x.n}${x.shape}`, x]));
  const pct = (/** @type {number} */ x) => (x * 100).toFixed(1);
  assert.deepEqual([pct(s.threeTab4gable.over.min), pct(s.threeTab4hip.over.max)], ["5.9", "9.7"]);
  assert.deepEqual([pct(s.laminated4gable.over.min), pct(s.laminated4hip.over.max)], ["27.5", "34.3"]);
  assert.deepEqual([pct(-s.laminated6hip.over.max), pct(-s.laminated6gable.over.min)], ["9.0", "13.6"]);
  assert.deepEqual([pct(-s.threeTab6hip.over.max), pct(-s.threeTab6gable.over.min)], ["25.8", "28.6"]);
  for (const k of ["laminated6gable", "laminated6hip", "threeTab6gable", "threeTab6hip"]) assert.equal(s[k].engineShort, 16);
  for (const k of ["laminated4gable", "laminated4hip", "threeTab4gable", "threeTab4hip"]) assert.equal(s[k].engineShort, 0);
  const gables = summary(rows).filter((x) => x.shape === "gable"), hips = summary(rows).filter((x) => x.shape === "hip");
  assert.deepEqual([pct(Math.min(...gables.map((x) => x.overArea.min))), pct(Math.max(...gables.map((x) => x.overArea.max)))], ["0.3", "6.2"]);
  assert.deepEqual([pct(Math.min(...hips.map((x) => x.overArea.min))), pct(Math.max(...hips.map((x) => x.overArea.max)))], ["3.3", "9.9"]);
  // hip minus gable, nails a square laid, same roof
  const diffs = [];
  for (const g of rows.filter((r) => r.shape === "gable")) {
    const h = rows.find((r) => r.shape === "hip" && r.kind === g.kind && r.n === g.n && r.w === g.w && r.pitch === g.pitch);
    diffs.push(/** @type {any} */ (h).perSquare - g.perSquare);
  }
  assert.deepEqual([Math.floor(Math.min(...diffs)), Math.round(Math.max(...diffs))], [7, 23]);
  // one house, four pitches: nails a square within 10
  for (const kind of ["laminated", "threeTab"]) for (const n of [4, 6]) for (const shape of ["gable", "hip"]) for (const w of [24, 28, 32, 36]) {
    const ps = rows.filter((r) => r.kind === kind && r.n === n && r.shape === shape && r.w === w).map((r) => Math.round(r.perSquare));
    assert.ok(Math.max(...ps) - Math.min(...ps) <= 10, `${kind} ${n} ${shape} ${w}`);
  }
  // the worked roof: surface, hip over gable 3 to 5%
  const worked = nail(28, 40, 6, "gable", "laminated", 4);
  assert.equal(Math.round(worked.area), 1409);
  for (const kind of /** @type {const} */ (["laminated", "threeTab"])) for (const n of [4, 6]) {
    const up = nail(28, 40, 6, "hip", kind, n).nails / nail(28, 40, 6, "gable", kind, n).nails - 1;
    assert.ok(up >= 0.03 && up <= 0.05, `${kind} ${n}: ${up}`);
  }
  // the typed rates the page recommends cover the laid count with the default waste
  for (const [kind, n, rate] of /** @type {const} */ ([["laminated", 4, 260], ["laminated", 6, 390], ["threeTab", 6, 480]]))
    for (const r of rows.filter((x) => x.kind === kind && x.n === n)) assert.ok(Math.ceil(r.squares * ENGINE.waste[r.shape] * rate) >= r.nails);
});
