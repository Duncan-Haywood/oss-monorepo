// @ts-check
// A plan JSON in, the supplier material list out, with no file system and no flags: the same
// steps `node cli.mjs plan.json --material-list` takes for a plan file, as one pure function a
// browser (or the contractor suite, apps/payapps, re-running a job's takeoff without a file) can
// call. Walls, floor, stairs (and a deck's stair), the roof (typed, built from an outline, or the
// outline's all-hip roof framed on its roof lines), drywall, wall sheathing (when the plan has a
// `sheathing` block), siding, soffit and fascia (with the ventilation sizing when the plan has
// one) and the dormer: every section `materiallist.mjs` lists.
//
// What it leaves out on purpose: the CLI's drawing reads (DXF, IFC), `--stack`, `--price-list`,
// `--add-board`, `--skip-refused`, `--gang`, `--doors-to-floor` and the other flags, which steer
// a plan before it is a plan JSON; and the modules the list does not read (insulation, paint...),
// so a plan whose paint block is wrong still gives its material list here, where the CLI stops.
// `planlist.test.mjs` checks the CSV against the CLI's on plans with every listed section.

import { parseLength, samplePlan, takeoff } from "./engine.mjs";
import { expandSteppedWalls } from "./stepwall.mjs";
import { hasHeaderTable, resolveHeaders } from "./headers.mjs";
import { layoutFloor, floorCuts } from "./floor.mjs";
import { layoutDeck } from "./deck.mjs";
import { layoutStair, layoutStairWithLanding, stairCuts, landingCuts, layoutWinders, linkStairReaction, STAIR_LIMITS } from "./stairs.mjs";
import { layoutRoof, roofCuts, validateRoof } from "./roof.mjs";
import { outlineRoof, roofFromOutline } from "./roofoutline.mjs";
import { frameOutlineRoof, outlineFrameCuts } from "./hipframe.mjs";
import { sheatheOutlineRoof, outlineSheathingCuts } from "./outlinesheathing.mjs";
import { layoutDrywall } from "./drywall.mjs";
import { sheathe, defaultSheathing, nailerCuts } from "./sheathing.mjs";
import { layoutSiding } from "./siding.mjs";
import { layoutEaves } from "./eaves.mjs";
import { layoutVentilation } from "./ventilation.mjs";
import { layoutDormer, layoutShedDormer } from "./dormer.mjs";
import { materialList, materialListCsv } from "./materiallist.mjs";

/**
 * Accept "12' 6\"" strings anywhere a length goes and fill the defaults a plan may leave out
 * (the CLI's own reading of a plan file, which imports it from here).
 * @param {any} plan
 */
export function normalise(plan) {
  // a plan file of the wrong shape used to fail with a raw JavaScript message ("Cannot create property 'length' on number")
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) { if (Array.isArray(plan)) return plan; throw new Error("the plan file must be a JSON object with a \"walls\" list (see --example)"); }
  if ("walls" in plan && !Array.isArray(plan.walls)) throw new Error("\"walls\" must be a list of wall objects");
  if ("stock" in plan && !Array.isArray(plan.stock)) throw new Error("\"stock\" must be a list of {length, price} objects");
  // each list's own example: an opening used to be told to look like a stock entry ({"length": 96})
  /** @type {Record<string, string>} */
  const EXAMPLE = { wall: '{"id": "Front", "length": 480}', "stock entry": '{"length": 96, "price": 8}', opening: '{"kind": "window", "offset": 48, "width": 36, "height": 48}' };
  const isObj = (/** @type {any} */ e) => !!e && typeof e === "object" && !Array.isArray(e);
  const bad = (/** @type {string} */ name, /** @type {any[]} */ list) => { const i = (list || []).findIndex((e) => !isObj(e)); if (i >= 0) throw new Error(`${name} ${i + 1} must be an object (for example ${EXAMPLE[name]}), not ${JSON.stringify(list[i])}`); };
  bad("wall", plan.walls); bad("stock entry", plan.stock);
  for (const w of plan.walls || []) { if ("openings" in w && !Array.isArray(w.openings)) throw new Error("a wall's \"openings\" must be a list"); bad("opening", w.openings); }
  const L = (/** @type {any} */ v) => (typeof v === "string" ? parseLength(v) : v);
  for (const k of ["studSpacing", "studLength", "kerf", "topPlateLap", "defaultHeaderHeight"]) if (k in plan) plan[k] = L(plan[k]);
  for (const r of Array.isArray(plan.headerTable) ? plan.headerTable : []) if (isObj(r) && "upTo" in r) r.upTo = L(r.upTo);
  for (const s of plan.stock || []) s.length = L(s.length);
  for (const w of plan.walls || []) {
    w.length = L(w.length);
    // a "tees" that is not a list (3, "17'") is left for validatePlan to refuse by name; it used to throw ".map is not a function"
    if (!w.tees) w.tees = [];
    else if (Array.isArray(w.tees)) w.tees = w.tees.map(L);
    if (isObj(w.tee) && "at" in w.tee) w.tee.at = L(w.tee.at);
    for (const o of w.openings || []) for (const k of ["offset", "width", "height", "headerHeight"]) if (k in o) o[k] = L(o[k]);
  }
  /** @type {any} */
  const base = samplePlan();
  for (const k of ["studSpacing", "studLength", "kerf", "topPlateLap", "cornerExtraStuds", "teeExtraStuds", "defaultHeaderHeight", "stock"]) if (!(k in plan)) plan[k] = base[k];
  return plan;
}

