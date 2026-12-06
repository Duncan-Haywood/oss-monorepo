// @ts-check
// How much lumber does it take to frame a house? The example ranch (invented, 40 x 28 ft,
// 1,120 sq ft) framed whole by the tool's own modules: walls (engine.mjs), a framed floor
// (floor.mjs), a stick-framed gable roof with ceiling joists (roof.mjs) and wall sheathing
// (sheathing.mjs), every piece bought in one cutting-stock order. Then one input changed at a
// time, to show which choices move the order and by how much.
//
//   node whole-house-bench.mjs    # prints the tables quoted in how-much-lumber-to-frame-a-house.html
//
// Board feet are nominal (a 2x4 x 8 ft is 2 x 4 x 8 / 12 = 5.33 bd ft), the way lumber is sold.
// Member sizes and spacings are inputs, not checked against a span table or code.
import { pathToFileURL } from "node:url";
import { samplePlan, takeoff } from "./engine.mjs";
import { layoutFloor, floorCuts, sampleFloor } from "./floor.mjs";
import { layoutRoof, roofCuts, sampleRoof } from "./roof.mjs";
import { sheathe } from "./sheathing.mjs";

/** Nominal thickness and width of a size label such as "2x4", "2x10" or "2x4 PT". */
export function nominal(size) {
  const m = /^(\d+)x(\d+)/.exec(String(size));
  if (!m) throw new Error(`not a lumber size: ${size}`);
  return { t: Number(m[1]), w: Number(m[2]) };
}

/** Nominal board feet of `qty` pieces `inches` long. */
export const boardFeet = (size, inches, qty = 1) => { const { t, w } = nominal(size); return (t * w * inches * qty) / 144; };

const FLOOR_KINDS = /floor|rim board|joist$|trimmer|tail joist/;
const ROOF_KINDS = /rafter|ridge|ceiling joist|collar|fly rafter|lookout|barge|rake/;
/** Which part of the house a cut piece belongs to, from its kind. */
export function part(kind) {
  if (ROOF_KINDS.test(kind)) return "roof";
  if (FLOOR_KINDS.test(kind)) return "floor";
  return "walls";
}

/**
 * Frame the house and total the order.
 * @param {{ studSpacing?: number, exteriorStud?: string, floor?: boolean, floorSpacing?: number, pitch?: number, roofSpacing?: number, longBoards?: boolean }} [v]
 *   longBoards: add 18 and 20 ft boards in every size at the same 1 per foot placeholder price (a steep
 *   roof's rafters outgrow 16 ft stock)
 */
