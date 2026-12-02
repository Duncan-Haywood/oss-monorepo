// @ts-check
// The supplier material list: one page a lumberyard can quote from, gathered from the
// takeoff the engine already made. Nothing is counted here that the modules did not
// count; this file only groups, names and exports their numbers.
//
//   Framing lumber   the cutting-stock order: boards by size and length (pieces cut from them
//                    listed as "used for": studs, plates, headers, rafters...)
//   Members          the pieces those boards are cut into, by kind (a check on the order)
//   Wall sheathing   sheets from sheathing.mjs (when sheathing was asked for)
//   Subfloor         sheets from floor.mjs (when the plan has `floor`), with its adhesive tubes,
//                    fastener boxes and joist hangers when it counted them
//   Roof             sheets, squares, shingle bundles, underlayment, drip edge, ridge cap,
//                    starter, flashing and the ridge, hip, valley, eave and rake lengths
//                    from roof.mjs; or, from an outline the framing model cannot frame,
//                    the all-hip squares and eave length (roofoutline.mjs), with that roof's
//                    rafters, hips, valleys and ridge boards in the order (hipframe.mjs)
//   Siding           boards, battens, starter, corner boards, house wrap, opening trim,
//                    flashing, tape, caulk and nails from siding.mjs (when the plan has `siding`)
//   Soffit and fascia soffit panels (vented and solid when the ventilation sizing set them),
//                    fascia boards, J-channel and frieze board from eaves.mjs (when the plan
//                    has `eaves`), under the framed roof's eaves and rakes
//   Dormer           the dormer's own board order (dormer.mjs parts, cut from the plan's
//                    stock list by the same solver as the walls), and its roof and wall areas
//                    (when the plan has `dormer`); its boards count in the board total
//   Drywall          sheets by length, screws, joint tape, compound pails and corner bead
//                    from drywall.mjs (when the plan has `drywall`); kept out of the sheet
//                    total, which counts the lumberyard's structural panels
//
// Prices: shown only when the caller says the plan's prices are its own (`priced`); the
// default stock price of 1 per foot is a placeholder, not a lumber price. Boards are priced from
// the stock list; everything else from the plan's `prices` block (the budget's price names, which
// a supplier's price list fills: pricelist.mjs), else the module's own typed price, the same order
// the budget reads them in. A row to buy that has no price is named in `unpriced` and in the notes,
// so the cost total never reads as the whole order when it is not.
import { formatLength, optimizeStock } from "./engine.mjs";

/** @typedef {{ section: string, item: string, size: string, length: string, qty: number, unit: string, note: string, cost?: number }} Row */

const KIND_ORDER = ["stud", "precut stud", "king", "jack", "cripple", "header", "sill", "plate", "bottom plate", "top plate", "cap plate", "blocking"];

/**
 * @param {any} r takeoff result (engine.mjs `takeoff`), with `sheathing`, `floor`, `roof`, `roofOutline` (and `roofSheathing`, its courses), `siding`, `eaves`, `dormer` and `drywall` attached as the CLI does
 * @param {{ priced?: boolean, job?: string, stock?: { size: string, length: number, price: number, label?: string }[], kerf?: number, prices?: Record<string, number> }} [o] `stock` (the plan's board list) buys the dormer's pieces; without it they are listed as cut lengths. `prices` is the plan's prices block (budget.mjs names).
 * @returns {{ ok: boolean, errors: string[], job: string, rows: Row[], totals: { boards: number, sheets: number, squares: number | null, cost: number | null }, notes: string[], unpriced: string[] }}
 */
