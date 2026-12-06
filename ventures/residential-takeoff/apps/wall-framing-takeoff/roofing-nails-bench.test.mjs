import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOUSES, PITCHES, SHINGLES, flatSquare, nailRoof, pieceNails, summary, table } from "./roofing-nails-bench.mjs";
import { count } from "./shingle-bench.mjs";
import { layoutRoof, sampleRoof } from "./roof.mjs";
import { samplePlan } from "./engine.mjs";

const html = readFileSync(new URL("./how-many-roofing-nails.html", import.meta.url), "utf8");
const rows = table();

/** The sample plan's boards plus 20 to 32 ft lengths, so long hip rafters lay out. */
function benchPlan() {
  const plan = samplePlan();
  const sizes = [...new Set(plan.stock.map((s) => s.size))];
  return { ...plan, stock: [...plan.stock, ...sizes.flatMap((size) => [240, 288, 384].map((length) => ({ size, length, price: 30 })))] };
}
const roof = (/** @type {any} */ r, /** @type {"gable"|"hip"} */ shape) =>
  /** @type {any} */ (layoutRoof({ ...sampleRoof(), width: r.w * 12, length: r.len * 12, pitch: r.pitch, overhang: 12, gableOverhang: 12, shape }, benchPlan()));

test("hand check: nails in a whole shingle and in cut pieces", () => {
  // 39-3/8 in, 4 nails: 1 in from each end, 12-11/24 in apart.
  assert.equal(pieceNails(39.375, 39.375, 4), 4);
  assert.equal(pieceNails(39.375, 39.375, 6), 6);
  assert.equal(pieceNails(2, 39.375, 4), 1);
  assert.equal(pieceNails(3, 39.375, 4), 2);
  assert.equal(pieceNails(2 + 12.79, 39.375, 4), 3); // one spacing past the two end nails
  assert.equal(pieceNails(39, 39.375, 4), 4);
  // 100 sq ft / (39.375 x 5.625 in) = 65.0 shingles; three-tab 36 x 5 = 80.
  assert.ok(Math.abs(flatSquare(SHINGLES.laminated, 4) - 260.1) < 0.1);
  assert.equal(flatSquare(SHINGLES.threeTab, 4), 320);
});

test("the pieces nailed are shingle-bench.mjs's pieces, so the shingle count agrees", () => {
  for (const r of rows.slice(0, 4)) for (const shape of /** @type {const} */ (["gable", "hip"])) {
    const n = nailRoof(r.w, r.len, r.pitch, shape, 4);
    const c = count(r.w, r.len, r.pitch, shape, false);
    assert.equal(n.whole + n.cut, c.shingles);
    assert.equal(n.cut, c.endPieces);
  }
});

test("the rule the page quotes is roof.mjs's roofing nail count (320 a square, its waste)", () => {
  assert.equal(rows.length, HOUSES.length * PITCHES.length);
  for (const r of rows) for (const shape of /** @type {const} */ (["gable", "hip"])) {
    const l = roof(r, shape);
    assert.ok(l.ok, l.errors?.[0]);
    assert.ok(Math.abs(l.roofing.squares * 100 - r[shape].laminated.four.area) < 0.01);
    assert.equal(l.roofing.nails, r[shape].laminated.four.rule);
  }
});

test("findings the page states", () => {
  const s = summary(rows);
  const get = (/** @type {string} */ k, /** @type {string} */ sh, /** @type {number} */ n) => /** @type {any} */ (s.find((x) => x.shingle === k && x.shape === sh && x.perShingle === n));
  // Laminated at 4 nails: 267 to 289 laid a square, and the rule orders 26.6% to 33.3% more than is laid.
  assert.equal(Math.round(get("laminated", "gable", 4).perSquare.min), 267);
  assert.equal(Math.round(get("laminated", "hip", 4).perSquare.max), 289);
  assert.ok(get("laminated", "gable", 4).ruleOver.min > 0.26 && get("laminated", "hip", 4).ruleOver.max < 0.34);
  assert.ok(get("laminated", "hip", 6).ruleOver.max < 0.36);
  // Three-tab at 4 nails: the rule's own shingle; it lands 5.1% to 9.0% over.
  assert.ok(get("threeTab", "gable", 4).ruleOver.min > 0.05 && get("threeTab", "hip", 4).ruleOver.max < 0.0905);
  // Never short on any roof.
  for (const x of s) assert.equal(x.ruleShort, 0);
  // 28 x 40 ft hip at 6:12, laminated: 3,998 nails at 4, 5,848 at 6; the rule 5,185.
  const r = rows.find((x) => x.w === 28 && x.len === 40 && x.pitch === 6);
  assert.equal(r.hip.laminated.four.nails, 3998);
  assert.equal(r.hip.laminated.six.nails, 5848);
  assert.equal(r.hip.laminated.four.rule, 5185);
});

test("the page quotes the bench", () => {
  for (const t of ["267", "289", "3,998", "5,848", "5,185", "260", "390", "roofing-nails-bench.mjs"]) assert.ok(html.includes(t), t);
});
