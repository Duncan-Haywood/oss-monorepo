// findWalls leaves out line work the drafter screened back to grey. A made-up
// 11x17 sheet at 1/4" = 1'-0" (18 pt per foot): a 24' x 16' building, its 6"
// exterior walls stroked as two face lines in full black, and inside it a
// bed, a counter and a desk, each a pair of parallel lines 6 to 12 in apart,
// which is what a wall is to the pairing. The furniture is printed grey the
// two ways CAD exports do it: a grey stroke colour, and black at a layer's
// transparency (an ExtGState /CA, AutoCAD's plot of a screened layer; San
// Diego County's Plan C sheet does this, docs/plan-pdf-sdc-sheet.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { readPlanPdf, findWalls, faintAbove } from "./planpdf.mjs";

const inflate = async (b) => { try { return inflateSync(b); } catch { return null; } };

/** One-page PDF from a content stream, with one graphics state /GS1 at 40% stroke opacity. */
function pdf(content) {
  const objs = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
  objs[3] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1224 792] /Resources << /ExtGState << /GS1 << /Type /ExtGState /CA 0.4 /ca 0.4 >> >> >> /Contents 4 0 R >>";
  objs[4] = `<< /Length ${content.length} >>\nstream\n${content}endstream`;
  let out = "%PDF-1.4\n";
  const offsets = [];
  for (let n = 1; n < objs.length; n++) { offsets[n] = out.length; out += `${n} 0 obj\n${objs[n]}\nendobj\n`; }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + offsets.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0) & 0xff);
}

const FT = 18, X0 = 120, Y0 = 200, W = 24 * FT, H = 16 * FT, T = 9; // T = 6"
/** Two parallel horizontal lines `gap` points apart, `len` long, from (x, y). */
const pair = (x, y, len, gap) => `${x} ${y} m ${x + len} ${y} l S ${x} ${y + gap} m ${x + len} ${y + gap} l S\n`;

/** The sheet: walls in `wallInk`, furniture as `furniture` ("colour", "alpha", or "black"). */
function sheet({ furniture = "colour", wallInk = "0 G" } = {}) {
  let c = `${wallInk} 1 w\n${X0} ${Y0} ${W} ${H} re S ${X0 + T} ${Y0 + T} ${W - 2 * T} ${H - 2 * T} re S\n`;
  const pieces = pair(X0 + 40, Y0 + 40, 6 * FT, 12) /* a 6 ft counter edge 8 in deep */ + pair(X0 + 220, Y0 + 60, 5 * FT, 9) /* a 5 ft desk, 6 in */ + pair(X0 + 220, Y0 + 180, 7 * FT, 18) /* a 7 ft bed rail, 12 in */;
  if (furniture === "colour") c += `q 0.6 G ${pieces}Q\n`;
  else if (furniture === "alpha") c += `q /GS1 gs 0 G ${pieces}Q\n`;
  else c += pieces;
  c += `BT /F1 8 Tf 1 0 0 1 ${X0} ${Y0 - 62} Tm (FLOOR PLAN) Tj ET BT /F1 8 Tf 1 0 0 1 ${X0} ${Y0 - 76} Tm (1/4" = 1'-0") Tj ET\n`;
  return pdf(c);
}

const K = 48 / 72; // grid inches per point
const BOX = { x0: 60 * K, y0: (792 - 600) * K, x1: 640 * K, y1: (792 - 150) * K };

async function walls(opts, find = {}) {
  const { pages, error } = await readPlanPdf(sheet(opts), inflate);
  assert.equal(error, null);
  const r = findWalls(pages[0], { x: 0, y: 0, w: 1224 * K, h: 792 * K }, BOX, find);
  assert.ok(r.ok, /** @type {any} */ (r).error);
  return /** @type {any} */ (r);
}

test("grey furniture is not found as walls; the four black walls are", async () => {
  const r = await walls({ furniture: "colour" });
  assert.equal(r.walls.length, 4, JSON.stringify(r.walls));
  assert.equal(r.faint, 6, "the three pieces' six lines are left out");
  for (const w of r.walls) assert.ok(Math.abs(w.thickness - 6) < 0.5, `thickness ${w.thickness}`);
});

test("furniture screened by a layer's transparency (gs /CA) is left out the same way", async () => {
  const r = await walls({ furniture: "alpha" });
  assert.equal(r.walls.length, 4);
  assert.equal(r.faint, 6);
});

test("the same furniture in black still pairs as walls, as it did before stroke colour was read", async () => {
  const black = await walls({ furniture: "black" });
  assert.equal(black.walls.length, 7);
  assert.equal(black.faint, 0);
  const off = await walls({ furniture: "colour" }, { faint: false });
  assert.equal(off.walls.length, 7, "faint: false pairs screened strokes too");
});

test("a sheet drawn all in one grey loses nothing: the ink is the sheet's own, not black", async () => {
  const r = await walls({ furniture: "colour", wallInk: "0.6 G" });
  assert.equal(r.walls.length, 7);
  assert.equal(r.faint, 0);
});

test("faintAbove: the ink is the darkest lightness carrying 30% of the stroked length", () => {
  assert.equal(faintAbove([]), null);
  assert.equal(faintAbove([{ light: 0, len: 10 }]), null, "nothing lighter, nothing screened");
  assert.equal(faintAbove([{ light: 0, len: 4 }, { light: 153, len: 6 }]), 64, "black holds 40%: grey above 64 is screened");
  assert.equal(faintAbove([{ light: 0, len: 2 }, { light: 153, len: 8 }]), null, "a little black on a grey sheet (dimension ticks) does not make the grey walls faint");
  assert.equal(faintAbove([{ light: 0, len: 5 }, { light: 50, len: 5 }]), null, "a near-black within 64 of the ink is ink");
  assert.equal(faintAbove([{ light: 200, len: 5 }, { light: 255, len: 5 }]), null, "nothing above 255");
});
