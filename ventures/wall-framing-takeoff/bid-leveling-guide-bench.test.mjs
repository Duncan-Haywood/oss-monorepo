// Pins every figure the bid leveling guide quotes (the "Worked example" section of
// bid-leveling-calculator.html and docs/posts/2026-11-30-how-to-level-subcontractor-bids-...).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "./bid-leveling-guide-bench.mjs";

const r = run();
const by = Object.fromEntries(r.bidders.map((b) => [b.bidder, b]));
const flag = (who, item) => by[who].flags.find((f) => f.item === item);
const html = readFileSync(new URL("./bid-leveling-calculator.html", import.meta.url), "utf8");
const post = readFileSync(new URL("../../docs/posts/2026-11-30-how-to-level-subcontractor-bids-short-quantities-exclusions-and-lump-sums.md", import.meta.url), "utf8");

test("as bid and leveled totals", () => {
  assert.deepEqual(r.errors, []);
  assert.deepEqual([by["Framer A"].bidTotal, by["Framer B"].bidTotal, by["Framer C"].bidTotal], [10920.1, 9197.3, 10782]);
  assert.deepEqual([by["Framer A"].leveledTotal, by["Framer B"].leveledTotal, by["Framer C"].leveledTotal], [10920.1, 10299.05, 10932]);
  assert.equal(by["Framer B"].additions, 1101.75); assert.equal(by["Framer C"].additions, 150);
  assert.equal(r.lowestAsBid, "Framer B"); assert.equal(r.lowestLeveled, "Framer B");
});

test("B's lead shrinks and A and C swap places", () => {
  assert.equal(Math.round((by["Framer C"].bidTotal - by["Framer B"].bidTotal) * 100) / 100, 1584.7);
  assert.equal(Math.round((by["Framer A"].leveledTotal - by["Framer B"].leveledTotal) * 100) / 100, 621.05);
  assert.ok(by["Framer C"].bidTotal < by["Framer A"].bidTotal && by["Framer C"].leveledTotal > by["Framer A"].leveledTotal);
  assert.equal(Math.round(1000 * by["Framer B"].additions / by["Framer B"].bidTotal) / 10, 12);
});

test("each kind of gap", () => {
  assert.match(flag("Framer B", "2x4 boards (6 lengths)").note, /240 boards vs model 270 \(-11\.1%\).*adds 210$/);
  assert.match(flag("Framer B", "Subfloor sheets").note, /30 sheets vs model 32 \(-6\.3%\).*adds 62$/);
  assert.match(flag("Framer B", "2x4 PT boards (5 lengths)").note, /9 boards at 14\.5 \(median of bids\) adds 130\.5$/);
  assert.match(flag("Framer B", "Subfloor adhesive tubes").note, /23 tubes at 6\.25 .* adds 143\.75$/);
  assert.match(flag("Framer B", "Subfloor fastener boxes").note, /2 boxes at 46\.5 .* adds 93$/);
  assert.match(flag("Framer B", "Dumpster").note, /lump sum .* adds 462\.5$/);
  assert.equal(flag("Framer C", "2x4 boards (6 lengths)").kind, "over");
  assert.match(flag("Framer C", "2x4 boards (6 lengths)").note, /290 boards vs model 270 \(7\.4%\)/);
  assert.match(flag("Framer C", "Lumber delivery").note, /adds 150$/);
  assert.equal(by["Framer A"].flags.length, 0);
});

test("the page and the post quote these figures", () => {
  for (const s of ["$10,920.10", "$9,197.30", "$10,782.00", "$10,299.05", "$10,932.00", "$1,101.75", "$1,584.70", "$621.05", "12%",
    "240 of 270", "11.1%", "$210.00", "30 of 32", "6.3%", "$62.00", "$130.50", "$143.75", "$93.00", "$462.50", "290", "7.4%", "$150.00"]) assert.ok(html.includes(s), `page: ${s}`);
  for (const s of ["$9,197.30", "$10,299.05", "$1,101.75", "$1,584.70", "$621.05", "$10,782.00", "$10,932.00", "$10,920.10", "$462.50"]) assert.ok(post.includes(s), `post: ${s}`);
});
