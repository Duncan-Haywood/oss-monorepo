import { test } from "node:test";
import assert from "node:assert/strict";
import { takeoff, samplePlan } from "./engine.mjs";
import { budget } from "./budget.mjs";
import { checkPenetrations, validateFloor, layoutFloor, floorCuts, joistCentres, sampleFloor, floorText } from "./floor.mjs";

const plan = () => ({ ...samplePlan(), walls: [] });

test("joist centres: edge joists plus every multiple of the spacing", () => {
  const c = joistCentres(480, 16);
  assert.equal(c[0], 0.75);
  assert.equal(c.at(-1), 479.25);
  assert.ok(c.includes(16) && c.includes(464));
  assert.ok(!c.includes(480)); // an interior centre never crowds the edge joist
});

test("a 40 x 28 ft floor with a beam gets two joist runs per line, each within the longest board", () => {
  const l = layoutFloor(sampleFloor(), plan());
  assert.ok(l.ok);
  assert.equal(l.joists.length, l.centres.length * 2);
  for (const j of l.joists) assert.ok(j.length <= 192);
  assert.equal(l.joists.filter((j) => j.y < 100).reduce((s, j) => s + j.length, 0) / l.centres.length, 168 - 1.5);
});

test("a joist run longer than the longest board is rejected with the way out", () => {
  const l = layoutFloor({ ...sampleFloor(), beam: undefined }, plan());
  assert.equal(l.ok, false);
  assert.match(l.errors[0], /beam/);
});

test("rim boards cover the full width and splice over a joist", () => {
  const l = layoutFloor(sampleFloor(), plan());
  for (const side of ["front", "back"]) {
    const ps = l.rims.filter((r) => r.side === side);
    assert.ok(Math.abs(ps.reduce((s, r) => s + r.length, 0) - 480) < 1e-6);
    let at = 0;
    for (const p of ps.slice(0, -1)) { at += p.length; assert.ok(l.centres.some((c) => Math.abs(c - at) < 1e-6)); }
  }
});

test("subfloor joints land on joist centres and alternate courses stagger", () => {
  const l = layoutFloor(sampleFloor(), plan());
  for (const c of l.courses) {
    const total = c.pieces.reduce((s, p) => s + p.length, 0);
    assert.ok(Math.abs(total - 480) < 1e-6);
    let at = 0;
    for (const p of c.pieces.slice(0, -1)) { at += p.length; assert.ok(l.centres.some((x) => Math.abs(x - at) < 1e-6), `joint at ${at}`); }
  }
  assert.notEqual(l.courses[0].pieces[0].length, l.courses[1].pieces[0].length);
  assert.equal(l.courses.length, 7); // 336 / 48
  assert.equal(l.sheets.count >= Math.ceil(l.sheets.area / 32), true);
});

test("a depth that is not a multiple of 4 ft ends in a ripped course and says so", () => {
  const l = layoutFloor({ ...sampleFloor(), depth: 330, beam: 160 }, plan());
  assert.equal(l.courses.at(-1).width, 330 - 6 * 48);
  assert.ok(l.notes.some((n) => /ripped/.test(n)));
});

test("floor lumber joins the wall order through takeoff", () => {
  const p = plan();
  const l = layoutFloor(sampleFloor(), p);
  const cuts = floorCuts(l);
  const r = takeoff({ ...p, walls: [{ id: "A", length: 120, stud: "2x4" }] }, cuts);
  assert.ok(r.ok);
  const need = l.joists.reduce((s, j) => s + j.length, 0) + l.rims.reduce((s, x) => s + x.length, 0);
  const o = r.orders.find((x) => x.size === "2x10");
  assert.ok(o.bought >= need);
  assert.ok(o.proven || o.cost >= o.bound);
});

test("blocking rows put a piece in every bay", () => {
  const l = layoutFloor({ ...sampleFloor(), blockingRows: 2 }, plan());
  assert.equal(l.blocks.length, 2 * (l.centres.length - 1));
  assert.ok(floorText(l).length > 5);
});

test("a wall along the joists gets a companion joist on its side, in the cut list as its own kind", () => {
  const l = layoutFloor({ ...sampleFloor(), doubleUnder: [100, 2] }, plan());
  assert.ok(l.ok);
  assert.equal(l.doubled.length, 2);
  assert.equal(l.joists.filter((j) => j.doubled).length, 4); // two runs each (beam)
  const near = l.doubled[0]; // wall at 100 in: nearest joist centre 96, companion on the + side
  assert.equal(near.x, l.centres[near.joist] + 1.5);
  assert.ok(l.doubled[1].x > l.centres[0]); // edge joist doubles inward
  const rows = floorCuts(l).filter((r) => r.kind === "doubled floor joist");
  assert.equal(rows.reduce((s, r) => s + r.qty, 0), 4);
  assert.equal(layoutFloor({ ...sampleFloor(), doubleUnder: [900] }, plan()).ok, false);
});

