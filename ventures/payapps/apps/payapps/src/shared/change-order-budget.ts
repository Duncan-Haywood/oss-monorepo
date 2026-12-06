// A change order's cost budget (pure): what each item adds to (or takes off) the job-cost budget of
// its schedule-of-values line, and how approving the change order moves those budgets. The price
// side of a change order moves the contract; this moves what the contractor expects to spend, so
// the job-cost report does not show the new scope as an overrun (a +$9,200 change order whose cost
// lands on a line still budgeted at the bid) or a deduct as found money.
//
// The rules, in the order a line is looked at:
// - An item with no budget change (null) leaves its line alone.
// - A line the change order made (a new SOV line) with no budget gets the change as its budget,
//   split by cost type when the item has a split.
// - An existing line with no budget is left alone and listed: there is no bid budget to move, and a
//   budget of only the change would read as the whole line's cost.
// - A line whose budget is split by cost type moves type by type when the item has a split (so the
//   split still sums to the budget); without one, the line budget moves and the difference shows as
//   "not split", as a hand-typed budget change does (src/shared/cost-type-budget.ts).
// - A move that would take the line's budget, or one of its types, below $0 is not made and is
//   listed, to be re-budgeted by hand.
// - A $0 total that moves cost between types moves a split line's types; on any other line it
//   moves nothing.
// Several items on one line add up first. Runs in the Worker and the browser.

import { COST_CATEGORIES, COST_CATEGORY_LABELS, type CostCategory } from "./job-cost";
import { formatCents, parseDollarsToCents } from "./money";

export type BudgetSplit = Partial<Record<CostCategory, number>>;

export interface ChangeOrderBudgetItem {
  sovLineId: string;
  /** The cost budget change on the item (cost with tax); null: none stated. */
  budgetCents: number | null;
  /** That change by cost type (sums to budgetCents); null: not split. */
  budgetSplit: BudgetSplit | null;
}

export interface LineBudgetNow {
  sovLineId: string;
  /** The line's budget today; null when none is set. */
  budgetCents: number | null;
  /** The line's budget by type today; null or empty when not split. */
  split: BudgetSplit | null;
}

export interface BudgetMove {
  sovLineId: string;
  beforeCents: number | null;
  afterCents: number;
  /** The line's new split, when it is split (or becomes split, for a new line). */
  split: BudgetSplit | null;
}

export type BudgetSkipReason = "no-budget" | "below-zero";

export interface BudgetSkip {
  sovLineId: string;
  changeCents: number;
  reason: BudgetSkipReason;
}

export interface BudgetPlan {
  moves: BudgetMove[];
  skipped: BudgetSkip[];
}

const hasSplit = (s: BudgetSplit | null | undefined): s is BudgetSplit =>
  !!s && COST_CATEGORIES.some((c) => s[c] !== undefined);

/** True when a split moves at least one type (a $0-total split can still move cost between types). */
const movesAType = (s: BudgetSplit | null | undefined): boolean =>
  !!s && COST_CATEGORIES.some((c) => (s[c] ?? 0) !== 0);

/**
 * True when an item changes any budget: a non-zero total, or a $0 total that moves cost between
 * types (a revised takeoff that turns material into subcontract at the same cost).
 */
export const changesBudget = (i: Pick<ChangeOrderBudgetItem, "budgetCents" | "budgetSplit">) =>
  i.budgetCents !== null && (i.budgetCents !== 0 || movesAType(i.budgetSplit));

/** A split's types added up. */
export const budgetSplitSum = (s: BudgetSplit | null | undefined): number =>
  s ? COST_CATEGORIES.reduce((sum, c) => sum + (s[c] ?? 0), 0) : 0;

/** The difference after - before by type, types with no change left out; null when none moved. */
export function splitDelta(before: BudgetSplit, after: BudgetSplit): BudgetSplit | null {
  const out: BudgetSplit = {};
  for (const c of COST_CATEGORIES) {
    const d = (after[c] ?? 0) - (before[c] ?? 0);
    if (d !== 0) out[c] = d;
  }
  return hasSplit(out) ? out : null;
}

/** The budget change of a change order: its items' changes added up (null when none is stated). */
export function changeOrderBudgetTotal(
  items: readonly Pick<ChangeOrderBudgetItem, "budgetCents">[],
): number | null {
  const stated = items.filter((i) => i.budgetCents !== null);
  return stated.length === 0 ? null : stated.reduce((s, i) => s + (i.budgetCents ?? 0), 0);
}

/**
 * The budget moves approving a change order makes. `newLines` are the ids of the lines the change
 * order itself created. Lines are returned in the order their first item appears.
 */
