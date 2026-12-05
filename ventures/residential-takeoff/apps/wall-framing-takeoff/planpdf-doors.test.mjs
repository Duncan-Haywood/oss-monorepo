// findWalls joins a wall broken by a door or window into one wall with the
// opening on it (`bridgeDoorGaps`), but only on what is drawn in the gap: a
// swing arc makes it a door, a glazing line along the wall a window, an empty
// gap a cased opening marked to confirm (or two walls with `cased: false`),
// and a gap a hall wall runs into stays two walls. Made-up pages in
// sheet points placed one point to one grid inch (y up on the sheet, down on
// the grid), the way planpdf-pairing.test.mjs builds them; curve chords are
// flagged in `curve` as the PDF reader flags a Bezier's pieces.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findWalls, bridgeDoorGaps, GAP_MIN, GAP_MAX } from "./planpdf.mjs";
import { emptySketch, addWall, addOpening } from "./sketch.mjs";
import { planFromSketch } from "./sketchplan.mjs";
import { takeoff, samplePlan } from "./engine.mjs";

const W = 800, H = 600;
const TRACE = { x: 0, y: 0, w: W, h: H };
const BOX = { x0: 20, y0: 20, x1: 780, y1: 580 };

/** @param {number[][]} lines straight pieces [x0, y0, x1, y1] in grid inches @param {number[][]} [arcs] curve chords */
function page(lines, arcs = []) {
  const segs = [], curve = [];
  for (const [x0, y0, x1, y1] of lines) { segs.push(x0, H - y0, x1, H - y1); curve.push(false); }
  for (const [x0, y0, x1, y1] of arcs) { segs.push(x0, H - y0, x1, H - y1); curve.push(true); }
  return { box: [0, 0, W, H], rotate: 0, segs, paint: [], curve, runs: [] };
}

/** A 6 in wall along y = 100 (faces at 97 and 103) from x0 to x1, its ends closed by jamb lines. */
const piece = (x0, x1) => [[x0, 97, x1, 97], [x0, 103, x1, 103], [x0, 97, x0, 103], [x1, 97, x1, 103]];

/** A door's swing: the leaf from the hinge jamb at (hx, 103) out to y = 103 + w, and its quarter arc back to the far jamb, in eight chords. */
function swing(hx, w) {
  const leaf = [[hx, 103, hx, 103 + w]];
  const arc = [];
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI / 2, a1 = ((k + 1) / 8) * Math.PI / 2;
    arc.push([hx + w * Math.sin(a0), 103 + w * Math.cos(a0), hx + w * Math.sin(a1), 103 + w * Math.cos(a1)]);
  }
  return { leaf, arc };
}

test("a wall broken by a 36 in door with its swing drawn comes in as one wall with the door on it", () => {
  const d = swing(220, 36);
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500), ...d.leaf], d.arc), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 1, JSON.stringify(r.walls));
  const [w] = r.walls;
  assert.deepEqual([Math.min(w.a.x, w.b.x), Math.max(w.a.x, w.b.x), w.a.y, w.b.y], [100, 500, 100, 100]);
  assert.equal(r.openings.length, 1);
  const o = r.openings[0];
  assert.equal(o.wall, 0);
  assert.equal(o.kind, "door");
  assert.equal(o.width, 36);
  // measured from the wall's a end, whichever way it runs
  assert.equal(w.a.x < w.b.x ? o.offset : 400 - o.offset - o.width, 120);
});

test("an empty gap comes in as a cased opening on one wall, marked to confirm", () => {
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500)]), TRACE, BOX));
  assert.ok(r.ok);
  assert.equal(r.walls.length, 1, JSON.stringify(r.walls));
  assert.equal(r.openings.length, 1);
  const [o] = r.openings, [w] = r.walls;
  assert.deepEqual([o.kind, o.cased, o.width], ["door", true, 36]);
  assert.equal(w.a.x < w.b.x ? o.offset : 400 - o.offset - o.width, 120);
});

test("with cased: false an empty gap (two walls that line up) stays two walls", () => {
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500)]), TRACE, BOX, { cased: false }));
  assert.ok(r.ok);
  assert.equal(r.walls.length, 2);
  assert.deepEqual(r.openings, []);
});

test("a cased opening between two doors keeps every opening in order, and only it is marked", () => {
  const d1 = swing(220, 36), d2 = swing(500, 30);
  const r = /** @type {any} */ (findWalls(page([...piece(60, 220), ...piece(256, 340), ...piece(388, 500), ...piece(530, 700), ...d1.leaf, ...d2.leaf], [...d1.arc, ...d2.arc]), TRACE, BOX));
  assert.ok(r.ok);
  assert.equal(r.walls.length, 1, JSON.stringify(r.walls));
  const w = r.walls[0], fwd = w.a.x < w.b.x;
  const spans = r.openings.map((o) => [...(fwd ? [60 + o.offset, 60 + o.offset + o.width] : [700 - o.offset - o.width, 700 - o.offset]), !!o.cased]).sort((p, q) => p[0] - q[0]);
  assert.deepEqual(spans, [[220, 256, false], [340, 388, true], [500, 530, false]]);
});