/** @typedef {ReturnType<typeof materialList>} MaterialList */

/**
 * The material list for a plan, as the CLI's `--material-list` makes it.
 * @param {any} input a plan object or its JSON text (not changed: a copy is read)
 * @param {{ priced?: boolean, job?: string }} [o] `priced` lists the plan's own prices (its `stock` and `prices` block)
 * @returns {MaterialList & { csv: string }}
 */
export function materialListFromPlan(input, o = {}) {
  const fail = (/** @type {string[]} */ errors) => ({ ok: false, errors, job: "", rows: [], totals: { boards: 0, sheets: 0, squares: null, cost: null }, notes: [], unpriced: [], csv: "" });
  /** @type {any} */
  let plan;
  try {
    plan = normalise(typeof input === "string" ? JSON.parse(input) : structuredClone(input));
  } catch (e) {
    return fail([`Could not read the plan: ${e instanceof Error ? e.message : e}`]);
  }
  if (Array.isArray(plan)) return fail(["The plan must be a JSON object with a \"walls\" list, not a list."]);
  for (const w of plan.walls || []) if (w && typeof w.studLength === "string") w.studLength = parseLength(w.studLength);
  for (const w of plan.walls || []) if (w && Array.isArray(w.steps)) for (const st of w.steps) if (st) for (const k of ["at", "studLength"]) if (typeof st[k] === "string") st[k] = parseLength(st[k]);
  const ex = /** @type {any} */ (expandSteppedWalls(plan));
  if (!ex.ok) return fail(ex.errors.map((/** @type {string} */ e) => `Stepped walls: ${e}`));
  plan = ex.plan;
  try {
    return run(plan, o);
  } catch (e) {
    return fail([e instanceof Error ? e.message : String(e)]);
  }
}