export function planBudgetMoves(
  items: readonly ChangeOrderBudgetItem[],
  lines: readonly LineBudgetNow[],
  newLines: ReadonlySet<string> = new Set(),
): BudgetPlan {
  const byLine = new Map<string, { cents: number; split: BudgetSplit | null; unsplit: boolean }>();
  for (const i of items) {
    if (!changesBudget(i) || i.budgetCents === null) continue;
    const acc = byLine.get(i.sovLineId) ?? { cents: 0, split: null, unsplit: false };
    acc.cents += i.budgetCents;
    if (hasSplit(i.budgetSplit)) {
      acc.split = acc.split ?? {};
      for (const c of COST_CATEGORIES) {
        const v = i.budgetSplit[c];
        if (v !== undefined) acc.split[c] = (acc.split[c] ?? 0) + v;
      }
    } else {
      // One item on the line without a split: the line's change cannot be told by type.
      acc.unsplit = true;
    }
    byLine.set(i.sovLineId, acc);
  }
  const now = new Map(lines.map((l) => [l.sovLineId, l]));
  const moves: BudgetMove[] = [];
  const skipped: BudgetSkip[] = [];
  for (const [sovLineId, change] of byLine) {
    const typed = change.unsplit ? null : change.split;
    const line = now.get(sovLineId);
    // A $0 total moves nothing unless it moves cost between the types of a split line.
    if (change.cents === 0 && !(movesAType(typed) && hasSplit(line?.split))) continue;
    const before = line?.budgetCents ?? null;
    if (before === null) {
      if (!newLines.has(sovLineId)) {
        skipped.push({ sovLineId, changeCents: change.cents, reason: "no-budget" });
        continue;
      }
      if (change.cents < 0 || (typed && COST_CATEGORIES.some((c) => (typed[c] ?? 0) < 0))) {
        skipped.push({ sovLineId, changeCents: change.cents, reason: "below-zero" });
        continue;
      }
      moves.push({ sovLineId, beforeCents: null, afterCents: change.cents, split: typed });
      continue;
    }
    const after = before + change.cents;
    if (after < 0) {
      skipped.push({ sovLineId, changeCents: change.cents, reason: "below-zero" });
      continue;
    }
    const lineSplit = line?.split;
    if (hasSplit(lineSplit) && typed) {
      const next: BudgetSplit = { ...lineSplit };
      let negative = false;
      for (const c of COST_CATEGORIES) {
        const d = typed[c];
        if (d === undefined) continue;
        const v = (next[c] ?? 0) + d;
        if (v < 0) negative = true;
        next[c] = v;
      }
      if (negative) {
        skipped.push({ sovLineId, changeCents: change.cents, reason: "below-zero" });
        continue;
      }
      // The split moved type by type; the line budget moves by the same amount, so any part of
      // the budget that was "not split" before stays not split.
      moves.push({ sovLineId, beforeCents: before, afterCents: after, split: next });
      continue;
    }
    // Not split (or the change is not): the line budget moves, its split (if any) stays as it is.
    moves.push({ sovLineId, beforeCents: before, afterCents: after, split: null });
  }
  return { moves, skipped };
}

const signedDollars = (cents: number) => `${cents < 0 ? "-" : "+"}${formatCents(Math.abs(cents))}`;

/**
 * The line the job page shows under a change order about its cost budget; null when it has none.
 * Pending: what approval will move. Approved: what it moved, and what it could not (a line with no
 * budget, or one it would take below $0, or no job costing on the plan) for re-budgeting by hand.
 */
export function changeOrderBudgetNote(co: {
  status: "pending" | "approved" | "rejected";
  budgetCents: number | null;
  budgetMovedCents: number | null;
}): string | null {
  if (co.budgetCents === null || co.budgetCents === 0) return null;
  if (co.status === "pending") return `cost budget ${signedDollars(co.budgetCents)} when approved`;
  if (co.status !== "approved") return null;
  if (co.budgetMovedCents === null)
    return `cost budget ${signedDollars(co.budgetCents)} not moved: re-budget the lines by hand`;
  if (co.budgetMovedCents === co.budgetCents)
    return `moved the cost budgets ${signedDollars(co.budgetMovedCents)}`;
  return `moved the cost budgets ${signedDollars(co.budgetMovedCents)} of ${signedDollars(co.budgetCents)}: re-budget the rest by hand`;
}

/** What a person typed on a hand-typed change order: the budget change and, optionally, by type. */
export type TypedBudget =
  | { ok: true; budgetCents: number | null; budgetSplit: BudgetSplit | null }
  | { ok: false; error: string };

/**
 * The cost budget change of a hand-typed change order item, read from the form's budget box and
 * its optional box per cost type (blank boxes are left out). With types filled and the budget box
 * blank, the budget is their sum; with both filled they must agree to the cent, so the split the
 * approval moves type by type always sums to the line's change (the API refuses one that does not).
 * Types that add to $0 are refused: approval moves nothing for a $0 change, so a move between
 * types belongs on the job-cost page.
 */
export function typedBudgetChange(
  budgetText: string,
  splitText: Partial<Record<CostCategory, string>> = {},
): TypedBudget {
  const total = budgetText.trim();
  const budget = total === "" ? null : parseDollarsToCents(total);
  if (total !== "" && budget === null)
    return {
      ok: false,
      error:
        "Enter the cost budget change in dollars (negative for a deduction), or leave it blank",
    };
  const split: BudgetSplit = {};
  for (const c of COST_CATEGORIES) {
    const t = (splitText[c] ?? "").trim();
    if (t === "") continue;
    const v = parseDollarsToCents(t);
    if (v === null)
      return {
        ok: false,
        error: `Enter the ${COST_CATEGORY_LABELS[c].toLowerCase()} budget change in dollars (negative for a deduction), or leave it blank`,
      };
    if (v !== 0) split[c] = v;
  }
  if (!hasSplit(split)) return { ok: true, budgetCents: budget, budgetSplit: null };
  const sum = budgetSplitSum(split);
  if (budget !== null && budget !== sum)
    return {
      ok: false,
      error: `The cost types add up to ${signedDollars(sum)}, not the cost budget change of ${signedDollars(budget)}: fix one, or clear the budget box to use their sum`,
    };
  if (sum === 0)
    return {
      ok: false,
      error:
        "The cost types add up to $0.00, so approving would move no budget: move budget between types on the job-cost page instead",
    };
  return { ok: true, budgetCents: sum, budgetSplit: split };
}