test("a stairwell cuts the joists it crosses, doubles the trimmers and headers, and keeps the lumber accounted for", () => {
  const base = layoutFloor(sampleFloor(), plan());
  const l = layoutFloor({ ...sampleFloor(), openings: [{ x: 100, y: 40, width: 36, depth: 100 }] }, plan());
  assert.ok(l.ok, JSON.stringify(l.errors));
  const [o] = l.openings;
  assert.equal(o.left, 96); // joist at or before x = 100
  assert.equal(o.right, 144); // first joist at or past 136
  assert.equal(o.clearWidth, 48 - 1.5);
  const tails = l.joists.filter((j) => j.tail);
  assert.equal(tails.length, 2 * 2); // joists at 112 and 128: front tail and rear tail; their run past the beam is a full joist
  assert.equal(l.joists.filter((j) => !j.tail && !j.trimmer && !j.header && (j.x + 0.75 === 112 || j.x + 0.75 === 128)).length, 2);
  const hdr = l.joists.filter((j) => j.header);
  assert.equal(hdr.length, 4);
  assert.ok(hdr.every((h) => h.length === 48 - 1.5));
  assert.equal(l.joists.filter((j) => j.trimmer).length >= 2, true);
  // no joist piece enters a header zone
  for (const j of tails.filter((t) => t.y < 168)) assert.ok(j.y + j.length <= o.y - 3 + 1e-9 || j.y >= o.y + o.depth + 3 - 1e-9);
  // net joist length falls by the opening plus header zones, rises by the trimmers and headers
  const sum = (a) => a.reduce((s, j) => s + j.length, 0);
  assert.ok(sum(l.joists.filter((j) => !j.trimmer && !j.header)) < sum(base.joists));
  const rows = floorCuts(l);
  assert.equal(rows.filter((r) => r.kind === "floor header").reduce((s, r) => s + r.qty, 0), 4);
  assert.ok(takeoff({ ...plan(), walls: [{ id: "A", length: 120, stud: "2x4" }] }, rows).ok);
  assert.ok(floorText(l).join("\n").includes("clear"));
});

test("openings that leave the floor, are tiny or sit over the beam are refused", () => {
  const bad = (o) => layoutFloor({ ...sampleFloor(), openings: [o] }, plan());
  assert.equal(bad({ x: 100, y: 40, width: 6, depth: 100 }).ok, false);
  assert.equal(bad({ x: 460, y: 40, width: 36, depth: 100 }).ok, false);
  assert.equal(bad({ x: 100, y: 120, width: 36, depth: 100 }).ok, false); // over the beam at 168
  assert.equal(bad({ x: 100, y: 2, width: 36, depth: 60 }).ok, false);
});

test("the subfloor is cut around a stairwell: pieces inside are dropped, crossed ones shortened, bitten ones notched, and the area is exact", () => {
  const base = layoutFloor(sampleFloor(), plan());
  const l = layoutFloor({ ...sampleFloor(), openings: [{ x: 100, y: 40, width: 36, depth: 100 }] }, plan());
  assert.ok(l.ok, JSON.stringify(l.errors));
  const hole = (144 - 0.75 - (96 + 0.75)) * 100;
  assert.ok(Math.abs(l.sheets.area - (base.sheets.area - hole / 144)) < 1e-9);
  // piece area in the courses = floor area minus the opening, plus the notched rectangles' bitten corners (slivers aside)
  let covered = 0;
  for (const c of l.courses) for (const p of c.pieces) covered += p.length * c.width - (p.notches || []).reduce((s, n) => s + n.width * n.depth, 0);
  const gap = 480 * 336 - hole - covered; // slivers under 3 in beside the trimmers are offcut, at most one each side per course
  assert.ok(gap >= -1e-6 && gap <= 2 * 3 * 48 * l.courses.length, String(gap));
  assert.ok(l.sheets.count <= base.sheets.count);
  assert.ok(l.courses.some((c) => c.pieces.some((p) => p.notches)) || l.courses.some((c, i) => c.pieces.length !== base.courses[i].pieces.length));
  assert.ok(floorText(l).join("\n").includes("cut around the clear opening"));
});

test("two stairwells each get their own trimmers and headers, joists between them are cut by both, and overlapping ones are refused", () => {
  const one = (o) => layoutFloor({ ...sampleFloor(), openings: [o] }, plan());
  const a = { x: 100, y: 40, width: 36, depth: 100 }, b = { x: 300, y: 190, width: 36, depth: 100 };
  const l = layoutFloor({ ...sampleFloor(), openings: [a, b] }, plan());
  assert.ok(l.ok, JSON.stringify(l.errors));
  assert.equal(l.openings.length, 2);
  assert.equal(l.joists.filter((j) => j.header).length, 8);
  assert.equal(l.trimmers.length, 4);
  // headers and trimmers are exactly those of the two single-opening floors together
  const count = (r, k) => r.joists.filter((j) => j[k]).length;
  assert.equal(count(l, "header"), count(one(a), "header") + count(one(b), "header"));
  assert.equal(count(l, "trimmer"), count(one(a), "trimmer") + count(one(b), "trimmer"));
  // subfloor area is the floor minus both clear openings
  const base = layoutFloor(sampleFloor(), plan());
  const hole = (o) => (o.right - 0.75 - (o.left + 0.75)) * o.depth;
  const removed = l.openings.reduce((s, o) => s + hole(o), 0);
  assert.ok(Math.abs(l.sheets.area - (base.sheets.area - removed / 144)) < 1e-9);
  assert.ok(l.joists.every((j) => j.length > 0));
  // overlapping in plan, or sharing a trimmer bay, is refused; same joist bays but far apart in depth is fine
  const clash = layoutFloor({ ...sampleFloor(), openings: [a, { ...a, y: 100, depth: 40 }] }, plan());
  assert.equal(clash.ok, false);
  assert.match(clash.errors.join(" "), /too close/);
  assert.equal(layoutFloor({ ...sampleFloor(), openings: [a, { x: 120, y: 190, width: 24, depth: 60 }] }, plan()).ok, true);
  assert.equal(layoutFloor({ ...sampleFloor(), openings: [a, { x: 150, y: 40, width: 24, depth: 100 }] }, plan()).ok, false); // trimmers collide
});

