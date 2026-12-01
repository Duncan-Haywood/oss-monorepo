// A revised takeoff against the bid (ROADMAP "Estimates, part 2", the takeoff hand-off): the plans
// change after the bid went out or was won, the takeoff is re-run (apps/wall-framing-takeoff's
// material list, or any supplier's or estimator's sheet the estimate import reads), and the
// difference has to reach the estimate (still open) or a change order (won). Pure.
//
// How lines match: same bid item (case and spacing ignored, as `bidItemKey`), same cost category,
// same description and unit (case and spacing ignored). Several lines with one key are added up.
//
// What is priced how:
// - a line on both sides keeps the bid's unit cost: the change is priced at the rates the contract
//   was built on, not today's price in the file (a different price is flagged, not used);
// - a line only in the revised file takes the file's unit cost, and one with none comes in at $0
//   and is flagged so the estimator prices it before sending the change order;
// - a line only in the bid is removed (a credit at its bid cost), but only inside the categories
//   the file carries (a takeoff list is material: hand-typed labor is left as bid) and only in bid
//   items the file has rows for: a bid item the file never mentions is listed and left as bid
//   unless `removeMissingItems` is set (a takeoff run without its siding section is not a plan
//   that dropped the siding).
// The price change per bid item is the estimate's own math (`computeEstimate`) on the lines after
// minus the lines before, so the change order carries the same tax and markup the bid did. The cost
// budget change per bid item is the same subtraction on the budget a won bid sets (`jobFromEstimate`:
// cost with tax, split by type with the tax on material), so approving the change order moves the
// job's cost budgets by exactly what the revision adds (src/shared/change-order-budget.ts).

import { type BudgetSplit, splitDelta } from "./change-order-budget";
import {
  type Alternates,
  bidItemKey,
  budgetByCategory,
  computeEstimate,
  type EstimateLineInput,
  type EstimateRates,
  inJob,
  MAX_BID_ITEM_LENGTH,
  MAX_ESTIMATE_LINES,
} from "./estimate";
import type { CostCategory } from "./job-cost";
import { extendCents } from "./unit-price";

export type TakeoffChangeKind = "added" | "removed" | "changed";

export interface TakeoffChange {
  kind: TakeoffChangeKind;
  bidItem: string;
  category: CostCategory;
  description: string;
  unit: string | null;
  /** Thousandths, summed over the lines with this key. */
  beforeMilli: number;
  afterMilli: number;
  /** The unit cost the change is priced at (millionths of a dollar). */
  unitCostMicros: number;
  /** Direct cost after minus before, in cents (before tax and markup). */
  costDeltaCents: number;
  flags: string[];
}

export interface TakeoffItemDelta {
  bidItem: string;
  /** No bid item of this name in the bid: the change order needs a new schedule-of-values line. */
  isNew: boolean;
  /** Won: whether the item is in the job (an add alternate not accepted is not). */
  inJob: boolean;
  costDeltaCents: number;
  taxDeltaCents: number;
  markupDeltaCents: number;
  /** cost + tax + markup, after minus before: the change order amount for this item. */
  priceDeltaCents: number;
  /** cost + tax, after minus before: the job-cost budget change for this item. */
  budgetDeltaCents: number;
  /** That change by cost type (the tax on material); null when no type moved. */
  budgetDeltaByCategory: BudgetSplit | null;
}

export interface TakeoffRevision {
  /** Lines that were added, removed or changed quantity, in the bid's order, then the file's. */
  changes: TakeoffChange[];
  /** Keys whose quantity did not move. */
  unchanged: number;
  /** Per bid item whose price moved. */
  items: TakeoffItemDelta[];
  /** Sum of `items` that are in the job. */
  priceDeltaCents: number;
  costDeltaCents: number;
  /** cost + tax of the items in the job: what approving the change order adds to the budgets. */
  budgetDeltaCents: number;
  /** The categories compared (those the revised file carries). */
  categories: CostCategory[];
  /** Bid items with lines in the compared categories but no row in the file, left as bid. */
  missingItems: string[];
  /** The estimate's lines with the revision applied (for an open estimate's editor). */
  lines: EstimateLineInput[];
  notes: string[];
}

