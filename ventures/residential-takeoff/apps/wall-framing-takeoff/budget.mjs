// @ts-check
// A budget that ties every line to the model: the quantities the takeoff
// already computed (boards, sheets, bundles, cubic yards, pounds) times the
// builder's own unit prices. The tool ships no prices. A quantity with no price
// typed for it is listed as unpriced and left out of the total; it is never
// filled with a guess. Lumber is priced from the plan's `stock` prices (the
// same prices the cutting-stock order minimises), so a lumber line is the
// order's cost, not a second estimate.
//
// Plan `prices` (all optional, dollars): { wallSheet, floorSheet, roofSheet,
// truss, shingleBundle, underlaymentRoll, dripEdgePiece, ridgeBundle,
// starterBundle, pipeBoot (each, when roofing.pipeBoots is typed), sheathingNailBox (per box, when roof.sheet.nailBox is typed), dripEdgeNailBox (per box, when roofing.dripEdgeNailBox is typed), underlaymentNailBox (per box, when roofing.underlaymentNailsPerSquare is typed), concreteYd, rebarLb, formPlywoodSheet, gravelYd, anchorBolt, sillPlatePiece, sillSealRoll, drywallSheet, baseboard, casing (price per board), sidingBoard, sidingStarter, caulkTube, floorAdhesiveTube (when floor `adhesive` is true), floorFastenerBox (when floor `subfloorFasteners` is true), floorNailBox (when floor `joistEndNails` or `rimNailSpacing` is typed), headFlashing (price per piece), openingTape (price per roll), sidingNailBox (per box, when siding `nails` is true), houseWrapRoll, cornerBoard, insideCornerPost (siding `insideCorners`), sidingJChannel (siding `jChannel`, round openings and rakes), undersillTrim (siding `undersillTrim`), soffitPanel, fasciaBoard, jChannel, insulationBag, atticFillBag,
// vaporBarrierSqFt, laborWallFoot, laborFloorSqFt, laborRoofSquare, laborFoundationSqFt, laborConcreteYd, drywallScrewThousand (per 1,000 screws), drywallTapeRoll, drywallCompoundPail, cornerBeadStick, laborDrywallSheet (hang, tape and finish, per sheet), laborInsulationBag (per bag installed, wall, rim and attic), laborSidingSqFt (siding and house wrap, per sq ft of wall net of openings), laborTrimFoot (baseboard, shoe and casing, per linear foot), laborEavesFoot (fascia run, eave plus rake, per linear foot; soffit and J-channel included), laborGutterFoot (gutter run, per linear foot; downspouts included), roofingNailBox (per box of roofing nails), iceShieldRoll (per roll, when `roofing.iceShield` is set), valleyFlashingRoll (per roll, roofs with a cross wing), ridgeVent (per ridge vent piece), boxVent (each, when ventilation.boxVents is set), ridgeNailBox (per box, when ventilation.ridgeNailSpacing and ridgeNailBox are typed), soffitVent (each), rafterBaffle (each), laborWallSheet (wall sheathing, per sheet hung), wallBrace (each diagonal wall brace, when `fasteners.wallBracing` is set), stairConnector (top connector or foot anchor, each), stairRiserBoard (solid riser board, when the stair has `riserBoard`), stairBaluster, stairRailPost, handrailBracket (each; stairs with a `rail`), handrailFoot (per linear foot of handrail run), laborDeckSqFt (deck framing, decking and rails, per sq ft of deck), deckConcreteBag, deckScrewBox, laborStairRiser (stairs, per riser, both flights of a landing stair; stringers, treads and risers set), splashBlock (each, when `gutters.splashBlocks` is true), leafGuard (per section, when `gutters.leafGuards` is true), gutterSealant (per tube, when `gutters.sealant` is true), laborDormerSqFt (dormer framing and roofing, per sq ft of dormer roof), laborHoldDown (per hold-down or plate strap set, each), tax (fraction on materials), contingency (fraction), overhead (fraction of cost, builder's office and general conditions), profit (fraction of cost plus overhead; both markups give the bid price, `bid`, and `marginPct`, profit as a share of the bid) }.
// dormerBoardFoot (price per board foot of dormer framing), dormerRoofSqFt (price per sq ft of dormer roof).
// nailBox falls back to fasteners.price; insulationBag falls back to the plan's insulation.price; atticFillBag to insulation.attic.price.
// Flooring (plan `flooring`): plankBox, plankUnderlaymentRoll, floorTile, thinsetBag, groutBag, carpetSqYd, carpetPadSqYd, tackStrip, transitionBar override the flooring settings' own prices; laborFlooringSqFt is per sq ft laid.
// Paint (plan `paint`): paintGallon, paintPail, primerGallon override the paint settings' own gallonPrice / fivePrice / primerPrice. Fireblocking (plan `fireblock`): fireblockBoard overrides fireblock.boardPrice.
// Labor lines appear once any labor* rate is typed. Wall sheathing is priced by the sheet order's own per-sheet prices
// (`sheathing.summary.cost`) unless `wallSheet` is typed.

/** @typedef {{ section: string, item: string, qty: number, unit: string, unitPrice: number | null, amount: number | null, source: string, priceKey: string | null }} BudgetLine */

const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;

/**
 * @param {any} result takeoff result with optional sheathing, floor, roof, foundation attached
 * @param {Record<string, number>} [prices]
 * @param {Record<string, number>} [allowances] lump sums in dollars the builder types (permit, delivery, equipment rental, dumpster...). Untaxed, no contingency; they enter the cost total before overhead and profit.
 */
