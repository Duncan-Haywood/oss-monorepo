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
  assert.equal(r.lines.find((l) => l.item === "Subfloor sheets").qty, 29);
});

test("materials, labor, tax, contingency and the cost", () => {
  assert.equal(amt("2x10 boards (5 lengths)"), 1858.2); assert.equal(amt("2x4 boards (6 lengths)"), 1910); assert.equal(amt("2x4 PT boards (5 lengths)"), 127.6);
  assert.equal(r.materials, 5051.8); assert.equal(r.labor, 4689); assert.equal(r.tax, 404.14); assert.equal(r.contingency, 272.8);
  assert.equal(r.allowances, 600); assert.equal(r.total, 11017.74); assert.equal(r.laborPct, 42.56);
});

test("overhead and profit: a 21% markup is a 9.09% margin", () => {
  assert.equal(r.overhead, 1101.77); assert.equal(r.profit, 1211.95); assert.equal(r.bid, 13331.46);
  assert.equal(r.markupPct, 21); assert.equal(r.marginPct, 9.09); assert.equal(r.ohpShareOfBid, 17.36);
  assert.equal(r.markupAsMargin.bid, 13221.29); assert.equal(r.trueTwentyPctMargin, 13772.18);
});

test("per sq ft and per foot of wall", () => {
  assert.equal(r.bidPerFloorSqFt, 15.08); assert.equal(r.perFloorSqFt, 12.46);
  assert.equal(r.bidPerWallFoot, 60.6); assert.equal(r.perWallFoot, 50.08);
});

test("sensitivity, spacing and the typo", () => {
  const s = Object.fromEntries(r.sensitivity.map((x) => [x.section, x]));
  assert.deepEqual([s.Labor.bidUp, s.Labor.bidUpPct, s.Labor.profitAbsorbsPct], [567.37, 4.26, 25.85]);
  assert.deepEqual([s.Lumber.bidUp, s.Lumber.bidUpPct, s.Lumber.profitAbsorbsPct], [534.56, 4.01, 27.43]);
  assert.deepEqual([s.Floor.bidUp, s.Floor.bidUpPct, s.Floor.profitAbsorbsPct], [158.62, 1.19, 92.45]);
  assert.equal(r.allUp.bid, 14664.61);
  assert.equal(r.at24.diffTotal, -856.84); assert.equal(r.at24.diffBid, -1036.77);
  assert.deepEqual(r.typo.ignored, [{ name: "laborWallFt", didYouMean: "laborWallFoot" }]);
  assert.equal(r.typo.bid, 10935.66);
});

test("the page and the post quote these figures", () => {
  for (const s of ["220 ft", "884 sq ft", "$1,858.20", "$1,910.00", "$127.60", "$5,051.80", "$4,689.00", "$404.14", "$272.80", "$11,017.74",
    "$1,101.77", "$1,211.95", "$13,331.46", "21% markup", "9.09% of the bid", "17.36%", "$13,221.29", "$13,772.18", "$550.89",
    "$15.08 per sq ft", "$12.46", "$60.60 per foot of wall", "$50.08", "$567.37 (4.26%)", "25.9%", "$534.56 (4.01%)", "27.4%", "$158.62 (1.19%)",
    "92.5%", "$14,664.61", "$856.84", "$1,036.77", "$10,935.66", "42.6%"]) assert.ok(html.includes(s), `page: ${s}`);
  for (const s of ["$11,017.74", "$13,331.46", "9.09%", "$550.89", "$15.08", "$60.60", "27.4%", "25.9%", "$1,036.77", "$10,935.66"]) assert.ok(post.includes(s), `post: ${s}`);
  assert.equal(Math.round((r.trueTwentyPctMargin - r.markupAsMargin.bid) * 100) / 100, 550.89);
  assert.equal(Math.round(r.ohpShareOfBid * 100) / 100, 17.36);
});