export interface TakeoffRevisionOptions {
  alternates?: Alternates;
  /** Won: the alternates the GC accepted (bid item keys); decides `inJob`. */
  accepted?: readonly string[];
  /** Remove a bid item's compared lines when the file has no rows for it at all. */
  removeMissingItems?: boolean;
}

const norm = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const lineKey = (l: EstimateLineInput) =>
  `${bidItemKey(l.bidItem)}\u0000${l.category}\u0000${norm(l.description)}\u0000${norm(l.unit)}`;

interface Group {
  first: EstimateLineInput;
  qtyMilli: number;
  costCents: number;
  unitCosts: Set<number>;
  lines: EstimateLineInput[];
}

function groupBy(lines: readonly EstimateLineInput[]): Map<string, Group> {
  const out = new Map<string, Group>();
  for (const l of lines) {
    const k = lineKey(l);
    let g = out.get(k);
    if (!g) {
      g = { first: l, qtyMilli: 0, costCents: 0, unitCosts: new Set(), lines: [] };
      out.set(k, g);
    }
    g.qtyMilli += l.quantityMilli;
    g.costCents += extendCents(l.quantityMilli, l.unitCostMicros);
    g.unitCosts.add(l.unitCostMicros);
    g.lines.push(l);
  }
  return out;
}

const dollars = (micros: number) => `$${(micros / 1_000_000).toFixed(2)}`;