export function budget(result, prices = {}, allowances = {}) {
  if (!result || typeof result !== "object") throw new TypeError("budget needs a takeoff result object");
  /** @type {BudgetLine[]} */
  const lines = [];
  const read = new Set(); // price names the engine looked up while building this budget
  // A typed price or allowance must be a finite number from 0 to MAX_TYPED; anything else (text, negative, NaN, Infinity, 1e300) is refused and listed in refusedValues, never priced.
  const MAX_TYPED = 1e9;
  const okNum = (/** @type {any} */ v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= MAX_TYPED;
  /** @type {string | null} */
  let lastKey = null; // the price name read for the line about to be added; `priceKey` on the line, so a page can ask for exactly that price
  const P = (/** @type {string} */ k) => { read.add(k); lastKey = k; return okNum(prices[k]) ? prices[k] : null; };
  const add = (/** @type {string} */ section, /** @type {string} */ item, /** @type {number} */ qty, /** @type {string} */ unit, /** @type {number | null} */ unitPrice, /** @type {string} */ source) => {
    const priceKey = lastKey; lastKey = null;
    if (!(qty > 0)) return;
    lines.push({ section, item, qty: r2(qty), unit, unitPrice, amount: unitPrice == null ? null : r2(qty * unitPrice), source, priceKey });
  };

  for (const o of result.orders || []) {
    const boards = o.lines.reduce((/** @type {number} */ s, /** @type {any} */ l) => s + l.qty, 0);
    add("Lumber", `${o.size} boards (${o.lines.length} lengths)`, boards, "boards", boards ? o.cost / boards : null, `order: ${o.method}${o.proven ? ", proven cheapest" : ""}; plan stock prices`);
  }
  // Typed cull allowance (plan `culls`): spare whole boards per size, priced at that size's order prices, a separate line so the layout order stays exact.
  const cullBySize = new Map();
  for (const l of result.culls || []) {
    const c = cullBySize.get(l.size) || { qty: 0, cost: 0 };
    c.qty += l.qty; c.cost += l.cost; cullBySize.set(l.size, c);
  }
  for (const [size, c] of cullBySize) add("Lumber", `${size} cull allowance`, c.qty, "boards", c.qty ? c.cost / c.qty : null, "plan culls: typed rate, whole spare boards at the order's stock prices");
  if (result.sheathing?.summary) {
    const s = result.sheathing.summary, wp = P("wallSheet");
    if (wp != null) add("Sheathing", "Wall sheathing sheets", s.sheets, "sheets", wp, "sheathing order sheet count x typed wallSheet");
    else add("Sheathing", "Wall sheathing sheets", s.sheets, "sheets", s.sheets ? s.cost / s.sheets : null, "sheathing order's own per-sheet prices");
  }
  if (result.floor) add("Floor", "Subfloor sheets", result.floor.sheets?.count ?? 0, "sheets", P("floorSheet"), "floor.sheets.count");
  if (result.floor?.adhesive?.tubes) add("Floor", "Subfloor adhesive tubes", result.floor.adhesive.tubes, "tubes", P("floorAdhesiveTube") ?? result.floor.adhesive.price, `${result.floor.adhesive.feet.toFixed(0)} ft of ${result.floor.adhesive.bead} in bead, ${result.floor.adhesive.tubeOz} oz tubes`);
  if (result.floor?.fasteners?.boxes) add("Floor", "Subfloor fastener boxes", result.floor.fasteners.boxes, "boxes", P("floorFastenerBox") ?? result.floor.fasteners.price, `${result.floor.fasteners.count} fasteners at ${result.floor.fasteners.spacing} in, boxes of ${result.floor.fasteners.boxCount}`);
  if (result.floor?.framingNails?.boxes) add("Floor", "Joist and rim nail boxes", result.floor.framingNails.boxes, "boxes", P("floorNailBox") ?? result.floor.framingNails.price, `${result.floor.framingNails.count} nails (${result.floor.framingNails.endNails} joist-end, ${result.floor.framingNails.rimNails} rim), boxes of ${result.floor.framingNails.boxCount}`);
  if (result.floor?.hangers?.singles) add("Floor", "Joist hangers", result.floor.hangers.singles, "each", P("joistHanger"), `single, ${result.floor.hangers.size}, at tail-joist ends`);
  if (result.floor?.hangers?.doubles) add("Floor", "Double joist hangers", result.floor.hangers.doubles, "each", P("doubleJoistHanger"), `${result.floor.hangers.size}, at doubled-header ends`);
  if (result.floor?.hangers?.nails) add("Floor", "Joist hanger nails", result.floor.hangers.nails, "each", P("hangerNail"), `${result.floor.hangers.nailsPerSingle} per single, ${result.floor.hangers.nailsPerDouble} per double hanger (typed)`);
  const roof = result.roof;
  // an outline the gable and hip model could not frame: its all-hip roof's sheathing courses (outlinesheathing.mjs)
  if (!roof && result.roofSheathing?.ok) add("Roof", "Roof sheathing sheets", result.roofSheathing.sheets.count, "sheets", P("roofSheet"), "roofSheathing.sheets.count (all-hip roof from the outline)");
  if (roof) {
    if (roof.trusses) add("Roof", "Trusses", roof.trusses.count, "each", roof.trusses.price > 0 ? roof.trusses.price : P("truss"), "roof.trusses.count");
    add("Roof", "Roof sheathing sheets", roof.sheets?.count ?? 0, "sheets", P("roofSheet"), "roof.sheets.count");
    if (roof.sheets?.nailBoxes) add("Roof", "Roof sheathing nail boxes", roof.sheets.nailBoxes, "boxes", P("sheathingNailBox"), `${roof.sheets.nails} nails (roof.sheet.nailBox typed)`);
    const g = roof.roofing;
    if (g) {
      add("Roof", "Shingle bundles", g.shingleBundles, "bundles", P("shingleBundle"), `${g.squares.toFixed(1)} squares at ${g.assumptions.waste} waste`);
      add("Roof", "Underlayment rolls", g.underlaymentRolls ?? g.underlaymentRoll, "rolls", P("underlaymentRoll"), "roof.roofing");
      add("Roof", "Drip edge pieces", g.dripEdgePieces, "pieces", P("dripEdgePiece"), "eave + rake feet");
      add("Roof", "Ridge cap bundles", g.ridgeBundles, "bundles", P("ridgeBundle"), "ridge feet");
      add("Roof", "Starter bundles", g.starterBundles, "bundles", P("starterBundle"), "eave feet");
      if (g.valleyFlashingRolls) add("Roof", "Valley flashing rolls", g.valleyFlashingRolls, "rolls", P("valleyFlashingRoll"), `${g.valleyFeet.toFixed(0)} ft of valley`);
      if (g.pipeBoots) add("Roof", "Pipe boots", g.pipeBoots, "each", P("pipeBoot"), "roofing.pipeBoots typed count plus spares");
      if (g.underlaymentNailBoxes) add("Roof", "Underlayment cap nail boxes", g.underlaymentNailBoxes, "boxes", P("underlaymentNailBox"), `${g.underlaymentNails} cap nails (roofing.underlaymentNailsPerSquare typed)`);
      if (g.dripEdgeNailBoxes) add("Roof", "Drip edge nail boxes", g.dripEdgeNailBoxes, "boxes", P("dripEdgeNailBox"), `${g.dripEdgeNails} nails (roofing.dripEdgeNailSpacing and dripEdgeNailBox typed)`);
      if (g.iceShieldRolls) add("Roof", "Ice and water shield rolls", g.iceShieldRolls, "rolls", P("iceShieldRoll"), `${g.iceShieldCourses ?? 1} course${(g.iceShieldCourses ?? 1) === 1 ? "" : "s"} along the eaves, ${(g.iceShieldLaid ?? g.iceShieldArea).toFixed(0)} sq ft laid, ${g.assumptions.iceShield} in inside the wall`);
      if (g.nailBoxes) add("Roof", "Roofing nail boxes", g.nailBoxes, "boxes", P("roofingNailBox"), `${g.nailLb.toFixed(0)} lb at ${g.assumptions.nailsPerSquare} nails per square, ${g.assumptions.nailBoxLb} lb boxes`);
    }
  }
  if (result.drywall) add("Interior", "Drywall sheets", result.drywall.sheets.count, "sheets", P("drywallSheet") ?? result.drywall.sheets.price, "drywall.sheets.count");
  const dwf = result.drywall?.finishing;
  if (result.drywall) {
    // Finishing materials the drywall engine already counts; each is priced only when you type a price.
    add("Interior", "Drywall screws (per 1,000)", result.drywall.screws / 1000, "thousand", P("drywallScrewThousand"), `${result.drywall.screws} screws at ${result.drywall.assumptions?.screwsPerSqFt ?? 1} per sq ft`);
    if (dwf?.tapeRolls) add("Interior", "Drywall tape rolls", dwf.tapeRolls, "rolls", P("drywallTapeRoll"), `${dwf.tapeFt} ft of seam and angle at ${dwf.rollFt} ft per roll`);
    if (dwf?.compoundPails) add("Interior", "Joint compound pails", dwf.compoundPails, "pails", P("drywallCompoundPail"), `${dwf.compoundGal} gal at ${dwf.compoundGalPerSqFt} gal per sq ft, ${dwf.pailGal} gal pails`);
    if (dwf?.beadSticks) add("Interior", "Corner bead sticks", dwf.beadSticks, "sticks", P("cornerBeadStick"), `${dwf.beadFt} ft at ${dwf.beadStickFt} ft per stick`);
  }
  const dm = result.dormer;
  if (dm?.ok) {
    // Dormer framing is not in the wall cutting-stock order: board feet of its listed parts at a typed price per board foot.
    const bf = dm.parts.reduce((/** @type {number} */ t, /** @type {any} */ p) => {
      const m = /^(\d+)x(\d+)$/.exec(p.size);
      return m ? t + (Number(m[1]) * Number(m[2]) * p.length / 144) * p.count : t;
    }, 0);
    add("Dormer", "Dormer framing lumber", bf, "board feet", P("dormerBoardFoot"), `${dm.parts.length} part lines, nominal thickness x width x length / 12 (no stock-length waste)`);
    add("Dormer", "Dormer roof area", dm.areas.roofSqFt, "sq ft", P("dormerRoofSqFt"), "dormer.areas.roofSqFt x typed dormerRoofSqFt (sheathing and covering, you decide what the price includes)");
  }
  const ins = result.insulation;
  if (ins?.ok) {
    const bagPrice = P("insulationBag") ?? ins.price;
    add("Insulation", "Wall cavity insulation bags", ins.bags, "bags", bagPrice, `cavity ${ins.cavitySqFt.toFixed(0)} sq ft at ${(100 * ins.waste).toFixed(0)}% waste, ${ins.bagSqFt} sq ft per bag`);
    if (ins.rim) add("Insulation", "Rim joist insulation bags", ins.rim.bags, "bags", bagPrice, `rim bays ${ins.rim.sqFt.toFixed(0)} sq ft`);
    if (ins.attic?.bags != null) add("Insulation", "Attic loose-fill bags", ins.attic.bags, "bags", P("atticFillBag") ?? ins.attic.price, `${ins.attic.bagCuFt} cu ft per bag`);
  }
  const tr = result.trim;
  if (tr?.ok) {
    add("Interior", "Baseboard boards", tr.baseBoards, "boards", P("baseboard") ?? tr.basePrice, `${tr.baseFeet.toFixed(0)} ft in ${tr.baseStock / 12} ft boards`);
    if (tr.shoeBoards) add("Interior", "Shoe moulding boards", tr.shoeBoards, "boards", P("shoeMoulding") ?? tr.shoePrice, `${tr.shoeFeet.toFixed(0)} ft in ${tr.shoeStock / 12} ft boards`);
    add("Interior", "Casing boards", tr.casingBoards, "boards", P("casing") ?? tr.casingPrice, `${tr.doorFaces} door and ${tr.windowFaces} window faces`);
  }
  const pt = result.paint;
  if (pt?.ok) {
    // Priced from budget names paintGallon / paintPail / primerGallon, else the paint settings' own gallonPrice / fivePrice / primerPrice.
    if (pt.paintPails) add("Interior", "Paint five-gallon pails", pt.paintPails, "pails", P("paintPail") ?? pt.fivePrice, `${pt.paintGallonsExact.toFixed(2)} gal exact, ${pt.coats} coats at ${pt.coverage} sq ft per gal`);
    add("Interior", "Paint gallons", pt.paintGallons, "gal", P("paintGallon") ?? pt.gallonPrice, `${pt.paintGallonsExact.toFixed(2)} gal exact for walls${pt.ceilingSqFt ? ", ceilings" : ""}${pt.trimFeet ? " and trim" : ""}`);
    add("Interior", "Primer gallons", pt.primerGallons, "gal", P("primerGallon") ?? pt.primerPrice, `${pt.primerGallonsExact.toFixed(2)} gal exact, ${pt.primerCoats} coat`);
  }
  const fb = result.fireblock;
  if (fb?.ok && fb.boards) add("Lumber", "Fireblocking boards", fb.boards, "boards", P("fireblockBoard") ?? fb.boardPrice, `${fb.pieces} blocks in ${fb.rowsTotal} rows, ${fb.boardFt}-ft boards packed plus ${(100 * fb.waste).toFixed(0)}% waste`);
  const flr = result.flooring;
  if (flr?.ok) {
    // Prices come from the flooring settings unless a budget price key overrides them. Carpet and pad are per sq yd.
    const pk = flr.plank, tl = flr.tile, cp = flr.carpet;
    if (pk) {
      add("Flooring", "Plank flooring boxes", pk.boxes, "boxes", P("plankBox") ?? pk.boxPrice, `${pk.sqFt.toFixed(0)} sq ft plus waste, ${pk.boxSqFt} sq ft per box`);
      if (pk.underlaymentRolls) add("Flooring", "Plank underlayment rolls", pk.underlaymentRolls, "rolls", P("plankUnderlaymentRoll") ?? pk.underlaymentPrice, "flooring.plank.underlaymentRolls");
    }
    if (tl) {
      add("Flooring", "Tiles", tl.tiles, "each", P("floorTile") ?? tl.tilePrice, `${tl.tileWidth} x ${tl.tileLength} in with ${tl.joint} in joints, plus waste`);
      add("Flooring", "Thinset bags", tl.thinsetBags, "bags", P("thinsetBag") ?? tl.thinsetPrice, "flooring.tile.thinsetBags");
      add("Flooring", "Grout bags", tl.groutBags, "bags", P("groutBag") ?? tl.groutPrice, `${tl.groutLb.toFixed(0)} lb of grout`);
    }
    if (cp) {
      add("Flooring", "Carpet", cp.rollSqYd, "sq yd", P("carpetSqYd") ?? cp.carpetPrice, `${cp.rollLinearFeet.toFixed(0)} linear ft off a ${cp.rollWidth / 12} ft roll`);
      add("Flooring", "Carpet pad", cp.padSqYd, "sq yd", P("carpetPadSqYd") ?? cp.padPrice, "flooring.carpet.padSqYd");
      add("Flooring", "Tack strip pieces", Math.ceil(cp.tackFeet / (cp.tackStripLength || 4) - 1e-9), "pieces", P("tackStrip") ?? cp.tackPrice, `${cp.tackFeet.toFixed(0)} ft round the rooms`);
    }
  }
  const wt = result.wallTile;
  if (wt?.ok) {
    // Priced from the wallTile settings' own typed prices; no budget price names.
    add("Flooring", "Wall tiles", wt.tiles, "each", wt.prices.tile, `${wt.tileWidth} x ${wt.tileLength} in with ${wt.joint} in joints, plus waste`);
    add("Flooring", "Wall tile thinset bags", wt.thinsetBags, "bags", wt.prices.thinset, "wallTile thinsetBags");
    add("Flooring", "Wall tile grout bags", wt.groutBags, "bags", wt.prices.grout, `${wt.groutLb.toFixed(0)} lb of grout`);
    if (wt.backerSheets) add("Flooring", "Cement backer board sheets", wt.backerSheets, "sheets", wt.prices.backer, `${wt.backerSqFt.toFixed(0)} sq ft plus waste, ${wt.backerSheetSqFt} sq ft per sheet`);
    if (wt.screwBoxes) add("Flooring", "Backer board screw boxes", wt.screwBoxes, "boxes", wt.prices.screwBox, `${wt.screws} screws`);
    if (wt.membraneGallons) add("Flooring", "Waterproofing membrane", wt.membraneGallons, "gal", wt.prices.membrane, `${wt.membraneSqFt.toFixed(0)} sq ft`);
  }
  if (flr?.ok && flr.transitions) add("Flooring", "Transition bars", flr.transitions.bars, "bars", P("transitionBar") ?? flr.transitions.barPrice, `${flr.transitions.doorways} doorway(s), ${flr.transitions.piecesPerBar} per ${flr.transitions.barLength} in bar`);
  const el = result.electrical;
  if (el?.ok) {
    // Prices come from the electrical settings (receptaclePrice, switchPrice, boxPrice, cablePrice) unless a budget price key overrides them.
    if (el.receptacles) add("Electrical", "Receptacles", el.receptacles, "each", P("receptacle") ?? el.prices.receptacle, "one per wall-space stretch of up to maxSpacing (NEC 210.52(A) as typed)");
    if (el.switches) add("Electrical", "Switches", el.switches, "each", P("electricalSwitch") ?? el.prices.switch, "one per door by default");
    add("Electrical", "Device boxes", el.boxes, "each", P("electricalBox") ?? el.prices.box, `${el.receptacles} receptacle + ${el.switches} switch boxes`);
    if (el.cableRolls) add("Electrical", "Cable rolls", el.cableRolls, "rolls", P("cableRoll") ?? el.prices.cableRoll, `${el.cableFt.toFixed(0)} ft estimate plus ${(100 * el.waste).toFixed(0)}% waste, ${el.cableRoll} ft rolls`);
  }
  const pl = result.plumbing;
  if (pl?.ok) {
    // Prices come from the plumbing settings (drainPipePrice, pexCoilPrice, trapPrice, stopPrice, drainFittingPrice, supplyFittingPrice).
    if (pl.drainSticks) add("Plumbing", "Drain and vent pipe sticks", pl.drainSticks, "sticks", pl.prices.drainPipe, `${pl.drainFt} ft drain + ${pl.ventFt} ft vent plus ${(100 * pl.waste).toFixed(0)}% waste, ${pl.drainStickFt} ft sticks`);
    if (pl.hotCoils + pl.coldCoils) add("Plumbing", "PEX coils", pl.hotCoils + pl.coldCoils, "coils", pl.prices.pexCoil, `${pl.hotFt} ft hot, ${pl.coldFt} ft cold, ${pl.pexCoilFt} ft coils`);
    if (pl.traps) add("Plumbing", "Traps", pl.traps, "each", pl.prices.trap, "one per fixture with a drain");
    if (pl.stops) add("Plumbing", "Supply stops", pl.stops, "each", pl.prices.stop, "typed per fixture, else one per hot or cold supply");
    if (pl.drainFittings) add("Plumbing", "Drain fittings", pl.drainFittings, "each", pl.prices.drainFitting, "typed counts per fixture");
    if (pl.supplyFittings) add("Plumbing", "Supply fittings", pl.supplyFittings, "each", pl.prices.supplyFitting, "typed counts per fixture");
    if (pl.hangers) add("Plumbing", "Drain and vent hangers", pl.hangers, "each", pl.prices.hanger, `one per ${pl.drainHangerSpacingFt} ft of the typed drain and vent runs`);
    if (pl.straps) add("Plumbing", "Supply straps", pl.straps, "each", pl.prices.strap, `one per ${pl.supplyStrapSpacingFt} ft of the typed hot and cold runs`);
  }
  const hv = result.hvac;
  if (hv?.ok) {
    // Prices come from the hvac settings (trunkPrice, flexRollPrice, bootPrice, registerPrice, returnGrillePrice, fittingPrice, supportPrice, tapeRollPrice).
    if (hv.trunkSticks) add("HVAC", "Rigid trunk duct sticks", hv.trunkSticks, "sticks", hv.prices.trunk, `${hv.trunkFt} ft plus ${(100 * hv.waste).toFixed(0)}% waste, ${hv.trunkStickFt} ft sticks`);
    if (hv.flexRolls) add("HVAC", "Flex duct rolls", hv.flexRolls, "rolls", hv.prices.flexRoll, `${hv.supplyFt} ft supply + ${hv.returnFt} ft return, ${hv.flexRollFt} ft rolls`);
    if (hv.boots) add("HVAC", "Register boots", hv.boots, "each", hv.prices.boot, "typed per room, else one per register");
    if (hv.registers) add("HVAC", "Supply registers", hv.registers, "each", hv.prices.register, "typed per room, else one per supply run");
    if (hv.returnGrilles) add("HVAC", "Return grilles", hv.returnGrilles, "each", hv.prices.returnGrille, "typed per room, else one per return run");
    if (hv.fittings) add("HVAC", "Duct fittings", hv.fittings, "each", hv.prices.fitting, "typed counts per room and trunk");
    if (hv.supports) add("HVAC", "Duct supports", hv.supports, "each", hv.prices.support, `one per ${hv.supportSpacingFt} ft of the typed duct runs`);
    if (hv.tapeRolls) add("HVAC", "Sealing tape rolls", hv.tapeRolls, "rolls", hv.prices.tapeRoll, `${hv.tapeFt.toFixed(0)} ft at the typed tape-per-duct-foot ratio, ${hv.tapeRollFt} ft rolls`);
  }
  const sd = result.siding;
  if (sd?.ok) {
    add("Exterior", "Siding boards", sd.boards, "boards", P("sidingBoard") ?? sd.boardPrice, `${sd.courses} courses at ${sd.exposure} in exposure in ${sd.stock / 12} ft boards`);
    add("Exterior", "House wrap rolls", sd.wrapRolls, "rolls", P("houseWrapRoll") ?? sd.wrapPrice, `${sd.wrapSqFt.toFixed(0)} sq ft with laps, ${sd.wrapRollSqFt} sq ft per roll`);
    if (sd.starter?.boards) add("Exterior", "Siding starter strip boards", sd.starter.boards, "boards", P("sidingStarter") ?? sd.starter.price, `${sd.starter.feet.toFixed(0)} ft along ${sd.starter.walls} wall(s) in ${sd.starter.stock / 12} ft boards`);
    if (sd.flashing?.pieces) add("Exterior", "Head flashing pieces", sd.flashing.pieces, "pieces", P("headFlashing") ?? sd.flashing.price, `${sd.flashing.openings} opening(s), ${sd.flashing.feet.toFixed(0)} ft in ${sd.flashing.stock / 12} ft pieces`);
    if (sd.tape?.rolls) add("Exterior", "Opening tape rolls", sd.tape.rolls, "rolls", P("openingTape") ?? sd.tape.price, `${sd.tape.openings} opening(s), ${sd.tape.feet.toFixed(0)} ft in ${sd.tape.rollFeet} ft rolls`);
    if (sd.caulk?.tubes) add("Exterior", "Caulk tubes", sd.caulk.tubes, "tubes", P("caulkTube") ?? sd.caulk.price, `${sd.caulk.feet.toFixed(0)} ft of ${sd.caulk.bead} in fillet, ${sd.caulk.tubeOz} oz tubes`);
    if (sd.nails?.boxes) add("Exterior", "Siding nail boxes", sd.nails.boxes, "boxes", P("sidingNailBox") ?? sd.nails.price, `${sd.nails.lb.toFixed(1)} lb at ${sd.nails.spacing} in, ${sd.nails.rows} row(s), ${sd.nails.boxLb} lb boxes`);
    if (sd.insideCorners?.posts) add("Exterior", "Inside corner posts", sd.insideCorners.posts, "posts", P("insideCornerPost") ?? sd.insideCorners.price, `${sd.insideCorners.corners} inside corner(s) in ${sd.insideCorners.stock / 12} ft pieces`);
    if (sd.jChannel?.pieces) add("Exterior", "J-channel round openings and rakes", sd.jChannel.pieces, "pieces", P("sidingJChannel") ?? sd.jChannel.price, `${sd.jChannel.openings} opening(s), ${sd.jChannel.feet.toFixed(0)} ft in ${(sd.jChannel.stock / 12).toFixed(1)} ft pieces`);
    if (sd.undersill?.pieces) add("Exterior", "Undersill trim pieces", sd.undersill.pieces, "pieces", P("undersillTrim") ?? sd.undersill.price, `${sd.undersill.windows} window(s), ${sd.undersill.feet.toFixed(0)} ft`);
    if (sd.cornerBoards) add("Exterior", "Corner boards", sd.cornerBoards, "boards", P("cornerBoard") ?? sd.cornerPrice, `${sd.corners} outside corners`);
  }
  const ea = result.eaves;
  if (ea?.ok) {
    if (ea.panels) add("Exterior", "Soffit panels", ea.panels, "panels", P("soffitPanel") ?? ea.panelPrice, `${ea.soffitSqFt.toFixed(0)} sq ft, ${ea.panelWidth} in wide in ${ea.panelStock / 12} ft panels`);
    add("Exterior", "Fascia boards", ea.fascia, "boards", P("fasciaBoard") ?? ea.fasciaPrice, `${(ea.eaveFeet + ea.rakeFeet).toFixed(0)} ft in ${ea.fasciaStock / 12} ft boards`);
    if (ea.channel) add("Exterior", "J-channel", ea.channel, "pieces", P("jChannel") ?? ea.channelPrice, `${ea.channelStock / 12} ft pieces along the wall`);
  }
  const vt = result.ventilation;
  if (vt?.ok) {
    if (vt.ridgePieces > 0) add("Roof", "Ridge vent", vt.ridgePieces, "pieces", P("ridgeVent") ?? vt.ridgePrice, `${vt.ridgeFeetUsed.toFixed(0)} ft of ridge vent${vt.ridgePiece ? `, ${vt.ridgePiece / 12} ft pieces` : ""}`);
    if (vt.ridgeNailBoxes > 0) add("Roof", "Ridge vent nail boxes", vt.ridgeNailBoxes, "boxes", P("ridgeNailBox"), `${vt.ridgeNails} nails (ventilation.ridgeNailSpacing and ridgeNailBox typed)`);
    if (vt.boxVents > 0) add("Roof", "Box vents", vt.boxVents, "each", P("boxVent") ?? vt.boxPrice, `${vt.boxVentNfa} sq in each, for the high vent area (ventilation.boxVents)`);
    if (vt.soffitUnits > 0) add("Roof", "Soffit vents", vt.soffitUnits, "each", P("soffitVent") ?? vt.soffitPrice, `${vt.soffitUnits} units to supply the lower vent area`);
    if (vt.baffles > 0) add("Roof", "Rafter baffles", vt.baffles, "each", P("rafterBaffle"), "one per bay along the eaves (count from ventilation)");
  }
  const gu = result.gutters;
  if (gu?.ok) {
    add("Exterior", "Gutter sections", gu.gutters, "sections", P("gutterSection"), `${gu.runFeet.toFixed(0)} ft in ${gu.gutterStock / 12} ft sections`);
    add("Exterior", "Downspout pieces", gu.downspoutPieces, "pieces", P("downspoutPiece"), `${gu.downspouts} downspouts, ${gu.downspoutStock / 12} ft pieces`);
    add("Exterior", "Gutter hangers", gu.hangers, "each", P("gutterHanger"), `every ${gu.hangerSpacing} in`);
    add("Exterior", "Gutter end caps", gu.endCaps, "each", P("gutterCap"), "two per run");
    add("Exterior", "Downspout elbows", gu.elbows, "each", P("downspoutElbow"), "top offset and bottom kick-out");
    if (gu.outsideCorners) add("Exterior", "Gutter outside corners", gu.outsideCorners, "each", P("gutterCorner"), "hip roof");
    add("Exterior", "Downspout straps", gu.straps, "each", P("downspoutStrap"), "one per strap spacing of drop");
    if (gu.splashBlocks > 0) add("Exterior", "Splash blocks", gu.splashBlocks, "each", P("splashBlock"), "one per downspout (gutters.splashBlocks)");
    if (gu.leafGuards > 0) add("Exterior", "Leaf guard sections", gu.leafGuards, "sections", P("leafGuard"), "one per gutter section (gutters.leafGuards)");
    if (gu.sealantTubes > 0) add("Exterior", "Gutter sealant tubes", gu.sealantTubes, "tubes", P("gutterSealant"), `${gu.joints} joints at ${gu.joints && gu.sealantTubes ? "typed joints per tube" : ""} (gutters.sealant)`);
  }
  const fa = result.fasteners;
  if (fa?.ok && fa.boxes != null) add("Fasteners", "Framing nails (boxes)", fa.boxes, "boxes", P("nailBox") ?? fa.price, `${fa.order} nails incl. ${(100 * fa.waste).toFixed(0)}% waste, ${fa.nailsPerBox} per box`);
  if (fa?.ok && fa.holdDowns?.count) add("Fasteners", "Hold-downs", fa.holdDowns.count, "each", P("holdDown") ?? fa.holdDowns.price, `${fa.holdDowns.wallEnds} at wall ends, ${fa.holdDowns.openingSides} beside openings`);
  if (fa?.ok && fa.wallBracing?.count && P("wallBrace") == null && fa.wallBracing.price == null && fa.wallBracing.pricePerFoot != null) add("Fasteners", "Wall braces (by the foot)", fa.wallBracing.feet, "ft", fa.wallBracing.pricePerFoot, `${fa.wallBracing.count} brace(s) at ${fa.wallBracing.angle} degrees, one per ${fa.wallBracing.spacing} in of wall`);
  else if (fa?.ok && fa.wallBracing?.count) add("Fasteners", "Wall braces", fa.wallBracing.count, "each", P("wallBrace") ?? fa.wallBracing.price, `${fa.wallBracing.feet.toFixed(0)} ft at ${fa.wallBracing.angle} degrees, one per ${fa.wallBracing.spacing} in of wall`);
  if (fa?.ok && fa.plateStraps?.count) add("Fasteners", "Plate straps", fa.plateStraps.count, "each", P("plateStrap") ?? fa.plateStraps.price, `${fa.plateStraps.topJoints} top-plate and ${fa.plateStraps.capJoints} cap-plate joints, ${fa.plateStraps.plateTies} single-top-plate ties`);
  if (fa?.ok && fa.rakeHangers?.count) add("Fasteners", "Rake hangers", fa.rakeHangers.count, "each", P("rakeHanger") ?? fa.rakeHangers.price, `${fa.rakeHangers.perPiece} on each of ${fa.rakeHangers.pieces} rake blocks or lookouts`);
  const dk = result.deck;
  if (dk?.ok) {
    const boards = dk.orders.reduce((/** @type {number} */ t, /** @type {any} */ o) => t + o.boards, 0);
    add("Deck", "Deck lumber boards (pressure-treated order)", boards, "boards", boards ? dk.cost / boards : null, "deck.orders cost (the deck's own stock prices) over boards bought");
    add("Deck", "Footing concrete bags", dk.concrete.bags, "bags", P("deckConcreteBag"), `${dk.concrete.count} footings, ${dk.concrete.diameter} in x ${dk.concrete.depth} in, ${dk.concrete.bagYield} cu ft per bag, 10% spare`);
    add("Deck", "Deck screw boxes", dk.screwBoxes, "boxes", P("deckScrewBox"), `${dk.screws} screws, two per board crossing`);
  }
  // Stairs: stringer and tread lumber is already in the cutting-stock order. Connectors and solid risers are priced here.
  const fl = (result.stairs || []).flatMap((/** @type {any} */ x) => (x.flights ? x.flights : [x])).filter((/** @type {any} */ x) => x.ok);
  const conns = fl.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + (x.hardware?.topConnectors || 0) + (x.hardware?.footAnchors || 0), 0);
  if (conns) add("Stairs", "Stringer top connectors and foot anchors", conns, "each", P("stairConnector"), "one connector at the top and one anchor at the foot of every stringer");
  const riserBd = fl.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + (x.riserStock?.count || 0), 0);
  if (riserBd) add("Stairs", "Solid riser boards", riserBd, "boards", P("stairRiserBoard"), "boards across the stair width, enough per riser to cover its height");
  const bal = fl.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + (x.rail?.balusters?.count || 0), 0);
  if (bal) add("Stairs", "Stair balusters", bal, "each", P("stairBaluster"), "vertical balusters on every flight with a rail, spaced by the clear-gap limit");
  const rpost = fl.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + (x.rail?.posts?.count || 0), 0);
  if (rpost) add("Stairs", "Stair guard posts", rpost, "each", P("stairRailPost"), "posts on every flight with a rail");
  const brk = fl.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + (x.rail?.handrail?.brackets || 0), 0);
  const hrIn = fl.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + (x.rail?.handrail?.length || 0), 0);
  if (hrIn > 0) add("Stairs", "Handrail", Math.round(hrIn / 12 * 10) / 10, "ft", P("handrailFoot"), "handrail run on every flight with a rail: pitch length plus 12 in past the top and one tread past the bottom");
  if (brk) add("Stairs", "Handrail wall brackets", brk, "each", P("handrailBracket"), "one near each end and enough between to keep the typed bracket spacing");
  const f = result.foundation;
  if (f) {
    add("Foundation", "Concrete", f.concrete.order, "cu yd", P("concreteYd") ?? (f.concrete.cost != null ? f.concrete.cost / f.concrete.order : null), `${f.concrete.trucks} truck(s) incl. ${(100 * f.concrete.waste).toFixed(0)}% waste`);
    add("Foundation", "Rebar", f.rebarLb, "lb", P("rebarLb"), "bar schedule with lap splices");
    add("Foundation", "Form plywood", f.forms.plywoodSheets, "sheets", P("formPlywoodSheet"), "form contact area + 10% spare");
    add("Foundation", "Gravel base", f.base.cuYd, "cu yd", P("gravelYd"), "slab area x base thickness");
    if (f.anchors) add("Foundation", "Anchor bolts (with nut and washer)", f.anchors.bolts, "bolts", P("anchorBolt"), `${f.anchors.pieces} sill plate pieces`);
    if (f.anchors) add("Foundation", "Sill plate (pressure treated)", f.anchors.pieces, "boards", P("sillPlatePiece"), `${f.anchors.plateFeet} ft of plate, cut into equal pieces no longer than the stock`);
    if (f.anchors) add("Foundation", "Sill seal", f.anchors.sealRolls, "rolls", P("sillSealRoll"), `${f.anchors.sealRollFt} ft rolls over ${f.anchors.plateFeet} ft of plate + 5%`);
    add("Foundation", "Vapor barrier", f.vaporBarrierSqFt, "sq ft", P("vaporBarrierSqFt"), "slab area + 10% laps");
  }

  // Labor: a typed rate times a quantity the takeoff already has. Labor is not taxed or given contingency here.
  const laborTyped = Object.keys(prices).some((k) => k.startsWith("labor") && okNum(prices[k]));
  if (laborTyped && result.summary?.wallFeet > 0) add("Labor", "Wall framing", result.summary.wallFeet, "ft of wall", P("laborWallFoot"), "summary.wallFeet x typed laborWallFoot");
  if (laborTyped && result.floor?.sheets?.area > 0) add("Labor", "Floor framing and subfloor", result.floor.sheets.area, "sq ft", P("laborFloorSqFt"), "floor.sheets.area x typed laborFloorSqFt");
  if (laborTyped && roof?.roofing?.squares > 0) add("Labor", "Roof framing and roofing", roof.roofing.squares, "squares", P("laborRoofSquare"), "roof.roofing.squares x typed laborRoofSquare");
  if (laborTyped && f?.slabSqFt > 0) add("Labor", "Foundation forming, rebar and finishing", f.slabSqFt, "sq ft of slab", P("laborFoundationSqFt"), "foundation.slabSqFt x typed laborFoundationSqFt");
  if (laborTyped && f?.concrete?.net > 0) add("Labor", "Concrete placing", f.concrete.net, "cu yd", P("laborConcreteYd"), "foundation.concrete.net (before waste) x typed laborConcreteYd");
  if (laborTyped && result.drywall?.sheets?.count > 0) add("Labor", "Drywall hanging and finishing", result.drywall.sheets.count, "sheets", P("laborDrywallSheet"), "drywall.sheets.count x typed laborDrywallSheet");
  if (laborTyped && sd?.ok && sd.netSqFt > 0) add("Labor", "Siding and house wrap installation", sd.netSqFt, "sq ft", P("laborSidingSqFt"), "siding.netSqFt (wall net of openings) x typed laborSidingSqFt");
  const trimFt = tr?.ok ? (tr.baseFeet || 0) + (tr.shoeFeet || 0) + (tr.casingFeet || 0) : 0;
  if (laborTyped && trimFt > 0) add("Labor", "Trim installation", trimFt, "ft", P("laborTrimFoot"), "baseboard + shoe + casing feet x typed laborTrimFoot");
  const floorSq = flr?.ok ? (flr.plank?.sqFt || 0) + (flr.tile?.sqFt || 0) + (flr.carpet?.sqFt || 0) : 0;
  if (laborTyped && floorSq > 0) add("Labor", "Finish flooring installation", floorSq, "sq ft", P("laborFlooringSqFt"), "flooring plank + tile + carpet sq ft x typed laborFlooringSqFt");
  const eavesFt = ea?.ok ? (ea.eaveFeet || 0) + (ea.rakeFeet || 0) : 0;
  if (laborTyped && eavesFt > 0) add("Labor", "Fascia, soffit and J-channel installation", eavesFt, "ft", P("laborEavesFoot"), "eaves.eaveFeet + rakeFeet x typed laborEavesFoot");
  if (laborTyped && gu?.ok && gu.runFeet > 0) add("Labor", "Gutter and downspout installation", gu.runFeet, "ft", P("laborGutterFoot"), "gutters.runFeet x typed laborGutterFoot");
  if (laborTyped && result.sheathing?.summary?.sheets > 0) add("Labor", "Wall sheathing installation", result.sheathing.summary.sheets, "sheets", P("laborWallSheet"), "sheathing.summary.sheets x typed laborWallSheet");
  if (laborTyped && dk?.ok && dk.area > 0) add("Labor", "Deck framing, decking and rails", dk.area, "sq ft", P("laborDeckSqFt"), "deck.area x typed laborDeckSqFt");
  const stairRisers = (result.stairs || []).reduce((/** @type {number} */ t, /** @type {any} */ x) => t + (x.flights ? x.flights.reduce((/** @type {number} */ u, /** @type {any} */ g) => u + (g.risers || 0), 0) : (x.risers || 0)), 0);
  if (laborTyped && stairRisers > 0) add("Labor", "Stair building and installation", stairRisers, "risers", P("laborStairRiser"), "sum of stairs risers (each flight of a landing stair) x typed laborStairRiser");
  if (laborTyped && dm?.ok && dm.areas?.roofSqFt > 0) add("Labor", "Dormer framing and roofing", dm.areas.roofSqFt, "sq ft", P("laborDormerSqFt"), "dormer.areas.roofSqFt x typed laborDormerSqFt");
  // One framed opening = one header span (its plies share x and length). Counting king studs / 2 undercounts
  // openings that share a king, so count distinct header spans per wall; fall back to kings / 2 if none are placed.
  const headerSpans = (result.walls || []).reduce((/** @type {number} */ t, /** @type {any} */ w) => t + new Set((w.members || []).filter((/** @type {any} */ m) => m.kind === "header").map((/** @type {any} */ m) => `${m.x}|${m.y}|${m.length}`)).size, 0);
  const kings = (result.walls || []).reduce((/** @type {number} */ t, /** @type {any} */ w) => t + (w.members || []).filter((/** @type {any} */ m) => m.kind === "king").length, 0);
  const openingCount = headerSpans > 0 ? headerSpans : Math.floor(kings / 2);
  if (laborTyped && openingCount > 0) add("Labor", "Door and window setting", openingCount, "openings", P("laborOpening"), "framed openings (one header span each, so openings that share a king stud count separately) x typed laborOpening");
  const hardware = fa?.ok ? (fa.holdDowns?.count || 0) + (fa.plateStraps?.count || 0) : 0;
  if (laborTyped && hardware > 0) add("Labor", "Hold-down and plate strap installation", hardware, "each", P("laborHoldDown"), "fasteners.holdDowns.count + plateStraps.count x typed laborHoldDown");
  const insBags = ins?.ok ? (ins.bags || 0) + (ins.rim?.bags || 0) + (ins.attic?.bags || 0) : 0;
  if (laborTyped && insBags > 0) add("Labor", "Insulation installation", insBags, "bags", P("laborInsulationBag"), "wall + rim + attic bags x typed laborInsulationBag");


  for (const [name, amt] of Object.entries(allowances || {})) {
    if (okNum(amt) && amt > 0) lines.push({ section: "Allowances", item: name, qty: 1, unit: "lump sum", unitPrice: r2(amt), amount: r2(amt), source: "typed allowance", priceKey: null });
  }

  const sections = [...new Set(lines.map((l) => l.section))].map((name) => {
    const ls = lines.filter((l) => l.section === name);
    return { name, subtotal: r2(ls.reduce((s, l) => s + (l.amount ?? 0), 0)), unpriced: ls.filter((l) => l.amount == null).length, share: 0 };
  });
  // Each section's share of the priced lines, before tax and contingency (those apply to materials only).
  const pricedSum = sections.reduce((t, x) => t + x.subtotal, 0);
  for (const x of sections) x.share = pricedSum > 0 ? Math.round((1000 * x.subtotal) / pricedSum) / 10 : 0;
  const materials = r2(sections.filter((x) => x.name !== "Labor" && x.name !== "Allowances").reduce((s, x) => s + x.subtotal, 0));
  const labor = r2(sections.filter((x) => x.name === "Labor").reduce((s, x) => s + x.subtotal, 0));
  const allowanceTotal = r2(sections.filter((x) => x.name === "Allowances").reduce((s, x) => s + x.subtotal, 0));
  const taxRate = P("tax") ?? 0, contRate = P("contingency") ?? 0;
  const tax = r2(materials * taxRate), contingency = r2((materials + tax) * contRate);
  // Cost per sq ft of one floor level's framed area (the floor model's subfloor area). A partial figure while any line is unpriced.
  const floorSqFt = result.floor?.sheets?.area > 0 ? r2(result.floor.sheets.area) : null;
  const total = r2(materials + tax + contingency + labor + allowanceTotal);
  // Builder's markup on the cost total: overhead on cost, then profit on cost plus overhead. Zero unless typed.
  const ovhRate = P("overhead") ?? 0, profRate = P("profit") ?? 0;
  const overhead = r2(total * ovhRate), profit = r2((total + overhead) * profRate);
  const bid = r2(total + overhead + profit);
  const marginPct = bid > 0 ? r2(100 * profit / bid) : 0;
  const wallFeet = result.summary?.wallFeet > 0 ? r2(result.summary.wallFeet) : 0; // total over feet of wall: a whole-budget ratio, not wall-only cost
  // Typed prices that changed nothing: a misspelt name is otherwise a silent zero. A name the plan has no quantity for lands here too.
  const edit = (/** @type {string} */ a, /** @type {string} */ b) => {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  };
  const ignoredPrices = Object.keys(prices || {}).filter((k) => !read.has(k)).map((k) => {
    const near = [...read].map((n) => ({ n, d: edit(k.toLowerCase(), n.toLowerCase()) })).sort((x, y) => x.d - y.d)[0];
    return { name: k, didYouMean: near && near.d <= 3 ? near.n : null };
  });
  const refusedValues = [
    ...Object.entries(prices || {}).filter(([, v]) => v != null && !okNum(v)).map(([name, v]) => ({ kind: "price", name, value: typeof v === "number" ? String(v) : JSON.stringify(v) })),
    ...Object.entries(allowances || {}).filter(([, v]) => v != null && !okNum(v)).map(([name, v]) => ({ kind: "allowance", name, value: typeof v === "number" ? String(v) : JSON.stringify(v) })),
  ];
  return {
    ignoredPrices, refusedValues,
    floorSqFt, perFloorSqFt: floorSqFt && total > 0 ? r2(total / floorSqFt) : null,
    wallFeet: wallFeet || null, perWallFoot: wallFeet && total > 0 ? r2(total / wallFeet) : null,
    bidPerFloorSqFt: floorSqFt && bid > total ? r2(bid / floorSqFt) : null,
    bidPerWallFoot: wallFeet && bid > total ? r2(bid / wallFeet) : null,
    laborPct: labor > 0 && total > 0 ? r2(100 * labor / total) : null,
    lines, sections, materials, labor, allowances: allowanceTotal, taxRate, tax, contingencyRate: contRate, contingency, total,
    overheadRate: ovhRate, overhead, profitRate: profRate, profit, bid, marginPct,
    unpriced: lines.filter((l) => l.amount == null).map((l) => `${l.item} (${l.qty} ${l.unit})`),
  };
}