test("joist hangers: tail-joist ends at the headers and four double hangers per opening, hand-counted", () => {
  assert.equal(layoutFloor(sampleFloor(), plan()).hangers.count, 0);
  // joists at 112 and 128 are cut by the stairwell (y 40 to 140, beam at 168): each has a piece ending at the front
  // header and a piece starting at the rear header; the span past the beam is whole. 2 lines x 2 ends = 4 singles.
  const l = layoutFloor({ ...sampleFloor(), openings: [{ x: 100, y: 40, width: 36, depth: 100 }] }, plan());
  assert.deepEqual([l.hangers.singles, l.hangers.doubles, l.hangers.count], [4, 4, 8]);
  assert.ok(floorText(l).join("\n").includes("8 hangers"));
  assert.ok(l.notes.some((n) => n.includes("8 joist hangers counted")));
  const b = budget({ floor: l }, { joistHanger: 2, doubleJoistHanger: 5 });
  const line = (n) => b.lines.find((x) => x.item === n);
  assert.equal(line("Joist hangers").qty, 4);
  assert.equal(line("Double joist hangers").qty, 4);
  assert.equal(line("Double joist hangers").amount, 20);
});

test("hanger nails: typed per-hanger counts times the hangers counted, into the budget", () => {
  const o = [{ x: 100, y: 40, width: 36, depth: 100 }];
  assert.equal(layoutFloor({ ...sampleFloor(), openings: o }, plan()).hangers.nails, undefined);
  // 4 singles x 6 + 4 doubles x 10 = 64 nails
  const l = layoutFloor({ ...sampleFloor(), openings: o, hangerNails: { single: 6, double: 10 } }, plan());
  assert.equal(l.hangers.nails, 64);
  assert.ok(l.notes.some((n) => n.includes("64 hanger nails counted")));
  assert.equal(budget({ floor: l }, { hangerNail: 0.05 }).lines.find((x) => x.item === "Joist hanger nails").amount, 3.2);
  assert.equal(layoutFloor({ ...sampleFloor(), openings: o, hangerNails: { single: -1 } }, plan()).ok, false);
});

test("a cantilever lengthens the joists, rims and subfloor past the back support, hand-counted", () => {
  const base = layoutFloor(sampleFloor(), plan());
  const l = layoutFloor({ ...sampleFloor(), cantilever: 24 }, plan());
  assert.ok(l.ok);
  assert.equal(l.depth, 336 + 24);
  assert.equal(l.supportedDepth, 336);
  // the back run grows by exactly the overhang, the front run is unchanged
  const back = (r) => r.joists.filter((j) => j.y >= 168 && !j.header);
  assert.equal(back(l)[0].length - back(base)[0].length, 24);
  assert.equal(l.joists.filter((j) => j.y < 100)[0].length, base.joists.filter((j) => j.y < 100)[0].length);
  // 360 in is 7.5 courses of 48: seven full and one 24 in strip
  assert.equal(l.courses.length, 8);
  assert.equal(l.courses.at(-1).width, 24);
  assert.ok(l.sheets.area === 480 * 360 / 144);
  assert.ok(l.notes.some((n) => /cantilever 2. 0/i.test(n)) && !l.notes.some((n) => /rule of thumb/.test(n)));
});

