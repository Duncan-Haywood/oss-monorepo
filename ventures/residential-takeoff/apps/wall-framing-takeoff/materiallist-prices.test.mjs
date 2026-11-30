// Supplier price lists, part 2 (2026-11-30, supplier-price-lists-exterior-roof-rows): the material list
// prices its roof, subfloor, siding and soffit rows from the plan's prices block (the budget's names, which a
// yard's CSV fills), and names every row to buy it could not price, so the cost total is never read as the
// whole order when it is not. Invented prices only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { samplePlan, takeoff } from "./engine.mjs";
import { sheathe } from "./sheathing.mjs";
import { layoutRoof, roofCuts, sampleRoof } from "./roof.mjs";
import { materialList, materialListCsv } from "./materiallist.mjs";
import { readPriceList } from "./pricelist.mjs";
import { main } from "./cli.mjs";

const plan = samplePlan();
const roof = layoutRoof(sampleRoof(), plan);
const r = /** @type {any} */ (takeoff(plan, roofCuts(roof)));
r.sheathing = sheathe(plan, r);
r.roof = roof;
const row = (/** @type {any} */ m, /** @type {string} */ item) => m.rows.find((/** @type {any} */ x) => x.item === item);

test("roof rows take the plan's prices, and each priced row is in the total", () => {
  const prices = { roofSheet: 24, shingleBundle: 38.5, underlaymentRoll: 95, dripEdgePiece: 9, ridgeBundle: 62, starterBundle: 36, roofingNailBox: 48, iceShieldRoll: 72, valleyFlashingRoll: 40 };
  const g = roof.roofing;
  const bare = materialList(r, { priced: true });
  const m = materialList(r, { priced: true, prices });
  assert.equal(row(m, "roof sheathing 4x8").cost, roof.sheets.count * 24);
  assert.equal(row(m, "shingles").cost, Math.round(g.shingleBundles * 38.5 * 100) / 100);
  assert.equal(row(m, "drip edge").cost, g.dripEdgePieces * 9);
  // the total moves by exactly the roof rows that gained a price
  const gained = m.rows.filter((/** @type {any} */ x) => x.section === "Roof" && x.cost != null).reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x.cost, 0);
  assert.ok(Math.abs(m.totals.cost - bare.totals.cost - gained) < 0.02, `${m.totals.cost} - ${bare.totals.cost} vs ${gained}`);
  // measurements are never priced and never listed as unpriced
  assert.equal(row(m, "roof area").cost, undefined);
  assert.ok(!m.unpriced.some((/** @type {string} */ u) => /area|length/.test(u)));
});

test("every row to buy that has no price is named, and only those", () => {
  const bare = materialList(r, { priced: true });
  assert.ok(bare.unpriced.includes("Roof: shingles"), bare.unpriced.join("; "));
  assert.ok(bare.unpriced.includes("Roof: roof sheathing 4x8"));
  assert.ok(!bare.unpriced.some((/** @type {string} */ u) => u.startsWith("Framing lumber") || u.startsWith("Members") || u.startsWith("Wall sheathing")), "boards and wall sheets are priced from the stock list");
  assert.ok(bare.notes.some((/** @type {string} */ n) => /^Not in the cost total, no price for \d+ rows to buy: /.test(n)));
  const all = Object.fromEntries(bare.unpriced.map((/** @type {string} */ u) => [u, 0]));
  const keyOf = { "Roof: roof sheathing 4x8": "roofSheet", "Roof: shingles": "shingleBundle", "Roof: underlayment": "underlaymentRoll", "Roof: drip edge": "dripEdgePiece", "Roof: ridge cap": "ridgeBundle", "Roof: starter strip": "starterBundle", "Roof: roofing nails": "roofingNailBox", "Roof: ice and water shield": "iceShieldRoll", "Roof: valley flashing": "valleyFlashingRoll" };
  const prices = Object.fromEntries(Object.keys(all).map((u) => [/** @type {any} */ (keyOf)[u], 10]));
  assert.ok(!("undefined" in prices), `a row with no price name: ${Object.keys(all).join("; ")}`);
  const full = materialList(r, { priced: true, prices });
  assert.deepEqual(full.unpriced, []);
  assert.ok(!full.notes.some((/** @type {string} */ n) => n.startsWith("Not in the cost total")));
  // unpriced lists nothing when prices are not asked for
  assert.deepEqual(materialList(r).unpriced, []);
});

