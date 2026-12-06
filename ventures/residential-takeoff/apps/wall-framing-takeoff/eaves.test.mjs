import { test } from "node:test";
import assert from "node:assert/strict";
import { samplePlan } from "./engine.mjs";
import { layoutRoof, sampleRoof } from "./roof.mjs";
import { layoutEaves, validateEaves, eavesText } from "./eaves.mjs";

const plan = () => ({ ...samplePlan(), walls: [] });
const gable = () => layoutRoof(sampleRoof(), plan());

test("gable eaves by hand: 2 x 504 in of eave, 4 rakes up a 189.74 in slope", () => {
  const e = layoutEaves({ waste: 0 }, gable());
  assert.ok(e.ok, JSON.stringify(e.errors));
  assert.equal(e.eaveFeet, 84); // 2 x (480 + 24) in
  assert.ok(Math.abs(e.rakeFeet - 4 * 180 * Math.sqrt(10) / 3 / 12) < 0.01);
  assert.equal(e.eaveCourses, 1); // 12 in overhang, 12 in panels
  assert.equal(e.soffitSqFt, 84); // 1008 in x 12 in / 144
  assert.equal(e.panels, 7); // each 504 = 3 x 144 + 72; the two 72s share a board
  assert.equal(e.channel, 7);
  // fascia: 2 x (192, 192, 120) and four 189.74 pieces: 4 full + 4 slope boards + 2 for the 120s
  assert.equal(e.fascia, 10);
});

test("a deeper overhang takes more courses; a rake soffit adds to the area", () => {
  const roof = layoutRoof({ ...sampleRoof(), width: 288, overhang: 24, gableOverhang: 12 }, plan());
  const e = layoutEaves({ waste: 0, rakeSoffit: true }, roof);
  assert.equal(e.eaveCourses, 2);
  assert.equal(e.rakeCourses, 1);
  const rakeIn = 4 * roof.slope; // 4 slopes up the roof
  assert.ok(Math.abs(e.soffitSqFt - ((2 * 504 * 24 + rakeIn * 12) / 144)) < 1e-6);
});

test("a hip roof runs eaves on four sides and has no rakes", () => {
  const roof = layoutRoof({ ...sampleRoof(), shape: "hip", hip: "2x8", width: 240, length: 360 }, plan());
  const e = layoutEaves({ waste: 0 }, roof);
  assert.ok(e.ok, JSON.stringify(e.errors));
  assert.equal(e.shape, "hip");
  assert.equal(e.rakeFeet, 0);
  assert.equal(e.eaveFeet, (2 * 384 + 2 * 264) / 12);
  assert.equal(e.soffitSqFt, 108); // 1296 in of eave x 12 in
});

test("waste, prices, text, and bad input", () => {
  const e = layoutEaves({ panelPrice: 10, fasciaPrice: 20, channelPrice: 5 }, gable());
  assert.equal(e.panels, Math.ceil(7 * 1.1 - 1e-9)); // 8
  assert.equal(e.cost, e.panels * 10 + e.fascia * 20 + e.channel * 5);
  assert.ok(eavesText(e).length >= 4);
  assert.equal(validateEaves({ panelWidth: 2 }).length, 1);
  assert.equal(layoutEaves({}, null).ok, false);
  assert.equal(layoutEaves({ waste: 0.9 }, gable()).ok, false);
});

test("a cross wing swaps 168 in of main eave for its own two eaves and two rakes (by hand)", () => {
  const wing = { width: 144, projection: 192, side: "right", at: 240 };
  const roof = layoutRoof({ ...sampleRoof(), wing }, plan());
  assert.ok(roof.ok, JSON.stringify(roof.errors));
  const e = layoutEaves({ waste: 0 }, roof);
  assert.ok(e.ok, JSON.stringify(e.errors));
  // eaves: 504 + (504 - (144 + 2 x 12)) + 2 x (12 rake + 192 out - 12 overhang) = 504 + 336 + 384 = 1224 in
  assert.equal(e.wings, 1);
  assert.equal(e.eaveFeet, 102);
  // rakes: the main roof's four plus two wing slopes of (72 + 12) in run at 4/12... slope factor from the roof
  const k = roof.slope / (roof.width / 2 + roof.overhang);
  assert.ok(Math.abs(e.rakeFeet - (4 * roof.slope + 2 * 84 * k) / 12) < 0.05);
  assert.ok(e.soffitSqFt > 84);
});

