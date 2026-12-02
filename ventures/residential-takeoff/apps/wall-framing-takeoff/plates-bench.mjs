// @ts-check
// How much lumber do a house's wall plates take, and is "three times the wall length,
// in 16 ft boards, plus 10%" the right order? engine.mjs (the code the takeoff and the
// material list run) lays out 20 one-storey houses: five footprints, each framed four
// ways. Its plate pieces (bottom, top and cap, each spliced over a stud centre, the cap's
// joints kept 24 in from the top plate's) are bought on their own from 8 to 16 ft boards
// and set against the rule.
//
// The houses: four exterior walls (corners, a treated bottom plate) and one partition
// down the middle of the long way, teed into both end walls; 8 ft walls (92-5/8 in
// precut studs). Doors and windows as in siding-bench.mjs: a 36 x 80 in door in the
// first bay of each long wall and a 36 x 48 in window centred in every other bay after
// it, plus a 32 in interior door every 12 ft along the partition. Header 2x10 outside,
// doubled 2x4 inside.
//
// The four ways each house is framed:
//   16 oc       studs 16 in on centre, plates butted at corners and tees
//   24 oc       the same at 24 in on centre (fewer stud centres to splice over)
//   lapped      16 oc with the top and cap plates lapped at the corners and the
//               partition's cap plate run over the end walls' top plates (plateLaps)
//   single top  24 oc with one top plate (advanced framing: no cap plate; steel ties
//               at the joints, not counted here)
// The rule:
//   3 x the wall length (bottom, top, cap; 2 x for a single top plate) / 16 ft, plus 10%,
//   with no door taken out of the bottom plate
//
// Boards: the engine's default list, 8, 10, 12, 14 and 16 ft at 1 a foot, so the order
// minimises the length bought. Treated (bottom plates of exterior walls) and untreated
// lumber are bought apart. The plates are packed on their own here; in the real order
// they share boards with studs, headers and blocking, which can only make them cheaper.
//
//   node plates-bench.mjs     # prints the tables quoted on how-much-lumber-for-wall-plates.html
import { pathToFileURL } from "node:url";
import { defaultStock, optimizeStock, samplePlan, takeoff } from "./engine.mjs";

/** Footprints, outside of the walls, in feet. */
export const HOUSES = /** @type {const} */ ([[24, 36], [28, 40], [32, 48], [36, 60], [40, 72]]);
export const WAYS = /** @type {const} */ (["16 oc", "24 oc", "lapped", "single top"]);
export const DOOR = /** @type {const} */ ({ width: 36, height: 80 });
export const WINDOW = /** @type {const} */ ({ width: 36, height: 48 });
export const INNER_DOOR = /** @type {const} */ ({ width: 32, every: 144 });
export const BAY = 120; // in
const EPS = 1e-9;

/** A wall's exterior openings, as siding-bench.mjs places them. @param {number} lengthIn @param {boolean} door */
export function openings(lengthIn, door) {
  const bays = Math.max(1, Math.floor(lengthIn / BAY + EPS)), bw = lengthIn / bays;
  const out = [];
  for (let k = 0; k < bays; k++) {
    const mid = (k + 0.5) * bw;
    if (door && k === 0) out.push({ kind: "door", offset: Math.round(mid - DOOR.width / 2), width: DOOR.width, height: DOOR.height, headerHeight: DOOR.height, header: "2x10" });
    else if (k % 2 === 0) out.push({ kind: "window", offset: Math.round(mid - WINDOW.width / 2), width: WINDOW.width, height: WINDOW.height, header: "2x10" });
  }
  return out;
}

/** One house framed one way. @param {number} wFt @param {number} lenFt @param {typeof WAYS[number]} way */
export function housePlan(wFt, lenFt, way) {
  const base = samplePlan();
  const w = wFt * 12, len = lenFt * 12, mid = Math.round(w / 2);
  const T = 3.5; // a 2x4 wall's depth
  const hall = len - 2 * T; // the partition runs between the inside faces of the end walls
  const inner = [];
  for (let x = INNER_DOOR.every / 2; x + INNER_DOOR.width < hall - 24; x += INNER_DOOR.every) inner.push({ kind: "door", offset: Math.round(x), width: INNER_DOOR.width, height: 82.5, header: "2x4", headerPlies: 2 });
  const ext = (id, length, door, tees) => ({ id, length, stud: "2x4", treatedPlate: true, corner: true, tees, openings: openings(length, door) });
  const ends = [mid];
  // Keep the end-wall windows clear of the tee: shift any window that would sit on it.
  const endWall = (id) => {
    const wall = ext(id, w, false, ends);
    wall.openings = wall.openings.map((o) => (o.offset < mid + 12 && o.offset + o.width > mid - 12 ? { ...o, offset: Math.round(mid + 18) } : o));
    return wall;
  };
  return {
    ...base,
    studSpacing: way === "24 oc" || way === "single top" ? 24 : 16,
    plateLaps: way === "lapped",
    ...(way === "single top" ? { advanced: { singleTopPlate: true } } : {}),
    stock: defaultStock(base.studLength),
    walls: [
      ext("Front", len, true, []),
      endWall("Right"),
      ext("Back", len, true, []),
      endWall("Left"),
      { id: "Hall", sheathed: false, length: hall, stud: "2x4", openings: inner, ...(way === "lapped" ? { tee: { wall: "Right", at: mid, end: "end" } } : {}) },
    ],
  };
}

