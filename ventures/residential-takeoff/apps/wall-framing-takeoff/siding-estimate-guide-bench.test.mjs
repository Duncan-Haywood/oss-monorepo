// Pins every figure the siding estimate guide quotes (how-to-estimate-a-siding-job.html and the
// "Pricing a re-siding job" section of docs/posts/2026-11-28-siding-takeoff-...). A change to
// siding.mjs or siding-bench.mjs that moves a number fails here, and so does a page that drifts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "./siding-estimate-guide-bench.mjs";

const r = run(), e = r.estimate;
const html = readFileSync(new URL("./how-to-estimate-a-siding-job.html", import.meta.url), "utf8");
const post = readFileSync(new URL("../../../../docs/posts/2026-11-28-siding-takeoff-lap-board-and-batten-house-wrap-trim-and-flashing.md", import.meta.url), "utf8");
const usd = (x) => `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

test("the house: 1,196 sq ft net, 88 of openings, 136 ft round", () => {
  assert.deepEqual(
    { net: r.house.netSqFt, open: r.house.openingSqFt, gross: r.house.grossSqFt, doors: r.house.doors, windows: r.house.windows, perimeter: r.house.perimeterFeet, board: r.house.boardSqFt },
    { net: 1196, open: 88, gross: 1284, doors: 2, windows: 4, perimeter: 136, board: 7 });
});

test("boards: the joint rule against the area rules", () => {
  assert.deepEqual(r.boards, { laidStuds: 188, laidAnywhere: 180, ordered: 198, ruleNet: 188, ruleGross: 202, overNetPct: 10.03 });
});

test("accessory quantities", () => {
  assert.deepEqual(r.quantities, {
    boards: 198, starterBoards: 13, cornerBoards: 9, trimBoards: 14, trimFeet: 94.5, wrapRolls: 2, wrapAreaRolls: 1, wrapCourses: 3,
    flashingPieces: 3, tapeRolls: 2, tapeFeet: 81, nailCount: 1863, nailBoxes: 2, caulkFeet: 159, caulkTubes: 4,
  });
});

test("cost, overhead, profit and the bid", () => {
  assert.equal(e.materials, 4596); assert.equal(e.tax, 367.68); assert.equal(e.labor, 4330.4); assert.equal(e.allowances, 600);
  assert.equal(e.cost, 9894.08); assert.equal(e.overhead, 989.41); assert.equal(e.profit, 1088.35); assert.equal(e.bid, 11971.84);
  assert.equal(e.markupPct, 21); assert.equal(e.marginPct, 9.09); assert.equal(e.ohpShareOfBid, 17.36);
  assert.equal(e.perSquare, 1000.99); assert.equal(e.perGrossSquare, 932.39); assert.equal(e.costPerSquare, 827.26);
  assert.equal(e.materialsShare, 50.17); assert.equal(e.laborShare, 43.77);
  assert.equal(r.markupAsMargin, 11872.9); assert.equal(r.trueTwentyPctMargin, 12367.6);
});

test("labor basis and price moves", () => {
  assert.deepEqual(r.grossBasis, { labor: 4550.4, bid: 12238.04, diffBid: 266.2 });
  assert.deepEqual(r.boardsUp10, { diffCost: 342.14, profitLeftIfFixed: 746.21 });
  assert.equal(r.boardRiseToZeroPct, 31.81); assert.equal(r.materialsRiseToZeroPct, 21.93); assert.equal(r.laborOverrunToZeroPct, 25.13);
});

test("the page quotes the figures the bench prints", () => {
  for (const x of [e.materials, e.tax, e.labor, e.cost, e.overhead, e.profit, e.bid, e.perSquare, e.perGrossSquare, e.costPerSquare, r.markupAsMargin, r.trueTwentyPctMargin, r.grossBasis.labor, r.grossBasis.diffBid, r.boardsUp10.diffCost, r.boardsUp10.profitLeftIfFixed]) assert.ok(html.includes(usd(x)), `page lacks ${usd(x)}`);
  for (const l of [...e.mat, ...e.lab]) {
    assert.ok(html.includes(`<td>${l.item}`), `page lacks the ${l.item} line`);
    assert.ok(html.includes(usd(l.amount)), `page lacks the ${l.item} amount ${usd(l.amount)}`);
  }
  const q = r.quantities, b = r.boards;
  for (const p of ["1,196 sq ft", "11.96 squares", "12.84 squares", `${b.laidAnywhere} boards`, `${b.laidStuds} boards`, `${b.ordered} boards`, "gives 202", `${b.overNetPct}%`,
    `${q.starterBoards} boards`, `${q.trimBoards} boards`, `${q.wrapRolls} rolls`, `rolled out in ${q.wrapCourses} courses`, `${q.flashingPieces} pieces`, `${q.tapeFeet} ft`, "1,863 nails", `${q.caulkFeet} ft`, `${q.caulkTubes} tubes`, `${q.trimFeet} ft`,
    "21% markup", "9.09% profit margin", "17.36%", "16.67% margin", "50.17%", "43.77%", `${r.boardRiseToZeroPct}%`, `${r.materialsRiseToZeroPct}%`, `${r.laborOverrunToZeroPct}%`]) assert.ok(html.includes(p), `page lacks "${p}"`);
  assert.ok(/example input/.test(html), "the page says the prices are example inputs");
});

test("the siding takeoff post's pricing section quotes the same bid", () => {
  for (const x of [e.cost, e.bid, e.perSquare]) assert.ok(post.includes(usd(x)), `post lacks ${usd(x)}`);
  assert.ok(post.includes("how-to-estimate-a-siding-job.html"));
});