export function frame(v = {}) {
  const plan = /** @type {any} */ (samplePlan());
  if (v.studSpacing) plan.studSpacing = v.studSpacing;
  if (v.longBoards) for (const size of ["2x4", "2x6", "2x8", "2x10", "2x12"]) for (const f of [18, 20]) plan.stock.push({ size, length: f * 12, price: f });
  if (v.exteriorStud) plan.walls = plan.walls.map((w) => (w.corner ? { ...w, stud: v.exteriorStud } : w));
  const floorIn = { ...sampleFloor(), ...(v.floorSpacing ? { spacing: v.floorSpacing } : {}) };
  const roofIn = { ...sampleRoof(), ...(v.pitch ? { pitch: v.pitch } : {}), ...(v.roofSpacing ? { spacing: v.roofSpacing } : {}) };
  const floor = v.floor === false ? null : layoutFloor(floorIn, plan);
  if (floor && !floor.ok) throw new Error(`floor: ${floor.errors.join("; ")}`);
  const roof = layoutRoof(roofIn, plan);
  if (!roof.ok) throw new Error(`roof: ${roof.errors.join("; ")}`);
  const r = /** @type {any} */ (takeoff(plan, [...(floor ? floorCuts(floor) : []), ...roofCuts(roof)]));
  if (!r.ok) throw new Error(r.errors.join("; "));
  const sh = sheathe(plan, r);
  let boards = 0, bought = 0;
  /** @type {Record<string, { boards: number, bdft: number }>} */
  const bySize = {};
  for (const o of r.orders) {
    const size = String(o.size).replace(/ PT$/, "");
    for (const l of o.lines) {
      const bf = boardFeet(o.size, l.length, l.qty);
      boards += l.qty;
      bought += bf;
      const s = (bySize[size] ||= { boards: 0, bdft: 0 });
      s.boards += l.qty;
      s.bdft += bf;
    }
  }
  /** @type {Record<string, number>} board feet of the pieces cut, by part of the house */
  const cut = { walls: 0, floor: 0, roof: 0 };
  for (const c of r.cuts) cut[part(c.kind)] += boardFeet(c.size, c.length, c.qty);
  const cutTotal = cut.walls + cut.floor + cut.roof;
  const area = (floorIn.width * floorIn.depth) / 144; // the example's footprint, 40 x 28 ft
  return {
    area,
    boards,
    bdft: bought,
    perSqFt: bought / area,
    bySize,
    share: { walls: cut.walls / cutTotal, floor: cut.floor / cutTotal, roof: cut.roof / cutTotal },
    offcut: 1 - cutTotal / bought,
    precutStuds: r.orders.filter((o) => /^2x[46]$/.test(o.size)).flatMap((o) => o.lines).filter((l) => l.length < 96).reduce((s, l) => s + l.qty, 0),
    sheets: { wall: sh.summary.sheets, floor: floor ? floor.sheets.count : 0, roof: roof.sheets.count },
    wallFeet: r.summary.wallFeet,
    roofSquares: roof.roofing.squares,
    orders: r.orders.map((o) => ({ size: String(o.size), lines: o.lines.map((l) => ({ length: l.length, qty: l.qty })) })),
  };
}

export const VARIANTS = /** @type {const} */ ([
  ["As drawn: 2x4 walls, 2x10 floor joists, 2x8 rafters, all 16 in on center, 4:12 roof", {}],
  ["2x6 exterior walls", { exteriorStud: "2x6" }],
  ["Everything at 24 in on center", { studSpacing: 24, floorSpacing: 24, roofSpacing: 24 }],
  ["8:12 roof instead of 4:12 (18 and 20 ft rafter stock added)", { pitch: 8, longBoards: true }],
  ["On a slab (no framed floor)", { floor: false }],
]);

export function table() {
  return VARIANTS.map(([name, v]) => ({ name, ...frame(v) }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = frame();
  console.log(`Example ranch, ${base.area} sq ft, ${base.wallFeet.toFixed(0)} ft of wall: ${base.boards} boards, ${base.bdft.toFixed(0)} bd ft, ${base.perSqFt.toFixed(2)} bd ft per sq ft; offcut ${(100 * base.offcut).toFixed(1)}%`);
  console.log(`share of cut lumber: walls ${(100 * base.share.walls).toFixed(1)}%, floor ${(100 * base.share.floor).toFixed(1)}%, roof ${(100 * base.share.roof).toFixed(1)}%`);
  console.log("by size:", Object.entries(base.bySize).map(([k, s]) => `${k} ${s.boards} boards ${s.bdft.toFixed(0)} bd ft`).join("; "));
  console.log(`sheets: wall ${base.sheets.wall}, floor ${base.sheets.floor}, roof ${base.sheets.roof}; precut studs ${base.precutStuds}`);
  console.log("\nvariant                                                      boards   bd ft   per sq ft   vs drawn   sheets");
  for (const row of table()) {
    const sheets = row.sheets.wall + row.sheets.floor + row.sheets.roof;
    console.log(`${row.name.slice(0, 60).padEnd(60)} ${String(row.boards).padStart(6)}  ${row.bdft.toFixed(0).padStart(6)}  ${row.perSqFt.toFixed(2).padStart(9)}  ${(((row.bdft - base.bdft) / base.bdft) * 100).toFixed(1).padStart(7)}%  ${String(sheets).padStart(6)}`);
  }
}
