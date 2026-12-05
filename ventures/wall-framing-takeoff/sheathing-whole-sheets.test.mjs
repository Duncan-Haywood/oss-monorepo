// Wall sheathing on a wall with a window: no rip kerf charged between strips, and joints chosen for whole
// sheets (2026-12-01, wall-sheathing-no-rip-kerf; quality audit 2026-12-01, "a wall with a window can take one
// more 4x9 sheet than perimeter / 4 ft"). Every figure below is from hand arithmetic on 16 in stud layout.
import { test } from "node:test";
import assert from "node:assert/strict";
import { samplePlan, takeoff } from "./engine.mjs";
import { sheathe, sheathingErrors, wholeSheetBreaks, stripKerf } from "./sheathing.mjs";

const wall = (offset, extra = {}) => {
  const p = samplePlan();
  p.walls = [{ id: "W", length: 144, stud: "2x4", openings: [{ kind: "window", offset, width: 36, height: 48, header: "2x10" }] }];
  Object.assign(p, extra);
  return p;
};
const run = (p) => sheathe(p, takeoff(p));
const widths = (s) => s.walls[0].panels.map((q) => q.width);

test("12 ft wall, 36 in window 12 in from the end: 32 + 16 in strips share a sheet, 3 sheets", () => {
  const s = run(wall(12));
  // Studs at 16 and 32 in are the window's cripple columns; the layout stud at 48 is the window's edge.
  assert.deepEqual(widths(s), [32, 48, 48, 16]);
  assert.equal(s.summary.sheets, 3); // 144 in of wall / 48 in sheets
  assert.deepEqual(s.walls[0].check, []);
});

test("the old 1/8 in rip kerf, typed, gives the fourth sheet back", () => {
  // 32 + 1/8 + 16 = 48-1/8 in, more than one 48 in sheet.
  assert.equal(run(wall(12, { sheathing: { kerf: 0.125 } })).summary.sheets, 4);
});

test("12 ft wall, 36 in window 48 in from the end: joints at 16, 64 and 96 in, not at the kings", () => {
  const s = run(wall(48));
  // Furthest stud in reach would be the left king (45-3/4) then the right king (86-1/4): 45.75/40.5/41.75/16, 4 sheets.
  assert.deepEqual(s.walls[0].joints, [16, 64, 96]); // 64 and 80 are cripple columns under and over the window
  assert.deepEqual(widths(s), [16, 48, 32, 48]);
  assert.equal(s.summary.sheets, 3);
  assert.deepEqual(s.walls[0].check, []);
});

test("wholeSheetBreaks: most whole sheets among the fewest panels, no strip under minStrip", () => {
  const centres = [16, 32, 45.75, 64, 80, 86.25, 96, 112, 128];
  const r = wholeSheetBreaks(144, centres, 48, 12, 4);
  assert.deepEqual(r.breaks, [[0, 16], [16, 64], [64, 96], [96, 144]]);
  assert.equal(r.whole, 2);
  // Fewer panels than the stud layout allows: none.
  assert.equal(wholeSheetBreaks(144, centres, 48, 12, 3), null);
  // Every layout of a 106 in wall on these studs starts with a 10 in strip, under minStrip 12: none offered,
  // and the wall keeps panelBreaks' layout. With minStrip 8 the same studs give 10/48/48.
  assert.equal(wholeSheetBreaks(106, [10, 58, 96], 48, 12, 3), null);
  assert.deepEqual(wholeSheetBreaks(106, [10, 58, 96], 48, 8, 3), { breaks: [[0, 10], [10, 58], [58, 106]], nailers: [], whole: 2 });
});

test("sheathing kerf setting: blank is 0, a number is used, text is refused", () => {
  assert.equal(stripKerf({}), 0);
  assert.equal(stripKerf({ kerf: null }), 0);
  assert.equal(stripKerf({ kerf: 0.125 }), 0.125);
  assert.deepEqual(sheathingErrors({ kerf: "1/8" }), ["sheathing kerf must be a number."]);
  assert.deepEqual(sheathingErrors({ kerf: 2 }), ["sheathing kerf must be from 0 to 1 in."]);
});

test("one window on 8 to 20 ft walls: within 9 sheets of the area floor over 3,575 walls", () => {
  // Pinned sweep (walls 96 to 240 in by 12, windows 24 to 72 in by 12, offsets every 2 in, 6 in clear of the ends).
  // Before this change: 15,451 sheets; kerf fix alone 15,355; whole-sheet joints alone 15,295; both 15,079.
  let sheets = 0, floor = 0, walls = 0;
  for (let L = 96; L <= 240; L += 12) for (let ww = 24; ww <= 72; ww += 12) for (let off = 6; off + ww <= L - 6; off += 2) {
    const p = samplePlan();
    p.walls = [{ id: "W", length: L, stud: "2x4", openings: [{ kind: "window", offset: off, width: ww, height: 48, header: "2x10" }] }];
    const s = run(p);
    assert.deepEqual(s.walls[0].check, [], `${L} in wall, ${ww} in window at ${off}`);
    sheets += s.summary.sheets; floor += Math.ceil(L / 48); walls++;
  }
  assert.equal(walls, 3575);
  assert.equal(floor, 15070);
  assert.equal(sheets, 15079);
});