test("a cantilever over a third of the span is flagged, and one over 8 ft is refused", () => {
  const l = layoutFloor({ ...sampleFloor(), cantilever: 120 }, plan());
  assert.equal(l.ok, false); // 10 ft is out of range
  const m = layoutFloor({ ...sampleFloor(), depth: 192, beam: 96, cantilever: 96 }, plan());
  assert.ok(m.ok);
  assert.ok(m.notes.some((n) => /rule of thumb/.test(n)));
  // past a beam the backspan is the rear joist piece (240 - 120 = 120 in), not the whole floor: 48 in out is 0.40 of it
  // (0.20 of the 240 in floor, which the note used to quote and did not flag)
  const b = layoutFloor({ ...sampleFloor(), depth: 240, beam: 120, cantilever: 48 }, plan());
  assert.ok(b.ok, JSON.stringify(b.errors));
  assert.ok(b.notes.some((n) => /0\.40 of the 10' 0" backspan/.test(n) && /rule of thumb/.test(n)), b.notes.join("\n"));
});

test("joist holes and notches: 2x10 (9.25 in deep) against hand-worked limits", () => {
  // hole limit 9.25/3 = 3.083 in; notch 9.25/6 = 1.542 in, 3.083 in long; end notch 9.25/4 = 2.3125 in; middle third of 168 in is 56..112
  const r = checkPenetrations("2x10", 168, [
    { type: "hole", at: 40, size: 3 },
    { type: "hole", at: 40, size: 3.5 },
    { type: "hole", at: 40, size: 2, fromEdge: 1.5 },
    { type: "hole", at: 5, size: 2 },
    { type: "notch", at: 20, size: 1.5, length: 3 },
    { type: "notch", at: 20, size: 2, length: 3 },
    { type: "notch", at: 80, size: 1, length: 3 },
    { type: "notch", at: 54, size: 1, length: 3 },
    { type: "notch", at: 0, size: 2.25, length: 3, end: true },
    { type: "notch", at: 0, size: 2.5, length: 3, end: true },
  ]);
  assert.deepEqual(r.map((x) => x.ok), [true, false, false, false, true, false, false, false, true, false]);
  assert.match(r[1].why[0], /hole 3-1\/2.* is over 3-1\/16/);
  assert.match(r[6].why[0], /middle third/);
  assert.match(r[7].why[0], /reaches into the middle third/);
  assert.equal(checkPenetrations("2x10", 168, [{ type: "pipe", at: 1, size: 1 }])[0].why[0], "unknown type pipe");
});

test("floor layout reports a failing penetration as a note and passes the rows through", () => {
  const l = layoutFloor({ ...sampleFloor(), penetrations: [{ type: "hole", at: 60, size: 4 }, { type: "hole", at: 60, size: 2 }] }, samplePlan());
  assert.equal(l.penetrations.length, 2);
  assert.equal(l.penetrations[0].ok, false);
  assert.equal(l.penetrations[1].ok, true);
  assert.ok(l.notes.some((n) => /Joist hole 1:/.test(n)));
  assert.ok(!l.notes.some((n) => /Joist hole 2:/.test(n)));
});

test("stairwell header check: bending, shear and deflection by hand, typed figures only", () => {
  const hc = { liveLoad: 40, deadLoad: 10, Fb: 900, Fv: 180, E: 1300000 };
  const l = layoutFloor({ ...sampleFloor(), openings: [{ x: 100, y: 30, width: 36, depth: 100 }], headerCheck: hc }, plan());
  assert.ok(l.ok);
  const front = l.headerChecks.find((r) => r.side === "front");
  // 25.5 in tail -> 12.75 in = 1.0625 ft strip x 50 psf = 53.125 lb/ft over 46.5 in clear
  assert.equal(front.span, 46.5);
  assert.equal(front.tail, 25.5);
  assert.ok(Math.abs(front.load - 53.125) < 1e-9);
  const S = (3 * 9.25 ** 2) / 6; // two 1.5 in plies, 9.25 in deep
  assert.ok(Math.abs(front.fb - (((53.125 / 12) * 46.5 ** 2) / 8) / S) < 1e-9);
  assert.ok(Math.abs(front.fv - (1.5 * ((53.125 / 12) * 46.5) / 2) / (3 * 9.25)) < 1e-9);
  assert.ok(front.ok);
  assert.ok(l.notes.some((n) => /front header.*passes/.test(n)));
});

test("a header that is too weak for the typed strengths is reported with what it breaks", () => {
  const hc = { liveLoad: 40, deadLoad: 10, Fb: 20, Fv: 5, E: 1300000, deflLimit: 360 };
  const l = layoutFloor({ ...sampleFloor(), openings: [{ x: 100, y: 30, width: 36, depth: 100 }], headerCheck: hc }, plan());
  const back = l.headerChecks.find((r) => r.side === "back");
  assert.equal(back.ok, false);
  assert.ok(back.breaks.some((b) => /^bending/.test(b)) && back.breaks.some((b) => /^shear/.test(b)));
  assert.ok(l.notes.some((n) => /back header.*FAILS/.test(n)));
});

test("headerCheck needs typed loads and strengths and an opening", () => {
  assert.ok(layoutFloor({ ...sampleFloor(), headerCheck: { liveLoad: 40 } }, plan()).errors.some((e) => /headerCheck\.Fb/.test(e)));
  const none = layoutFloor({ ...sampleFloor(), headerCheck: { liveLoad: 40, deadLoad: 10, Fb: 900, Fv: 180, E: 1300000 } }, plan());
  assert.ok(none.errors.some((e) => /at least one opening/.test(e)));
});

test("header end reaction is wL/2 and is checked against a typed hanger capacity", () => {
  const hc = { liveLoad: 40, deadLoad: 10, Fb: 900, Fv: 180, E: 1300000 };
  const o = [{ x: 100, y: 30, width: 36, depth: 100 }];
  const front = layoutFloor({ ...sampleFloor(), openings: o, headerCheck: hc }, plan()).headerChecks.find((r) => r.side === "front");
  assert.ok(Math.abs(front.reaction - (53.125 / 12) * 46.5 / 2) < 1e-9);
  const weak = layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, hangerCapacity: 50 } }, plan()).headerChecks.find((r) => r.side === "front");
  assert.equal(weak.ok, false);
  assert.ok(weak.breaks.some((b) => /end reaction/.test(b)));
  assert.ok(layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, hangerCapacity: -1 } }, plan()).errors.some((e) => /hangerCapacity/.test(e)));
});

test("trimmer check: point load from the header plus a half-spacing strip, by hand", () => {
  const hc = { liveLoad: 40, deadLoad: 10, Fb: 900, Fv: 180, E: 1300000 };
  const l = layoutFloor({ ...sampleFloor(), openings: [{ x: 100, y: 30, width: 36, depth: 100 }], headerCheck: hc }, plan());
  const t = l.trimmerChecks.find((r) => r.side === "front");
  const h = l.headerChecks.find((r) => r.side === "front");
  assert.equal(t.point, h.reaction);
  // statics: reactions sum to the total load and the moment at the point load matches R1*a - w a^2/2
  const w = t.uniform / 12, L = t.span;
  assert.ok(Math.abs(t.reactions[0] + t.reactions[1] - (w * L + t.point)) < 1e-9);
  const a = t.a, R1 = (w * L) / 2 + (t.point * (L - a)) / L;
  assert.ok(t.moment >= R1 * a - (w * a * a) / 2 - 1e-9);
  assert.ok(Math.abs(t.fb - t.moment / ((3 * 9.25 ** 2) / 6)) < 1e-9);
  assert.ok(l.notes.some((n) => /trimmer under the front header/.test(n)));
  const weak = layoutFloor({ ...sampleFloor(), openings: [{ x: 100, y: 30, width: 36, depth: 100 }], headerCheck: { ...hc, Fb: 20 } }, plan());
  assert.equal(weak.trimmerChecks[0].ok, false);
});

