// findWalls on walls drawn as a solid filled band (poché) with no stroked
// outline, the way many CAD and BIM exports print cut walls. A made-up 11x17
// sheet at 1/4" = 1'-0" (18 pt per foot): a 24' x 16' building whose 8"
// exterior wall is one even-odd fill (outside and inside loops), a 4"
// partition drawn as two filled pieces either side of a 3' door gap, a room
// name inside the building, and a white mask behind a dimension's text, the
// kind Revit paints, which must not be read as a wall.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { readPlanPdf, planUnderlay, findWalls } from "./planpdf.mjs";

const inflate = async (b) => { try { return inflateSync(b); } catch { return null; } };
const esc = (s) => s.replace(/[\\()]/g, (c) => "\\" + c);
const text = (x, y, size, s) => `0 0 0 rg BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${esc(s)}) Tj ET\n`;

/** One-page PDF from a content stream. */
function pdf(content) {
  const objs = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = "<< /Type /Pages /Kids [4 0 R] /Count 1 >>";
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objs[4] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1224 792] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>";
  objs[5] = `<< /Length ${content.length} >>\nstream\n${content}endstream`;
  let out = "%PDF-1.4\n";
  const offsets = [];
  for (let n = 1; n < objs.length; n++) { offsets[n] = out.length; out += `${n} 0 obj\n${objs[n]}\nendobj\n`; }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + offsets.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0) & 0xff);
}

const FT = 18, X0 = 120, Y0 = 200, W = 24 * FT, H = 16 * FT, T = 12, P = 6; // T = 8", P = 4"
const PX = X0 + T + 10 * FT; // partition's west face, 10' clear from the west wall
const LOWER = [Y0 + T, 380], UPPER = [380 + 3 * FT, Y0 + H - T]; // 3' door gap between

/** The sheet, walls as fills; `outline` strokes them as well; `mask` and `maskText` toggle the dimension mask and its text. */
function sheet({ outline = false, mask = true, maskText = true, walls = true, swing = false } = {}) {
  let c = "0.2 0.2 0.2 rg 0 0 0 RG 1 w\n";
  if (swing) {
    // the door in the partition's gap: its leaf open into the east room, hinged on the lower piece's
    // east face, and the quarter swing arc (one Bezier) back to the upper piece
    const hx = PX + P, hy = LOWER[1], r = 3 * FT, k = 0.5523 * r;
    c += `${hx} ${hy} m ${hx + r} ${hy} l S ${hx + r} ${hy} m ${hx + r} ${hy + k} ${hx + k} ${hy + r} ${hx} ${hy + r} c S\n`;
  }
  if (walls) {
    c += `${X0} ${Y0} ${W} ${H} re ${X0 + T} ${Y0 + T} ${W - 2 * T} ${H - 2 * T} re f*\n`;
    for (const [y0, y1] of [LOWER, UPPER]) c += `${PX} ${y0} ${P} ${y1 - y0} re f\n`;
    if (outline) {
      c += `${X0} ${Y0} ${W} ${H} re S ${X0 + T} ${Y0 + T} ${W - 2 * T} ${H - 2 * T} re S\n`;
      for (const [y0, y1] of [LOWER, UPPER]) c += `${PX} ${y0} ${P} ${y1 - y0} re S\n`;
    }
    c += text(X0 + 3 * FT, Y0 + 8 * FT, 8, "BEDROOM");
  }
  // a dimension above the building, its text on a white mask 60 x 9 pt (40" x 6" at the plan's scale)
  if (mask) c += `1 1 1 rg ${X0 + 180} ${Y0 + H + 40} 60 9 re f\n`;
  if (maskText) c += text(X0 + 184, Y0 + H + 42, 7, "24' - 0\"");
  c += text(X0, Y0 - 62, 8, "FLOOR PLAN") + text(X0, Y0 - 76, 8, '1/4" = 1\'-0"');
  return pdf(c);
}

const K = 48 / 72; // grid inches per point
const g = (x, y) => [Math.round(x * K), Math.round((792 - y) * K)];
const BOX = { x0: 60 * K, y0: (792 - 600) * K, x1: 640 * K, y1: (792 - 150) * K };

async function walls(opts, find = { cased: false }) {
  const { pages, error } = await readPlanPdf(sheet(opts), inflate);
  assert.equal(error, null);
  const u = planUnderlay(pages[0]);
  assert.ok(u.ok);
  // no scale check on this small sheet: place it at the printed 1/4" = 1'-0" so the test reads grid inches
  const r = findWalls(pages[0], { x: 0, y: 0, w: 1224 * K, h: 792 * K }, BOX, find);
  assert.ok(r.ok, /** @type {any} */ (r).error);
  return /** @type {any} */ (r);
}
const key = (w) => [w.a.x, w.a.y, w.b.x, w.b.y].map((v) => Math.round(v)).join(",");

