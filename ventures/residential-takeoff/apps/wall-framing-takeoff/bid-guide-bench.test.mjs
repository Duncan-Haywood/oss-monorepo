// Pins every figure the framing bid guide quotes (how-to-bid-a-framing-job.html and
// docs/posts/2026-11-29-how-to-bid-a-framing-job-markup-margin-and-price-per-square-foot.md).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "./bid-guide-bench.mjs";

const r = run();
const html = readFileSync(new URL("./how-to-bid-a-framing-job.html", import.meta.url), "utf8");
const post = readFileSync(new URL("../../../../docs/posts/2026-11-29-how-to-bid-a-framing-job-markup-margin-and-price-per-square-foot.md", import.meta.url), "utf8");
const amt = (item) => r.lines.find((l) => l.item === item)?.amount;

test("the takeoff: 220 ft of wall, 884 sq ft of floor, 18 openings, 348 boards", () => {
  assert.equal(r.wallFeet, 220); assert.equal(r.floorSqFt, 884); assert.equal(r.openings, 18); assert.equal(r.boards, 348);
  assert.equal(r.lines.find((l) => l.item === "Subfloor sheets").qty, 32);
});

test("materials, labor, tax, contingency and the cost", () => {
  assert.equal(amt("2x10 boards (5 lengths)"), 1858.2); assert.equal(amt("2x4 boards (6 lengths)"), 1910); assert.equal(amt("2x4 PT boards (5 lengths)"), 127.6);
  assert.equal(r.materials, 5147.8); assert.equal(r.labor, 4689); assert.equal(r.tax, 411.82); assert.equal(r.contingency, 277.98);
  assert.equal(r.allowances, 600); assert.equal(r.total, 11126.6); assert.equal(r.laborPct, 42.14);
});

test("overhead and profit: a 21% markup is a 9.09% margin", () => {
  assert.equal(r.overhead, 1112.66); assert.equal(r.profit, 1223.93); assert.equal(r.bid, 13463.19);
  assert.equal(r.markupPct, 21); assert.equal(r.marginPct, 9.09); assert.equal(r.ohpShareOfBid, 17.36);
  assert.equal(r.markupAsMargin.bid, 13351.92); assert.equal(r.trueTwentyPctMargin, 13908.25);
});

test("per sq ft and per foot of wall", () => {
  assert.equal(r.bidPerFloorSqFt, 15.23); assert.equal(r.perFloorSqFt, 12.59);
  assert.equal(r.bidPerWallFoot, 61.2); assert.equal(r.perWallFoot, 50.58);
});

test("sensitivity, spacing and the typo", () => {
  const s = Object.fromEntries(r.sensitivity.map((x) => [x.section, x]));
  assert.deepEqual([s.Labor.bidUp, s.Labor.bidUpPct, s.Labor.profitAbsorbsPct], [567.37, 4.21, 26.1]);
  assert.deepEqual([s.Lumber.bidUp, s.Lumber.bidUpPct, s.Lumber.profitAbsorbsPct], [534.56, 3.97, 27.7]);
  assert.deepEqual([s.Floor.bidUp, s.Floor.bidUpPct, s.Floor.profitAbsorbsPct], [171.79, 1.28, 86.21]);
  assert.equal(r.allUp.bid, 14809.51);
  assert.equal(r.at24.diffTotal, -856.84); assert.equal(r.at24.diffBid, -1036.78);
  assert.deepEqual(r.typo.ignored, [{ name: "laborWallFt", didYouMean: "laborWallFoot" }]);
  assert.equal(r.typo.bid, 11067.39);
});

test("the page and the post quote these figures", () => {
  for (const s of ["220 ft", "884 sq ft", "$1,858.20", "$1,910.00", "$127.60", "$5,147.80", "$4,689.00", "$411.82", "$277.98", "$11,126.60",
    "$1,112.66", "$1,223.93", "$13,463.19", "21% markup", "9.09% of the bid", "17.36%", "$13,351.92", "$13,908.25", "$556.33",
    "$15.23 per sq ft", "$12.59", "$61.20 per foot of wall", "$50.58", "$567.37 (4.21%)", "26.1%", "$534.56 (3.97%)", "27.7%", "$171.79 (1.28%)",
    "86.2%", "$14,809.51", "$856.84", "$1,036.78", "$11,067.39", "42.1%"]) assert.ok(html.includes(s), `page: ${s}`);
  for (const s of ["$11,126.60", "$13,463.19", "9.09%", "$556.33", "$15.23", "$61.20", "27.7%", "26.1%", "$1,036.78", "$11,067.39"]) assert.ok(post.includes(s), `post: ${s}`);
  assert.equal(Math.round((r.trueTwentyPctMargin - r.markupAsMargin.bid) * 100) / 100, 556.33);
  assert.equal(Math.round(r.ohpShareOfBid * 100) / 100, 17.36);
});
