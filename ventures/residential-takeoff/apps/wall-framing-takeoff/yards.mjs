// @ts-check
// Which lumberyard is cheaper for this job: two or more yards' price lists, each run through the
// same plan, compared line by line. Builders ask two or three yards to price the same house; the
// yards price different products and miss different lines, so the lowest grand total is often
// the yard that priced least. This compares only what every yard priced, names what each one
// left out, and never fills a gap with another yard's price.
//
// Each yard's budget comes from the plan with that yard's list applied (pricelist.mjs
// `applyPriceList`), so the lumber order is optimised on that yard's own board prices: a yard
// with cheap precut studs gets an order that uses them. Lumber is compared by size (the order's
// lengths differ between yards, and that is the point); every other line by section and item.
//
// A line counts for a yard only when that yard priced it:
//   - lumber, when the yard's list priced that size (a size it does not price keeps the plan's
//     placeholder, which is not the yard's price);
//   - any other line, when its price name (`priceKey`) is one the yard's list filled.
// A line priced from the plan's own prices for every yard is the same everywhere, so it is left
// out and counted. Lines some yards priced and others did not are listed, not netted.
//
// The split is the cheapest yard per compared line, summed: what buying each line where it is
// cheapest would cost. Delivery charges, minimum orders and yard discounts are not in a price
// list, so the split's saving is an upper bound on what splitting the order is worth.

const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;

/** A budget line's comparison key: lumber by size, everything else by section and item. */
export function lineKey(/** @type {{ section: string, item: string }} */ l) {
  if (l.section === "Lumber") {
    const m = /^(.+?) boards \(\d+ lengths?\)$/.exec(l.item);
    if (m) return { key: `Lumber\u0000${m[1]}`, label: `${m[1]} boards`, size: m[1] };
    const c = /^(.+?) cull allowance$/.exec(l.item);
    if (c) return { key: `Lumber\u0000${c[1]}\u0000cull`, label: l.item, size: c[1] };
  }
  return { key: `${l.section}\u0000${l.item}`, label: l.item, size: null };
}

/**
 * @typedef {{ name: string, budget: { lines: { section: string, item: string, qty: number, unit: string, amount: number | null, priceKey: string | null }[] }, pricedSizes: string[], priceKeys: string[], skipped?: number }} YardInput
 */

/**
 * @param {YardInput[]} yards each yard's budget of the same plan with its list applied, the board sizes its list priced and the price names it filled
 * @returns {{ ok: boolean, errors: string[], yards: { name: string, compared: number, priced: number, onlyHere: number, notPriced: string[], skipped: number, vsCheapest: number | null }[], lines: { section: string, item: string, unit: string, cells: ({ qty: number, amount: number } | null)[], cheapest: number | null, spread: number | null }[], compared: number, cheapest: number | null, split: { total: number, saving: number, buys: { yard: string, items: string[], amount: number }[] } | null, samePriceLines: number, noYard: string[] }}
 */