/** Pack plate pieces of one size into the plan's boards (precut studs left out). @param {any} plan @param {{size:string,length:number}[]} pieces */
function pack(plan, pieces, size) {
  const stock = plan.stock.filter((s) => s.size === size && !s.label);
  const res = optimizeStock(pieces.map((p) => ({ length: p.length, qty: 1, ref: "plate" })), stock, plan.kerf);
  return { boards: res.bars.length, feet: res.bars.reduce((s, b) => s + b.length, 0) / 12 };
}

/** The rule's 16 ft boards. @param {number} wallFeet @param {number} runs */
export const ruleBoards = (wallFeet, runs) => Math.ceil((runs * wallFeet) / 16 * 1.1 - EPS);

/** The plan with only 16 ft 2x4 and 2x4 PT boards listed (precut studs and header sizes kept). @param {any} plan */
export function sixteensOnly(plan) {
  return { ...plan, stock: plan.stock.filter((s) => !(s.size === "2x4" || s.size === "2x4 PT") || s.label || s.length === 192) };
}

/** Lay out a plan and buy its plates. @param {any} plan @param {number} runs */
function plates(plan, runs) {
  const r = /** @type {any} */ (takeoff(plan));
  if (!r.ok) throw new Error(r.errors[0]);
  const plates = r.walls.flatMap((w) => w.members.filter((m) => m.kind === "plate"));
  const by = (label) => plates.filter((m) => m.label === label);
  const pt = plates.filter((m) => m.size.endsWith("PT")), plain = plates.filter((m) => !m.size.endsWith("PT"));
  const a = pack(plan, pt, "2x4 PT"), b = pack(plan, plain, "2x4");
  const wallFeet = r.summary.wallFeet;
  const joints = r.walls.reduce((s, w) => s + w.joints.bottom.length + w.joints.top.length + w.joints.cap.length, 0);
  const neededFeet = plates.reduce((s, m) => s + m.length, 0) / 12;
  return {
    wallFeet, doors: plan.walls.flatMap((w) => w.openings).filter((o) => o.kind === "door").length,
    bottom: by("bottom plate").length, top: by("top plate").length, cap: by("cap plate").length, joints,
    neededFeet, ptBoards: a.boards, boards: b.boards, totalBoards: a.boards + b.boards,
    boughtFeet: a.feet + b.feet, ruleBoards: ruleBoards(wallFeet, runs), ruleFeet: ruleBoards(wallFeet, runs) * 16,
  };
}

/** One house, counted: any board length, and 16 ft boards only. @param {number} wFt @param {number} lenFt @param {typeof WAYS[number]} way */
export function count(wFt, lenFt, way) {
  const plan = housePlan(wFt, lenFt, way);
  const runs = way === "single top" ? 2 : 3;
  const any = plates(plan, runs), only16 = plates(sixteensOnly(plan), runs);
  return { ...any, only16Boards: only16.totalBoards, only16Pt: only16.ptBoards, only16Joints: only16.joints };
}

/** Every case, by way then house. */
export function table() {
  const rows = [];
  for (const way of WAYS) for (const [w, len] of HOUSES) rows.push({ w, len, way, ...count(w, len, way) });
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = table();
  console.log("house | way | wall ft | bottom/top/cap pieces | joints | plate ft cut | PT + plain boards | ft bought | rule boards (ft) | rule ft / bought ft | 16 ft only: boards (PT), joints");
  for (const r of rows) console.log(`${r.w} x ${r.len} | ${r.way} | ${r.wallFeet.toFixed(1)} | ${r.bottom}/${r.top}/${r.cap} | ${r.joints} | ${r.neededFeet.toFixed(0)} | ${r.ptBoards} + ${r.boards} = ${r.totalBoards} | ${r.boughtFeet.toFixed(0)} | ${r.ruleBoards} (${r.ruleFeet}) | ${(r.ruleFeet / r.boughtFeet).toFixed(2)} | ${r.only16Boards} (${r.only16Pt}), ${r.only16Joints}`);
  const over = rows.map((r) => r.ruleFeet / r.boughtFeet - 1);
  console.log(`rule over the counted order by ${(Math.min(...over) * 100).toFixed(0)}% to ${(Math.max(...over) * 100).toFixed(0)}% in feet; boards: rule minus counted ${Math.min(...rows.map((r) => r.ruleBoards - r.totalBoards))} to ${Math.max(...rows.map((r) => r.ruleBoards - r.totalBoards))}`);
  console.log(`16 ft boards only: rule minus counted ${Math.min(...rows.map((r) => r.ruleBoards - r.only16Boards))} to ${Math.max(...rows.map((r) => r.ruleBoards - r.only16Boards))} boards; rule short on ${rows.filter((r) => r.ruleBoards < r.only16Boards).length}/${rows.length}`);
  const waste = rows.map((r) => r.boughtFeet / r.neededFeet - 1);
  console.log(`counted waste on plates: ${(Math.min(...waste) * 100).toFixed(1)}% to ${(Math.max(...waste) * 100).toFixed(1)}%`);
  const ratio = rows.map((r) => r.neededFeet / r.wallFeet);
  console.log(`plate feet cut per foot of wall: ${Math.min(...ratio).toFixed(2)} to ${Math.max(...ratio).toFixed(2)}`);
}
