// @ts-check
// How much soffit and fascia does a house take? The eaves engine (eaves.mjs) lays the soffit out
// piece by piece and packs it into stock panels; this bench checks that count against the two
// shortcuts people order by, on invented houses (all inputs, not any real house):
//   houses     gable and hip roofs on 40 x 24, 48 x 28 and 56 x 30 ft boxes, 6 in 12, 12 in rake
//              overhang (gable), eave overhangs of 12, 16, 18, 20, 24 and 30 in
//   panels     12 in wide, 12 ft long soffit panels (a typed figure: check your supplier), 10% waste
//   fascia     16 ft boards, 10% waste
// Soffit:
//   across     the count: each piece cut to the overhang depth and hung wall to fascia, one per
//              12 in of eave, packed into 12 ft panels (eaves.mjs, `panelRun: "across"`)
//   area       soffit square feet x 1.1 / 12 sq ft a panel, rounded up
//   courses    panels run parallel to the wall in courses, one per 12 in of overhang depth
//              (eaves.mjs, `panelRun: "along"`, its default until 2026-12-01)
// Fascia:
//   laid       eave runs (wall plus overhang at each end) and, on a gable, the four rakes along the
//              slope, packed into 16 ft boards (eaves.mjs)
//   perimeter  the house's plan perimeter x 1.1 / 16 ft, rounded up
//
//   node soffit-bench.mjs     # prints the table quoted on how-much-soffit-and-fascia.html
import { pathToFileURL } from "node:url";
import { layoutRoof } from "./roof.mjs";
import { layoutEaves } from "./eaves.mjs";
import { samplePlan } from "./engine.mjs";

export const HOUSES = /** @type {const} */ ([[40, 24], [48, 28], [56, 30]]); // ft, length x width
export const SHAPES = /** @type {const} */ (["gable", "hip"]);
export const OVERHANGS = /** @type {const} */ ([12, 16, 18, 20, 24, 30]); // in
export const PITCH = 6, RAKE = 12, PANEL_WIDTH = 12, PANEL_STOCK = 144, FASCIA_STOCK = 192, WASTE = 0.1;

const EPS = 1e-9;
const up = (/** @type {number} */ n) => Math.ceil(n - EPS);

function stockPlan() {
  const plan = samplePlan();
  // long boards: only the overhangs matter here, so no rafter or hip is refused for its length
  for (const size of ["2x8", "2x10", "2x12"]) for (const length of [288, 336, 384]) plan.stock.push({ size, length, price: 0 });
  return plan;
}

/** @param {"gable" | "hip"} shape @param {number} L ft @param {number} W ft @param {number} oh in */
export function house(shape, L, W, oh) {
  const roof = layoutRoof({ id: "Roof", shape, width: W * 12, length: L * 12, pitch: PITCH, overhang: oh, gableOverhang: RAKE, rafter: "2x8", spacing: 16, ridge: "2x10", hip: "2x10" }, stockPlan());
  if (!roof.ok) throw new Error(`${shape} ${L} x ${W} at ${oh} in: ${(roof.errors || []).join("; ")}`);
  const base = { panelWidth: PANEL_WIDTH, panelStock: PANEL_STOCK, fasciaStock: FASCIA_STOCK, waste: WASTE };
  const across = /** @type {any} */ (layoutEaves({ ...base, panelRun: "across" }, roof));
  const along = /** @type {any} */ (layoutEaves({ ...base, panelRun: "along" }, roof));
  return {
    shape, L, W, oh, sqFt: across.soffitSqFt, pieces: across.soffitPieces, perPanel: Math.floor(PANEL_STOCK / oh + EPS),
    across: across.panels, area: up((across.soffitSqFt * (1 + WASTE)) / ((PANEL_WIDTH * PANEL_STOCK) / 144)), courses: along.panels,
    fasciaFt: across.eaveFeet + across.rakeFeet, fascia: across.fascia, perimeter: up((2 * (L + W) * (1 + WASTE)) / (FASCIA_STOCK / 12)),
  };
}

export function rows() {
  const out = [];
  for (const shape of SHAPES) for (const [L, W] of HOUSES) for (const oh of OVERHANGS) out.push(house(shape, L, W, oh));
  return out;
}

/** min, max of a list of differences and how many are short (< 0) or over (> 0). @param {number[]} d */
export const spread = (d) => ({ min: Math.min(...d), max: Math.max(...d), short: d.filter((x) => x < 0).length, over: d.filter((x) => x > 0).length, n: d.length });

export function summary() {
  const r = rows();
  const by = (/** @type {(x: any) => boolean} */ f) => r.filter(f);
  return {
    area: spread(r.map((x) => x.area - x.across)),
    courses: spread(r.map((x) => x.courses - x.across)),
    // the courses rule against the count, as a percentage, on overhangs that are not a whole number of panel widths
    coursesOddPct: spread(by((x) => x.oh % PANEL_WIDTH !== 0).map((x) => Math.round((100 * (x.courses - x.across)) / x.across))),
    coursesEven: spread(by((x) => x.oh % PANEL_WIDTH === 0).map((x) => x.courses - x.across)),
    perimeter: spread(r.map((x) => x.perimeter - x.fascia)),
    perimeterGable: spread(by((x) => x.shape === "gable").map((x) => x.perimeter - x.fascia)),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("shape | house | overhang | soffit sq ft | pieces | per panel | across | area | courses | fascia ft | fascia | perimeter");
  for (const x of rows()) console.log(`${x.shape} | ${x.L} x ${x.W} | ${x.oh} | ${x.sqFt.toFixed(0)} | ${x.pieces} | ${x.perPanel} | ${x.across} | ${x.area} | ${x.courses} | ${x.fasciaFt.toFixed(0)} | ${x.fascia} | ${x.perimeter}`);
  console.log(JSON.stringify(summary(), null, 1));
}