test("a bad price is not used: text, negative, NaN and huge prices leave the row unpriced", () => {
  for (const bad of ["12", -1, NaN, 1e12, null]) {
    const m = materialList(r, { priced: true, prices: /** @type {any} */ ({ shingleBundle: bad }) });
    assert.equal(row(m, "shingles").cost, undefined, String(bad));
  }
  assert.equal(materialList(r, { priced: true, prices: /** @type {any} */ ([5]) }).ok, true);
});

test("subfloor rows: sheets, adhesive, fasteners; hangers only when every kind is priced", async () => {
  const { layoutFloor, floorCuts, sampleFloor } = await import("./floor.mjs");
  const p = samplePlan();
  const floor = layoutFloor({ ...sampleFloor(), adhesive: true, subfloorFasteners: true, openings: [{ x: 120, y: 24, width: 36, depth: 120 }] }, p);
  const t = /** @type {any} */ (takeoff(p, floorCuts(floor)));
  t.floor = floor;
  const h = floor.hangers;
  assert.ok(h.singles > 0 && h.doubles > 0, "the stair opening gives both kinds");
  const m = materialList(t, { priced: true, prices: { floorSheet: 30, floorAdhesiveTube: 7, floorFastenerBox: 40, joistHanger: 2 } });
  assert.equal(row(m, "subfloor sheets 4x8").cost, floor.sheets.count * 30);
  assert.equal(row(m, "subfloor adhesive").cost, floor.adhesive.tubes * 7);
  assert.equal(row(m, "subfloor fasteners").cost, floor.fasteners.boxes * 40);
  const hangers = m.rows.find((/** @type {any} */ x) => x.item.startsWith("joist hangers"));
  assert.equal(hangers.cost, undefined, "double hangers have no price, so the row is not priced at the single price");
  assert.ok(m.unpriced.includes(`Subfloor: ${hangers.item}`));
  const both = materialList(t, { priced: true, prices: { joistHanger: 2, doubleJoistHanger: 5 } });
  assert.equal(both.rows.find((/** @type {any} */ x) => x.item.startsWith("joist hangers")).cost, h.singles * 2 + h.doubles * 5);
});

test("siding and soffit: the plan's price wins over the module's own, as in the budget", async () => {
  const { layoutSiding } = await import("./siding.mjs");
  const sd = layoutSiding({ exposure: 7, stock: 144, boardPrice: 9, wrapPrice: 150 }, plan);
  assert.equal(sd.ok, true);
  const t = { ...r, siding: sd };
  const own = materialList(t, { priced: true });
  assert.equal(row(own, "siding boards").cost, Math.round(sd.boards * 9 * 100) / 100);
  const yard = materialList(t, { priced: true, prices: { sidingBoard: 11, houseWrapRoll: 178, cornerBoard: 28 } });
  assert.equal(row(yard, "siding boards").cost, Math.round(sd.boards * 11 * 100) / 100);
  assert.equal(row(yard, "house wrap").cost, sd.wrapRolls * 178);
  assert.equal(row(yard, "corner boards").cost, sd.cornerBoards * 28);
});

const YARD = `description,price,unit
2x4-8' SPF #2,4.12,EA
2x4 92-5/8 precut stud,3.98,EA
2x4x10,6.10,EA
2x4x12,7.40,EA
2x4x14,8.90,EA
2x4x16,10.20,EA
2x6x8,6.90,EA
2x6x10,8.70,EA
2x6x12,10.40,EA
2x6x16,14.80,EA
2x8x12,13.10,EA
2x8x14,15.20,EA
2x8x16,17.60,EA
2x10x12,17.90,EA
2x10x16,24.10,EA
2x12x12,22.40,EA
2x12x16,29.80,EA
2x4x10 PT,9.45,EA
7/16 OSB 4x8 roof sheathing,17.25,EA
7/16 OSB 4x8 wall sheathing,17.25,EA
Architectural shingles,38.50,BDL
Hip & ridge cap,62,BDL
Starter shingles,36,BDL
Synthetic underlayment 10 sq,95,RL
Drip edge 10ft,9,EA
Coil roofing nails 7200ct,48,BX
Ice & water shield,72,RL
Valley flashing,40,RL
`;

