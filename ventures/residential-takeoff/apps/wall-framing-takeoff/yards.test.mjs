// @ts-check
import test from "node:test";
import assert from "node:assert/strict";
import { compareYards, yardsText, yardsCsv, lineKey } from "./yards.mjs";
import { main } from "./cli.mjs";
import { samplePlan } from "./engine.mjs";

/** @param {string} section @param {string} item @param {number | null} amount @param {string | null} [priceKey] */
const L = (section, item, amount, priceKey = null) => ({ section, item, qty: 1, unit: "each", amount, priceKey });

test("lineKey: lumber by size whatever the lengths, other lines by section and item", () => {
  assert.equal(lineKey(L("Lumber", "2x4 boards (5 lengths)", 1)).key, lineKey(L("Lumber", "2x4 boards (1 length)", 1)).key);
  assert.equal(lineKey(L("Lumber", "2x4 PT boards (3 lengths)", 1)).size, "2x4 PT");
  assert.equal(lineKey(L("Lumber", "2x6 cull allowance", 1)).size, "2x6");
  assert.notEqual(lineKey(L("Lumber", "2x6 cull allowance", 1)).key, lineKey(L("Lumber", "2x6 boards (2 lengths)", 1)).key);
  assert.equal(lineKey(L("Roof", "Shingle bundles", 1)).size, null);
});