/** @param {ReturnType<typeof budget>} b */
export function budgetText(b) {
  const out = [];
  let sec = "";
  for (const l of b.lines) {
    if (l.section !== sec) { sec = l.section; out.push(`  ${sec}`); }
    out.push(`    ${l.item.padEnd(34)} ${String(l.qty).padStart(8)} ${l.unit.padEnd(7)} ${l.unitPrice == null ? "no price".padStart(10) : l.unitPrice.toFixed(2).padStart(10)} ${l.amount == null ? "".padStart(11) : l.amount.toFixed(2).padStart(11)}`);
  }
  out.push("  Subtotals: " + b.sections.map((s) => `${s.name} ${s.subtotal.toFixed(2)} (${s.share.toFixed(1)}%)`).join(", "));
  out.push(`  Materials ${b.materials.toFixed(2)}${b.taxRate ? `, tax ${b.tax.toFixed(2)} at ${(100 * b.taxRate).toFixed(2)}%` : ""}${b.contingencyRate ? `, contingency ${b.contingency.toFixed(2)} at ${(100 * b.contingencyRate).toFixed(1)}%` : ""}${b.labor ? `, labor ${b.labor.toFixed(2)}` : ""}${b.allowances ? `, allowances ${b.allowances.toFixed(2)}` : ""}; total ${b.total.toFixed(2)}`);
  if (b.overheadRate || b.profitRate) out.push(`  Cost ${b.total.toFixed(2)}${b.overheadRate ? `, overhead ${b.overhead.toFixed(2)} at ${(100 * b.overheadRate).toFixed(1)}%` : ""}${b.profitRate ? `, profit ${b.profit.toFixed(2)} at ${(100 * b.profitRate).toFixed(1)}%` : ""}; bid price ${b.bid.toFixed(2)} (profit is ${b.marginPct.toFixed(1)}% of the bid)`);
  if (b.laborPct != null) out.push(`  Labor share of the cost total (before overhead and profit): ${b.laborPct.toFixed(1)}%${b.unpriced.length ? " (partial: unpriced lines left out)" : ""}`);
  if (b.perFloorSqFt != null) out.push(`  Per sq ft of floor framed (${b.floorSqFt} sq ft, one level): ${b.perFloorSqFt.toFixed(2)}${b.unpriced.length ? " (partial: unpriced lines left out)" : ""}`);
  if (b.perWallFoot != null) out.push(`  Per linear foot of wall (${b.wallFeet} ft; whole budget over wall length): ${b.perWallFoot.toFixed(2)}${b.unpriced.length ? " (partial: unpriced lines left out)" : ""}`);
  if (b.bidPerFloorSqFt != null) out.push(`  Bid price per sq ft of floor framed (${b.floorSqFt} sq ft, one level): ${b.bidPerFloorSqFt.toFixed(2)}${b.unpriced.length ? " (partial: unpriced lines left out)" : ""}`);
  if (b.bidPerWallFoot != null) out.push(`  Bid price per linear foot of wall (${b.wallFeet} ft; whole bid over wall length): ${b.bidPerWallFoot.toFixed(2)}${b.unpriced.length ? " (partial: unpriced lines left out)" : ""}`);
  if (b.unpriced.length) out.push(`  Not in the total, no price typed: ${b.unpriced.join("; ")}. Add them under \`prices\` in the plan.`);
  if (b.ignoredPrices.length) out.push(`  Typed prices that changed nothing (not a price name this plan reads, or no such quantity in this plan): ${b.ignoredPrices.map((x) => x.name + (x.didYouMean ? ` (did you mean ${x.didYouMean}?)` : "")).join(", ")}.`);
  if (b.refusedValues.length) out.push(`  Typed values refused, not a number from 0 to 1,000,000,000 (left out of the total): ${b.refusedValues.map((x) => `${x.kind} ${x.name} = ${x.value}`).join(", ")}.`);
  out.push("  Not included: " + (b.allowances ? "" : "equipment, permits, delivery (type them under `allowances`), ") + "overhead or waste beyond what the takeoff already counts" + (b.lines.some((l) => l.section === "Labor") ? "; labor is only the rates you typed." : "; no labor rate typed."));
  return out;
}