test("CLI: a yard's price list prices the roof on --material-list --priced, and names what it could not", () => {
  const res = main(["plan.json", "--roof", "--material-list", "--priced", "--json", "--price-list=yard.csv"], (f) => (f === "yard.csv" ? YARD : JSON.stringify({ ...samplePlan(), roof: sampleRoof() })));
  assert.equal(res.code, 0, res.out.slice(0, 600));
  const out = JSON.parse(res.out.slice(res.out.indexOf("{")));
  const shingles = out.rows.find((/** @type {any} */ x) => x.item === "shingles");
  assert.equal(shingles.cost, Math.round(shingles.qty * 38.5 * 100) / 100);
  assert.ok(out.rows.find((/** @type {any} */ x) => x.item === "roof sheathing 4x8").cost > 0);
  for (const u of out.unpriced) assert.ok(!u.startsWith("Roof:"), `${u}: every roof row the list names is priced`);
  assert.ok(out.totals.cost > 0);
});

test("price list: siding, wrap, trim, soffit, fascia and nails are read by name; a per-square price is not a piece price", () => {
  const l = readPriceList(`description,price,unit
Vinyl siding starter strip 12ft,8.40,EA
Dutch lap vinyl siding 12ft panel,9.10,EA
Fiber cement lap siding 8.25x12,15,EA
Tyvek HomeWrap 9x150,178,RL
Tyvek tape,12,RL
4in flashing tape 75ft,24,RL
Drip cap 10ft,6.5,EA
Siding nails 5lb,21,BX
Outside corner post 10ft,28,EA
Inside corner 10ft,14,EA
Undersill trim,7,EA
Soffit vent 4x16,3,EA
Vented soffit panel 12ft,17,EA
Aluminum fascia 6in 12ft,13,EA
Vinyl J-channel 3/4 12ft,5,EA
Soffit J-channel,5.5,EA
Window J-channel,4.9,EA
Coil roofing nails 7200ct,48,BX
Starter shingles,36,BDL
Architectural shingles,110,SQ
Synthetic underlayment 10 sq,95,RL
Cap nails for underlayment,30,BX
Caulk 10oz,6,EA
Drywall corner bead 8ft,3,EA
`);
  const got = l.prices.map((p) => `${p.line} ${p.key}`);
  assert.deepEqual(got, ["2 sidingStarter", "3 sidingBoard", "4 sidingBoard", "5 houseWrapRoll", "7 openingTape", "8 headFlashing", "9 sidingNailBox", "10 cornerBoard", "11 insideCornerPost", "12 undersillTrim", "13 soffitVent", "14 soffitPanel", "15 fasciaBoard", "16 sidingJChannel", "16 jChannel", "17 jChannel", "18 sidingJChannel", "19 roofingNailBox", "20 starterBundle", "22 underlaymentRoll", "24 caulkTube"]);
  const skipped = Object.fromEntries(l.skipped.map((s) => [s.line, s.why]));
  assert.deepEqual(Object.keys(skipped).map(Number), [6, 21, 23, 25], "seam tape, a per-square price, underlayment nails and corner bead are not guessed");
  assert.match(skipped[21], /priced per SQ/);
});

// 2026-11-30 (priced-material-list-download): the page's download is priced, so the CSV says its own total.
test("a priced CSV ends with a total row that names how many rows to buy have no price", () => {
  const m = materialList(r, { priced: true, prices: { roofSheet: 24 } });
  const lines = materialListCsv(m).trimEnd().split("\n");
  assert.equal(lines.length, m.rows.length + 2);
  const last = lines[lines.length - 1];
  assert.ok(last.startsWith("Total,Total material cost (priced rows),,,,,"), last);
  assert.ok(last.endsWith(`,${m.totals.cost.toFixed(2)}`), last);
  assert.ok(m.unpriced.length > 1);
  assert.match(last, new RegExp(`${m.unpriced.length} rows to buy have no price`));
  // the priced rows sum to the stated total
  const sum = m.rows.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + (x.cost ?? 0), 0);
  assert.ok(Math.abs(sum - m.totals.cost) < 0.02, `${sum} vs ${m.totals.cost}`);
  // unpriced: no total row, the header has no cost column
  const bare = materialListCsv(materialList(r)).trimEnd().split("\n");
  assert.ok(!bare.some((l) => l.startsWith("Total,")));
});

test("a fully priced list's total row says every row to buy is priced", () => {
  const m = { ok: true, errors: [], job: "", rows: [{ section: "Framing lumber", item: "2x4 board", size: "2x4", length: "8 ft", qty: 2, unit: "pcs", note: "", cost: 7 }], totals: { boards: 2, sheets: 0, squares: null, cost: 7 }, notes: [], unpriced: [] };
  const last = materialListCsv(/** @type {any} */ (m)).trimEnd().split("\n").pop();
  assert.equal(last, "Total,Total material cost (priced rows),,,,,every row to buy is priced,7.00");
});
