// @ts-check
// How to compare lumber quotes: the example ranch (invented, 40 x 28 ft, walls, a framed floor, a
// stick-framed gable roof and wall sheathing) priced by three lumberyards' lists, run through the
// same `--compare-yards` path the CLI and the page use (cli.mjs, yards.mjs, pricelist.mjs).
//
//   node yard-quotes-bench.mjs    # prints the figures quoted in how-to-compare-lumber-quotes.html
//
// The three price lists below are INVENTED. They are written to look like what yards send (one
// prices by the piece with precut studs, one by the linear foot with no precuts and fewer
// lengths, one prices lumber only), but no figure is any yard's price, and which yard comes out
// cheapest follows from the numbers typed here, not from any market. What the bench shows is the
// method: which comparisons move when the scope, the lengths stocked or the pricing unit differ.
import { pathToFileURL } from "node:url";
import { main } from "./cli.mjs";
import { samplePlan } from "./engine.mjs";
import { sampleFloor } from "./floor.mjs";
import { sampleRoof } from "./roof.mjs";
import { readPriceList } from "./pricelist.mjs";

/** Prices every board by the piece, stocks precut studs and boards to 20 ft, and prices sheets and roofing. */
export const HILLTOP = `description,price
2x4x8 SPF #2,4.10
2x4x10 SPF #2,5.40
2x4x12 SPF #2,6.60
2x4x14 SPF #2,7.90
2x4x16 SPF #2,9.10
2x4 92-5/8 precut stud,3.95
2x4x8 PT ground contact,6.80
2x4x10 PT ground contact,8.60
2x4x12 PT ground contact,10.40
2x4x16 PT ground contact,13.90
2x6x8 SPF #2,6.40
2x6x10 SPF #2,8.20
2x6x12 SPF #2,9.90
2x6x14 SPF #2,11.90
2x6x16 SPF #2,13.80
2x8x8,8.90
2x8x10,11.20
2x8x12,13.40
2x8x14,15.90
2x8x16,18.40
2x8x18,21.90
2x8x20,24.80
2x10x8,11.20
2x10x10,14.00
2x10x12,16.80
2x10x14,19.40
2x10x16,22.60
2x10x18,27.40
2x10x20,30.80
2x12x8,14.90
2x12x10,18.60
2x12x12,22.40
2x12x16,30.90
7/16 OSB 4x8 wall sheathing,16.90
7/16 OSB 4x8 roof sheathing,16.90
3/4 T&G subfloor 4x8,38.50
architectural shingle bundle,36.00
synthetic underlayment roll,92.00
drip edge 10ft,8.40
ridge cap bundle,62.00
starter strip bundle,48.00
Delivery,85.00
`;

/** Prices by the linear foot, no precut studs and fewer lengths, sheets and roofing by the piece. */
export const RIVERSIDE = `description,price,unit
2x4x8 SPF,0.47,LF
2x4x12 SPF,0.47,LF
2x4x16 SPF,0.46,LF
2x4x8 PT,0.82,LF
2x4x12 PT,0.84,LF
2x4x16 PT,0.86,LF
2x6x8,0.80,LF
2x6x12,0.82,LF
2x6x16,0.86,LF
2x8x8,1.12,LF
2x8x12,1.14,LF
2x8x16,1.17,LF
2x10x8,1.46,LF
2x10x12,1.48,LF
2x10x16,1.50,LF
2x10x20,1.62,LF
2x12x8,1.86,LF
2x12x12,1.88,LF
7/16 OSB wall sheathing 4x8,15.80,EA
7/16 OSB roof sheathing 4x8,15.80,EA
3/4 T&G subfloor,36.90,EA
architectural shingle bundle,34.50,EA
synthetic underlayment roll,98.00,EA
drip edge,7.90,EA
ridge cap,58.00,EA
starter strip,45.00,EA
`;

/** Prices lumber only: no sheets, no roofing. */
export const VALLEY = `description,price
2x4x8,4.20
2x4x10,5.30
2x4x12,6.40
2x4x14,7.80
2x4x16,8.90
2x4 92-5/8 precut,3.99
2x4x8 PT,6.60
2x4x12 PT,10.10
2x4x16 PT,13.60
2x6x8,5.90
2x6x12,8.90
2x6x16,12.40
2x8x8,8.30
2x8x12,12.40
2x8x16,16.90
2x10x8,11.60
2x10x12,17.40
2x10x14,20.40
2x10x16,23.60
2x10x20,31.60
2x12x8,14.60
2x12x12,21.90
`;

/** File name (the yard's name in the comparison) to list. */
export const YARDS = { hilltop: HILLTOP, riverside: RIVERSIDE, valley: VALLEY };

/** The example ranch, whole: walls, the framed floor and the gable roof. */
export function housePlan() {
  const p = /** @type {any} */ (samplePlan());
  p.floor = sampleFloor();
  p.roof = sampleRoof();
  return p;
}

/** @param {string[]} args @param {Record<string, string>} [extra] */
function run(args, extra = {}) {
  const files = { "plan.json": JSON.stringify(housePlan()), ...Object.fromEntries(Object.entries(YARDS).map(([k, v]) => [`${k}.csv`, v])), ...extra };
  const read = (/** @type {string} */ f) => { if (!(f in files)) throw new Error("no such file"); return files[/** @type {keyof typeof files} */ (f)]; };
  return main(["plan.json", "--sheathing", ...args], read);
}