/** @param {ReturnType<typeof budget>} b */
export function budgetCsv(b) {
  if (!b || !Array.isArray(b.lines)) throw new TypeError("budgetCsv needs a budget (the result of budget())");
  const q = (/** @type {any} */ v) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; // formula injection guard (CWE-1236): a cell starting = + - @ tab or CR runs as a formula in a spreadsheet
  const rows = [["section", "item", "qty", "unit", "unit_price", "amount", "source"], ...b.lines.map((l) => [l.section, l.item, l.qty, l.unit, l.unitPrice ?? "", l.amount ?? "", l.source])];
  rows.push(["", "Materials", "", "", "", b.materials, ""], ["", "Tax", "", "", b.taxRate, b.tax, ""], ["", "Contingency", "", "", b.contingencyRate, b.contingency, ""], ["", "Labor", "", "", "", b.labor, ""], ...(b.allowances ? [["", "Allowances", "", "", "", b.allowances, ""]] : []), ["", "Total", "", "", "", b.total, ""]);
  if (b.overheadRate || b.profitRate) rows.push(["", "Overhead", "", "", b.overheadRate, b.overhead, ""], ["", "Profit", "", "", b.profitRate, b.profit, ""], ["", "Bid price", "", "", "", b.bid, ""]);
  return rows.map((r) => r.map(q).join(",")).join("\n") + "\n";
}