test("walls drawn only as fills are found on their centre lines", async () => {
  const r = await walls();
  const cx0 = X0 + T / 2, cx1 = X0 + W - T / 2, cy0 = Y0 + T / 2, cy1 = Y0 + H - T / 2, pc = PX + P / 2;
  const want = [
    [...g(cx0, cy1), ...g(cx1, cy1)], // north
    [...g(cx0, cy0), ...g(cx1, cy0)], // south
    [...g(cx0, cy1), ...g(cx0, cy0)], // west
    [...g(cx1, cy1), ...g(cx1, cy0)], // east
    [...g(pc, LOWER[1]), ...g(pc, cy0)], // partition, door gap to the south wall's centre line
    [...g(pc, cy1), ...g(pc, UPPER[0])], // partition, north wall's centre line to the door gap
  ];
  const norm = (k) => { const [a, b, c, d] = k.split(",").map(Number); return a < c || (a === c && b < d) ? `${a},${b},${c},${d}` : `${c},${d},${a},${b}`; };
  assert.deepEqual(r.walls.map(key).map(norm).sort(), want.map((w) => w.join(",")).map(norm).sort());
  assert.ok(r.filled > 0 && r.filled === r.lines, "every face line came from a fill");
  assert.ok(r.thickness > 4 && r.thickness < 8.5, `mean thickness ${r.thickness}`);
});

test("a wall drawn as a fill and its outline is still one wall", async () => {
  const a = await walls();
  const b = await walls({ outline: true });
  assert.deepEqual(b.walls.map(key).sort(), a.walls.map(key).sort());
});

test("the white mask behind a dimension's text is not a wall; with no text on it, its long sides would pair", async () => {
  const { pages } = await readPlanPdf(sheet({ walls: false }), inflate);
  const masked = findWalls(pages[0], { x: 0, y: 0, w: 1224 * K, h: 792 * K }, BOX);
  assert.match(/** @type {any} */ (masked).error, /No drawn lines/, "a mask hugging text is skipped, leaving nothing to read");
  const bare = await walls({ walls: false, maskText: false });
  assert.equal(bare.walls.length, 1, "the same fill with nothing on it pairs as a 40 in by 6 in band");
});

test("the partition's door gap with its swing drawn joins the two filled pieces into one wall with a 36 in door", async () => {
  const plain = await walls();
  const r = await walls({ swing: true });
  assert.equal(plain.openings.length, 0, "no swing, and empty gaps left alone: the pieces stay apart");
  assert.equal(r.walls.length, plain.walls.length - 1);
  assert.equal(r.openings.length, 1, JSON.stringify(r.openings));
  const o = r.openings[0], w = r.walls[o.wall];
  assert.equal(o.kind, "door");
  assert.equal(o.width, 36);
  assert.equal(Math.round(w.a.x), Math.round(w.b.x), "the joined wall is the partition");
  // the door sits 3 ft up from the lower piece's end, measured from the wall's a end either way round
  const lo = Math.min(w.a.y, w.b.y), hi = Math.max(w.a.y, w.b.y);
  const doorLo = w.a.y < w.b.y ? w.a.y + o.offset : w.a.y - o.offset - o.width;
  assert.ok(doorLo > lo && doorLo + o.width < hi, JSON.stringify({ w, o }));
  assert.ok(Math.abs(doorLo + o.width - (792 - LOWER[1]) * K) < 0.1, "the door runs to the hinge jamb, the lower piece's end (grid y runs down the sheet)");
});

test("by default the same gap with no swing comes in as a cased opening on one wall, marked to confirm", async () => {
  const plain = await walls(undefined, {});
  const swung = await walls({ swing: true }, {});
  assert.equal(plain.walls.length, swung.walls.length, "one partition either way");
  assert.equal(plain.openings.length, 1, JSON.stringify(plain.openings));
  const [c] = plain.openings, [d] = swung.openings;
  assert.equal(c.kind, "door");
  assert.equal(c.cased, true);
  assert.equal(d.cased, undefined, "a gap with its swing drawn is a door, nothing to confirm");
  assert.deepEqual([c.wall, c.offset, c.width], [d.wall, d.offset, d.width], "the cased opening is where the door would be");
});