/** Compares a revised takeoff (lines as the estimate import reads them) with the bid's lines. */
export function compareTakeoff(
  bid: readonly EstimateLineInput[],
  revised: readonly EstimateLineInput[],
  rates: EstimateRates,
  options: TakeoffRevisionOptions = {},
): TakeoffRevision {
  const alternates = options.alternates ?? {};
  const categories = [...new Set(revised.map((l) => l.category))];
  const compared = new Set<CostCategory>(categories);
  const fileItems = new Set(revised.map((l) => bidItemKey(l.bidItem)));
  const before = groupBy(bid);
  const after = groupBy(revised);

  const missing = new Map<string, string>();
  const isCompared = (l: EstimateLineInput) => {
    if (!compared.has(l.category)) return false;
    const item = bidItemKey(l.bidItem);
    if (fileItems.has(item)) return true;
    if (!options.removeMissingItems) {
      if (!missing.has(item)) missing.set(item, l.bidItem.trim().replace(/\s+/g, " "));
      return false;
    }
    return true;
  };

  const changes: TakeoffChange[] = [];
  const lines: EstimateLineInput[] = [];
  const emitted = new Set<string>();
  let unchanged = 0;
  for (const l of bid) {
    if (!isCompared(l)) {
      lines.push(l);
      continue;
    }
    const k = lineKey(l);
    const b = before.get(k) as Group;
    const a = after.get(k);
    if (a && a.qtyMilli === b.qtyMilli) {
      // Untouched: the bid's own lines stay exactly as they were (no re-rounding).
      lines.push(l);
      if (!emitted.has(k)) unchanged += 1;
      emitted.add(k);
      continue;
    }
    if (emitted.has(k)) continue;
    emitted.add(k);
    const flags: string[] = [];
    if (!a) {
      changes.push({
        kind: "removed",
        bidItem: b.first.bidItem,
        category: b.first.category,
        description: b.first.description,
        unit: b.first.unit,
        beforeMilli: b.qtyMilli,
        afterMilli: 0,
        unitCostMicros: b.unitCosts.size === 1 ? b.first.unitCostMicros : 0,
        costDeltaCents: -b.costCents,
        flags,
      });
      continue;
    }
    // On both sides with a new quantity: priced at the bid's unit cost.
    let unitCostMicros = b.first.unitCostMicros;
    if (b.unitCosts.size > 1) {
      unitCostMicros = b.qtyMilli > 0 ? Math.round((b.costCents * 10_000 * 1000) / b.qtyMilli) : 0;
      flags.push(
        `the bid has this line at more than one unit cost: priced at the average, ${dollars(unitCostMicros)}`,
      );
    }
    const filePrices = [...a.unitCosts].filter((u) => u > 0 && u !== unitCostMicros);
    if (filePrices.length > 0)
      flags.push(
        `the file prices it at ${dollars(filePrices[0] ?? 0)}: kept at the bid's ${dollars(unitCostMicros)}`,
      );
    const line: EstimateLineInput = {
      ...b.first,
      quantityMilli: a.qtyMilli,
      unitCostMicros,
    };
    lines.push(line);
    changes.push({
      kind: "changed",
      bidItem: b.first.bidItem,
      category: b.first.category,
      description: b.first.description,
      unit: b.first.unit,
      beforeMilli: b.qtyMilli,
      afterMilli: a.qtyMilli,
      unitCostMicros,
      costDeltaCents: extendCents(a.qtyMilli, unitCostMicros) - b.costCents,
      flags,
    });
  }
  // Only in the file: added at the file's price, each row as the file has it.
  for (const [k, a] of after) {
    if (before.has(k)) continue;
    const flags: string[] = [];
    if ([...a.unitCosts].some((u) => u === 0))
      flags.push("no unit cost in the file: price it before sending");
    const unit = a.unitCosts.size === 1 ? a.first.unitCostMicros : 0;
    if (a.unitCosts.size > 1) flags.push("the file has this line at more than one unit cost");
    for (const l of a.lines) lines.push({ ...l, bidItem: l.bidItem.slice(0, MAX_BID_ITEM_LENGTH) });
    changes.push({
      kind: "added",
      bidItem: a.first.bidItem,
      category: a.first.category,
      description: a.first.description,
      unit: a.first.unit,
      beforeMilli: 0,
      afterMilli: a.qtyMilli,
      unitCostMicros: unit,
      costDeltaCents: a.costCents,
      flags,
    });
  }

  const was = computeEstimate([...bid], rates, alternates);
  const now = computeEstimate(lines, rates, alternates);
  const accepted = new Set((options.accepted ?? []).map(bidItemKey));
  const wasBy = new Map(was.bidItems.map((b) => [bidItemKey(b.description), b]));
  const nowBy = new Map(now.bidItems.map((b) => [bidItemKey(b.description), b]));
  const keys = [...new Set([...wasBy.keys(), ...nowBy.keys()])];
  const items: TakeoffItemDelta[] = [];
  for (const k of keys) {
    const w = wasBy.get(k);
    const n = nowBy.get(k);
    const d = (f: "costCents" | "taxCents" | "markupCents" | "priceCents") =>
      (n?.[f] ?? 0) - (w?.[f] ?? 0);
    if (d("priceCents") === 0 && d("costCents") === 0) continue;
    const ref = (n ?? w) as NonNullable<typeof n>;
    items.push({
      bidItem: ref.description,
      isNew: !w,
      inJob: inJob(ref, accepted),
      costDeltaCents: d("costCents"),
      taxDeltaCents: d("taxCents"),
      markupDeltaCents: d("markupCents"),
      priceDeltaCents: d("priceCents"),
      budgetDeltaCents: d("costCents") + d("taxCents"),
      budgetDeltaByCategory: splitDelta(w ? budgetByCategory(w) : {}, n ? budgetByCategory(n) : {}),
    });
  }
  const inJobItems = items.filter((i) => i.inJob);

  const notes: string[] = [];
  if (missing.size > 0)
    notes.push(
      `${missing.size} bid item${missing.size === 1 ? " has" : "s have"} no rows in the revised file and ${missing.size === 1 ? "was" : "were"} left as bid: ${[...missing.values()].join(", ")}.`,
    );
  const other = [...new Set(bid.map((l) => l.category))].filter((c) => !compared.has(c));
  if (other.length > 0)
    notes.push(
      `Only ${categories.join(" and ")} lines are compared (the categories in the file); ${other.join(", ")} lines are left as bid, so re-price labor by hand if the change moves it.`,
    );
  const outOfJob = items.filter((i) => !i.inJob);
  if (outOfJob.length > 0)
    notes.push(
      `${outOfJob.length} alternate${outOfJob.length === 1 ? "" : "s"} not in the job changed and ${outOfJob.length === 1 ? "is" : "are"} left out of the totals: ${outOfJob.map((i) => i.bidItem).join(", ")}.`,
    );
  if (lines.length > MAX_ESTIMATE_LINES)
    notes.push(
      `The revised estimate has ${lines.length} lines, over the ${MAX_ESTIMATE_LINES} an estimate takes: drop some before saving.`,
    );
  return {
    changes,
    unchanged,
    items,
    priceDeltaCents: inJobItems.reduce((s, i) => s + i.priceDeltaCents, 0),
    costDeltaCents: inJobItems.reduce((s, i) => s + i.costDeltaCents, 0),
    budgetDeltaCents: inJobItems.reduce((s, i) => s + i.budgetDeltaCents, 0),
    categories,
    missingItems: [...missing.values()],
    lines,
    notes,
  };
}

