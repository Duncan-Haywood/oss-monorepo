// Rake overhang framing (quality audit 2026-12-01, the paid edition: "Rake overhang framing (barge or fly
// rafters, lookouts or a ladder) is not counted"). Every figure below is hand arithmetic on the sample
// 28 x 40 ft 4:12 roof: common rafter (168 - 0.75 + 12) x sqrt(1 + (4/12)^2) = 188.946, 188-15/16 in to the sixteenth, so a barge is
// that long and takes floor(188.9375 / 24) + 1 = 8 blocks or lookouts at 24 in along the slope.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { takeoff, samplePlan, EPS } from "./engine.mjs";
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

test("a 24 in rake takes lookouts back to the first rafter at least twice the cantilever in from the wall", () => {
  // the lookout cantilevers 24 - 1-1/2 = 22-1/2 in past the wall, so it needs 45 in back. Rafters at 16 in: faces at
  // 15-1/4, 31-1/4 (the old stop, about 1.4 : 1) and 47-1/4 in, the first at 45 or more (quality re-audit 2026-12-01)
  const l = layoutRoof({ ...sampleRoof(), gableOverhang: 24 }, plan());
  assert.equal(l.rakeFraming.method, "lookouts");
  assert.equal(l.rakeFraming.backTo, 47.25);
  assert.equal(l.rakeFraming.backSpan, 2);
  assert.deepEqual(rows(l, "rake lookout").map((r) => [r.size, r.length, r.qty]), [["2x4", 24 - 1.5 + 47.25, 32]]);
  assert.ok(l.notes.some((n) => /the first rafter at least 2 x the 22-1\/2" cantilever in/.test(n)), l.notes.join("\n"));
  // a typed ratio of 1 stops at the first rafter at least the cantilever in: 31-1/4 in
  const one = layoutRoof({ ...sampleRoof(), gableOverhang: 24, rakeFraming: { backSpan: 1 } }, plan());
  assert.equal(one.rakeFraming.backTo, 31.25);
  assert.ok(one.notes.some((n) => /the figure you typed/.test(n)));
  assert.equal(qty(l, "rake ladder block"), 0);
  const typed = layoutRoof({ ...sampleRoof(), gableOverhang: 24, rakeFraming: { method: "ladder", spacing: 16 } }, plan());
  // floor(188.9375 / 16) + 1 = 12 per barge
  assert.deepEqual(rows(typed, "rake ladder block").map((r) => [r.length, r.qty]), [[22.5, 48]]);
  assert.ok(typed.notes.some((n) => /method you typed/.test(n)));
});

test("lookouts on 24 in rafters reach the second rafter for a 16 in rake, and their size is typed", () => {
  // cantilever 14-1/2 in, so 29 in back: faces at 23-1/4 (short) and 47-1/4 in
  const l = layoutRoof({ ...sampleRoof(), spacing: 24, gableOverhang: 16, rakeFraming: { size: "2x6" } }, plan());
  assert.deepEqual(rows(l, "rake lookout").map((r) => [r.size, r.length, r.qty]), [["2x6", 16 - 1.5 + 47.25, 32]]);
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
  for (const bad of [0.5, 5, "2"]) assert.ok(validateRoof({ ...sampleRoof(), rakeFraming: { backSpan: bad } }, p).some((e) => /rakeFraming.backSpan/.test(e)), String(bad));
  assert.deepEqual(validateRoof({ ...sampleRoof(), rakeFraming: { method: "lookouts", spacing: 24, size: "2x4" } }, p), []);
});

test("each gable end's lookouts reach its own rafter: a short last bay makes the far end's longer", () => {
  // red team 2026-12-01: 470 in long at 16 in, rafters at 0.75, 16 ... 464 and 469.25. A 24 in rake needs 45 in back.
  // Near end: faces 15-1/4, 31-1/4 (short of 45), next 47-1/4 in. Far end: faces 470 - 464.75 = 5-1/4, 21-1/4, 37-1/4
  // (all short of 45), then 470 - 416.75 = 53-1/4 in. Before the red-team fix the far end's lookouts were cut to the near end's length.
  const l = layoutRoof({ ...sampleRoof(), length: 470, gableOverhang: 24 }, plan());
  assert.equal(l.ok, true);
  assert.equal(l.rakeFraming.backTo, 47.25);
  assert.equal(l.rakeFraming.backToFar, 53.25);
  assert.deepEqual(rows(l, "rake lookout").map((r) => [r.length, r.qty]).sort((a, b) => a[0] - b[0]), [[22.5 + 47.25, 16], [22.5 + 53.25, 16]]);
  assert.ok(l.notes.some((n) => /at the far gable, whose last bay is short, 53-1\/4"/.test(n)), l.notes.join("\n"));
  // a length on the spacing keeps one length and no far-end figure
  const even = layoutRoof({ ...sampleRoof(), gableOverhang: 24 }, plan());
  assert.equal(even.rakeFraming.backToFar, undefined);
});

test("a wing flush with the far gable wall is inside the roof", () => {
  assert.ok(!validateRoof({ ...sampleRoof(), wing: { width: 192, projection: 144, at: 480 - 96 } }, plan()).some((e) => /inside the main roof's length/.test(e)));
  assert.ok(validateRoof({ ...sampleRoof(), wing: { width: 192, projection: 144, at: 480 - 95 } }, plan()).some((e) => /inside the main roof's length/.test(e)));
});

test("a rake at the tolerance is flush: no framing and no 'not in the takeoff' note", () => {
  const l = layoutRoof({ ...sampleRoof(), gableOverhang: EPS, rakeFraming: { method: "none" } }, plan());
  assert.equal(l.ok, true);
  assert.ok(!l.notes.some((n) => /is not in the takeoff/.test(n)));
});

test("sweep: at both gable ends every lookout ends on the face of the first rafter at least twice its cantilever in from that wall", () => {
  // the class behind the 2026-12-01 far-end defect: a figure worked out at the first gable and assumed at the second
  let checked = 0;
  for (const spacing of [12, 16, 19.2, 24]) for (let length = 288; length <= 600; length += 7) for (const rake of [14, 18, 24]) {
    const l = layoutRoof({ ...sampleRoof(), length, spacing, gableOverhang: rake, rakeFraming: { method: "lookouts" } }, { ...plan(), stock: [...plan().stock, { size: "2x4", length: 192 }] });
    if (!l.ok) continue;
    const faces = [...new Set(l.rafters.map((r) => r.x))]; // left face of each rafter, from the first gable wall
    const half = l.rakeBlocks.length / 2;
    l.rakeBlocks.forEach((b, i) => {
      const back = b.length - rake + 1.5; // inches past the gable wall
      const far = i >= half;
      const hit = faces.some((x) => Math.abs((far ? length - (x + 1.5) : x) - back) < 1 / 16);
      assert.ok(hit, `length ${length} at ${spacing}, rake ${rake}: ${far ? "far" : "near"} lookout reaches ${back} in, on no rafter face`);
      const inner = faces.map((x) => (far ? length - (x + 1.5) : x)).filter((d) => d >= 2 * (rake - 1.5) - 1e-9);
      assert.ok(back >= 2 * (b.length - back) - 1e-9, `length ${length}: back span ${back} under twice the cantilever ${b.length - back}`);
      assert.ok(Math.abs(Math.min(...inner) - back) < 1 / 16, `length ${length}: lookout passes a nearer rafter`);
    });
    checked++;
  }
  assert.ok(checked > 400, `${checked} roofs checked`);
});

test("a barge that is a whole number of spacings long still takes a block at each end", () => {
  // quality re-audit 2026-12-01: a mutant counting ceil(barge / spacing) in place of floor(barge / spacing) + 1
  // passed every rake test, since no test roof had a barge that divides evenly. 188-15/16 in / 23.6171875 in = 8
  // exactly, so blocks stand at 0, 1 ... 8 spacings: 9 per barge, 36 on the four barges (8 per barge is one end bare).
  const l = layoutRoof({ ...sampleRoof(), rakeFraming: { method: "ladder", spacing: 188.9375 / 8 } }, plan());
  assert.equal(l.rafterLength, 188.9375);
  assert.equal(l.rakeFraming.perBarge, 9);
  assert.equal(qty(l, "rake ladder block"), 36);
});

// The page's field for rakeFraming.backSpan (ROADMAP "Re-audit 2026-12-01", not done: "the page has no field for
// backSpan"; claim rake-backspan-field). The click-through is eval-rake-backspan-click.mjs.
test("the page types, checks, saves and restores the lookout back span, keeping a loaded rake's other keys", () => {
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  assert.match(html, /<input id="rfBackSpan" type="number" min="1" max="4"/);
  assert.match(html, /lookout back span must be a number from 1 to 4/);
  assert.match(html, /if \(Object\.keys\(rk\)\.length\) rf\.rakeFraming = rk;/);
  assert.match(html, /const rk = \{ \.\.\.loadedRakeFraming \};/);
  assert.match(html, /\$\("#rfBackSpan"\)\.value = typeof loadedRakeFraming\.backSpan === "number"/);
  assert.match(html, /loadedRakeFraming = \{\}; \$\("#rfBackSpan"\)\.value = "";/);
});