test("a wing at a different pitch is noted, not counted", () => {
  const roof = layoutRoof({ ...sampleRoof(), wing: { width: 144, projection: 192, side: "right", at: 240, pitch: 3 } }, plan());
  if (!roof.ok) return;
  const e = layoutEaves({ waste: 0 }, roof);
  assert.equal(e.wings, 0);
  assert.match(eavesText(e).join("\n"), /own pitch/);
});

test("vented soffit panels: the ventilation intake area divided by one vented panel's label NFA", async () => {
  const { layoutVentilation } = await import("./ventilation.mjs");
  const roof = gable();
  const vent = layoutVentilation({}, roof);
  const nfa = 100;
  const e = layoutEaves({ waste: 0, ventedPanelNfa: nfa }, roof, vent);
  assert.equal(e.ok, true);
  assert.equal(e.ventedPanels, Math.min(Math.ceil(vent.lowerSqIn / nfa - 1e-9), e.panels));
  assert.match(eavesText(e).join("\n"), /Vented soffit:/);
  // a panel that vents far more than needed still leaves at least one vented panel and never more than the order
  const big = layoutEaves({ waste: 0, ventedPanelNfa: 400 }, roof, vent);
  assert.equal(big.ventedFits, true);
  // without the option or without a ventilation result nothing changes
  assert.equal(layoutEaves({ waste: 0 }, roof, vent).ventedPanels, null);
  assert.equal(layoutEaves({ waste: 0, ventedPanelNfa: nfa }, roof).ventedPanels, null);
  assert.ok(validateEaves({ ventedPanelNfa: 0 }).length > 0);
});

test("frieze board by hand: a gable's two eave runs, packed and priced (2026-11-07)", async () => {
  const { layoutRoof, sampleRoof } = await import("./roof.mjs");
  const { samplePlan } = await import("./engine.mjs");
  const roof = layoutRoof(sampleRoof(), { ...samplePlan(), walls: [] });
  const off = layoutEaves({ waste: 0 }, roof);
  assert.equal(off.frieze, null);
  const on = layoutEaves({ waste: 0, frieze: true, friezePrice: 10 }, roof);
  assert.ok(on.ok, JSON.stringify(on.errors));
  // the frieze runs are the J-channel runs, so the feet match and the cost adds boards x price
  assert.equal(on.frieze.feet, on.eaveFeet);
  assert.equal(on.frieze.boards, 6); // each 504 in run = 2 x 192 + 120, and two 120 in offcuts do not fit one 192 in board
  assert.equal(on.cost, on.frieze.boards * 10);
  assert.ok(eavesText(on).some((x) => x.includes("Frieze board")));
  assert.ok(layoutEaves({ frieze: "yes" }, roof).errors.length);
  assert.ok(layoutEaves({ frieze: true, friezeStock: 10 }, roof).errors.length);
});

test("an outline's all-hip roof: a rectangle gives exactly the framed hip roof's soffit, fascia and channel", async () => {
  const { outlineRoof } = await import("./roofoutline.mjs");
  const hip = layoutRoof({ ...sampleRoof(), shape: "hip", hip: "2x8", width: 240, length: 360 }, plan());
  const ro = outlineRoof([[0, 0], [360, 0], [360, 240], [0, 240]], { pitch: hip.pitch, overhang: hip.overhang });
  assert.ok(ro.ok, JSON.stringify(ro.errors));
  for (const d of [{ waste: 0 }, { waste: 0.1, panelWidth: 8, frieze: true }, { panelStock: 120, fasciaStock: 144, channelStock: 96 }]) {
    const a = layoutEaves(d, hip), b = layoutEaves(d, ro);
    assert.ok(a.ok && b.ok);
    assert.equal(b.shape, "outline");
    for (const k of ["eaveFeet", "rakeFeet", "soffitSqFt", "eaveCourses", "panels", "fascia", "channel"]) assert.equal(b[k], a[k], k);
    assert.deepEqual(b.frieze, a.frieze);
  }
});