test("stair top reaction adds a mid-span point load to the header it hangs from, by hand", () => {
  const hc = { liveLoad: 40, deadLoad: 10, Fb: 900, Fv: 180, E: 1300000 };
  const o = [{ x: 100, y: 30, width: 36, depth: 100 }];
  const base = layoutFloor({ ...sampleFloor(), openings: o, headerCheck: hc }, plan()).headerChecks.find((r) => r.side === "front");
  const withStair = layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, stairReaction: 400, stairReactionLive: 320, stairSide: "front" } }, plan());
  const f = withStair.headerChecks.find((r) => r.side === "front"), b = withStair.headerChecks.find((r) => r.side === "back");
  const S = (3 * 9.25 ** 2) / 6, I = (3 * 9.25 ** 3) / 12, L = 46.5;
  assert.ok(Math.abs(f.fb - (base.fb + ((400 * L) / 4) / S)) < 1e-9);
  assert.ok(Math.abs(f.reaction - (base.reaction + 200)) < 1e-9);
  assert.ok(Math.abs(f.defl - (base.defl + (320 * L ** 3) / (48 * 1300000 * I))) < 1e-9);
  assert.ok(Math.abs(b.fb - layoutFloor({ ...sampleFloor(), openings: o, headerCheck: hc }, plan()).headerChecks.find((r) => r.side === "back").fb) < 1e-9, "the other header is unchanged");
  assert.ok(withStair.notes.some((n) => /400 lb top reaction as a mid-span point load/.test(n)));
  assert.ok(layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, stairReaction: 400 } }, plan()).errors.some((e) => /stairSide/.test(e)));
  assert.ok(layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, stairReaction: 400, stairSide: "front", stairReactionLive: 900 } }, plan()).errors.some((e) => /stairReactionLive/.test(e)));
});

test("trimmer end reaction is checked against a typed bearing capacity", () => {
  const hc = { liveLoad: 40, deadLoad: 10, Fb: 900, Fv: 180, E: 1300000 };
  const o = [{ x: 100, y: 30, width: 36, depth: 100 }];
  const base = layoutFloor({ ...sampleFloor(), openings: o, headerCheck: hc }, plan()).trimmerChecks[0];
  const big = Math.max(...base.reactions);
  const pass = layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, bearingCapacity: big + 1 } }, plan()).trimmerChecks[0];
  assert.ok(!pass.breaks.some((b) => /bearing/.test(b)));
  const weak = layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, bearingCapacity: big - 1 } }, plan()).trimmerChecks[0];
  assert.equal(weak.ok, false);
  assert.ok(weak.breaks.some((b) => /bearing capacity/.test(b)));
  assert.ok(layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, bearingCapacity: 0 } }, plan()).errors.some((e) => /bearingCapacity/.test(e)));
});

test("header ties: straps = ceil(typed force / typed capacity), both required together", () => {
  const hc = { liveLoad: 40, deadLoad: 10, Fb: 900, Fv: 180, E: 1300000 };
  const o = [{ x: 100, y: 30, width: 36, depth: 100 }];
  const l = layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, tieForce: 2500, tieCapacity: 1000 } }, plan());
  assert.ok(l.ok);
  assert.ok(l.headerChecks.every((r) => r.ties === 3));
  assert.ok(l.notes.some((n) => /Ties: 3 straps at the typed 1000 lb each for the typed 2500 lb/.test(n)));
  assert.equal(layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, tieForce: 1000, tieCapacity: 1000 } }, plan()).headerChecks[0].ties, 1);
  assert.equal(layoutFloor({ ...sampleFloor(), openings: o, headerCheck: hc }, plan()).headerChecks[0].ties, null);
  assert.ok(layoutFloor({ ...sampleFloor(), openings: o, headerCheck: { ...hc, tieForce: 900 } }, plan()).errors.some((e) => /tieCapacity/.test(e)));
});

test("cantilever joist check matches hand statics (2x10 at 16 in, 8 ft backspan, 2 ft out)", () => {
  const hc = { liveLoad: 40, deadLoad: 15, Fb: 1200, Fv: 150, E: 1600000 };
  const l = layoutFloor({ ...sampleFloor(), beam: undefined, depth: 96, cantilever: 24, headerCheck: hc }, plan());
  const c = l.cantileverCheck;
  // w = 55 psf x 16/144 = 6.1111 lb/in; Ra = w (96^2 - 24^2)/(2 x 96) = 270.0; Rb = w x 120^2 / 192 = 458.33
  assert.ok(Math.abs(c.reactions[0] - 6.1111111 * (9216 - 576) / 192) < 1e-6);
  assert.ok(Math.abs(c.reactions[1] - 458.3333) < 1e-3);
  assert.ok(Math.abs(c.reactions[0] + c.reactions[1] - 6.1111111 * 120) < 1e-4); // equilibrium
  // negative moment w a^2 / 2 = 1760; positive Ra^2 / 2w = 5967 wins; S = 1.5 x 9.25^2 / 6 = 21.39 in^3
  assert.ok(Math.abs(c.moment - (275 * 275) / (2 * 6.1111111)) < 1);
  assert.ok(Math.abs(c.fb - c.moment / 21.390625) < 1e-6);
  // tip deflection, live only: wL = 40 x 16/144 = 4.444; I = 1.5 x 9.25^3 / 12 = 98.93
  const wL = 40 * 16 / 144, I = 1.5 * 9.25 ** 3 / 12;
  assert.ok(Math.abs(c.defl - (wL * 24 ** 4 / (8 * 1.6e6 * I) + wL * 24 ** 3 * 96 / (6 * 1.6e6 * I))) < 1e-9);
  assert.equal(c.uplift, 0); // dead 15 psf x 16/144 x 96 / 2 = 80 lb vs 6.111 x 576 / 192 = 18.3 lb... no uplift
  assert.ok(l.notes.some((n) => /Cantilever joist, 2x10/.test(n)));
});