/**
 * The prices a person still has to type, one row per price name, from the lines that have no price.
 * Rows come in budget order; a name that prices several lines is one row with their quantities added.
 * Lines with no `priceKey` (priced by the plan's own stock prices) never appear. Nothing here is a
 * price: `price` is only what was typed, or null.
 * @param {ReturnType<typeof budget>} b
 * @param {Record<string, number>} [typed]
 * @returns {{ key: string, items: string[], section: string, unit: string, qty: number, price: number | null }[]}
 */
export function priceSheet(b, typed = {}) {
  if (!b || !Array.isArray(b.lines)) throw new TypeError("priceSheet needs a budget (the result of budget())");
  if (!typed || typeof typed !== "object") typed = {};
  /** @type {Map<string, { key: string, items: string[], section: string, unit: string, qty: number, price: number | null }>} */
  const rows = new Map();
  for (const l of b.lines) {
    if (!l.priceKey || (l.unitPrice != null && !(l.priceKey in typed))) continue;
    const r = rows.get(l.priceKey) || { key: l.priceKey, items: [], section: l.section, unit: l.unit, qty: 0, price: Number.isFinite(typed[l.priceKey]) ? typed[l.priceKey] : null };
    r.items.push(l.item); r.qty = Math.round((r.qty + l.qty) * 100) / 100;
    rows.set(l.priceKey, r);
  }
  return [...rows.values()];
}