test("a hall wall running into an empty gap keeps it two walls even with cased openings on", () => {
  const hall = [[236, 103, 236, 300], [240, 103, 240, 300]];
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500), ...hall]), TRACE, BOX));
  assert.ok(r.ok);
  assert.deepEqual(r.openings, []);
  assert.equal(r.walls.filter((w) => w.a.y === w.b.y).length, 2);
});

test("a glazing line along the wall inside the gap makes it a window", () => {
  const r = /** @type {any} */ (findWalls(page([...piece(100, 300), ...piece(348, 500), [300, 100, 348, 100], [300, 99, 348, 99]]), TRACE, BOX));
  assert.ok(r.ok);
  assert.equal(r.walls.length, 1);
  assert.equal(r.openings.length, 1);
  assert.equal(r.openings[0].kind, "window");
  assert.equal(r.openings[0].width, 48);
});

test("a threshold line on the face is not glass: with no swing the gap stays open", () => {
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500), [220, 103, 256, 103]]), TRACE, BOX));
  // the face line across the gap merges the faces (gaps under 15 in) or not; either way no window is read from a line on the face
  assert.ok(r.ok);
  assert.ok(r.openings.every((o) => o.kind !== "window"), JSON.stringify(r.openings));
});

test("a hall wall running into the gap keeps it two walls, swing or not", () => {
  const d = swing(220, 36);
  // a 4 in partition from y = 100 down to y = 300, centred on x = 238, between the two pieces
  const hall = [[236, 103, 236, 300], [240, 103, 240, 300]];
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500), ...hall, ...d.leaf], d.arc), TRACE, BOX));
  assert.ok(r.ok);
  assert.deepEqual(r.openings, []);
  assert.equal(r.walls.filter((w) => w.a.y === w.b.y).length, 2);
});

test("two doors in one wall, drawn either way round, give one wall with both doors in order", () => {
  const d1 = swing(220, 36), d2 = swing(400, 30);
  const lines = [...piece(100, 220), ...piece(256, 400), ...piece(430, 600), ...d1.leaf, ...d2.leaf];
  for (const flip of [false, true]) {
    const L = flip ? lines.map(([x0, y0, x1, y1]) => [x1, y1, x0, y0]) : lines;
    const r = /** @type {any} */ (findWalls(page(L, [...d1.arc, ...d2.arc]), TRACE, BOX));
    assert.ok(r.ok);
    assert.equal(r.walls.length, 1, JSON.stringify(r.walls));
    const w = r.walls[0], fwd = w.a.x < w.b.x;
    const spans = r.openings.map((o) => (fwd ? [100 + o.offset, 100 + o.offset + o.width] : [600 - o.offset - o.width, 600 - o.offset])).sort((p, q) => p[0] - q[0]);
    assert.deepEqual(spans, [[220, 256], [400, 430]]);
    assert.ok(r.openings.every((o) => o.kind === "door"));
  }
});

test("gaps narrower than GAP_MIN or wider than GAP_MAX are left alone", () => {
  const narrow = swing(220, GAP_MIN - 2), wide = swing(220, GAP_MAX + 6);
  const a = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(220 + GAP_MIN - 2, 500), ...narrow.leaf], narrow.arc), TRACE, BOX));
  assert.equal(a.openings.length, 0);
  const b = /** @type {any} */ (findWalls(page([...piece(40, 220), ...piece(220 + GAP_MAX + 6, 760), ...wide.leaf], wide.arc), TRACE, BOX));
  assert.equal(b.openings.length, 0);
});

test("walls not in line are never joined", () => {
  const walls = [{ a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, thickness: 6 }, { a: { x: 136, y: 2 }, b: { x: 300, y: 2 }, thickness: 6 }];
  const marks = [{ a: { x: 118, y: 0 }, b: { x: 120, y: 3 }, curve: true }];
  assert.equal(bridgeDoorGaps(walls, marks, 6).length, 2);
  assert.equal(bridgeDoorGaps(walls, [], 6).length, 2, "out of line, not even as a cased opening");
  walls[1].a.y = walls[1].b.y = 0.5;
  const j = bridgeDoorGaps(walls, marks, 6);
  assert.equal(j.length, 1);
  assert.deepEqual(j[0].openings, [{ kind: "door", offset: 100, width: 36 }]);
});