test("a long overhang on a short backspan fails and reports uplift on the near support", () => {
  const hc = { liveLoad: 40, deadLoad: 10, Fb: 250, Fv: 150, E: 1600000 };
  const l = layoutFloor({ ...sampleFloor(), beam: undefined, depth: 48, cantilever: 48, headerCheck: hc }, plan());
  const c = l.cantileverCheck;
  assert.equal(c.ok, false);
  assert.ok(c.uplift > 0, "overhang equal to the backspan lifts the near support");
  // dead on backspan 10 x 16/144 x 48 / 2 = 26.67 lb; all on overhang 50 x 16/144 x 48^2 / 96 = 133.33 lb
  assert.ok(Math.abs(c.uplift - (133.3333 - 26.6667)) < 1e-3);
  assert.ok(l.notes.some((n) => /FAILS/.test(n) && /tie-down/.test(n)));
});

test("no cantilever check without typed loads, and cantDeflLimit is range-checked", () => {
  assert.equal(layoutFloor({ ...sampleFloor(), cantilever: 24 }, plan()).cantileverCheck, null);
  const hc = { liveLoad: 40, deadLoad: 10, Fb: 1200, Fv: 150, E: 1600000, cantDeflLimit: 10 };
  const l = layoutFloor({ ...sampleFloor(), cantilever: 24, headerCheck: hc }, plan());
  assert.equal(l.ok, false);
});

test("validateFloor refuses hostile penetrations, limits and text loads (2026-11-04)", () => {
  const bad = (patch) => validateFloor({ ...sampleFloor(), ...patch }, samplePlan());
  assert.deepEqual(bad({ penetrations: [{ type: "hole", at: 60, size: 2 }] }), []);
  // before: a hole with no size passed every comparison and read "ok"
  assert.ok(bad({ penetrations: [{ type: "hole", at: 60 }] }).length);
  assert.ok(bad({ penetrations: [{ type: "hole", at: 60, size: "2" }] }).length);
  assert.ok(bad({ penetrations: [{ type: "hole", at: 60, size: NaN }] }).length);
  assert.ok(bad({ penetrations: [{ type: "slot", at: 60, size: 2 }] }).length);
  assert.ok(bad({ penetrations: [null] }).length); // before: raw TypeError
  assert.ok(bad({ penetrations: "x" }).length);
  assert.ok(bad({ penetrations: [{ type: "hole", at: 9999, size: 2 }] }).length);
  assert.ok(bad({ limits: { hole: "0.9" } }).length);
  assert.ok(bad({ headerCheck: { liveLoad: "40", deadLoad: 10, Fb: 1000, Fv: 150, E: 1.4e6 }, cantilever: 24 }).length);
});

test("subfloor adhesive: tubes from joist and rim feet, hand-counted, off by default", () => {
  const base = layoutFloor(sampleFloor(), plan());
  assert.equal(base.adhesive, null);
  const l = layoutFloor({ ...sampleFloor(), adhesive: true, adhesivePrice: 6 }, plan());
  const inches = l.joists.filter((j) => !j.doubled).reduce((t, j) => t + (j.header ? j.length / 2 : j.length), 0) + l.rims.reduce((t, r) => t + r.length, 0);
  // 3/8 in bead: pi/4 x 0.375^2 = 0.11045 cu in per inch; 28 oz tube = 50.53 cu in; 10% waste
  const want = Math.ceil((inches * 0.110447 * 1.1) / (28 * 1.8047) - 1e-9);
  assert.equal(l.adhesive.tubes, want);
  assert.ok(want >= 10 && want < 60);
  const b = budget({ floor: l }, {});
  const line = b.lines.find((x) => x.item === "Subfloor adhesive tubes");
  assert.equal(line.qty, want);
  assert.equal(line.unitPrice, 6);
  assert.ok(floorText(l).some((t) => t.includes("Adhesive")));
});

test("subfloor adhesive (2026-12-03): one bead on a doubled joist or a doubled header, none in the stairwell", () => {
  const f = { ...sampleFloor(), width: 480, depth: 288, beam: 144, rim: true, adhesive: true };
  const plain = layoutFloor(f, plan());
  // a joist doubled under a wall sits on the same bead line: no more glue
  const under = layoutFloor({ ...f, doubleUnder: [200] }, plan());
  assert.ok(under.joists.some((j) => j.doubled));
  assert.equal(under.adhesive.feet, plain.adhesive.feet);
  // a stairwell: the trimmers' companion plies are not glued, each doubled header is glued once
  const stair = layoutFloor({ ...f, openings: [{ x: 96, y: 18, width: 42, depth: 120 }] }, plan());
  const headers = stair.joists.filter((j) => j.header);
  assert.equal(headers.length, 4);
  const single = stair.joists.filter((j) => !j.doubled && !j.header).reduce((t, j) => t + j.length, 0);
  const rims = stair.rims.reduce((t, r) => t + r.length, 0);
  assert.ok(Math.abs(stair.adhesive.feet * 12 - (single + headers[0].length * 2 + rims)) < 1e-6);
  // the opening takes glue away, it never adds it (before the fix this floor glued 42 ft more than without the stairwell)
  assert.ok(stair.adhesive.feet < plain.adhesive.feet);
  assert.equal(plain.adhesive.tubes, 24);
  assert.equal(stair.adhesive.tubes, 24);
});

