// @ts-check
// How much siding does a house really take, and is "net wall area plus 10%" the
// right order? Lap siding laid course by course with siding.mjs (the same code the
// siding calculator and the material list run) on 20 one-storey houses: four
// footprints, each with level walls all round (a hip roof) and with a gable
// triangle on both end walls at 4:12, 6:12, 8:12 and 10:12. The boards it buys are
// counted two ways and set against the two rules people order by.
//
// The siding: a 12 ft lap board laid at a 7 in exposure (an 8-1/4 in fibre-cement
// plank, a common size; 7 sq ft of wall a board). Every figure is an input.
//
// The houses: 8 ft walls (siding.mjs's default for an 8 ft stud plan, 96 in), a
// 36 x 80 in door in the middle of each long wall's first bay, and a 36 x 48 in
// window centred in every other bay after it (a wall is split into bays of 10 ft
// or a little more; head at 82-1/2 in, the plan's default). So a 24 x 36 ft house
// has 2 doors and 4 windows, a 36 x 60 ft house 2 doors and 8.
//
// The two layouts:
//   reused   siding.mjs as it ships: every course's runs (split only where an
//            opening clears the course's whole height) packed into 12 ft boards
//            by first fit decreasing, so an offcut of any length starts another run
//   kept 2 ft  the same packing, but an offcut under 24 in goes in the bin (a crew
//            that will not piece in short ends)
//   thrown   every run cut from its own boards: a run of r in takes ceil(r / 144)
//            boards and the leftover goes in the bin
// The two rules:
//   net      (wall area less openings) / 7 sq ft per board, plus 10%
//   gross    wall area with no openings taken out / 7 sq ft, plus 10% (the "don't
//            deduct windows" habit)
//
// Butt joints on studs (added 2026-11-30, `studs()`): the same reused layout with
// siding.mjs's `joints: "studs"`, every joint on a stud centre and none on the same
// stud as a joint in the course below, at 16 and 24 in centres.
//
// Cutting waste only. Damaged boards, mistakes, trim, soffit and starter are not here.
//
//   node siding-bench.mjs     # prints the tables quoted on how-much-siding.html
import { pathToFileURL } from "node:url";
import { layoutSiding } from "./siding.mjs";
import { samplePlan } from "./engine.mjs";

/** Footprints, outside of the walls, in feet: width (the gable end) by length. */
export const HOUSES = /** @type {const} */ ([[24, 36], [28, 40], [32, 48], [36, 60]]);
/** 0 is level walls all round (a hip roof); the rest put a gable on both end walls. */
export const PITCHES = /** @type {const} */ ([0, 4, 6, 8, 10]);
export const BOARD = /** @type {const} */ ({ stock: 144, exposure: 7 });
export const DOOR = /** @type {const} */ ({ width: 36, height: 80 });
export const WINDOW = /** @type {const} */ ({ width: 36, height: 48 });
export const BAY = 120; // in

const EPS = 1e-9;
/** sq ft of wall one board covers. */
export const boardSqFt = (BOARD.stock * BOARD.exposure) / 144;

/**
 * A wall's openings: a door centred in the first bay of a long wall, a window centred in
 * every other bay after it (bays 1, 3, 5 ... on an end wall; 2, 4 ... after the door).
 * @param {number} lengthIn @param {boolean} door
 */
export function openings(lengthIn, door) {
  const bays = Math.max(1, Math.floor(lengthIn / BAY + EPS)), bw = lengthIn / bays;
  const out = [];
  for (let k = 0; k < bays; k++) {
    const mid = (k + 0.5) * bw;
    if (door && k === 0) out.push({ kind: "door", offset: mid - DOOR.width / 2, width: DOOR.width, height: DOOR.height, headerHeight: DOOR.height });
    else if (k % 2 === 0) out.push({ kind: "window", offset: mid - WINDOW.width / 2, width: WINDOW.width, height: WINDOW.height });
  }
  return out;
}

/** The plan siding.mjs reads: four sheathed walls, the end walls gabled when pitch > 0. @param {number} wFt @param {number} lenFt @param {number} pitch */
export function housePlan(wFt, lenFt, pitch) {
  const base = samplePlan();
  const w = wFt * 12, len = lenFt * 12;
  const gable = pitch > 0 ? { pitch } : undefined;
  return {
    studLength: base.studLength, defaultHeaderHeight: base.defaultHeaderHeight,
    walls: [
      { id: "front", length: len, openings: openings(len, true) },
      { id: "back", length: len, openings: openings(len, true) },
      { id: "left", length: w, gable, openings: openings(w, false) },
      { id: "right", length: w, gable, openings: openings(w, false) },
    ],
  };
}

