import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAP, DRIP, HOUSES, PITCHES, STARTER, capPieces, piecesFor, runs, table } from "./roof-edge-bench.mjs";
import { layoutRoof, sampleRoof } from "./roof.mjs";
import { samplePlan } from "./engine.mjs";

const html = readFileSync(new URL("./how-much-drip-edge-starter-and-ridge-cap.html", import.meta.url), "utf8");
const rows = table();

/** The sample plan's boards plus 20 to 32 ft lengths, so long hip rafters lay out. */
function benchPlan() {
  const plan = samplePlan();
  const sizes = [...new Set(plan.stock.map((s) => s.size))];
  return { ...plan, stock: [...plan.stock, ...sizes.flatMap((size) => [240, 288, 384].map((length) => ({ size, length, price: 30 })))] };
}
const roof = (/** @type {any} */ r, /** @type {"gable"|"hip"} */ shape, roofing = {}) =>
  /** @type {any} */ (layoutRoof({ ...sampleRoof(), width: r.w * 12, length: r.len * 12, pitch: r.pitch, overhang: 12, gableOverhang: 12, shape, roofing }, benchPlan()));

test("hand check: laps, offcuts and cap pieces", () => {
  // One 236 in run: piece 1 lays 120, the join costs 2, piece 2 lays the last 118.
  assert.deepEqual(piecesFor([236], DRIP), { pieces: 2, laid: 238 });
  // A 100 in run leaves a 20 in offcut, under 24 in, so the next 100 in run takes a new piece.
  assert.equal(piecesFor([100, 100], DRIP).pieces, 2);
  // A 90 in run leaves 30 in, which starts the next run.
  assert.equal(piecesFor([90, 100], DRIP).pieces, 2);
  assert.equal(piecesFor([90, 30], DRIP).pieces, 1);
  // Starter is butted: 80 in is exactly two 40 in pieces.
  assert.equal(piecesFor([80], STARTER).pieces, 2);
  assert.equal(capPieces([36, 37]), 6 + 7);
  const g = runs(24, 36, 4, "gable"), h = runs(24, 36, 4, "hip");
  assert.deepEqual(g.eaves, [456, 456]);
  assert.equal(g.rakes.length, 4);
  assert.deepEqual(h.ridge, [144]);
  assert.equal(h.rakes.length, 0);
});

test("the rule's feet and counts are roof.mjs's; its drip edge now matches the laid count", () => {
  assert.equal(rows.length, HOUSES.length * PITCHES.length);
  for (const r of rows) for (const shape of /** @type {const} */ (["gable", "hip"])) {
    const l = roof(r, shape);
    assert.ok(l.ok, l.errors?.[0]);
    const g = l.roofing, b = r[shape], at = `${r.w} x ${r.len} ${r.pitch}:12 ${shape}`;
    assert.ok(Math.abs(g.eaveFeet - b.feet.eave) < 1e-6, at);
    assert.ok(Math.abs((g.rakeFeet || 0) - b.feet.rake) < 1e-6, at);
    assert.ok(Math.abs(g.ridgeFeet - (b.feet.ridge + b.feet.hip)) < 1e-6, at);
    assert.equal(g.ridgeBundles, b.cap.rule, at);
    assert.equal(g.starterBundles, b.starter.rule, at);
    assert.equal(g.dripEdgePieces, b.drip.laid, at);
    // The old count (no lap) is what the page calls "ft / 10".
    assert.equal(roof(r, shape, { dripEdgeLap: 0 }).roofing.dripEdgePieces, b.drip.rule, at);
  }
});

test("the findings the page states", () => {
  const short = (/** @type {"gable"|"hip"} */ s) => rows.filter((r) => r[s].drip.rule < r[s].drip.laid).length;
  assert.equal(short("hip"), 12);
  assert.equal(short("gable"), 3);
  for (const r of rows) for (const s of /** @type {const} */ (["gable", "hip"])) {
    assert.ok(r[s].drip.laid - r[s].drip.rule <= 1);
    assert.equal(r[s].cap.laid, r[s].cap.rule);
    assert.equal(r[s].starter.laid, r[s].starter.rule);
  }
  for (const r of rows) assert.equal(r.gable.starter.withRakes - r.gable.starter.laid, 1);
  assert.equal(CAP.exposure * CAP.perBundle, CAP.rated * 12);
  assert.equal(STARTER.length * STARTER.perBundle, STARTER.rated * 12);
});

test("every table cell on the page is the bench's", () => {
  for (const r of rows) {
    const d = html.match(new RegExp(`<tr data-drip="${r.w}-${r.len}-${r.pitch}">(.*?)</tr>`));
    assert.ok(d, `drip row ${r.w}-${r.len}-${r.pitch}`);
    const dc = [...d[1].matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((x) => x[1]);
    assert.deepEqual(dc.slice(2), [Math.round(r.gable.feet.eave + r.gable.feet.rake), r.gable.drip.rule, r.gable.drip.laid, Math.round(r.hip.feet.eave), r.hip.drip.rule, r.hip.drip.laid].map(String));
    const c = html.match(new RegExp(`<tr data-cap="${r.w}-${r.len}-${r.pitch}">(.*?)</tr>`));
    assert.ok(c);
    const cc = [...c[1].matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((x) => x[1]);
    assert.deepEqual(cc.slice(2), [Math.round(r.gable.feet.ridge), r.gable.cap.laid, Math.round(r.hip.feet.ridge + r.hip.feet.hip), r.hip.cap.laid, r.gable.starter.laid, r.gable.starter.withRakes, r.hip.starter.laid].map(String));
  }
  assert.match(html, /one piece short on 12 of the 16 hips and 3 of the 16 gables/);
  assert.match(html, /application\/ld\+json/);
});

test("a drip edge lap as long as the piece is refused", () => {
  const r = rows[0];
  const bad = roof(r, "gable", { dripEdgePiece: 24, dripEdgeLap: 24 });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((/** @type {string} */ e) => /Drip edge lap/.test(e)));
});