export function compareYards(yards) {
  const errors = [];
  const empty = { ok: false, errors, yards: [], lines: [], compared: 0, cheapest: null, split: null, samePriceLines: 0, noYard: [] };
  if (!Array.isArray(yards) || yards.length < 2) { errors.push("Comparing yards needs at least two price lists."); return empty; }
  if (yards.length > 8) { errors.push("Compare up to 8 yards at a time."); return empty; }
  const names = new Set();
  for (const [i, y] of yards.entries()) {
    if (!y || typeof y !== "object" || !y.budget || !Array.isArray(y.budget.lines)) { errors.push(`Yard ${i + 1} has no budget to compare.`); continue; }
    if (!Array.isArray(y.pricedSizes) || !Array.isArray(y.priceKeys)) errors.push(`Yard ${i + 1} needs the sizes and price names its list priced.`);
    const n = String(y.name ?? "").trim();
    if (!n) errors.push(`Yard ${i + 1} has no name.`);
    else if (names.has(n)) errors.push(`Two yards are named "${n}"; name each list differently.`);
    names.add(n);
  }
  if (errors.length) return empty;

  /** @type {Map<string, { section: string, item: string, unit: string, cells: ({ qty: number, amount: number } | null)[], plan: (number | null)[] }>} */
  const rows = new Map();
  yards.forEach((y, yi) => {
    const sizes = new Set(y.pricedSizes), keys = new Set(y.priceKeys);
    for (const l of y.budget.lines) {
      if (!l || typeof l.section !== "string" || typeof l.item !== "string") continue;
      const k = lineKey(l);
      let row = rows.get(k.key);
      if (!row) { row = { section: l.section, item: k.label, unit: l.unit, cells: yards.map(() => null), plan: yards.map(() => null) }; rows.set(k.key, row); }
      const amount = typeof l.amount === "number" && Number.isFinite(l.amount) ? l.amount : null;
      const byYard = k.size != null ? sizes.has(k.size) : l.priceKey != null && keys.has(l.priceKey);
      if (byYard && amount != null) row.cells[yi] = { qty: l.qty, amount };
      else if (amount != null) row.plan[yi] = amount;
    }
  });

  const lines = [];
  let samePriceLines = 0;
  /** @type {string[]} lumber no yard's list priced: the plan's placeholder board prices, never compared */
  const noYard = [];
  for (const row of rows.values()) {
    if (row.cells.every((c) => c == null)) {
      if (row.section === "Lumber") noYard.push(row.item);
      else if (row.plan.some((a) => a != null)) samePriceLines++;
      continue;
    }
    const all = row.cells.every((c) => c != null);
    let cheapest = null, spread = null;
    if (all) {
      const a = row.cells.map((c) => /** @type {{ amount: number }} */ (c).amount);
      const lo = Math.min(...a);
      cheapest = a.indexOf(lo);
      spread = r2(Math.max(...a) - lo);
    }
    lines.push({ section: row.section, item: row.item, unit: row.unit, cells: row.cells, cheapest, spread });
  }
  lines.sort((a, b) => (a.cheapest == null ? 1 : 0) - (b.cheapest == null ? 1 : 0) || (b.spread ?? 0) - (a.spread ?? 0) || a.item.localeCompare(b.item));
  const both = lines.filter((l) => l.cheapest != null);
  const totals = yards.map((_, yi) => r2(both.reduce((t, l) => t + /** @type {{ amount: number }} */ (l.cells[yi]).amount, 0)));
  const lo = both.length ? Math.min(...totals) : null;
  const cheapest = lo == null ? null : totals.indexOf(lo);
  const out = yards.map((y, yi) => ({
    name: String(y.name).trim(),
    compared: totals[yi],
    priced: r2(lines.reduce((t, l) => t + (l.cells[yi]?.amount ?? 0), 0)),
    onlyHere: lines.filter((l) => l.cheapest == null && l.cells[yi] != null).length,
    notPriced: lines.filter((l) => l.cheapest == null && l.cells[yi] == null).map((l) => l.item),
    skipped: Number.isFinite(y.skipped) ? Number(y.skipped) : 0,
    vsCheapest: lo == null ? null : r2(totals[yi] - lo),
  }));
  let split = null;
  if (both.length && lo != null) {
    /** @type {Map<number, { items: string[], amount: number }>} */
    const by = new Map();
    for (const l of both) {
      const yi = /** @type {number} */ (l.cheapest);
      const e = by.get(yi) || { items: [], amount: 0 };
      e.items.push(l.item); e.amount += /** @type {{ amount: number }} */ (l.cells[yi]).amount; by.set(yi, e);
    }
    const total = r2([...by.values()].reduce((t, e) => t + e.amount, 0));
    split = { total, saving: r2(lo - total), buys: [...by.entries()].sort((a, b) => a[0] - b[0]).map(([yi, e]) => ({ yard: out[yi].name, items: e.items, amount: r2(e.amount) })) };
  }
  if (!both.length) errors.push("No line was priced by every yard, so there is nothing to compare on the same scope; the lines each yard priced are listed.");
  return { ok: errors.length === 0, errors, yards: out, lines, compared: both.length, cheapest, split, samePriceLines, noYard };
}