/**
 * The runs siding.mjs cuts, recovered from its own result: it reports the run feet, so the thrown
 * count re-lays the same courses. Kept beside the engine so a change there shows up in the test.
 * @param {ReturnType<typeof housePlan>} plan @param {number} height
 */
export function runs(plan, height) {
  const out = [];
  for (const w of plan.walls) {
    const rise = w.gable ? (w.length / 2) * (w.gable.pitch / 12) : 0, s = w.gable ? w.gable.pitch / 12 : 0;
    const ops = (w.openings || []).map((o) => {
      const top = o.headerHeight ?? plan.defaultHeaderHeight;
      return { x0: o.offset, x1: o.offset + o.width, y0: top - o.height, y1: top };
    });
    const n = Math.ceil((height + rise) / BOARD.exposure - EPS);
    for (let k = 0; k < n; k++) {
      const y0 = k * BOARD.exposure, y1 = Math.min(height + rise, y0 + BOARD.exposure);
      if (y0 >= height - EPS) { const up = y0 - height, left = up / s, right = w.length - up / s; if (right - left > EPS) out.push(right - left); continue; }
      const cuts = ops.filter((o) => o.y0 <= y0 + EPS && o.y1 >= y1 - EPS).sort((a, b) => a.x0 - b.x0);
      let x = 0;
      for (const o of cuts) { if (o.x0 > x + EPS) out.push(o.x0 - x); x = Math.max(x, o.x1); }
      if (w.length > x + EPS) out.push(w.length - x);
    }
  }
  return out;
}

/**
 * First fit decreasing that bins any offcut under `minOffcut` in (siding.mjs's packing with a floor).
 * @param {number[]} pieces @param {number} minOffcut
 */
export function packKeeping(pieces, minOffcut, stock = BOARD.stock) {
  const cuts = [];
  for (const p of pieces) { let r = p; while (r > stock + EPS) { cuts.push(stock); r -= stock; } if (r > EPS) cuts.push(r); }
  cuts.sort((a, b) => b - a);
  /** @type {number[]} */ const free = [];
  let boards = 0;
  for (const c of cuts) {
    const i = free.findIndex((f) => f >= c - EPS);
    const left = (i >= 0 ? free[i] : stock) - c;
    if (i >= 0) free.splice(i, 1); else boards++;
    if (left >= minOffcut - EPS) free.push(left);
  }
  return boards;
}

/** One house, counted. @param {number} wFt @param {number} lenFt @param {number} pitch */
export function count(wFt, lenFt, pitch) {
  const plan = housePlan(wFt, lenFt, pitch);
  const s = /** @type {any} */ (layoutSiding({ stock: BOARD.stock, exposure: BOARD.exposure, waste: 0 }, plan));
  if (!s.ok) throw new Error(s.errors[0]);
  const r = runs(plan, s.height);
  const thrown = r.reduce((t, x) => t + Math.ceil(x / BOARD.stock - EPS), 0);
  const kept = packKeeping(r, 24);
  const grossSqFt = s.netSqFt + s.openingSqFt;
  const doors = plan.walls.flatMap((w) => w.openings).filter((o) => o.kind === "door").length;
  const windows = plan.walls.flatMap((w) => w.openings).length - doors;
  return {
    netSqFt: s.netSqFt, grossSqFt, openingSqFt: s.openingSqFt, doors, windows, runFeet: s.runFeet, runCount: r.length,
    reused: s.boards, kept, thrown,
    ruleNet: ruleBoards(s.netSqFt), ruleGross: ruleBoards(grossSqFt),
    extraReused: (s.boards * boardSqFt) / s.netSqFt - 1, extraKept: (kept * boardSqFt) / s.netSqFt - 1, extraThrown: (thrown * boardSqFt) / s.netSqFt - 1,
  };
}

/** Stud centres the joints-on-studs layout is counted at, in inches. */
export const STUD_SPACINGS = /** @type {const} */ ([16, 24]);

/**
 * One house with every butt joint on a stud (siding.mjs `joints: "studs"`), at each spacing in STUD_SPACINGS.
 * @param {number} wFt @param {number} lenFt @param {number} pitch
 */
