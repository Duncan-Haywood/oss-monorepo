// Rake overhang nails and hangers (ROADMAP "Rake overhang framing", not done: "the rake's nails and hangers in
// `fasteners.mjs`"). Hand arithmetic on the sample 28 x 40 ft 4:12 roof (rake-framing.test.mjs): a 12 in rake is
// a ladder of 4 barges x 8 blocks = 32 blocks; a 24 in rake takes 32 lookouts instead.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { samplePlan } from "./engine.mjs";
import { layoutRoof, sampleRoof } from "./roof.mjs";
import { layoutFasteners, fastenerText, validateFasteners } from "./fasteners.mjs";
import { budget } from "./budget.mjs";

const plan = () => ({ ...samplePlan(), walls: [] });
const result = (roof) => ({ walls: [], roof: layoutRoof(roof, plan()) });
const row = (fa, name) => fa.connections.find((c) => c.name === name)?.nails ?? 0;

test("a ladder rake: 3 nails at each end of 32 blocks and 3 at each of 4 barges' ridge ends", () => {
  const fa = layoutFasteners({ roofNails: true }, plan(), result(sampleRoof()));
  assert.equal(fa.ok, true);
  // 32 x 2 x 3 = 192; 4 x 3 = 12
  assert.equal(row(fa, "Rake blocks and lookouts"), 192);
  assert.equal(row(fa, "Barge rafters at the ridge"), 12);
  assert.equal(row(fa, "Lookouts to gable plate"), 0);
  assert.deepEqual(fa.rakeNails, { barges: 4, blocks: 32, lookouts: 0, rakeBlockEnd: 3, lookoutToPlate: 2, rafterToRidge: 3, bargeToFascia: 0, count: 204 });
  assert.equal(fa.total, fa.roofNails.count + 204);
  assert.ok(fastenerText(fa).some((s) => s.includes("Rake overhang nails: 204 (3 at each end of 32 ladder blocks, 3 at the ridge end of 4 barge rafters)")));
});

test("lookouts add toenails at the gable plate, and every count is typed", () => {
  const r = result({ ...sampleRoof(), gableOverhang: 24 });
  const fa = layoutFasteners({ roofNails: true }, plan(), r);
  // 32 x 2 x 3 = 192 ends, 32 x 2 = 64 at the plate, 12 at the ridge
  assert.equal(fa.rakeNails.count, 192 + 64 + 12);
  assert.equal(row(fa, "Lookouts to gable plate"), 64);
  const typed = layoutFasteners({ roofNails: { rakeBlockEnd: 2, lookoutToPlate: 3, rafterToRidge: 4 } }, plan(), r);
  // 32 x 2 x 2 = 128, 32 x 3 = 96, 4 x 4 = 16
  assert.equal(typed.rakeNails.count, 128 + 96 + 16);
  const off = layoutFasteners({ roofNails: { rakeBlockEnd: 0, lookoutToPlate: 0, rafterToRidge: 0 } }, plan(), r);
  assert.equal(off.rakeNails.count, 0);
  assert.equal(row(off, "Rake blocks and lookouts"), 0);
});

test("a cross wing's gable end is nailed too: 6 barges, 42 blocks", () => {
  const fa = layoutFasteners({ roofNails: true }, plan(), result({ ...sampleRoof(), wing: { width: 192, projection: 144 } }));
  // 42 x 2 x 3 = 252, 6 x 3 = 18
  assert.equal(fa.rakeNails.count, 270);
});

test("no rake nails without roof nails, a framed rake, or with trusses", () => {
  assert.equal(layoutFasteners({}, plan(), result(sampleRoof())).rakeNails, null);
  assert.equal(layoutFasteners({ roofNails: true }, plan(), result({ ...sampleRoof(), rakeFraming: { method: "none" } })).rakeNails, null);
  assert.equal(layoutFasteners({ roofNails: true }, plan(), result({ ...sampleRoof(), gableOverhang: 0 })).rakeNails, null);
  const truss = layoutFasteners({ roofNails: true, rakeHangers: true }, plan(), result({ ...sampleRoof(), trusses: { spacing: 24 } }));
  assert.equal(truss.rakeNails, null);
  assert.equal(truss.rakeHangers, null);
});