/** @param {any} plan @param {{ priced?: boolean, job?: string }} o */
function run(plan, o) {
  const fail = (/** @type {string} */ what, /** @type {string[]} */ errors) => ({ ok: false, errors: errors.map((e) => `${what}: ${e}`), job: "", rows: [], totals: { boards: 0, sheets: 0, squares: null, cost: null }, notes: [], unpriced: [], csv: "" });
  if (hasHeaderTable(plan)) {
    const headers = resolveHeaders(plan);
    if (!headers.ok) return fail("Header table", headers.errors);
    plan = headers.plan;
  }
  let floor = null;
  if (plan.floor) {
    for (const k of ["width", "depth", "beam"]) if (typeof plan.floor[k] === "string") plan.floor[k] = parseLength(plan.floor[k]);
    for (const op of plan.floor.openings || []) for (const k of ["x", "y", "width", "depth"]) if (typeof op[k] === "string") op[k] = parseLength(op[k]);
    const e = linkStairReaction(plan, parseLength);
    if (e) return fail("Floor", [e]);
    floor = layoutFloor(plan.floor, plan);
    if (!floor.ok) return fail("Floor", floor.errors);
  }
  let deck = null;
  if (plan.deck) {
    for (const k of ["width", "depth", "height", "overhang"]) if (typeof plan.deck[k] === "string") plan.deck[k] = parseLength(plan.deck[k]);
    deck = layoutDeck(plan.deck);
    if (!deck.ok) return fail("Deck", deck.errors);
  }
  /** @type {any[]} */
  const stairs = [];
  const deckStair = deck && plan.deck.stairs ? [{ id: "Deck stair", tread: 10, stringer: "2x12", width: 36, ...plan.deck.stairs, totalRise: plan.deck.height }] : [];
  const stairList = [...(plan.stairs ? (Array.isArray(plan.stairs) ? plan.stairs : [plan.stairs]) : []), ...deckStair];
  for (const [i, st] of stairList.entries()) {
    if (st == null || typeof st !== "object" || Array.isArray(st)) return fail("Stairs", [`Stair ${i + 1} must be an object (totalRise, tread, stringer, width).`]);
    for (const k of ["totalRise", "tread", "width", "openingLength", "floorThickness"]) if (typeof st[k] === "string") st[k] = parseLength(st[k]);
    if (typeof st.landing === "object" && st.landing) for (const k of ["depth", "landingRise"]) if (typeof st.landing[k] === "string") st.landing[k] = parseLength(st.landing[k]);
    const withLanding = st.landing || st.totalRise > (st.limits?.maxRise ?? STAIR_LIMITS.maxRise);
    const l = /** @type {any} */ (withLanding ? layoutStairWithLanding({ id: `Stair ${i + 1}`, ...st }, plan) : layoutStair({ id: `Stair ${i + 1}`, ...st }, plan));
    if (!l.ok) return fail("Stairs", l.errors);
    if (st.winders) {
      l.winders = layoutWinders(typeof st.winders === "object" ? { width: st.width, ...(typeof st.tread === "number" ? { straightTread: st.tread } : {}), ...(typeof st.treadThickness === "number" ? { treadThickness: st.treadThickness } : {}), ...st.winders } : { width: st.width });
      if (!l.winders.ok && !l.winders.problems) return fail("Winders", l.winders.errors || []);
    }
    stairs.push(l);
  }
  /** @type {any} */ let roof = null;
  /** @type {any} */ let roofOutline = null;
  /** @type {any} */ let roofFrame = null;
  /** @type {any} */ let typedRoof = null;
  /** @type {any} */ let roofSheathing = null;
  if (plan.roof) {
    for (const k of ["width", "length", "overhang", "gableOverhang", "ceilingBearing", "collarDrop"]) if (typeof plan.roof[k] === "string") plan.roof[k] = parseLength(plan.roof[k]);
    for (const wg of [plan.roof.wing, plan.roof.wing2]) if (wg) for (const k of ["width", "projection", "at"]) if (typeof wg[k] === "string") wg[k] = parseLength(wg[k]);
    if (plan.roof.outline !== undefined) {
      typedRoof = plan.roof;
      roofOutline = outlineRoof(plan.roof.outline, { pitch: plan.roof.pitch, overhang: plan.roof.overhang });
      if (!roofOutline.ok) return fail("Roof outline", roofOutline.errors);
      const built = /** @type {any} */ (roofFromOutline(plan.roof.outline, plan.roof, (/** @type {any} */ x) => validateRoof(x, plan)));
      if (!built.ok) { roofOutline.notes.push(`Not framed from the outline: ${built.errors.join(" ")}`); plan.roof = undefined; }
      else plan.roof = built.roof;
    }
  }
  if (plan.roof) {
    roof = layoutRoof(plan.roof, plan);
    if (!roof.ok && roofOutline) { roofOutline.notes.push(`Not framed from the outline: ${roof.errors.join(" ")}`); roof = null; plan.roof = undefined; }
    else if (!roof.ok) return fail("Roof", roof.errors);
  }
  if (roofOutline && !roof && typedRoof && Array.isArray(typedRoof.gableEnds) && typedRoof.gableEnds.length) {
    roofOutline.notes.push("Not framed as an all-hip roof either: the roof layer draws gable ends. The squares above are the all-hip roof's; frame this roof by typing it (width, length, wings), or redraw the outline as one main roof with up to two cross wings.");
  } else if (roofOutline && !roof && typedRoof) {
    roofFrame = frameOutlineRoof(roofOutline.points, roofOutline.eaveLine, roofOutline.lines, { id: typedRoof.id || "Roof", pitch: roofOutline.pitch, spacing: typedRoof.spacing, rafter: typedRoof.rafter, hip: typedRoof.hip, valley: typedRoof.valley, ridge: typedRoof.ridge, stock: plan.stock || [] });
    if (roofFrame.ok) roofOutline.notes.push("Framed instead as the all-hip roof on these roof lines: its rafters, hips, valleys and ridge boards are in the lumber order.");
    else { roofOutline.notes.push(`Not framed as an all-hip roof either: ${roofFrame.errors.join(" ")}`); roofFrame = null; }
    roofSheathing = sheatheOutlineRoof(roofOutline, { sheet: typedRoof.sheet, kerf: plan.kerf, frame: roofFrame });
    if (!roofSheathing.ok) { roofOutline.notes.push(`Roof sheathing not laid out: ${roofSheathing.errors.join(" ")}`); roofSheathing = null; }
  }
  let drywall = null;
  if (plan.drywall) {
    if (typeof plan.drywall.height === "string") plan.drywall.height = parseLength(plan.drywall.height);
    if (Array.isArray(plan.drywall.ceiling)) for (const c of plan.drywall.ceiling) if (c && typeof c === "object") for (const k of ["width", "depth"]) if (typeof c[k] === "string") c[k] = parseLength(c[k]);
    drywall = layoutDrywall(plan.drywall, plan, roof);
    if (!drywall.ok) return fail("Drywall", drywall.errors);
  }
  const shell = () => [...(floor ? floorCuts(floor) : []), ...stairs.flatMap((x) => (x.flights ? [...x.flights.flatMap(stairCuts), ...landingCuts(x)] : stairCuts(x))), ...(roof ? roofCuts(roof) : []), ...(roofFrame ? outlineFrameCuts(roofFrame) : []), ...(roofSheathing ? outlineSheathingCuts(roofSheathing, roofFrame && roofFrame.ok ? roofFrame.id : "Roof") : [])];
  /** @type {any} */
  let r = takeoff(plan, shell());
  if (!r.ok) return fail("The plan", r.errors);
  if (floor) r.floor = floor;
  if (roof) r.roof = roof;
  if (roofOutline) r.roofOutline = roofOutline;
  if (roofFrame) r.roofFrame = roofFrame;
  if (roofSheathing) r.roofSheathing = roofSheathing;
  if (drywall) r.drywall = drywall;
  if (plan.siding) {
    const siding = layoutSiding(plan.siding, plan);
    if (!siding.ok) return fail("Siding", siding.errors);
    r.siding = siding;
  }
  const ventRoof = roof || (roofOutline ? { ...roofOutline, spacing: typedRoof?.spacing ?? (roofFrame ? 16 : undefined) } : null);
  if (plan.eaves) {
    const eaves = layoutEaves(plan.eaves, roof || roofOutline, plan.ventilation ? layoutVentilation(plan.ventilation, ventRoof) : undefined);
    if (!eaves.ok) return fail("Eaves", eaves.errors);
    r.eaves = eaves;
  }
  if (plan.dormer) {
    const dArgs = { mainPitch: plan.roof?.pitch, ...plan.dormer };
    const dm = dArgs.shape === "shed" ? layoutShedDormer(dArgs) : layoutDormer(dArgs);
    if (!dm.ok) return fail("Dormer", dm.errors);
    r.dormer = dm;
  }
  if (plan.sheathing) {
    const sheathing = sheathe({ ...plan, sheathing: { ...defaultSheathing(), ...plan.sheathing } }, r);
    const extra = nailerCuts(sheathing);
    if (extra.length) { const prev = r; r = takeoff(plan, [...extra, ...shell()]); for (const k of Object.keys(prev)) if (!(k in r)) r[k] = prev[k]; }
    r.sheathing = sheathing;
  }
  const m = materialList(r, { priced: o.priced === true, job: o.job, stock: plan.stock, kerf: plan.kerf, prices: plan.prices });
  return { ...m, csv: m.ok ? materialListCsv(m) : "" };
}