export function studs(wFt, lenFt, pitch) {
  const plan = housePlan(wFt, lenFt, pitch);
  return STUD_SPACINGS.map((spacing) => {
    const s = /** @type {any} */ (layoutSiding({ stock: BOARD.stock, exposure: BOARD.exposure, waste: 0, joints: "studs", studSpacing: spacing }, plan));
    if (!s.ok) throw new Error(s.errors[0]);
    return { spacing, boards: s.boards, joints: s.joints.count, extra: (s.boards * boardSqFt) / s.netSqFt - 1 };
  });
}

/** Every case with joints on studs, beside the reused layout and the net rule. */
export function studsTable() {
  return table().map((r) => ({ ...r, studs: studs(r.w, r.len, r.pitch) }));
}

/** Area / 7 sq ft a board x 1.10, rounded up. @param {number} sqFt */
export const ruleBoards = (sqFt) => Math.ceil((sqFt / boardSqFt) * 1.1 - EPS);

/** Every case. */
export function table() {
  const rows = [];
  for (const pitch of PITCHES) for (const [w, len] of HOUSES) rows.push({ w, len, pitch, ...count(w, len, pitch) });
  return rows;
}

/** Lowest, highest and mean of a list. @param {number[]} xs */
export function spread(xs) {
  return { min: Math.min(...xs), max: Math.max(...xs), mean: xs.reduce((t, x) => t + x, 0) / xs.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(1)}%`;
  const rows = table();
  console.log("house | gable | net sq ft | gross sq ft | openings | reused | kept 2 ft | thrown | rule net +10% | rule gross +10%");
  for (const r of rows) console.log(`${r.w} x ${r.len} | ${r.pitch ? `${r.pitch}:12` : "none"} | ${r.netSqFt.toFixed(0)} | ${r.grossSqFt.toFixed(0)} | ${r.doors}d ${r.windows}w | ${r.reused} (${pct(r.extraReused)}) | ${r.kept} (${pct(r.extraKept)}) | ${r.thrown} (${pct(r.extraThrown)}) | ${r.ruleNet} | ${r.ruleGross}`);
  for (const [name, key] of /** @type {const} */ ([["reused", "extraReused"], ["kept", "extraKept"], ["thrown", "extraThrown"]])) {
    const sp = spread(rows.map((r) => r[key]));
    console.log(`${name}: ${pct(sp.min)} to ${pct(sp.max)} over net, mean ${pct(sp.mean)}`);
  }
  for (const rule of /** @type {const} */ (["ruleNet", "ruleGross"])) for (const way of /** @type {const} */ (["reused", "kept", "thrown"])) {
    const d = rows.map((r) => r[rule] - r[way]);
    console.log(`${rule} vs ${way}: short on ${d.filter((x) => x < 0).length}/${rows.length}; rule minus layout ${Math.min(...d)} to ${Math.max(...d)}`);
  }
  const st = studsTable();
  console.log("house | gable | reused | studs 16 in | studs 24 in | rule net +10%");
  for (const r of st) console.log(`${r.w} x ${r.len} | ${r.pitch ? `${r.pitch}:12` : "none"} | ${r.reused} | ${r.studs.map((x) => `${x.boards} (${pct(x.extra)})`).join(" | ")} | ${r.ruleNet}`);
  STUD_SPACINGS.forEach((sp, i) => {
    const x = spread(st.map((r) => r.studs[i].extra)), add = st.map((r) => r.studs[i].boards - r.reused), short = st.filter((r) => r.ruleNet < r.studs[i].boards);
    console.log(`studs ${sp} in: ${pct(x.min)} to ${pct(x.max)}, mean ${pct(x.mean)}; ${Math.min(...add)} to ${Math.max(...add)} boards over reused; net rule short on ${short.length}/${st.length} by ${short.length ? `${Math.min(...short.map((r) => r.studs[i].boards - r.ruleNet))} to ${Math.max(...short.map((r) => r.studs[i].boards - r.ruleNet))}` : "-"}`);
  });
  for (const pitch of PITCHES) {
    const sub = rows.filter((r) => r.pitch === pitch);
    console.log(`pitch ${pitch}: reused ${pct(spread(sub.map((r) => r.extraReused)).mean)}, kept ${pct(spread(sub.map((r) => r.extraKept)).mean)}, thrown ${pct(spread(sub.map((r) => r.extraThrown)).mean)}`);
  }
}
