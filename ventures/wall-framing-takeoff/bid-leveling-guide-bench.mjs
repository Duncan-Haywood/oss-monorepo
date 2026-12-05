// @ts-check
// Re-runs the worked example in the bid leveling guide (the "Worked example" section of
// bid-leveling-calculator.html and docs/posts/2026-11-30-how-to-level-subcontractor-bids-...).
// `node bid-leveling-guide-bench.mjs` prints every figure the page quotes;
// bid-leveling-guide-bench.test.mjs pins them, so a change to bidlevel.mjs, budget.mjs or the
// layout engine that moves a number fails a test.
//
// The house is the one the framing bid guide prices (bid-guide-bench.mjs): Open House Plans 1's
// walls on a 34 x 26 ft 2x10 floor platform. The scope is that takeoff's quantities with NO
// prices, the way a builder sends a plan out to bid. THE THREE BIDS ARE INVENTED, chosen to show
// each kind of gap; they are not real subcontractors' prices, a quote or a survey figure.
import { pathToFileURL } from "node:url";
import { bidAt } from "./bid-guide-bench.mjs";
import { levelBids, levelText } from "./bidlevel.mjs";

/** The takeoff's lines as a scope: quantities kept, prices dropped. */
export function scope() {
  const { b } = bidAt(16);
  return { lines: b.lines.map((l) => ({ item: l.item, qty: l.qty, unit: l.unit, unitPrice: null })) };
}

/** Three invented framing bids (labor and material) on that scope. */
export function bids() {
  return [
    { bidder: "Framer A", lines: [
      { item: "2x10 boards (5 lengths)", qty: 69, unitPrice: 27.5 }, { item: "2x4 boards (6 lengths)", qty: 270, unitPrice: 7.2 },
      { item: "2x4 PT boards (5 lengths)", qty: 9, unitPrice: 14.5 }, { item: "Subfloor sheets", qty: 29, unitPrice: 33 },
      { item: "Subfloor adhesive tubes", qty: 23, unitPrice: 6.5 }, { item: "Subfloor fastener boxes", qty: 2, unitPrice: 48 },
      { item: "Wall framing", qty: 220, unitPrice: 9.5 }, { item: "Floor framing and subfloor", qty: 884, unitPrice: 2.4 },
      { item: "Door and window setting", qty: 18, unitPrice: 45 }, { item: "Lumber delivery", amount: 150 }, { item: "Dumpster", amount: 475 },
    ] },
    { bidder: "Framer B", lines: [
      { item: "2x10 boards (5 lengths)", qty: 69, unitPrice: 26.5 }, { item: "2x4 boards (6 lengths)", qty: 240, unitPrice: 7 },
      { item: "Subfloor sheets", qty: 27, unitPrice: 31 },
      { item: "Wall framing", qty: 220, unitPrice: 9 }, { item: "Floor framing and subfloor", qty: 884, unitPrice: 2.2 },
      { item: "Door and window setting", qty: 18, unitPrice: 38 }, { item: "Lumber delivery", amount: 150 },
    ] },
    { bidder: "Framer C", lines: [
      { item: "2x10 boards (5 lengths)", amount: 1900 }, { item: "2x4 boards (6 lengths)", qty: 290, amount: 2030 },
      { item: "2x4 PT boards (5 lengths)", amount: 130 }, { item: "Subfloor sheets", qty: 29, unitPrice: 34 },
      { item: "Subfloor adhesive tubes", qty: 23, unitPrice: 6 }, { item: "Subfloor fastener boxes", qty: 2, unitPrice: 45 },
      { item: "Wall framing", amount: 2200 }, { item: "Floor framing and subfloor", amount: 2000 },
      { item: "Door and window setting", qty: 18, unitPrice: 42 }, { item: "Dumpster", amount: 450 },
    ] },
  ];
}

export function run() {
  const r = levelBids(scope(), bids());
  return { ...r, text: levelText(r) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const r = run(); console.log(r.text.join("\n")); console.log(JSON.stringify(r.rows, null, 1)); }