export function materialList(r, o = {}) {
  if (!r || r.ok !== true) return { ok: false, errors: (r && r.errors) || ["The takeoff did not run."], job: "", rows: [], totals: { boards: 0, sheets: 0, squares: null, cost: null }, notes: [], unpriced: [] };
  const job = typeof o.job === "string" ? o.job.slice(0, 80) : "";
  /** @type {Row[]} */
  const rows = [];
  const notes = [];
  let cost = 0, boards = 0, sheets = 0;
  /** @type {number | null} */
  let squares = null;
  const typed = o.prices && typeof o.prices === "object" && !Array.isArray(o.prices) ? o.prices : {};
  const okPrice = (/** @type {any} */ v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1e9;
  /** The plan's price for `key`, else the module's own typed price, else null (budget.mjs reads them in this order). @param {string} key @param {any} [own] */
  const price = (key, own) => (okPrice(typed[key]) ? typed[key] : okPrice(own) ? Number(own) : null);
  /** A cost on the row when listing prices and one is known. @param {number | null} total */
  const costed = (total) => (o.priced && total != null && Number.isFinite(total) ? (cost += total, { cost: round2(total) }) : {});

  // Framing lumber: the order, by size then board length
  for (const ord of r.orders || []) {
    const used = new Map();
    for (const b of ord.bars || []) {
      const key = b.length;
      const set = used.get(key) || new Set();
      for (const c of b.cuts || []) set.add(c.ref);
      used.set(key, set);
    }
    for (const l of ord.lines || []) {
      const kinds = [...(used.get(l.length) || [])].sort();
      rows.push({ section: "Framing lumber", item: l.label ? `${ord.size} ${l.label}` : `${ord.size} board`, size: ord.size, length: formatLength(l.length), qty: l.qty, unit: "pcs", note: kinds.length ? `used for ${kinds.join(", ")}` : "", ...(o.priced ? { cost: round2(l.qty * l.price) } : {}) });
      boards += l.qty;
      cost += l.qty * (l.price || 0);
    }
  }
  for (const l of r.culls || []) rows.push({ section: "Framing lumber", item: `${l.size} spare for culls`, size: l.size, length: formatLength(l.length), qty: l.qty, unit: "pcs", note: `${(100 * l.pct).toFixed(1)}% spare`, ...costed(Number.isFinite(l.cost) ? l.cost : null) });

  // Members by kind (what the boards are cut into: a check on the order, not more to buy)
  const byKind = new Map();
  for (const c of r.cuts || []) {
    const k = `${c.kind}|${c.size}`;
    byKind.set(k, (byKind.get(k) || 0) + c.qty);
  }
  const rank = (k) => { const i = KIND_ORDER.indexOf(k); return i < 0 ? KIND_ORDER.length : i; };
  for (const [k, qty] of [...byKind.entries()].sort((a, b) => rank(a[0].split("|")[0]) - rank(b[0].split("|")[0]) || a[0].localeCompare(b[0]))) {
    const [kind, size] = k.split("|");
    rows.push({ section: "Members cut from those boards", item: `${size} ${kind}`, size, length: "", qty, unit: "pcs", note: "" });
  }

  // Wall sheathing
  if (r.sheathing && r.sheathing.ok !== false) {
    // one row per sheet size; `orders` has a row per course, `order` is the single-course shape
    const bySize = new Map();
    const src = Array.isArray(r.sheathing.orders) ? r.sheathing.orders : r.sheathing.order ? [r.sheathing.order] : [];
    for (const s of src) { const t = bySize.get(s.label) || { label: s.label, qty: 0, cost: 0 }; t.qty += s.qty; t.cost += Number.isFinite(s.cost) ? s.cost : 0; bySize.set(s.label, t); }
    const wp = price("wallSheet");
    for (const s of bySize.values()) {
      rows.push({ section: "Wall sheathing", item: `sheathing ${s.label}`, size: s.label, length: "", qty: s.qty, unit: "sheets", note: "", ...costed(wp != null ? s.qty * wp : Number.isFinite(s.cost) ? s.cost : null) });
      sheets += s.qty;
    }
  }

  // Subfloor: the floor module's sheet count (joists, rims and blocking are already in the lumber order),
  // with the adhesive, fasteners and hangers it counted when the plan asked for them
  const fl = r.floor;
  if (fl && fl.ok !== false && fl.sheets && fl.sheets.count > 0) {
    const sh = fl.sheets.sheet || { width: 48, length: 96 };
    const size = sh.width === 48 && sh.length === 96 ? "4x8" : `${sh.width}x${sh.length} in`;
    const name = fl.id ? `${String(fl.id).slice(0, 60)}: ` : "";
    rows.push({ section: "Subfloor", item: `subfloor sheets ${size}`, size, length: "", qty: fl.sheets.count, unit: "sheets", note: `${name}${fl.sheets.area.toFixed(0)} sq ft covered, ${(100 * fl.sheets.waste).toFixed(1)}% offcut; joists, rim and blocking are in the lumber order above`, ...costed(price("floorSheet") != null ? fl.sheets.count * Number(price("floorSheet")) : null) });
    sheets += fl.sheets.count;
    if (fl.adhesive && fl.adhesive.tubes > 0) rows.push({ section: "Subfloor", item: "subfloor adhesive", size: "", length: "", qty: fl.adhesive.tubes, unit: "tubes", note: `${fl.adhesive.tubeOz} oz, ${fl.adhesive.bead} in bead on ${fl.adhesive.feet.toFixed(0)} ft of joists and rims`, ...costed(mul(fl.adhesive.tubes, price("floorAdhesiveTube", fl.adhesive.price))) });
    if (fl.fasteners && fl.fasteners.boxes > 0) rows.push({ section: "Subfloor", item: "subfloor fasteners", size: "", length: "", qty: fl.fasteners.boxes, unit: "boxes", note: `${fl.fasteners.count} fasteners, ${fl.fasteners.boxCount} a box`, ...costed(mul(fl.fasteners.boxes, price("floorFastenerBox", fl.fasteners.price))) });
    if (fl.hangers && fl.hangers.count > 0) rows.push({ section: "Subfloor", item: `joist hangers ${fl.hangers.size}`, size: fl.hangers.size, length: "", qty: fl.hangers.count, unit: "pcs", note: `${fl.hangers.singles} single, ${fl.hangers.doubles} double; model and load rating are the engineer's call`, ...costed(hangerCost(fl.hangers.singles, fl.hangers.doubles, price("joistHanger"), price("doubleJoistHanger"))) });
  }

  // Roof
  const roof = r.roof;
  if (roof && roof.ok !== false) {
    const g = roof.roofing || {};
    const shape = roof.shape === "hip" ? "hip" : roof.wings && roof.wings.length ? `gable with ${roof.wings.length} cross wing${roof.wings.length === 1 ? "" : "s"}` : roof.trusses ? "gable (trusses)" : "gable";
    rows.push({ section: "Roof", item: `roof sheathing 4x8`, size: "4x8", length: "", qty: roof.sheets.count, unit: "sheets", note: `${shape}, ${roof.pitch}:12; ${roof.sheets.area.toFixed(0)} sq ft covered${roof.sheets.hipStarts ? `; ${roof.sheets.hipStarts} hip ends from hip offcuts, other offcuts not reused` : ""}`, ...costed(mul(roof.sheets.count, price("roofSheet"))) });
    sheets += roof.sheets.count;
    squares = g.squares;
    /** @param {string} item @param {number} qty @param {string} unit @param {string} [note] @param {string} [key] the budget's price name, for a row that is bought */
    const add = (item, qty, unit, note = "", key) => { if (Number.isFinite(qty) && qty > 0) rows.push({ section: "Roof", item, size: "", length: "", qty: Math.round(qty * 100) / 100, unit, note, ...(key ? costed(mul(qty, price(key))) : {}) }); };
    add("roof area", g.squares, "squares", "100 sq ft each, before waste");
    add("shingles", g.shingleBundles, "bundles", `${g.assumptions?.bundlesPerSquare ?? 3} per square x ${g.assumptions?.waste ?? 1.1} waste (typed rule)`, "shingleBundle");
    add("underlayment", g.underlaymentRolls, "rolls", "", "underlaymentRoll");
    add("drip edge", g.dripEdgePieces, "pcs", "", "dripEdgePiece");
    add("ridge cap", g.ridgeBundles, "bundles", "", "ridgeBundle");
    add("starter strip", g.starterBundles, "bundles", "", "starterBundle");
    add("valley flashing", g.valleyFlashingRolls, "rolls", "", "valleyFlashingRoll");
    add("ice and water shield", g.iceShieldRolls, "rolls", "", "iceShieldRoll");
    add("roofing nails", g.nailBoxes, "boxes", g.nailLb ? `${g.nailLb.toFixed(0)} lb` : "", "roofingNailBox");
    add("ridge length", g.ridgeFeet - (g.hipFeet || 0), "ft", "ridge boards and cap");
    add("hip length", g.hipFeet, "ft", "along the slope");
    add("valley length", g.valleyFeet, "ft", "along the slope");
    add("eave length", g.eaveFeet, "ft", "drip edge, gutter, fascia");
    add("rake length", g.rakeFeet, "ft", "gable edges");
    if (roof.trusses) rows.push({ section: "Roof", item: "trusses", size: "", length: formatLength(roof.trusses.span), qty: roof.trusses.count, unit: "pcs", note: "from the truss maker's drawings", ...costed(mul(roof.trusses.count, roof.trusses.price > 0 ? roof.trusses.price : price("truss"))) });
  }
  const ro = r.roofOutline;
  if (ro && ro.ok) {
    if (!roof) {
      squares = ro.squares;
      rows.push({ section: "Roof", item: "roof area (all-hip, from outline)", size: "", length: "", qty: round2(ro.squares), unit: "squares", note: `${ro.pitch}:12, ${ro.overhang} in eave; exact for one pitch and level eaves` });
      rows.push({ section: "Roof", item: "eave length (from outline)", size: "", length: "", qty: round2(ro.eaveFeet), unit: "ft", note: "drip edge, gutter, fascia" });
      rows.push({ section: "Roof", item: "ridge length (from outline)", size: "", length: "", qty: round2(ro.ridgeFeet), unit: "ft", note: `${ro.ridges} ridge${ro.ridges === 1 ? "" : "s"}, ridge boards and cap` });
      rows.push({ section: "Roof", item: "hip length (from outline)", size: "", length: "", qty: round2(ro.hipFeet), unit: "ft", note: `${ro.hips} hips along the slope` });
      if (ro.valleys) rows.push({ section: "Roof", item: "valley length (from outline)", size: "", length: "", qty: round2(ro.valleyFeet), unit: "ft", note: `${ro.valleys} valle${ro.valleys === 1 ? "y" : "ys"} along the slope, flashing` });
      notes.push(...ro.notes);
      const rs = r.roofSheathing;
      if (rs && rs.ok) {
        const size = rs.sheet && !(rs.sheet.width === 48 && rs.sheet.length === 96) ? `${rs.sheet.width}x${rs.sheet.length} in` : "4x8";
        rows.push({ section: "Roof", item: "roof sheathing (all-hip, from outline)", size, length: "", qty: rs.sheets.count, unit: "sheets", note: `${rs.planes.length} planes in courses; ${rs.sheets.area.toFixed(0)} sq ft covered, an upper bound (${rs.sheets.valleyFills || rs.sheets.hipStarts ? `${[rs.sheets.valleyFills ? `${rs.sheets.valleyFills} valley corners` : "", rs.sheets.hipStarts ? `${rs.sheets.hipStarts} hip ends` : ""].filter(Boolean).join(" and ")} from hip offcuts; other offcuts not reused` : "offcuts not reused"})`, ...costed(mul(rs.sheets.count, price("roofSheet"))) });
        sheets += rs.sheets.count;
        notes.push(...rs.notes);
      }
      if (r.roofFrame && r.roofFrame.ok) {
        const c = r.roofFrame.counts;
        rows.push({ section: "Roof", item: "rafters framed from outline", size: r.roofFrame.rafterSize, length: "", qty: c.commons + c.jacks + c.valleyJacks + c.cripples, unit: "pcs", note: `${c.commons} common, ${c.jacks} jack, ${c.valleyJacks} valley jack, ${c.cripples} cripple; ${c.hips} hips, ${c.valleys} valleys (in the lumber order above)` });
        notes.push(...r.roofFrame.notes);
      }
    } else if (Math.abs(ro.squares - squares) > 0.01) {
      notes.push(`From the outline, an all-hip roof at the same pitch and eave would be ${ro.squares.toFixed(2)} squares (the framed roof above is ${squares?.toFixed(2)}: gable ends and rake overhangs differ).`);
    }
  }
  // Siding (siding.mjs, when the plan asks for it): what a siding crew or a remodeler orders
  const sd = r.siding;
  if (sd && sd.ok === true) {
    const ft = (/** @type {number} */ inches) => `${round2(inches / 12)} ft`;
    /** @param {string} item @param {number} qty @param {string} unit @param {string} length @param {string} note @param {number | null | undefined} each */
    const add = (item, qty, unit, length, note, each) => {
      if (!(Number.isFinite(qty) && qty > 0)) return;
      rows.push({ section: "Siding", item, size: "", length, qty, unit, note, ...costed(mul(qty, each)) });
    };
    const what = sd.style === "vertical" ? `vertical, ${sd.courses} columns at ${sd.boardWidth} in coverage` : `lap, ${sd.courses} courses at ${sd.exposure} in exposure`;
    add("siding boards", sd.boards, "pcs", ft(sd.stock), `${what}; ${round2(sd.runFeet)} ft of runs cut round openings, ${(100 * sd.waste).toFixed(0)}% waste added`, price("sidingBoard", sd.boardPrice));
    if (sd.battens) add("battens", sd.battens.boards, "pcs", ft(sd.battens.stock), `one over each of ${sd.battens.pieces} seams`, sd.battens.price);
    if (sd.starter) add("siding starter strip", sd.starter.boards, "pcs", ft(sd.starter.stock), `${round2(sd.starter.feet)} ft along ${sd.starter.walls} wall base(s)`, price("sidingStarter", sd.starter.price));
    add("corner boards", sd.cornerBoards, "pcs", ft(sd.cornerStock), `${sd.corners} outside corners x 2, waste added`, price("cornerBoard", sd.cornerPrice));
    add("house wrap", sd.wrapRolls, "rolls", "", `${sd.wrapRollSqFt} sq ft rolls; ${round2(sd.netSqFt)} sq ft of wall net of ${round2(sd.openingSqFt)} sq ft of openings, laps added${sd.wrapLaid && sd.wrapLaid.rolls > sd.wrapAreaRolls ? `; ${sd.wrapLaid.courses} course(s) rolled out need ${sd.wrapLaid.rolls}` : ""}`, price("houseWrapRoll", sd.wrapPrice));
    if (sd.trim) add("opening trim boards", sd.trim.boards, "pcs", ft(sd.trim.stock), `${sd.trim.width} in wide; ${sd.trim.doors} door(s), ${sd.trim.windows} window(s)`, sd.trim.price);
    if (sd.insideCorners) add("inside corner posts", sd.insideCorners.posts, "pcs", ft(sd.insideCorners.stock), `${sd.insideCorners.corners} inside corner(s), one post each, waste added`, price("insideCornerPost", sd.insideCorners.price));
    if (sd.jChannel) add("J-channel (openings and rakes)", sd.jChannel.pieces, "pcs", ft(sd.jChannel.stock), `round ${sd.jChannel.openings} opening(s)${sd.jChannel.rakeFeet > 0 ? ` and ${round2(sd.jChannel.rakeFeet)} ft of gable rakes` : ""}; ${round2(sd.jChannel.feet)} ft, waste added`, price("sidingJChannel", sd.jChannel.price));
    if (sd.undersill) add("undersill trim", sd.undersill.pieces, "pcs", ft(sd.undersill.stock), `under ${sd.undersill.windows} window(s); ${round2(sd.undersill.feet)} ft`, price("undersillTrim", sd.undersill.price));
    if (sd.flashing) add("head flashing", sd.flashing.pieces, "pcs", ft(sd.flashing.stock), `over ${sd.flashing.openings} opening(s)`, price("headFlashing", sd.flashing.price));
    if (sd.tape) add("flashing tape", sd.tape.rolls, "rolls", "", `${sd.tape.rollFeet} ft rolls; ${round2(sd.tape.feet)} ft of sill and jamb runs`, price("openingTape", sd.tape.price));
    if (sd.caulk) add("caulk", sd.caulk.tubes, "tubes", "", `${sd.caulk.tubeOz} oz; ${round2(sd.caulk.feet)} ft of joints at a ${sd.caulk.bead} in bead`, price("caulkTube", sd.caulk.price));
    if (sd.nails) add("siding nails", sd.nails.boxes, "boxes", "", `${sd.nails.boxLb} lb boxes; ${sd.nails.count} nails`, price("sidingNailBox", sd.nails.price));
    add("siding area", round2(sd.netSqFt), "sq ft", "", "wall net of openings, before waste (for labor by the square foot)", null);
    const fromRoof = (sd.gableWalls || []).filter((/** @type {any} */ g) => g.from === "roof");
    if (fromRoof.length) notes.push(`Siding gable ends from the framed roof: ${fromRoof.map((/** @type {any} */ g) => `${g.wall} (${g.pitch}:12, ${round2(g.rise / 12)} ft rise)`).join(", ")}; ${sd.rakeHeel > 0 ? `a band ${sd.rakeHeel} in tall under the rake on each (${round2(sd.bandSqFt)} sq ft) is in the siding and wrap` : "the band under the rake (the rafter heel) is not counted: type the siding's rakeHeel to count it"}.`);
    notes.push(...(sd.gableNotes || []));
    notes.push(`Siding is counted course by course on the sheathed walls with openings cut out; ${r.eaves && r.eaves.ok === true ? "paint is" : "soffit, fascia and paint are"} not counted, and the reveal, lengths and coverage are the figures you typed.`);
  }
  // Soffit and fascia (eaves.mjs, when the plan asks for it): under the framed roof's overhangs
  const ev = r.eaves;
  if (ev && ev.ok === true) {
    const ft = (/** @type {number} */ inches) => `${round2(inches / 12)} ft`;
    /** @param {string} item @param {number} qty @param {string} unit @param {string} length @param {string} note @param {number | null | undefined} each */
    const add = (item, qty, unit, length, note, each) => {
      if (!(Number.isFinite(qty) && qty > 0)) return;
      rows.push({ section: "Soffit and fascia", item, size: "", length, qty, unit, note, ...costed(mul(qty, each)) });
    };
    const under = `${round2(ev.eaveFeet)} ft of eave${ev.rakeSoffit && ev.rakeFeet > 0 ? ` and ${round2(ev.rakeFeet)} ft of rake` : ""}`;
    const courses = `${ev.eaveCourses} course(s) of ${ev.panelWidth} in panels under ${under}, ${(100 * ev.waste).toFixed(0)}% waste added`;
    if (ev.ventedPanels != null && ev.ventedPanels > 0) {
      // the vented panels stand in for solid ones (eaves.mjs), so the two rows add up to the panels counted
      add("vented soffit panels", ev.ventedPanels, "pcs", ft(ev.panelStock), `${ev.ventedPanelNfa} sq in net free area each, for the intake area the ventilation sizing asks for${ev.ventedFits ? "" : "; too few panels to carry it: use a higher-NFA panel or a continuous vent"}`, price("soffitPanel", ev.panelPrice));
      add("solid soffit panels", ev.solidPanels, "pcs", ft(ev.panelStock), courses, price("soffitPanel", ev.panelPrice));
    } else {
      add("soffit panels", ev.panels, "pcs", ft(ev.panelStock), courses, price("soffitPanel", ev.panelPrice));
    }
    add("fascia boards", ev.fascia, "pcs", ft(ev.fasciaStock), `${round2(ev.eaveFeet + ev.rakeFeet)} ft of eave${ev.rakeFeet > 0 ? " and rake" : ""}, waste added`, price("fasciaBoard", ev.fasciaPrice));
    add("J-channel", ev.channel, "pcs", ft(ev.channelStock), "along the wall where the soffit meets it, waste added", price("jChannel", ev.channelPrice));
    if (ev.frieze) add("frieze boards", ev.frieze.boards, "pcs", ft(ev.frieze.stock), `${round2(ev.frieze.feet)} ft along the wall under the soffit, waste added`, ev.frieze.price);
    add("soffit area", round2(ev.soffitSqFt), "sq ft", "", "under the overhangs, before waste (for labor by the square foot)", null);
    add("fascia length", round2(ev.eaveFeet + ev.rakeFeet), "ft", "", "eave and rake runs, before waste (for labor by the foot)", null);
    notes.push(ev.shape === "outline" ? "Soffit and fascia are counted under the all-hip roof read from the outline: one eave run on each side of its eave line, the overhang deep, no rakes; corner mitres, drip edge (on the roof's own rows), nails, caulk and paint are not counted, and panel widths and stock lengths are the figures you typed." : "Soffit and fascia are counted from the framed roof's eave and rake runs and overhangs; corner mitres, drip edge (on the roof's own rows), nails, caulk and paint are not counted, and panel widths and stock lengths are the figures you typed.");
    for (const n of ev.wingNotes || []) notes.push(n);
  }
  // Drywall (drywall.mjs, when the plan asks for it): the board and finishing a hanger or a remodeler orders
  const dw = r.drywall;
  if (dw && dw.ok === true) {
    /** @param {string} item @param {number} qty @param {string} unit @param {string} size @param {string} length @param {string} note @param {number | null | undefined} [total] */
    const add = (item, qty, unit, size, length, note, total) => {
      if (!(Number.isFinite(qty) && qty > 0)) return;
      const priced = o.priced && total != null && Number.isFinite(total);
      rows.push({ section: "Drywall", item, size, length, qty, unit, note, ...(priced ? { cost: round2(Number(total)) } : {}) });
      if (priced) cost += Number(total);
    };
    const f = dw.finishing || {};
    const rips = (dw.bandSheets || []).filter((/** @type {any} */ b) => b.band < 48 && b.perSheet > 1);
    const ripNote = rips.length ? `; ${rips.map((/** @type {any} */ b) => `${round2(b.band)} in course ripped ${b.perSheet} strips to a sheet`).join(", ")}` : "";
    add("drywall sheets", dw.sheets.count, "sheets", `4x${round2(dw.sheetLength / 12)}`, `${round2(dw.sheetLength / 12)} ft`, `${round2(dw.netSqFt)} sq ft of faces hung ${round2(dw.hangHeight / 12)} ft high in 48 in courses, counted from the layout (no waste added)${ripNote}`, dw.sheets.cost);
    add("drywall screws", dw.screws, "screws", "", "", `${dw.assumptions?.screwsPerSqFt ?? 1} per sq ft plus ${(100 * dw.waste).toFixed(0)}%, a rate you type`);
    add("joint tape", f.tapeRolls, "rolls", "", `${f.rollFt} ft`, `${f.tapeFt} ft: ${f.seamFt} ft of seams, ${f.cornerFt} ft of wall-to-ceiling angle, ${f.insideCornerFt} ft of inside corners`);
    add("joint compound", f.compoundPails, "pails", "", "", `${f.pailGal} gal pails; ${f.compoundGal} gal at ${f.compoundGalPerSqFt} gal per sq ft plus waste (set it from your product's label)`);
    add("corner bead", f.beadSticks, "sticks", "", `${f.beadStickFt} ft`, `${f.beadFt} ft around openings (both jambs and the head), free wall ends and ceiling steps, waste added`);
    add("drywall area", round2(dw.netSqFt), "sq ft", "", "", "wall and ceiling faces net of openings, before waste (for labor by the square foot or the board)");
    if (dw.joints) notes.push(`Drywall end joints on walls: ${dw.joints.total}, ${dw.joints.offFraming} off framing${dw.joints.offFraming ? " (set jointsOnStuds to snap them to studs)" : ""}.`);
    notes.push("Drywall is counted face by face from the wall list (partitions on both faces) and the ceilings you typed; trim and where a partition meets a ceiling step are not counted, and screw, compound and bead rates are the figures you typed.");
  }
  // Dormer (dormer.mjs, when the plan has one): its pieces are not wall members, so the takeoff's
  // order never bought them; here they get their own order, cut from the same stock list
  const dm = r.dormer;
  if (dm && dm.ok === true && Array.isArray(dm.parts) && dm.parts.length) {
    const stock = Array.isArray(o.stock) ? o.stock.filter((s) => s && s.length > 0) : [];
    const kerf = Number.isFinite(o.kerf) ? Number(o.kerf) : 0.125;
    const shape = dm.shape === "shed" ? "shed dormer" : "gable dormer";
    const unbought = [];
    for (const size of [...new Set(dm.parts.map((/** @type {any} */ p) => p.size))]) {
      const parts = dm.parts.filter((/** @type {any} */ p) => p.size === size);
      const st = stock.filter((s) => s.size === size);
      const longest = Math.max(0, ...st.map((s) => s.length));
      /** @type {any} */
      let res = null;
      if (st.length && parts.every((/** @type {any} */ p) => p.length <= longest + 1e-6)) {
        try { res = optimizeStock(parts.map((/** @type {any} */ p) => ({ length: p.length, qty: p.count, ref: p.part })), st, kerf); } catch { res = null; }
      }
      if (!res) {
        unbought.push(size);
        for (const p of parts) rows.push({ section: "Dormer", item: `${size} ${p.part}`, size, length: formatLength(p.length), qty: p.count, unit: "pcs", note: `cut length: no ${size} board in the stock list is long enough, so no board is counted` });
        continue;
      }
      const lines = new Map();
      for (const b of res.bars) {
        const key = `${b.length}|${b.label || ""}`;
        const line = lines.get(key) || { length: b.length, label: b.label || "", price: b.price, qty: 0, used: new Set() };
        line.qty++;
        for (const c of b.cuts || []) line.used.add(c.ref);
        lines.set(key, line);
      }
      for (const l of [...lines.values()].sort((a, b) => b.length - a.length)) {
        rows.push({ section: "Dormer", item: l.label ? `${size} ${l.label}` : `${size} board`, size, length: formatLength(l.length), qty: l.qty, unit: "pcs", note: `${shape}: ${[...l.used].sort().join(", ")}`, ...(o.priced ? { cost: round2(l.qty * l.price) } : {}) });
        boards += l.qty;
        cost += l.qty * (l.price || 0);
      }
    }
    const area = (/** @type {string} */ item, /** @type {number} */ qty, /** @type {string} */ note) => { if (Number.isFinite(qty) && qty > 0) rows.push({ section: "Dormer", item, size: "", length: "", qty, unit: "sq ft", note }); };
    area("dormer roof area", dm.areas?.roofSqFt, "both slopes (one on a shed), no overhang, before waste: sheathing and roofing on top of the main roof's");
    area("dormer wall area", dm.areas?.wallSqFt, dm.shape === "shed" ? "front wall and two cheeks, before waste" : "front wall, gable triangle and two cheeks, before waste");
    if (dm.flashing?.stepPieces > 0) rows.push({ section: "Dormer", item: "step flashing", size: "", length: "", qty: dm.flashing.stepPieces, unit: "pcs", note: `two cheek walls, ${dm.flashing.cheekSlopeLength} in each along the main roof: one per course at a ${dm.flashing.exposure} in exposure; apron and counterflashing not counted` });
    if (dm.opening) rows.push({ section: "Dormer", item: "main-roof opening", size: "", length: "", qty: dm.opening.area, unit: "sq ft", note: `${dm.opening.cutMainRafters} main rafter(s) cut; its headers and trimmers are in the boards above` });
    notes.push(`Dormer boards are the ${shape}'s own order, cut from the plan's stock list${unbought.length ? `; ${unbought.join(", ")} had no board long enough and is listed as cut lengths only` : ""}. The main roof's squares and sheets are not reduced for the opening, overhangs and apron flashing are not counted, and member sizes are the ones typed, not span-checked.`);
  }
  if (Array.isArray(r.skippedWalls) && r.skippedWalls.length) {
    // a wall the plan checks refused is not on this list; say so where the list is read, the CSV included
    rows.unshift({ section: "Warning", item: `${r.skippedWalls.length} wall${r.skippedWalls.length === 1 ? "" : "s"} not on this list`, size: "", length: "", qty: r.skippedWalls.length, unit: "walls", note: r.skippedWalls.map((w) => String(w).slice(0, 200)).join(" | ") });
    notes.unshift(`INCOMPLETE: ${r.skippedWalls.length} wall${r.skippedWalls.length === 1 ? " was" : "s were"} refused by the plan checks and ${r.skippedWalls.length === 1 ? "is" : "are"} not counted here: fix ${r.skippedWalls.length === 1 ? "it" : "them"} and re-run.`);
  }
  // Rows to buy with no price: named, so a priced total is never read as the whole order.
  const unpriced = o.priced ? rows.filter((x) => x.cost == null && toBuy(x)).map((x) => `${x.section}: ${x.item}${x.length ? ` x ${x.length}` : ""}`) : [];
  if (unpriced.length) notes.push(`Not in the cost total, no price for ${unpriced.length} row${unpriced.length === 1 ? "" : "s"} to buy: ${unpriced.slice(0, 12).join("; ")}${unpriced.length > 12 ? `; and ${unpriced.length - 12} more` : ""}. Add them to the plan's prices (or the supplier's price list) to price them.`);
  notes.push("Quantities are counted from the layout; lumber grade, species, treatment and the supplier's own waste allowance are yours to set.");
  if (!o.priced) notes.push("No prices: the plan's board prices are the default placeholder (1 per foot). Type your yard's prices and pass priced to show cost.");
  return { ok: true, errors: [], job, rows, totals: { boards, sheets, squares, cost: o.priced ? round2(cost) : null }, notes, unpriced };
}

/** qty x price, or null with no price. @param {number} qty @param {number | null | undefined} each */
const mul = (qty, each) => (each != null && Number.isFinite(each) ? qty * Number(each) : null);

/** Single and double hangers on one row: priced only when every kind it holds has a price. @param {number} singles @param {number} doubles @param {number | null} one @param {number | null} two */
const hangerCost = (singles, doubles, one, two) => ((singles > 0 && one == null) || (doubles > 0 && two == null) ? null : singles * (one ?? 0) + doubles * (two ?? 0));

/** Rows that are bought, not measurements (areas, lengths), checks (members) or warnings. A dormer piece with no board long enough is a cut length, not a purchase. @param {Row} x */
const toBuy = (x) => !["Members cut from those boards", "Warning"].includes(x.section) && !["sq ft", "ft", "squares"].includes(x.unit) && !x.note.startsWith("cut length:");

/** @param {number} v */
const round2 = (v) => Math.round(v * 100) / 100;

/** A cell that a spreadsheet would read as a formula gets a leading apostrophe. @param {unknown} v */
export function csvCell(v) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** @param {ReturnType<typeof materialList>} m */
export function materialListCsv(m) {
  if (!m.ok) return "";
  const priced = m.totals.cost != null;
  const head = ["section", "item", "size", "length", "qty", "unit", "note", ...(priced ? ["cost"] : [])];
  const lines = [head, ...m.rows.map((x) => [x.section, x.item, x.size, x.length, String(x.qty), x.unit, x.note, ...(priced ? [x.cost == null ? "" : x.cost.toFixed(2)] : [])])];
  // A priced list ends with its total, saying what it leaves out, so a yard or an estimator reading the file
  // alone never takes a partial sum for the whole order. The suite's estimate import skips it as a total row.
  if (priced) {
    const n = (m.unpriced || []).length;
    lines.push(["Total", "Total material cost (priced rows)", "", "", "", "", n ? `${n} row${n === 1 ? "" : "s"} to buy ha${n === 1 ? "s" : "ve"} no price and ${n === 1 ? "is" : "are"} not in this total` : "every row to buy is priced", Number(m.totals.cost).toFixed(2)]);
  }
  return lines.map((l) => l.map(csvCell).join(",")).join("\n") + "\n";
}

/** @param {ReturnType<typeof materialList>} m */
export function materialListText(m) {
  if (!m.ok) return m.errors.map((e) => `  - ${e}`);
  const out = [`MATERIAL LIST${m.job ? `: ${m.job}` : ""}`];
  let sec = "";
  for (const x of m.rows) {
    if (x.section !== sec) { sec = x.section; out.push("", sec.toUpperCase()); }
    const q = Number.isInteger(x.qty) ? String(x.qty) : x.qty.toFixed(2);
    out.push(`  ${q.padStart(7)} ${x.unit.padEnd(8)} ${x.item}${x.length ? ` x ${x.length}` : ""}${x.note ? `  (${x.note})` : ""}${x.cost != null ? `  ${x.cost.toFixed(2)}` : ""}`);
  }
  out.push("", `Totals: ${m.totals.boards} boards, ${m.totals.sheets} sheets${m.totals.squares != null ? `, ${m.totals.squares.toFixed(2)} squares of roof` : ""}${m.totals.cost != null ? `, cost ${m.totals.cost.toFixed(2)}` : ""}`);
  for (const n of m.notes) out.push(`  - ${n}`);
  return out;
}
