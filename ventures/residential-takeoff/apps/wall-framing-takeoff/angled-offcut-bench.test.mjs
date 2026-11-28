// Offcuts cut at angled hips and valleys (bays, clipped corners) reused at corners of the same angle:
// outlinesheathing.mjs with and without `angledOffcuts`, on angled-offcut-bench.mjs's seeded outlines.
import { test } from "node:test";
import assert from "node:assert/strict";
import { run, summary } from "./angled-offcut-bench.mjs";
import { outlineRoof } from "./roofoutline.mjs";
import { slopeFactor } from "./roof.mjs";
import { sheatheOutlineRoof, runEnds } from "./outlinesheathing.mjs";

const P = (a) => a.map(([x, y]) => ({ x, y }));
// 40 x 24 ft with a 45-degree bay 4 ft wide and 2 ft deep on the front wall
const BAY = P([[0, 24], [192, 24], [216, 0], [264, 0], [288, 24], [480, 24], [480, 312], [0, 312]]);

test("hand check: the bay house at 6:12 with a 12 in overhang, 48 sheets to 47 with the bay's offcuts reused", () => {
  const ro = /** @type {any} */ (outlineRoof(BAY, { pitch: 6, overhang: 12 }));
  const a = /** @type {any} */ (sheatheOutlineRoof(ro, { angledOffcuts: false }));
  const b = /** @type {any} */ (sheatheOutlineRoof(ro));
  assert.equal(a.sheets.count, 48);
  assert.equal(b.sheets.count, 47);
  assert.equal(b.sheets.withoutAngledOffcuts, 48);
  assert.equal(b.sheets.angledReused, 4);
  // The bay's 135-degree corners: a hip there bisects the corner, so on the front wall's plane the course's end
  // moves tan(22.5 degrees) = 0.4142 plan inches per inch of depth. A 48 in course at 6:12 covers 48 / 1.1180 =
  // 42.93 in of plan depth, so its corner triangle is 42.93 x 0.4142 = 17.78 in along the course: 17-13/16 in.
  const k = slopeFactor(6), band = 48 / k, leg = band * Math.tan(Math.PI / 8);
  const fills = b.planes.flatMap((pl) => pl.courses.flatMap((c) => c.pieces.filter((q) => q.offcut && q.rate)));
  assert.equal(fills.length, 4);
  for (const q of fills) {
    assert.ok(Math.abs(q.rate - Math.tan(Math.PI / 8)) < 1e-4, String(q.rate));
    assert.equal(q.length, Math.round(leg * 16) / 16);
    assert.equal(q.length, 17.8125);
  }
  assert.ok(b.notes.some((n) => /4 of the triangles placed are angled ones/.test(n)), b.notes.join("\n"));
  assert.ok(b.sheets.coveredSqFt >= b.sheets.area - 1e-6);
  assert.ok(a.notes.some((n) => /angledOffcuts: false/.test(n)));
});

test("runEnds reads an angled hip's rate, and with `square` treats it as before (neither hip nor valley)", () => {
  // a square with one corner clipped 4 ft: the clipped side's ends are 135-degree corners whose hips lean in
  // tan(22.5 degrees) per inch of depth on that side
  const walls = P([[0, 0], [240, 0], [240, 192], [192, 240], [0, 240]]);
  const ro = /** @type {any} */ (outlineRoof(walls, { pitch: 6, overhang: 0 }));
  const p = ro.eaveLine, i = p.findIndex((q, j) => { const r = p[(j + 1) % p.length]; return q.x !== r.x && q.y !== r.y; });
  const len = Math.hypot(48, 48), d1 = 10, m = Math.tan(Math.PI / 8);
  const sec = (/** @type {number} */ j, /** @type {number} */ d) => (j === i && d < 20 ? [/** @type {[number, number]} */ ([m * d, len - m * d])] : []);
  const e = runEnds(p, i, 0, d1, [], 0, len, sec);
  assert.equal(e.left, "hip"); assert.equal(e.right, "hip");
  assert.ok(Math.abs(e.mL - m) < 1e-9 && Math.abs(e.mR - m) < 1e-9);
  assert.deepEqual(runEnds(p, i, 0, d1, [], 0, len, sec, true), { left: null, right: null, mL: 1, mR: 1 });
});

test("100 bay houses and 100 clipped-corner outlines: angled reuse never adds a sheet and saves some", () => {
  for (const kind of /** @type {const} */ (["bay", "clipped"])) {
    const rows = run(kind, 100);
    assert.equal(rows.length, 100, kind);
    for (const r of rows) assert.ok(r.angled <= r.square, `${kind} seed ${r.seed}: ${r.angled} > ${r.square}`);
    const s = summary(rows);
    // the figures in the README and the ROADMAP (node angled-offcut-bench.mjs)
    if (kind === "bay") assert.deepEqual([s.square, s.angled, s.fewer], [3678, 3581, 62]);
    else assert.deepEqual([s.square, s.angled, s.fewer], [4666, 4611, 44]);
    assert.equal(s.more, 0);
  }
});

test("a square-cornered outline is untouched: no rate on any piece, no second layout", () => {
  const ro = /** @type {any} */ (outlineRoof([[0, 0], [480, 0], [480, 240], [240, 240], [240, 420], [0, 420]], { pitch: 6, overhang: 12 }));
  const a = /** @type {any} */ (sheatheOutlineRoof(ro)), b = /** @type {any} */ (sheatheOutlineRoof(ro, { angledOffcuts: false }));
  assert.equal(a.sheets.count, b.sheets.count);
  assert.equal(a.sheets.angledReused, 0);
  assert.equal(a.sheets.withoutAngledOffcuts, undefined);
  assert.ok(a.planes.every((pl) => pl.courses.every((c) => c.pieces.every((q) => q.rate == null))));
});