const money = (/** @type {number} */ n) => n.toFixed(2);

/** @param {ReturnType<typeof compareYards>} c */
export function yardsText(c) {
  const out = ["YARD PRICE COMPARISON (each yard's order optimised on its own prices)"];
  for (const e of c.errors) out.push(`  - ${e}`);
  if (!c.yards.length) return out;
  out.push("", `Same scope: ${c.compared} line${c.compared === 1 ? "" : "s"} every yard priced.`);
  const w = Math.max(...c.yards.map((y) => y.name.length), 4);
  for (const [i, y] of c.yards.entries()) {
    const tag = c.cheapest === i ? "  cheapest" : y.vsCheapest ? `  +${money(y.vsCheapest)}` : "";
    out.push(`  ${y.name.padEnd(w)}  ${money(y.compared).padStart(10)}${tag}`);
  }
  if (c.split && c.split.saving > 0.005) {
    out.push("", `Split the order (each line at its cheapest yard): ${money(c.split.total)}, ${money(c.split.saving)} under the cheapest single yard before delivery charges and minimums.`);
    for (const b of c.split.buys) out.push(`  ${b.yard}: ${b.items.join(", ")} (${money(b.amount)})`);
  } else if (c.split) out.push("", "Splitting the order saves nothing: the cheapest yard is cheapest on every compared line.");
  const cmp = c.lines.filter((l) => l.cheapest != null);
  if (cmp.length) {
    out.push("", "Line by line (largest difference first):");
    for (const l of cmp) out.push(`  ${l.item}: ${l.cells.map((x, i) => `${c.yards[i].name} ${money(/** @type {{ amount: number }} */ (x).amount)}`).join(", ")}; cheapest ${c.yards[/** @type {number} */ (l.cheapest)].name}, spread ${money(/** @type {number} */ (l.spread))}`);
  }
  const part = c.lines.filter((l) => l.cheapest == null);
  if (part.length) {
    out.push("", "Not compared (priced by some yards only; ask the others to price these):");
    for (const l of part) out.push(`  ${l.item}: ${l.cells.map((x, i) => `${c.yards[i].name} ${x ? money(x.amount) : "not priced"}`).join(", ")}`);
  }
  if (c.noYard.length) out.push("", `No yard priced: ${c.noYard.join(", ")} (the plan's placeholder board prices, left out; add these sizes to the lists).`);
  if (c.samePriceLines) out.push("", `${c.samePriceLines} line${c.samePriceLines === 1 ? "" : "s"} priced from the plan's own prices for every yard, so the same everywhere, left out.`);
  const sk = c.yards.filter((y) => y.skipped);
  if (sk.length) out.push(`Rows not read: ${sk.map((y) => `${y.name} ${y.skipped}`).join(", ")} (run --price-list on one list to see which and why).`);
  return out;
}

/** @param {ReturnType<typeof compareYards>} c */
export function yardsCsv(c) {
  // a cell a spreadsheet would run as a formula (=, +, -, @, tab, CR) gets an apostrophe first; yard names come from file names
  const q = (/** @type {string} */ v) => { const s = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [["section", "item", ...c.yards.map((y) => y.name), "cheapest", "spread"].map(q).join(",")];
  for (const l of c.lines) rows.push([l.section, l.item, ...l.cells.map((x) => (x ? money(x.amount) : "")), l.cheapest == null ? "not compared" : c.yards[l.cheapest].name, l.spread == null ? "" : money(l.spread)].map((s) => q(String(s))).join(","));
  rows.push(["", "Same-scope total", ...c.yards.map((y) => money(y.compared)), c.cheapest == null ? "" : c.yards[c.cheapest].name, ""].map((s) => q(String(s))).join(","));
  return rows.join("\n") + "\n";
}