export interface SovLineRef {
  id: string;
  itemNumber: string;
  description: string;
}

interface ChangeOrderItemBudget {
  /** The item's cost budget change, moved onto the line's budget when the change order is approved. */
  budgetCents: number | null;
  budgetSplit: BudgetSplit | null;
}

export type ChangeOrderItemInput =
  | ({ sovLineId: string; amountCents: number } & ChangeOrderItemBudget)
  | ({
      newLine: { itemNumber: string; description: string };
      amountCents: number;
    } & ChangeOrderItemBudget);

/**
 * The pending change order a won bid's revised takeoff becomes: one item per bid item in the job
 * whose price moved, on the job's schedule-of-values line of the same name (the won bid made those
 * lines from its bid items), else a new line numbered after the job's highest whole number. Items
 * with a $0 price change are left out; the change order API takes at most 100 items. Each carries
 * the item's cost budget change, split by type, for the approval to move the job's budgets.
 */
export function changeOrderItemsFromRevision(
  rev: Pick<TakeoffRevision, "items">,
  sov: readonly SovLineRef[],
): ChangeOrderItemInput[] {
  const byName = new Map<string, SovLineRef>();
  for (const l of sov) {
    const k = bidItemKey(l.description);
    if (!byName.has(k)) byName.set(k, l);
  }
  let next =
    sov.reduce((m, l) => {
      const n = /^\d+$/.test(l.itemNumber.trim()) ? Number(l.itemNumber) : 0;
      return Math.max(m, n);
    }, 0) + 1;
  const out: ChangeOrderItemInput[] = [];
  for (const i of rev.items) {
    if (!i.inJob || i.priceDeltaCents === 0) continue;
    const line = byName.get(bidItemKey(i.bidItem));
    const budget: ChangeOrderItemBudget = {
      budgetCents: i.budgetDeltaCents,
      budgetSplit: i.budgetDeltaByCategory,
    };
    if (line) out.push({ sovLineId: line.id, amountCents: i.priceDeltaCents, ...budget });
    else
      out.push({
        newLine: { itemNumber: String(next++), description: i.bidItem.slice(0, 300) },
        amountCents: i.priceDeltaCents,
        ...budget,
      });
  }
  return out.slice(0, 100);
}

/** A change order description naming what moved ("Revised takeoff: Framing +$1,204.00; ..."). */
export function revisionDescription(rev: Pick<TakeoffRevision, "items">, label: string): string {
  const parts = rev.items
    .filter((i) => i.inJob && i.priceDeltaCents !== 0)
    .map(
      (i) =>
        `${i.bidItem} ${i.priceDeltaCents > 0 ? "+" : "-"}$${(Math.abs(i.priceDeltaCents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    );
  const text = `Revised takeoff against ${label}: ${parts.join("; ")}`;
  return text.length > 500 ? `${text.slice(0, 497)}...` : text;
}