test("floor opening (2026-12-06): the clear width is never under the typed width, and no trimmer stands over 3/4 in into it", () => {
  // the case the 2026-12-02 joist-hanger run found: 48 in at x = 96 on 16 in centres framed 46-1/2 in clear
  const f = { ...sampleFloor(), width: 480, depth: 288, spacing: 16 };
  const on = layoutFloor({ ...f, openings: [{ x: 96, y: 40, width: 48, depth: 100 }] }, plan());
  assert.equal(on.ok, true);
  const [o] = on.openings;
  // by hand: joists 96 and 144 leave 96.75 to 143.25, 46-1/2 in; both stand 3/4 in in, so the left moves out to 80
  assert.deepEqual([o.left, o.right], [80, 144]);
  assert.equal(o.clearWidth, 144 - 80 - 1.5); // 62-1/2 in
  assert.deepEqual(o.clearX, [80.75, 143.25]);
  for (const h of on.joists.filter((j) => j.header)) { assert.equal(h.x, 80.75); assert.equal(h.length, 62.5); }
  // a 42 in stair on the same mark still frames between 96 and 144 (46-1/2 in clear, 3/4 in off its typed left edge)
  const stair = layoutFloor({ ...f, openings: [{ x: 96, y: 40, width: 42, depth: 100 }] }, plan());
  assert.deepEqual([stair.openings[0].left, stair.openings[0].right, stair.openings[0].clearWidth], [96, 144, 46.5]);
  // an inch off the marks frames where it did before
  const off = layoutFloor({ ...f, openings: [{ x: 97, y: 40, width: 48, depth: 100 }] }, plan());
  assert.deepEqual([off.openings[0].left, off.openings[0].right, off.openings[0].clearWidth], [96, 160, 62.5]);
  // a seeded sweep: every opening's clear width covers the typed width, within 3/4 in of each typed edge
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let refused = 0;
  for (let n = 0; n < 600; n++) {
    const spacing = [12, 16, 19.2, 24][n % 4];
    const width = 12 + Math.round(rnd() * 120 * 4) / 4, x = 0.25 + Math.round(rnd() * (470 - width) * 4) / 4;
    const l = layoutFloor({ ...f, spacing, openings: [{ x, y: 40, width, depth: 100 }] }, plan());
    if (!l.ok) { refused++; assert.match(l.errors.join(" "), /2-1\/4 in to each side/); assert.ok(x < 2.25 || x + width > 480 - 2.25); continue; }
    const [p] = l.openings, tag = `${spacing} ${x} ${width}`;
    assert.ok(p.clearWidth >= width - 1e-9, tag);
    assert.ok(p.clearX[0] <= x + 0.75 + 1e-9 && p.clearX[1] >= x + width - 0.75 - 1e-9, tag);
    // no untrimmed joist runs through the clear opening
    for (const j of l.joists.filter((j) => !j.header && !j.tail)) assert.ok(j.x + 1.5 <= p.clearX[0] + 1e-9 || j.x >= p.clearX[1] - 1e-9 || j.y + j.length <= p.cut[0] + 1e-9 || j.y >= p.cut[1] - 1e-9, `joist at ${j.x}: ${tag}`);
  }
  assert.ok(refused < 30);
  // an opening hard against the side, with no room for a trimmer, is refused instead of framed through
  const edge = layoutFloor({ ...f, openings: [{ x: 1, y: 40, width: 30, depth: 100 }] }, plan());
  assert.equal(edge.ok, false);
  assert.match(edge.errors.join(" "), /2-1\/4 in to each side/);
});

test("subfloor adhesive settings are validated", () => {
  for (const bad of [{ adhesive: "yes" }, { adhesiveTubeOz: 2 }, { adhesiveBead: 3 }, { adhesiveWaste: 0.5 }])
    assert.ok(validateFloor({ ...sampleFloor(), ...bad }, plan()).length > 0, JSON.stringify(bad));
});

test("subfloor fasteners: count from joist and rim feet, hand-counted, off by default", () => {
  assert.equal(layoutFloor(sampleFloor(), plan()).fasteners, null);
  const l = layoutFloor({ ...sampleFloor(), subfloorFasteners: true, fastenerPrice: 30 }, plan());
  const inches = l.joists.reduce((t, j) => t + j.length, 0) + l.rims.reduce((t, r) => t + r.length, 0);
  const want = Math.ceil((inches / 8) * 1.05 - 1e-9);
  assert.equal(l.fasteners.count, want);
  assert.equal(l.fasteners.boxes, Math.ceil(want / 1000));
  const line = budget({ floor: l }, {}).lines.find((x) => x.item === "Subfloor fastener boxes");
  assert.equal(line.qty, l.fasteners.boxes);
  assert.equal(line.unitPrice, 30);
  assert.ok(floorText(l).some((t) => t.includes("Fasteners")));
  for (const bad of [{ subfloorFasteners: 1 }, { fastenerSpacing: 1 }, { fastenerBoxCount: 5 }, { fastenerWaste: 3 }])
    assert.ok(validateFloor({ ...sampleFloor(), ...bad }, plan()).length > 0, JSON.stringify(bad));
});