test("a Z outline the framing model cannot split: eight eave runs, by hand", async () => {
  const { outlineRoof } = await import("./roofoutline.mjs");
  // 30 x 30 ft staircase: 6 outside and 2 inside corners, 120 ft of wall
  const ro = outlineRoof([[0, 0], [360, 0], [360, 120], [240, 120], [240, 240], [120, 240], [120, 360], [0, 360]], { pitch: 6, overhang: 12 });
  assert.ok(ro.ok, JSON.stringify(ro.errors));
  const e = layoutEaves({ waste: 0 }, ro);
  assert.ok(e.ok, JSON.stringify(e.errors));
  assert.equal(e.eaveRuns, 8);
  // each side gains 12 in at an outside corner and loses 12 in at an inside one: 384, 144, 4 x 120, 144, 384
  assert.equal(e.eaveFeet, 1536 / 12);
  assert.equal(e.eaveFeet, ro.eaveFeet);
  assert.equal(e.rakeFeet, 0);
  assert.equal(e.soffitSqFt, (1536 * 12) / 144);
  // hung across (the default): ceil(run / 12) pieces 12 in deep per side, 32 + 12 + 4 x 10 + 12 + 32 = 128,
  // twelve to a 144 in panel -> ceil(128 / 12) = 11 panels
  assert.equal(e.panelRun, "across");
  assert.equal(e.soffitPieces, 128);
  assert.equal(e.panels, 11);
  // along, one course: 384 = 2 full + 96 (twice), the 144s one each, then 4 x 120 and 2 x 96 that cannot share
  assert.equal(layoutEaves({ waste: 0, panelRun: "along" }, ro).panels, 12);
  assert.match(eavesText(e).join("\n"), /eave on each of its 8 sides, no rakes/);
  // a rake soffit asks for nothing on a roof with no rakes
  assert.equal(layoutEaves({ waste: 0, rakeSoffit: true }, ro).soffitSqFt, e.soffitSqFt);
});

test("panels hung across the overhang: one piece the overhang deep per panel width of eave (by hand)", () => {
  const long = plan();
  for (const size of ["2x8", "2x10", "2x12"]) long.stock.push({ size, length: 288, price: 0 });
  const roof = layoutRoof({ ...sampleRoof(), overhang: 16 }, long);
  assert.ok(roof.ok, JSON.stringify(roof.errors));
  const e = layoutEaves({ waste: 0, panelRun: "across" }, roof);
  assert.ok(e.ok, JSON.stringify(e.errors));
  // two eaves of 504 in: 42 pieces each, 16 in deep; a 144 in panel cuts 9, so 84 / 9 -> 10 panels
  assert.equal(e.soffitPieces, 84);
  assert.equal(e.panels, 10);
  assert.equal(e.panelRun, "across");
  // along the wall the same overhang takes 2 courses of 12 in panel: 2 x 2 x 504 in -> 14 panels
  assert.equal(layoutEaves({ waste: 0, panelRun: "along" }, roof).panels, 14);
  // across is the default (2026-12-01, soffit-across-default)
  assert.equal(layoutEaves({ waste: 0 }, roof).panels, 10);
  assert.match(eavesText(e)[0], /84 pieces of 12 in panel cut across the overhang -> 10 panels/);
  assert.equal(layoutEaves({ panelRun: "diagonal" }, roof).ok, false);
});

test("red team 2026-12-04: boundaries the campaign found unguarded", () => {
  // a 24 ft stock length (288 in) is inside the range, as the message says
  for (const k of ["panelStock", "fasciaStock", "channelStock"]) {
    assert.deepEqual(validateEaves({ [k]: 288 }), [], k);
    assert.equal(validateEaves({ [k]: 289 }).length, 1, k);
  }
  const roof = (over) => ({ ok: true, shape: "gable", length: 480, width: 300, pitch: 6, slope: 120, overhang: 12, gableOverhang: 12, ...over });
  // a 1 in overhang still takes soffit pieces across it: one per 12 in panel width of the 2 x 504 in eaves
  const thin = layoutEaves({ waste: 0 }, roof({ overhang: 1 }));
  assert.equal(thin.soffitPieces, 2 * 42);
  assert.ok(thin.panels > 0);
  // a rake soffit hung across: each 120 in rake takes ceil(120 / 12) = 10 pieces, the eaves 2 x 42
  assert.equal(layoutEaves({ waste: 0, rakeSoffit: true }, roof()).soffitPieces, 2 * 42 + 4 * 10);
  // no overhang and no rake soffit: no soffit panels at all
  assert.ok(layoutEaves({ waste: 0 }, roof({ overhang: 0 })).panels === 0); // -0 from the waste round-up, so not strict equal
});