test("the takeoff reads the found door: a header and its jacks, not two walls' end studs", () => {
  const d = swing(220, 36);
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500), ...d.leaf], d.arc), TRACE, BOX));
  const sk = emptySketch();
  const ids = r.walls.map((w) => addWall(sk, w.a, w.b)?.id);
  for (const o of r.openings) assert.ok(addOpening(sk, ids[o.wall], o.kind, o.offset + o.width / 2, o.width).ok);
  const p = planFromSketch(sk);
  assert.ok(p.ok, (p.errors || []).join(" "));
  assert.equal(p.stats.walls, 1);
  assert.equal(p.stats.openings, 1);
  const op = p.plan.walls[0].openings[0];
  assert.equal(op.kind ?? "door", "door");
  assert.equal(op.width, 36);
  const t = /** @type {any} */ (takeoff({ ...samplePlan(), walls: p.plan.walls }));
  assert.ok(t.ok, (t.errors || []).join(" "));
  const header = t.cuts.filter((c) => c.kind === "header");
  assert.deepEqual(header.map((c) => [c.size, c.length, c.qty]), [["2x10", 39, 2]], "a two-ply header, the door plus 1-1/2 in bearing each side");
  // without the swing (leaf and arc) the same sheet is two walls: no header, and no plate across the door
  const bare = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500)]), TRACE, BOX, { cased: false }));
  const sk2 = emptySketch();
  for (const w of bare.walls) addWall(sk2, w.a, w.b);
  const t2 = /** @type {any} */ (takeoff({ ...samplePlan(), walls: planFromSketch(sk2).plan.walls }));
  assert.equal(t2.summary.walls, 2);
  assert.equal(t2.cuts.filter((c) => c.kind === "header").length, 0);
  const plate = (x, kind) => x.cuts.filter((c) => c.kind === kind).reduce((n, c) => n + c.length * c.qty, 0);
  assert.equal(plate(t, "top plate") - plate(t2, "top plate"), 36, "the joined wall's top plate runs over the door");
  assert.equal(plate(t, "bottom plate"), plate(t2, "bottom plate"), "and its bottom plate stops at the door either way");
});

test("the takeoff frames a cased opening like the door it replaces: the same header and plates", () => {
  const d = swing(220, 36);
  const frame = (/** @type {any} */ r) => {
    const sk = emptySketch();
    const ids = r.walls.map((w) => addWall(sk, w.a, w.b)?.id);
    for (const o of r.openings) assert.ok(addOpening(sk, ids[o.wall], o.kind, o.offset + o.width / 2, o.width).ok);
    const t = /** @type {any} */ (takeoff({ ...samplePlan(), walls: planFromSketch(sk).plan.walls }));
    assert.ok(t.ok, (t.errors || []).join(" "));
    return t.cuts.filter((c) => ["header", "top plate", "bottom plate", "king stud", "jack stud"].includes(c.kind)).map((c) => [c.kind, c.size, c.length, c.qty]).sort();
  };
  const door = frame(findWalls(page([...piece(100, 220), ...piece(256, 500), ...d.leaf], d.arc), TRACE, BOX));
  const cased = frame(findWalls(page([...piece(100, 220), ...piece(256, 500)]), TRACE, BOX));
  assert.ok(door.some((c) => c[0] === "header"));
  assert.deepEqual(cased, door);
});

// The VA Small Home prototype's CAD export (docs/plan-pdf-real-sheet.md) draws
// each swing arc as straight 7.5 in chords, not as a curve, and the two rooms'
// fills meet on the wall's centre line, so a fill edge runs across every
// doorway. Before the leaf check, that edge passed the window test: on its
// pages 43 and 47 all 21 joined openings with no curve were read as windows,
// and every one is a door.
test("a doorway drawn as a CAD export draws it (chord arc, fill edge on the centre line) is a door, not a window", () => {
  const d = swing(220, 36);
  const fillEdge = [[220, 100, 256, 100]];
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500), ...fillEdge, ...d.leaf, ...d.arc]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 1);
  assert.deepEqual(r.openings.map((o) => [o.kind, o.width, !!o.cased]), [["door", 36, false]]);
});

test("the leaf alone makes a door, whichever way it swings and from either jamb", () => {
  for (const leaf of [[220, 103, 220, 139], [256, 97, 256, 61], [256, 103, 230, 128], [220.5, 102, 220.5, 140]]) {
    const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500), [220, 100, 256, 100], leaf]), TRACE, BOX));
    assert.deepEqual(r.openings.map((o) => o.kind), ["door"], JSON.stringify(leaf));
  }
});

test("a leaf in a gap that runs past the door to a jamb stub (48 in leaf, 56 in gap) is a door", () => {
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(276, 500), [220, 100, 276, 100], [228, 97, 228, 49]]), TRACE, BOX));
  assert.deepEqual(r.openings.map((o) => [o.kind, o.width]), [["door", 56]]);
});

test("glass with no leaf is still a window; a short or level line standing in the gap is not a leaf", () => {
  const glass = [[300, 100, 348, 100], [300, 99, 348, 99]];
  for (const extra of [[], [[300, 103, 300, 110]], [[310, 140, 340, 140]], [[300, 103, 300, 170]]]) {
    const r = /** @type {any} */ (findWalls(page([...piece(100, 300), ...piece(348, 500), ...glass, ...extra]), TRACE, BOX));
    assert.deepEqual(r.openings.map((o) => o.kind), ["window"], JSON.stringify(extra));
  }
});