test("subfloor fasteners: edge and field schedule on a plain floor, hand-counted", () => {
  // 20 x 8 ft floor, 2x8 at 16 in, no rim: 96 in of joist length is covered by two 48 in courses of 240 in each.
  const f = { id: "t", width: 240, depth: 96, joist: "2x8", spacing: 16, rim: false, subfloorFasteners: true, fastenerEdgeSpacing: 6, fastenerFieldSpacing: 12, fastenerWaste: 1 };
  const l = layoutFloor(f, plan());
  assert.ok(l.ok, JSON.stringify(l.errors));
  const pieces = l.courses.reduce((n, c) => n + c.pieces.length, 0);
  const interior = l.centres.filter((x) => x > 0 && x < 240).length; // joist lines strictly inside the floor
  assert.equal(l.courses.length, 2);
  assert.equal(pieces, 2 * 3); // 240 in = 96 + 96 + 48
  // ends: 6 pieces x 2 x 48 in; field: 16 interior joists less none on a piece end... count independently below
  let field = 0;
  for (const c of l.courses) for (const p of c.pieces) field += 48 * l.centres.filter((x) => x > p.x + 1e-6 && x < p.x + p.length - 1e-6).length;
  const want = Math.ceil((6 * 2 * 48) / 6 + field / 12 - 1e-9);
  assert.equal(l.fasteners.count, want);
  assert.equal(l.fasteners.schedule.edgeFeet, (6 * 2 * 48) / 12);
  assert.ok(interior > 0 && l.fasteners.schedule.fieldFeet > 0);
  // a rim adds the long edges of the first and last course
  const r = layoutFloor({ ...f, rim: true }, plan());
  assert.equal(r.fasteners.schedule.edgeFeet, (6 * 2 * 48 + 240 + 240) / 12);
  for (const bad of [{ fastenerEdgeSpacing: 1 }, { fastenerFieldSpacing: 40 }])
    assert.ok(validateFloor({ ...f, ...bad }, plan()).length > 0, JSON.stringify(bad));
});

test("framing nails: joist-end and rim counts hand-counted on a plain floor, off unless typed", () => {
  assert.equal(layoutFloor(sampleFloor(), plan()).framingNails, null);
  const l = layoutFloor({ ...sampleFloor(), joistEndNails: 3, rimNailSpacing: 16, joistNailPrice: 12 }, plan());
  const pieces = l.joists.filter((j) => !j.header).length;
  assert.equal(l.hangers.count, 0);
  assert.equal(l.framingNails.bearingEnds, 2 * pieces);
  assert.equal(l.framingNails.endNails, 6 * pieces);
  assert.equal(l.framingNails.rimNails, l.rims.reduce((t, r) => t + Math.ceil(r.length / 16 - 1e-9), 0));
  assert.equal(l.framingNails.boxes, Math.ceil(l.framingNails.count / 1000));
  const line = budget({ floor: l }, {}).lines.find((x) => x.item === "Joist and rim nail boxes");
  assert.equal(line.qty, l.framingNails.boxes);
  assert.equal(line.unitPrice, 12);
  for (const bad of [{ joistEndNails: 2.5 }, { joistEndNails: 40 }, { rimNailSpacing: 1 }, { joistNailBoxCount: 5 }])
    assert.ok(validateFloor({ ...sampleFloor(), ...bad }, plan()).length > 0, JSON.stringify(bad));
});

test("framing nails: blocking end nails are two ends per piece, off unless typed", () => {
  const f = { ...sampleFloor(), blockingRows: 1 };
  const l = layoutFloor({ ...f, blockEndNails: 2 }, plan());
  assert.ok(l.blocks.length > 0);
  assert.equal(l.framingNails.blockNails, 4 * l.blocks.length);
  assert.equal(l.framingNails.count, l.framingNails.blockNails);
  assert.equal(layoutFloor(f, plan()).framingNails, null);
  for (const bad of [2.5, -1, 21]) assert.ok(validateFloor({ ...f, blockEndNails: bad }, plan()).length > 0, String(bad));
});

test("framing nails: tail joist ends in hangers are not counted as bearing ends", () => {
  const f = { ...sampleFloor(), openings: [{ x: 96, y: 96, width: 48, depth: 48 }], joistEndNails: 3 };
  const l = layoutFloor(f, plan());
  assert.ok(l.ok, JSON.stringify(l.errors));
  assert.ok(l.hangers.tail > 0);
  assert.equal(l.framingNails.bearingEnds, 2 * l.joists.filter((j) => !j.header).length - l.hangers.tail);
});

test("floor refuses a plan with no stock list, a bad opening entry and a null layout instead of throwing", () => {
  for (const bad of [undefined, null, 5, {}, { stock: "x" }, { stock: [null] }]) {
    const r = layoutFloor(sampleFloor(), bad);
    assert.equal(r.ok, false);
    assert.match(r.errors[0], /stock list/);
  }
  for (const o of [null, 5, "x"]) {
    const r = layoutFloor({ ...sampleFloor(), openings: [o] }, plan());
    assert.equal(r.ok, false);
    assert.match(r.errors[0], /openings are a list of objects/);
  }
  assert.equal(layoutFloor({ ...sampleFloor(), openings: "x" }, plan()).ok, false);
  assert.deepEqual(floorCuts(null), []);
  assert.deepEqual(floorCuts(undefined), []);
});