test("rake hangers: one per block at the inside rafter, or both ends, priced and in the budget", () => {
  const r = result(sampleRoof());
  assert.equal(layoutFasteners({}, plan(), r).rakeHangers, null);
  assert.deepEqual(layoutFasteners({ rakeHangers: true }, plan(), r).rakeHangers, { pieces: 32, perPiece: 1, count: 32, price: null, cost: null });
  const two = layoutFasteners({ rakeHangers: { perPiece: 2, price: 1.25 } }, plan(), r);
  assert.deepEqual(two.rakeHangers, { pieces: 32, perPiece: 2, count: 64, price: 1.25, cost: 80 });
  assert.ok(fastenerText(two).some((s) => s.includes("64 rake hanger(s): both ends of 32 rake block(s) or lookout(s), 80.00 at 1.25 each")));
  assert.equal(two.total, 0); // hangers are hardware, not nails
  const b = budget({ ...r, ok: true, walls: [], fasteners: two }, { rakeHanger: 1.5 });
  const line = b.lines?.find((l) => l.item === "Rake hangers");
  assert.ok(line, "budget line");
  assert.equal(line.qty, 64);
});

test("rake fastener settings are checked", () => {
  for (const [d, re] of [
    [{ roofNails: { rakeBlockEnd: 1.5 } }, /rake block or lookout end/],
    [{ roofNails: { lookoutToPlate: 21 } }, /lookout at the gable plate/],
    [{ rakeHangers: { perPiece: 3 } }, /1 or 2/],
    [{ rakeHangers: { price: -1 } }, /Rake hanger price/],
    [{ rakeHangers: "yes" }, /rakeHangers must be/],
  ]) assert.ok(validateFasteners(/** @type {any} */ (d)).some((e) => re.test(e)), JSON.stringify(d));
  assert.deepEqual(validateFasteners({ roofNails: { rakeBlockEnd: 2, lookoutToPlate: 2 }, rakeHangers: { perPiece: 2, price: 1 } }), []);
});

test("the page sends and restores roof nails and rake hangers, and the roof note points to them", () => {
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  assert.match(html, /id="faRnOn"/);
  assert.match(html, /fa\.rakeHangers = \{ perPiece: Number/);
  assert.match(html, /\$\("#faRhOn"\)\.value = fa\?\.rakeHangers/);
  assert.match(html, /<option value="rakeHanger">/);
  assert.ok(result(sampleRoof()).roof.notes.some((n) => /fasteners\.rakeHangers/.test(n)));
});

// The barge's eave end at the fascia (ROADMAP "Rake overhang nails and hangers", not done: "the barge's eave end
// at the fascia"; claim barge-fascia-nails). Off unless typed, like trussToPlate.
test("barge eave ends at the fascia: typed nails per barge, off by default", () => {
  const r = result(sampleRoof());
  const off = layoutFasteners({ roofNails: true }, plan(), r);
  assert.equal(row(off, "Barge rafters at the fascia"), 0);
  const on = layoutFasteners({ roofNails: { bargeToFascia: 2 } }, plan(), r);
  // 4 barges x 2 = 8; the rest as the ladder test: 192 + 12
  assert.equal(row(on, "Barge rafters at the fascia"), 8);
  assert.equal(on.rakeNails.count, 204 + 8);
  assert.equal(on.total, off.total + 8);
  assert.ok(fastenerText(on).some((s) => s.includes("3 at the ridge end of 4 barge rafters, 2 at each one's eave end at the fascia)")));
  // a cross wing: 6 barges x 3 = 18
  const wing = layoutFasteners({ roofNails: { bargeToFascia: 3 } }, plan(), result({ ...sampleRoof(), wing: { width: 192, projection: 144 } }));
  assert.equal(row(wing, "Barge rafters at the fascia"), 18);
  assert.equal(wing.rakeNails.count, 270 + 18);
  assert.ok(validateFasteners({ roofNails: { bargeToFascia: 21 } }).some((e) => /barge at the fascia/.test(e)));
  assert.deepEqual(validateFasteners({ roofNails: { bargeToFascia: 0 } }), []);
});

test("the page offers the fascia nails and restores the choice", () => {
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  assert.match(html, /<option value="2">the same, plus 2 nails at each barge's eave end \(fascia\)<\/option>/);
  assert.match(html, /fa\.roofNails = \$\("#faRnOn"\)\.value === "2" \? \{ bargeToFascia: 2 \} : true/);
  assert.match(html, /fa\.roofNails\.bargeToFascia \? "2" : "1"/);
});
