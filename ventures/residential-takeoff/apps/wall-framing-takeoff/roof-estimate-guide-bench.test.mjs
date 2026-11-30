// Pins every figure the roofing estimate guide quotes (how-to-estimate-a-roofing-job.html and the
// "Pricing a roof replacement" section of docs/posts/2026-11-28-roof-takeoff-...). A change to
// roof.mjs or shingle-bench.mjs that moves a number fails here, and so does a page that drifts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "./roof-estimate-guide-bench.mjs";

const r = run(), e = r.estimate;
const html = readFileSync(new URL("./how-to-estimate-a-roofing-job.html", import.meta.url), "utf8");
const post = readFileSync(new URL("../../../../docs/posts/2026-11-28-roof-takeoff-sheathing-shingles-soffit-gutters-and-attic-vents.md", import.meta.url), "utf8");
const usd = (x) => `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

test("the roof: 14.09 squares, 144 ft of eave, 90 ft of hip, 12 ft of ridge, 47 or 53 sheets", () => {
  assert.equal(r.roof.squares, 14.09); assert.equal(r.roof.surfaceSqFt, 1409);
  assert.equal(r.roof.eaveFeet, 144); assert.equal(r.roof.hipFeet, 90); assert.equal(r.roof.ridgeFeet, 102);
  // 47 in the paid edition, which starts hip courses with the triangles cut off other courses; 53 in the free one.
  assert.ok([47, 53].includes(r.roof.sheets), `sheets ${r.roof.sheets}`);
  assert.equal(r.roof.iceShieldCourses, 2); assert.equal(r.roof.iceShieldLaid, 829);
});

test("quantities, and the shingle layout against the rule", () => {
  assert.deepEqual(r.quantities, { shingleBundles: 49, ridgeBundles: 4, starterBundles: 2, underlaymentRolls: 5, iceShieldRolls: 5, dripEdgePieces: 15, nailBoxes: 2, nailLb: 42.12 });
  assert.deepEqual(r.layout, { thrownBundles: 49, reusedBundles: 44, reuseSaves: 200 });
});

test("cost, overhead, profit and the bid", () => {
  assert.equal(e.materials, 3665); assert.equal(e.tax, 293.2); assert.equal(e.labor, 2072.6); assert.equal(e.allowances, 650);
  assert.equal(e.cost, 6680.8); assert.equal(e.overhead, 668.08); assert.equal(e.profit, 734.89); assert.equal(e.bid, 8083.77);
  assert.equal(e.markupPct, 21); assert.equal(e.marginPct, 9.09); assert.equal(e.ohpShareOfBid, 17.36);
  assert.equal(e.perSquare, 573.84); assert.equal(e.costPerSquare, 474.25); assert.equal(e.materialsShare, 59.25); assert.equal(e.laborShare, 31.02);
  assert.equal(r.markupAsMargin, 8016.96); assert.equal(r.trueTwentyPctMargin, 8351);
});

test("labor basis and price moves", () => {
  assert.deepEqual(r.orderedBasis, { laborSquares: 16.33, labor: 2386.2, bid: 8463.22, diffBid: 379.45 });
  assert.equal(r.shinglesUp10.diffCost, 211.68); assert.equal(r.shinglesUp10.profitLeftIfFixed, 523.21);
  assert.equal(r.shingleRiseToZeroPct, 34.72); assert.equal(r.materialsRiseToZeroPct, 18.57); assert.equal(r.laborOverrunToZeroPct, 35.46);
});

test("the page quotes the figures the bench prints", () => {
  for (const x of [e.materials, e.tax, e.labor, e.cost, e.overhead, e.profit, e.bid, e.perSquare, e.costPerSquare, r.markupAsMargin, r.trueTwentyPctMargin, r.orderedBasis.labor, r.orderedBasis.diffBid, r.shinglesUp10.diffCost, r.shinglesUp10.profitLeftIfFixed]) assert.ok(html.includes(usd(x)), `page lacks ${usd(x)}`);
  for (const l of [...e.mat, ...e.lab]) assert.ok(html.includes(usd(l.amount)), `page lacks the ${l.item} line ${usd(l.amount)}`);
  for (const p of [`${r.roof.sheets} sheets`, "14.09 squares", "49 bundles", "44 bundles", "16.33 squares", "21% markup", "9.09% profit margin", "34.72%", "18.57%", "35.46%", "16.67% margin"]) assert.ok(html.includes(p), `page lacks "${p}"`);
  assert.ok(/example input/.test(html), "the page says the prices are example inputs");
});

test("the roof takeoff post's pricing section quotes the same bid", () => {
  for (const x of [e.cost, e.bid, e.perSquare]) assert.ok(post.includes(usd(x)), `post lacks ${usd(x)}`);
  assert.ok(post.includes("how-to-estimate-a-roofing-job.html"));
});