test("compareYards: same scope only, gaps named not netted, split summed by hand", () => {
  const a = { name: "A", pricedSizes: ["2x4", "2x6"], priceKeys: ["wallSheet", "shingleBundle"], skipped: 2, budget: { lines: [
    L("Lumber", "2x4 boards (4 lengths)", 1000), L("Lumber", "2x6 boards (2 lengths)", 400), L("Sheathing", "Wall sheathing sheets", 600, "wallSheet"), L("Roof", "Shingle bundles", 900, "shingleBundle"), L("Lumber", "2x10 boards (1 length)", 50), L("Roof", "Trusses", 3000, "truss"),
  ] } };
  const b = { name: "B", pricedSizes: ["2x4", "2x6"], priceKeys: ["wallSheet"], budget: { lines: [
    L("Lumber", "2x4 boards (3 lengths)", 1100), L("Lumber", "2x6 boards (2 lengths)", 350), L("Sheathing", "Wall sheathing sheets", 550, "wallSheet"), L("Roof", "Shingle bundles", 700, "shingleBundle"), L("Lumber", "2x10 boards (1 length)", 50), L("Roof", "Trusses", 3000, "truss"),
  ] } };
  const c = compareYards([a, b]);
  assert.equal(c.ok, true, c.errors.join("; "));
  assert.equal(c.compared, 3);
  // A: 1000 + 400 + 600 = 2000; B: 1100 + 350 + 550 = 2000. Shingles priced by A only (B's 700 is the plan's price): not compared.
  assert.deepEqual(c.yards.map((y) => y.compared), [2000, 2000]);
  assert.equal(c.cheapest, 0, "a tie keeps the first yard");
  assert.deepEqual(c.yards[1].notPriced, ["Shingle bundles"]);
  assert.equal(c.yards[0].onlyHere, 1);
  assert.equal(c.yards[0].priced, 2900);
  assert.equal(c.yards[0].skipped, 2);
  // split: 2x4 at A 1000, 2x6 at B 350, sheathing at B 550 = 1900, 100 under 2000
  assert.equal(c.split?.total, 1900);
  assert.equal(c.split?.saving, 100);
  assert.deepEqual(c.split?.buys.map((x) => [x.yard, x.items.length, x.amount]), [["A", 1, 1000], ["B", 2, 900]]);
  assert.deepEqual(c.noYard, ["2x10 boards"]);
  assert.equal(c.samePriceLines, 1, "trusses: plan's own price for both");
  assert.equal(c.lines[0].item, "2x4 boards", "largest spread first (100, then 50, 50)");
  const t = yardsText(c).join("\n");
  assert.match(t, /Split the order.*1900\.00, 100\.00 under/);
  assert.match(t, /Shingle bundles: A 900\.00, B not priced/);
  assert.match(t, /No yard priced: 2x10 boards/);
  const csv = yardsCsv(c).trim().split("\n");
  const evil = yardsCsv(compareYards([{ ...a, name: "=HYPERLINK(1)" }, b]));
  assert.match(evil, /^section,item,'=HYPERLINK\(1\),B,/);
  assert.equal(csv[0], "section,item,A,B,cheapest,spread");
  assert.equal(csv.at(-1), ",Same-scope total,2000.00,2000.00,A,");
});

test("compareYards: refuses one yard, nine yards, duplicate or missing names, and says when nothing overlaps", () => {
  const y = (/** @type {string} */ name, /** @type {any[]} */ lines = [], sizes = ["2x4"]) => ({ name, pricedSizes: sizes, priceKeys: [], budget: { lines } });
  assert.match(compareYards([y("A")]).errors[0], /at least two/);
  assert.match(compareYards(Array.from({ length: 9 }, (_, i) => y(`Y${i}`))).errors[0], /up to 8/);
  assert.match(compareYards([y("A"), y("A")]).errors.join(), /named "A"/);
  assert.match(compareYards([y(" "), y("B")]).errors.join(), /no name/);
  assert.match(compareYards([y("A"), /** @type {any} */ ({ name: "B" })]).errors.join(), /no budget/);
  assert.equal(compareYards(/** @type {any} */ (null)).ok, false);
  const none = compareYards([y("A", [L("Lumber", "2x4 boards (1 length)", 10)]), y("B", [L("Lumber", "2x6 boards (1 length)", 10)], ["2x6"])]);
  assert.equal(none.ok, false);
  assert.match(none.errors[0], /No line was priced by every yard/);
  assert.equal(none.split, null);
  assert.equal(none.lines.length, 2);
});

test("compareYards, seeded: the split never costs more than the cheapest yard, and totals are the sums of their lines", () => {
  let s = 20261130;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const items = ["Wall sheathing sheets", "Roof sheathing sheets", "Shingle bundles", "Underlayment rolls", "Drip edge pieces"];
  const sizes = ["2x4", "2x6", "2x8", "2x10", "2x4 PT"];
  for (let run = 0; run < 300; run++) {
    const n = 2 + Math.floor(rnd() * 4);
    const yards = Array.from({ length: n }, (_, i) => {
      const ps = sizes.filter(() => rnd() < 0.8), pk = items.filter(() => rnd() < 0.7);
      const lines = [...sizes.map((z) => L("Lumber", `${z} boards (${1 + Math.floor(rnd() * 5)} lengths)`, Math.round(rnd() * 200000) / 100)), ...items.map((it) => L("Roof", it, rnd() < 0.1 ? null : Math.round(rnd() * 100000) / 100, it))];
      return { name: `Yard ${i}`, pricedSizes: ps, priceKeys: pk, budget: { lines } };
    });
    const c = compareYards(yards);
    if (!c.compared) { assert.equal(c.split, null); continue; }
    const cheapest = /** @type {number} */ (c.cheapest);
    assert.ok(/** @type {any} */ (c.split).total <= c.yards[cheapest].compared + 0.01, `run ${run}`);
    for (const [i, y] of c.yards.entries()) {
      const sum = c.lines.filter((l) => l.cheapest != null).reduce((t, l) => t + /** @type {any} */ (l.cells[i]).amount, 0);
      assert.ok(Math.abs(sum - y.compared) < 0.011, `run ${run} yard ${i}`);
      assert.ok(y.compared >= c.yards[cheapest].compared);
    }
    for (const l of c.lines) assert.ok(l.cells.some((x) => x != null), "a line no yard priced is never listed as compared or partial");
  }
});

const NORTH = "description,price\n2x4x8,4.12\n2x4x10,5.30\n2x4x12,6.20\n2x4x14,7.60\n2x4x16,8.90\n2x4 92-5/8 precut,3.98\n7/16 OSB wall sheathing,17.25\nDelivery,75\n";
const SOUTH = "description,price,unit\n2x4x8,0.58,LF\n2x4x10,0.58,LF\n2x4x12,0.60,LF\n2x4x14,0.62,LF\n2x4x16,0.64,LF\n2x4x10 PT,9.45,EA\nwall sheathing OSB,15.90,EA\n";

test("CLI: --compare-yards prices the plan by each yard's list, lumber matching that list's own --price-list budget", () => {
  const files = { "plan.json": JSON.stringify(samplePlan()), "north.csv": NORTH, "yards/south.csv": SOUTH, "bad.csv": "nothing\n" };
  const read = (/** @type {string} */ p) => { if (!(p in files)) throw new Error("no such file"); return files[/** @type {keyof typeof files} */ (p)]; };
  const j = main(["plan.json", "--sheathing", "--compare-yards=north.csv,yards/south.csv", "--json"], read);
  assert.equal(j.code, 0, j.out);
  const c = JSON.parse(j.out);
  assert.deepEqual(c.yards.map((/** @type {any} */ y) => y.name), ["north", "south"]);
  for (const [i, f] of ["north.csv", "yards/south.csv"].entries()) {
    const b = JSON.parse(main(["plan.json", "--sheathing", `--price-list=${f}`, "--budget", "--json"], read).out);
    const own = b.lines.find((/** @type {any} */ l) => /^2x4 boards/.test(l.item)).amount;
    assert.equal(c.lines.find((/** @type {any} */ l) => l.item === "2x4 boards").cells[i].amount, own, f);
  }
  // 2x4 and wall sheathing priced by both; PT by south only; the 2x10 and 2x12 headers by neither
  assert.equal(c.compared, 2);
  assert.ok(c.lines.some((/** @type {any} */ l) => l.item === "2x4 PT boards" && l.cheapest == null));
  assert.ok(c.noYard.includes("2x10 boards"));
  assert.equal(c.yards[0].skipped, 1, "north's Delivery row");
  const t = main(["plan.json", "--sheathing", "--compare-yards=north.csv,yards/south.csv"], read);
  assert.match(t.out, /YARD PRICE COMPARISON/);
  assert.match(main(["plan.json", "--compare-yards=north.csv,yards/south.csv", "--csv"], read).out, /^section,item,north,south,cheapest,spread/);
  assert.equal(main(["plan.json", "--compare-yards=north.csv"], read).code, 1);
  assert.equal(main(["plan.json", "--compare-yards=north.csv,missing.csv"], read).code, 2);
  assert.match(main(["plan.json", "--compare-yards=north.csv,bad.csv"], read).out, /bad\.csv could not be used/);
});

// An all-hip roof on an outline the gable/hip model does not take (a stair-step), framed by hipframe.mjs on each yard's boards.
const STEP = [[0, 0], ["44'", 0], ["44'", "10'"], ["34'", "10'"], ["34'", "20'"], ["10'", "20'"], ["10'", "26'"], [0, "26'"]];
const roofYard = (/** @type {string} */ rows) => `description,price\n2x4x8,4.12\n2x4x16,8.90\n${rows}`;
const LONG = roofYard("2x6x8,7\n2x6x12,10\n2x6x16,14\n2x8x8,9\n2x8x12,13\n2x8x16,18\n2x8x20,24\n");
const MID = roofYard("2x6x8,6.8\n2x6x12,9.8\n2x6x16,13.5\n2x8x8,8.8\n2x8x12,12.6\n2x8x16,17.2\n");
const SHORT = roofYard("2x6x8,6.5\n2x6x10,8\n2x8x8,8.5\n2x8x10,11\n");

test("CLI: --compare-yards frames an outline roof on each yard's boards and refuses a yard whose boards cannot frame it", () => {
  const p = /** @type {any} */ (samplePlan());
  p.roof = { outline: STEP, pitch: 4, overhang: 12, rafter: "2x6", hip: "2x8", valley: "2x8", ridge: "2x8" };
  const files = { "plan.json": JSON.stringify(p), "long.csv": LONG, "mid.csv": MID, "short.csv": SHORT };
  const read = (/** @type {string} */ f) => files[/** @type {keyof typeof files} */ (f)];
  // both yards frame it: each yard's 2x8 line (hips, valleys, ridge pieces split at its own longest board) is its own list's budget
  const ok = main(["plan.json", "--compare-yards=long.csv,mid.csv", "--json"], read);
  assert.equal(ok.code, 0, ok.out);
  const c = JSON.parse(ok.out);
  for (const [i, f] of ["long.csv", "mid.csv"].entries()) {
    const one = main(["plan.json", `--price-list=${f}`, "--budget", "--json"], read);
    assert.equal(one.roofFramed, true, f);
    const own = JSON.parse(one.out).lines.find((/** @type {any} */ l) => /^2x8 boards/.test(l.item)).amount;
    assert.equal(c.lines.find((/** @type {any} */ l) => l.item === "2x8 boards").cells[i].amount, own, f);
  }
  // one yard frames it and one cannot: the short yard would leave its rafters out and look cheaper, so no comparison
  const bad = main(["plan.json", "--compare-yards=long.csv,short.csv", "--json"], read);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /The roof frames with the boards from long but not with those from short/);
  assert.match(bad.out, /short: A [^\n]* rafter is longer than the longest 2x6 listed \(120"\)/);
  // neither frames it (both lists stop at 10 ft): compared without the roof's framing at either, and the text says so
  files["short2.csv"] = SHORT.replace("2x4x8,4.12", "2x4x8,4.20");
  const none = main(["plan.json", "--compare-yards=short.csv,short2.csv"], read);
  assert.equal(none.code, 0, none.out);
  assert.match(none.out, /The roof does not frame on any yard's boards, so its framing is left out of every total: short: /);
});