/** The comparison exactly as `--compare-yards=hilltop.csv,riverside.csv,valley.csv --json` gives it. */
export function compare() {
  const r = run(["--compare-yards=hilltop.csv,riverside.csv,valley.csv", "--json"]);
  if (r.code !== 0) throw new Error(r.out);
  return JSON.parse(r.out);
}

/** One yard's own budget and lumber order (its list applied, the order optimised on its prices). */
export function yardJob(/** @type {keyof typeof YARDS} */ name) {
  const b = run([`--price-list=${name}.csv`, "--budget", "--json"]);
  if (b.code !== 0) throw new Error(b.out);
  const t = run([`--price-list=${name}.csv`, "--json"]);
  if (t.code !== 0) throw new Error(t.out);
  const budget = JSON.parse(b.out.slice(b.out.indexOf("{")));
  const take = JSON.parse(t.out.slice(t.out.indexOf("{")));
  /** @type {Record<string, number>} */
  const boards = {};
  /** @type {Map<string, { size: string, length: number, label: string | null, qty: number }>} */
  const list = new Map();
  for (const o of take.orders) for (const b of o.bars) {
    boards[o.size] = (boards[o.size] ?? 0) + 1;
    const k = `${o.size}|${b.length}|${b.label ?? ""}`;
    const e = list.get(k) || { size: o.size, length: b.length, label: b.label ?? null, qty: 0 };
    e.qty++; list.set(k, e);
  }
  const lumber = budget.lines.filter((/** @type {any} */ l) => l.section === "Lumber").reduce((s, /** @type {any} */ l) => s + (l.amount ?? 0), 0);
  return { name, budget, orders: [...list.values()], boards, boardCount: take.summary.boards, lumber: r2(lumber) };
}

const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;

/**
 * Hilltop's lumber list (its board counts by size and length), sent to another yard and priced
 * board for board at that yard's list: what happens when one take-off is sent to every yard.
 * A board the other yard does not stock at that length has no price there.
 */
export function oneListAt(/** @type {keyof typeof YARDS} */ name, /** @type {any[]} */ orders) {
  const pl = readPriceList(YARDS[name]);
  let total = 0, missing = 0;
  /** @type {string[]} */
  const gaps = [];
  for (const o of orders) {
    const precut = o.label === "precut stud";
    const hit = pl.boards.find((b) => b.size === o.size && Math.abs(b.length - o.length) < 0.0625 && Boolean(b.precut) === precut);
    if (hit) total += hit.price * o.qty;
    else { missing += o.qty; gaps.push(`${o.qty} ${o.size} ${precut ? "precut studs" : `${Math.round(o.length / 12)} ft`}`); }
  }
  return { total: r2(total), missing, gaps };
}

/** A yard whose longest 2x8 is 14 ft cannot supply this roof's rafters: the run is refused, not priced short. */
export function shortYardRefusal() {
  const short = VALLEY.replace("2x8x16,16.90\n", "2x8x14,14.60\n");
  return run(["--compare-yards=hilltop.csv,short.csv"], { "short.csv": short });
}

export function bench() {
  const c = compare();
  const jobs = /** @type {(keyof typeof YARDS)[]} */ (Object.keys(YARDS)).map(yardJob);
  const hill = jobs[0];
  const sent = jobs.map((j) => ({ name: j.name, ...oneListAt(j.name, hill.orders), own: j.lumber }));
  const short = shortYardRefusal();
  return { c, jobs, sent, short };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { c, jobs, sent, short } = bench();
  console.log("Each yard's own order:");
  for (const j of jobs) console.log(`  ${j.name.padEnd(10)} lumber ${j.lumber.toFixed(2)}  boards ${j.boardCount}  ${JSON.stringify(j.boards)}`);
  console.log(`\nSame scope (${c.compared} lines every yard priced):`);
  for (const y of c.yards) console.log(`  ${y.name.padEnd(10)} ${y.compared.toFixed(2)}  +${y.vsCheapest.toFixed(2)}  priced ${y.priced.toFixed(2)}  not priced: ${y.notPriced.join(", ") || "-"}  skipped rows ${y.skipped}`);
  console.log(`  split ${c.split?.total.toFixed(2)}, saving ${c.split?.saving.toFixed(2)}: ${c.split?.buys.map((/** @type {any} */ b) => `${b.yard} ${b.items.join(" + ")} ${b.amount.toFixed(2)}`).join("; ")}`);
  console.log("\nLine by line:");
  for (const l of c.lines) console.log(`  ${l.item.padEnd(24)} ${l.cells.map((/** @type {any} */ x) => (x ? x.amount.toFixed(2) : "-").padStart(9)).join(" ")}  cheapest ${l.cheapest == null ? "-" : c.yards[l.cheapest].name}`);
  console.log("\nHilltop's lumber list priced board for board at each yard, against that yard's own order:");
  for (const s of sent) console.log(`  ${s.name.padEnd(10)} ${s.total.toFixed(2)} for the boards it stocks, ${s.missing} boards not stocked (${s.gaps.join(", ") || "none"}); own order ${s.own.toFixed(2)}`);
  console.log(`\nA 14 ft-max 2x8 yard: code ${short.code}\n${short.out}`);
}
