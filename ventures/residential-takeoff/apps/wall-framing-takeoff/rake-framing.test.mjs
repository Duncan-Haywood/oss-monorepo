// Rake overhang framing (quality audit 2026-12-01, the paid edition: "Rake overhang framing (barge or fly
// rafters, lookouts or a ladder) is not counted"). Every figure below is hand arithmetic on the sample
// 28 x 40 ft 4:12 roof: common rafter (168 - 0.75 + 12) x sqrt(1 + (4/12)^2) = 188.946, 188-15/16 in to the sixteenth, so a barge is
// that long and takes floor(188.9375 / 24) + 1 = 8 blocks or lookouts at 24 in along the slope.
import { test } from "node:test";
import assert from "node:assert/strict";
import { takeoff, samplePlan } from "./engine.mjs";
import { layoutRoof, roofCuts, roofText, sampleRoof, validateRoof } from "./roof.mjs";

const plan = () => ({ ...samplePlan(), walls: [] });
const rows = (l, kind) => roofCuts(l).filter((r) => r.kind === kind);
const qty = (l, kind) => rows(l, kind).reduce((s, r) => s + r.qty, 0);

test("a 12 in rake is framed as a ladder: 4 barges and 8 blocks on each, 10-1/2 in long", () => {
  const l = layoutRoof(sampleRoof(), plan());
  assert.equal(l.rafterLength, 188.9375);
  assert.equal(qty(l, "barge rafter"), 4); // two gable ends, two planes
  assert.deepEqual(rows(l, "barge rafter").map((r) => [r.size, r.length]), [["2x8", 188.9375]]);
  assert.equal(qty(l, "rake ladder block"), 32);
  assert.deepEqual(rows(l, "rake ladder block").map((r) => [r.size, r.length]), [["2x8", 10.5]]); // 12 - 1-1/2 barge
  assert.equal(qty(l, "rake lookout"), 0);
  assert.equal(l.rakeFraming.method, "ladder");
  assert.ok(roofText(l).some((s) => s.includes("Rake overhang framing: 4 barge rafters, 32 2x8 rake ladder blocks of 10-1/2\"")));
  assert.ok(l.notes.some((n) => /default for this rake/.test(n)));
  assert.ok(!l.notes.some((n) => /is not in the takeoff/.test(n)));
});

test("a 24 in rake takes lookouts back to the first rafter at least 24 in in from the wall", () => {
  // rafters at 16 in: the first inside rafter's face is 16 - 0.75 = 15-1/4 in in (short of 24), the next 31-1/4 in
  const l = layoutRoof({ ...sampleRoof(), gableOverhang: 24 }, plan());
  assert.equal(l.rakeFraming.method, "lookouts");
  assert.equal(l.rakeFraming.backTo, 31.25);
  assert.deepEqual(rows(l, "rake lookout").map((r) => [r.size, r.length, r.qty]), [["2x4", 24 - 1.5 + 31.25, 32]]);
  assert.equal(qty(l, "rake ladder block"), 0);
  const typed = layoutRoof({ ...sampleRoof(), gableOverhang: 24, rakeFraming: { method: "ladder", spacing: 16 } }, plan());
  // floor(188.9375 / 16) + 1 = 12 per barge
  assert.deepEqual(rows(typed, "rake ladder block").map((r) => [r.length, r.qty]), [[22.5, 48]]);
  assert.ok(typed.notes.some((n) => /method you typed/.test(n)));
});

test("lookouts on 24 in rafters reach the first rafter, and their size is typed", () => {
  const l = layoutRoof({ ...sampleRoof(), spacing: 24, gableOverhang: 16, rakeFraming: { size: "2x6" } }, plan());
  assert.deepEqual(rows(l, "rake lookout").map((r) => [r.size, r.length, r.qty]), [["2x6", 16 - 1.5 + 23.25, 32]]);
});

test("no framing for trusses, a flush rake, method none or a rake under 3 in, and each says why", () => {
  for (const [r, re] of [
    [{ ...sampleRoof(), trusses: { spacing: 24 } }, /truss maker's drawings/],
    [{ ...sampleRoof(), gableOverhang: 0 }, null],
    [{ ...sampleRoof(), rakeFraming: { method: "none" } }, /is not in the takeoff \(rakeFraming.method is "none"\)/],
    [{ ...sampleRoof(), gableOverhang: 2 }, /too narrow to frame/],
  ]) {
    const l = layoutRoof(r, plan());
    assert.equal(l.ok, true);
    assert.equal(qty(l, "barge rafter") + qty(l, "rake ladder block") + qty(l, "rake lookout"), 0);
    if (re) assert.ok(l.notes.some((n) => re.test(n)), String(re));
  }
});

test("a cross wing's gable end adds 2 barges and their ladder", () => {
  // wing 16 ft wide: common (96 - 0.75 + 12) x sqrt(1 + 1/9) = 113.05 in, floor(113.05 / 24) + 1 = 5 blocks per barge
  const l = layoutRoof({ ...sampleRoof(), wing: { width: 192, projection: 144 } }, plan());
  assert.equal(qty(l, "barge rafter"), 6);
  assert.equal(qty(l, "rake ladder block"), 32 + 10);
  const wingBarge = rows(l, "barge rafter").find((r) => r.length < 150);
  assert.equal(wingBarge.qty, 2);
});

test("the rake lumber is bought with the rest of the order", () => {
  const p = samplePlan();
  const flush = takeoff(p, roofCuts(layoutRoof({ ...sampleRoof(), rakeFraming: { method: "none" } }, p)));
  const framed = takeoff(p, roofCuts(layoutRoof(sampleRoof(), p)));
  const cuts = (t, ref) => t.orders.flatMap((o) => o.bars.flatMap((b) => b.cuts)).filter((c) => c.ref === ref).length;
  assert.equal(cuts(framed, "barge rafter"), 4);
  assert.equal(cuts(framed, "rake ladder block"), 32);
  assert.equal(cuts(flush, "barge rafter"), 0);
  assert.ok(framed.summary.boards > flush.summary.boards, `${framed.summary.boards} > ${flush.summary.boards}`);
});

test("rakeFraming settings are checked", () => {
  const p = plan();
  assert.ok(validateRoof({ ...sampleRoof(), rakeFraming: { method: "boxed" } }, p).some((e) => /rakeFraming.method/.test(e)));
  assert.ok(validateRoof({ ...sampleRoof(), rakeFraming: { spacing: 6 } }, p).some((e) => /rakeFraming.spacing/.test(e)));
  assert.ok(validateRoof({ ...sampleRoof(), rakeFraming: { size: "3x7" } }, p).some((e) => /Unknown rake lookout size/.test(e)));
  assert.ok(validateRoof({ ...sampleRoof(), rakeFraming: [] }, p).some((e) => /are an object/.test(e)));
  assert.deepEqual(validateRoof({ ...sampleRoof(), rakeFraming: { method: "lookouts", spacing: 24, size: "2x4" } }, p), []);
});
