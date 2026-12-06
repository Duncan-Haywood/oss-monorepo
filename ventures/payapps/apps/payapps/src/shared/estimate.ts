// Estimates (bids): what a subcontractor works out before the job exists. Cost lines (a quantity, a
// unit and a unit cost, in one of the job-cost categories) roll up into bid items, the items the GC
// sees on the proposal and that become the job's schedule of values when the bid is won. Markup is
// set per category (labor is often marked up more than material), and sales tax, when the
// contractor pays it on materials, is added to material cost before its markup.
//
// The math is pure and exact: quantities in thousandths, unit costs in millionths of a dollar (the
// same units as unit-price lines, src/shared/unit-price.ts), cents everywhere after the extension.
// Rounding is done once per bid item and category, so the proposal total is exactly the sum of its
// items, and each item's price is exactly its cost plus tax plus markup as printed.
//
// Alternates (part 2): a bid item can be an add alternate (priced on the proposal but left out of the
// base bid, added if the GC accepts it) or a deduct alternate (in the base bid, taken out if the GC
// accepts the deduction: "omit the generator, deduct $X"). A substitution is a deduct of the base item
// plus an add of its replacement. Alternates share one numbering (Alternate No. 1, 2, ..) in order of
// first appearance; the totals are the base bid's. When the bid is won, the accepted alternates decide
// which items become the job's schedule of values, and the contract sum is exactly what they add up to.
import { COST_CATEGORIES, type CostCategory, mulDivRound } from "./job-cost";
import { formatCents, MAX_CENTS } from "./money";
import { vendorKey } from "./sub-certificates";
import { extendCents } from "./unit-price";

export const ESTIMATE_STATUSES = ["draft", "sent", "won", "lost"] as const;
export type EstimateStatus = (typeof ESTIMATE_STATUSES)[number];

export const ALTERNATE_KINDS = ["add", "deduct"] as const;
export type AlternateKind = (typeof ALTERNATE_KINDS)[number];
export const ALTERNATE_KIND_LABELS: Record<AlternateKind, string> = {
  add: "Add alternate",
  deduct: "Deduct alternate",
};
/** Bid item key (bidItemKey) to its alternate kind; an item not in it is part of the base bid. */
export type Alternates = Record<string, AlternateKind>;

export const ESTIMATE_STATUS_LABELS: Record<EstimateStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  won: "Won",
  lost: "Lost",
};

/** Lines in one estimate; a large commercial bid breakdown runs to a few hundred. */
export const MAX_ESTIMATE_LINES = 1_000;
/** Bid items in one estimate (they become schedule-of-values lines, which a bulk add caps at 500). */
export const MAX_BID_ITEMS = 500;
export const MAX_BID_ITEM_LENGTH = 300;
/** Largest markup accepted: 500% (a small service line can be marked up more than 100%). */
export const MAX_MARKUP_BPS = 50_000;

const BPS = 10_000;

export interface EstimateLineInput {
  /** The bid item (proposal line, later the SOV line) this cost rolls into, e.g. "Ductwork". */
  bidItem: string;
  category: CostCategory;
  description: string;
  /** Thousandths (12.5 is 12500). */
  quantityMilli: number;
  unit: string | null;
  /** Millionths of a dollar a unit ($0.875 is 875000). */
  unitCostMicros: number;
  /**
   * Whose quote the line carries: the sub on a subcontract line ("Acme Insulation"), the supplier on
   * a material or equipment line ("ABC Supply", "Sunbelt Rentals"). Kept only on those categories;
   * when the bid is won each sub's quote becomes a subcontract on the job and each supplier's a
   * purchase order.
   */
  vendor?: string | null;
}

export type MarkupBps = Record<CostCategory, number>;

export interface EstimateRates {
  markupBps: MarkupBps;
  /** Sales tax the contractor pays on materials, added to material cost (0 when none). */
  materialTaxBps: number;
}

export interface BidItemTotal {
  /**
   * Base-bid items (deduct alternates included) are 1..n in order of first appearance; an add
   * alternate is "Alt 2" for Alternate No. 2. Won, the job's SOV lines are renumbered 1..m.
   */
  itemNumber: string;
  /** null: part of the base bid only. */
  alternate: AlternateKind | null;
  /** Alternate No. (1..k across adds and deducts), or null. */
  alternateNumber: number | null;
  description: string;
  lineCount: number;
  /** Direct cost by category, before tax and markup. */
  costByCategory: Record<CostCategory, number>;
  costCents: number;
  taxCents: number;
  markupCents: number;
  /** cost + tax + markup: the price on the proposal. */
  priceCents: number;
}

/** The base bid (add alternates left out, deduct alternates in). */
export interface EstimateTotals {
  costByCategory: Record<CostCategory, number>;
  costCents: number;
  taxCents: number;
  markupCents: number;
  priceCents: number;
  /** (price − cost − tax) / price, in basis points; null when the price is 0. */
  marginBps: number | null;
  /** Sum of the add alternates' prices (what accepting all of them adds), and of the deducts'. */
  addAlternatesCents: number;
  deductAlternatesCents: number;
}

export interface EstimateResult {
  /** Each line's extended cost, in input order. */
  lineCostCents: number[];
  bidItems: BidItemTotal[];
  totals: EstimateTotals;
}

const zeroByCategory = (): Record<CostCategory, number> =>
  Object.fromEntries(COST_CATEGORIES.map((c) => [c, 0])) as Record<CostCategory, number>;

/** The key two lines share when they belong to the same bid item: case and spacing ignored. */
export const bidItemKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function computeEstimate(
  lines: EstimateLineInput[],
  rates: EstimateRates,
  alternates: Alternates = {},
): EstimateResult {
  const lineCostCents = lines.map((l) => extendCents(l.quantityMilli, l.unitCostMicros));
  const items = new Map<
    string,
    { key: string; description: string; cost: Record<CostCategory, number>; n: number }
  >();
  lines.forEach((l, i) => {
    const key = bidItemKey(l.bidItem);
    let item = items.get(key);
    if (!item) {
      item = {
        key,
        description: l.bidItem.trim().replace(/\s+/g, " "),
        cost: zeroByCategory(),
        n: 0,
      };
      items.set(key, item);
    }
    item.cost[l.category] += lineCostCents[i] ?? 0;
    item.n += 1;
  });

  const totals: EstimateTotals = {
    costByCategory: zeroByCategory(),
    costCents: 0,
    taxCents: 0,
    markupCents: 0,
    priceCents: 0,
    marginBps: null,
    addAlternatesCents: 0,
    deductAlternatesCents: 0,
  };
  const bidItems: BidItemTotal[] = [];
  let n = 0;
  let alt = 0;
  for (const item of items.values()) {
    const kind = Object.hasOwn(alternates, item.key) ? (alternates[item.key] ?? null) : null;
    if (kind) alt += 1;
    if (kind !== "add") n += 1;
    let cost = 0;
    let markup = 0;
    const tax = mulDivRound(item.cost.material, rates.materialTaxBps, BPS);
    for (const c of COST_CATEGORIES) {
      const base = item.cost[c] + (c === "material" ? tax : 0);
      cost += item.cost[c];
      markup += mulDivRound(base, rates.markupBps[c] ?? 0, BPS);
    }
    const price = cost + tax + markup;
    bidItems.push({
      itemNumber: kind === "add" ? `Alt ${alt}` : String(n),
      alternate: kind,
      alternateNumber: kind ? alt : null,
      description: item.description,
      lineCount: item.n,
      costByCategory: item.cost,
      costCents: cost,
      taxCents: tax,
      markupCents: markup,
      priceCents: price,
    });
    if (kind === "add") {
      totals.addAlternatesCents += price;
      continue;
    }
    if (kind === "deduct") totals.deductAlternatesCents += price;
    for (const c of COST_CATEGORIES) totals.costByCategory[c] += item.cost[c];
    totals.costCents += cost;
    totals.taxCents += tax;
    totals.markupCents += markup;
    totals.priceCents += price;
  }
  totals.marginBps =
    totals.priceCents === 0 ? null : mulDivRound(totals.markupCents, BPS, totals.priceCents);
  return { lineCostCents, bidItems, totals };
}

/** The schedule of values and cost budgets a won estimate starts the job with. */
export interface JobFromEstimate {
  contractSumCents: number;
  lines: {
    itemNumber: string;
    description: string;
    originalCents: number;
    budgetCents: number;
    /** The budget by cost type: the item's cost in each category, the material tax on material. */
    budgetByCategory: Partial<Record<CostCategory, number>>;
  }[];
}

/** A bid item's cost by category with the material sales tax on material; types with none left out. */
export function budgetByCategory(b: BidItemTotal): Partial<Record<CostCategory, number>> {
  const out: Partial<Record<CostCategory, number>> = {};
  for (const c of COST_CATEGORIES) {
    const v = b.costByCategory[c] + (c === "material" ? b.taxCents : 0);
    if (v !== 0) out[c] = v;
  }
  return out;
}

/** Whether a bid item is in the job when the GC accepted the alternates named (bid item keys). */
export function inJob(b: BidItemTotal, accepted: ReadonlySet<string>): boolean {
  const on = accepted.has(bidItemKey(b.description));
  if (b.alternate === "add") return on;
  if (b.alternate === "deduct") return !on;
  return true;
}

/**
 * The job a won estimate becomes: one schedule-of-values line per bid item in it (the base bid, less
 * the deduct alternates accepted, plus the add alternates accepted), numbered 1..m, at its price; the
 * item's cost (with tax: what the contractor expects to spend) as that line's job-cost budget, split
 * by cost type the way it was bid. The contract sum is exactly the sum of those lines.
 */
export function jobFromEstimate(result: EstimateResult, accepted: string[] = []): JobFromEstimate {
  const on = new Set(accepted.map(bidItemKey));
  const lines = result.bidItems
    .filter((b) => inJob(b, on))
    .map((b, i) => ({
      itemNumber: String(i + 1),
      description: b.description.slice(0, MAX_BID_ITEM_LENGTH),
      originalCents: b.priceCents,
      budgetCents: b.costCents + b.taxCents,
      budgetByCategory: budgetByCategory(b),
    }));
  return { contractSumCents: lines.reduce((s, l) => s + l.originalCents, 0), lines };
}

/** Longest sub or supplier name kept on a line (the job-cost commitment takes the same). */
export const MAX_VENDOR_LENGTH = 200;

/** The categories whose lines name a vendor: the sub on a subcontract, the supplier on the rest. */
export const VENDOR_CATEGORIES: readonly CostCategory[] = ["subcontract", "material", "equipment"];

/**
 * The sub or supplier named on a line, trimmed and single-spaced; null for a blank name or a line
 * whose category names none (labor, other).
 */
export function lineVendor(l: Pick<EstimateLineInput, "category" | "vendor">): string | null {
  if (!VENDOR_CATEGORIES.includes(l.category)) return null;
  const v = (l.vendor ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_VENDOR_LENGTH);
  return v === "" ? null : v;
}

/**
 * The spelling a bid line's sub or supplier is written with on the job: the company's own spelling
 * when the name is one already on its jobs' commitments ("ABC Supply, Inc." typed on the bid, "ABC
 * Supply" on last year's purchase orders), else the first spelling the bid uses. Names match on
 * `vendorKey` (case, punctuation, "&" and company suffixes such as "Inc." and "L.L.C." ignored), so
 * two spellings of one company make one commitment, and the job-cost page, the lower-tier waivers
 * and the certificate gaps (all keyed by the commitment's vendor) see one company. `known` is in
 * preference order: the first spelling of a key wins.
 */
export function vendorSpeller(known: readonly string[] = []): (name: string) => {
  key: string;
  name: string;
} {
  const spelling = new Map<string, string>();
  const put = (n: string) => {
    const name = n.trim().replace(/\s+/g, " ").slice(0, MAX_VENDOR_LENGTH);
    const key = vendorKey(name) || name.toLowerCase();
    if (name && !spelling.has(key)) spelling.set(key, name);
  };
  for (const k of known) put(k);
  return (n) => {
    const name = n.trim().replace(/\s+/g, " ").slice(0, MAX_VENDOR_LENGTH);
    const key = vendorKey(name) || name.toLowerCase();
    put(name);
    return { key, name: spelling.get(key) ?? name };
  };
}

/**
 * The company's own spelling of a typed sub or supplier when it differs from what was typed ("ABC
 * Supply" for "abc supply, inc."), else null: the editor says the won job will use it.
 */
export function knownSpelling(typed: string, known: readonly string[]): string | null {
  const name = typed.trim().replace(/\s+/g, " ");
  if (!name) return null;
  const key = vendorKey(name);
  if (!key) return null;
  const hit = known.find((k) => vendorKey(k) === key);
  return hit && hit.trim().replace(/\s+/g, " ") !== name ? hit.trim() : null;
}

/**
 * The bid's lines with each sub or supplier rewritten to the company's own spelling (`knownSpelling`),
 * and how many lines changed. With `onlyKey` (a `vendorKey`), only the lines naming that company move:
 * the editor's "Use that name on this bid" under one line. Lines outside `VENDOR_CATEGORIES`, a blank
 * name, a name new to the company and one already spelled the company's way are left as they are.
 * Only the vendor moves, so no amount does.
 */
export function withKnownSpellings<T extends { category: CostCategory; vendor?: string | null }>(
  rows: readonly T[],
  known: readonly string[],
  onlyKey?: string,
): { rows: T[]; changed: number } {
  let changed = 0;
  const out = rows.map((r) => {
    if (!VENDOR_CATEGORIES.includes(r.category)) return r;
    const typed = r.vendor ?? "";
    if (onlyKey !== undefined && vendorKey(typed) !== onlyKey) return r;
    const as = knownSpelling(typed, known);
    if (!as) return r;
    changed += 1;
    return { ...r, vendor: as };
  });
  return { rows: out, changed };
}

/** A sub's quote carried to the won job as a lower-tier subcontract (a job-cost commitment). */
export interface SubcontractFromEstimate {
  /** Index into JobFromEstimate.lines: the schedule-of-values line the subcontract is on. */
  jobLine: number;
  vendor: string;
  /** The sum of that sub's subcontract lines in the bid item, as bid: cost, no markup. */
  amountCents: number;
  /** The quoted lines' descriptions, joined, at most 300 characters. */
  description: string | null;
}

/**
 * The subcontracts a won estimate starts the job with: one per bid item in the job and sub named on
 * its subcontract lines (names matched by `vendorSpeller`: a spelling in `knownVendors`, the names
 * already on the company's commitments, wins, else the bid's first), for the sum of those lines' cost. Lines with no sub, other categories, items left out of the job and quotes that
 * total $0 make none. In the order the lines are written.
 */
export function subcontractsFromEstimate(
  lines: EstimateLineInput[],
  result: EstimateResult,
  accepted: string[] = [],
  knownVendors: readonly string[] = [],
): SubcontractFromEstimate[] {
  const spell = vendorSpeller(knownVendors);
  const on = new Set(accepted.map(bidItemKey));
  const jobLine = new Map<string, number>();
  result.bidItems
    .filter((b) => inJob(b, on))
    .forEach((b, i) => {
      jobLine.set(bidItemKey(b.description), i);
    });
  const out = new Map<string, SubcontractFromEstimate & { parts: string[] }>();
  lines.forEach((l, i) => {
    if (l.category !== "subcontract") return;
    const typed = lineVendor(l);
    if (!typed) return;
    const line = jobLine.get(bidItemKey(l.bidItem));
    if (line === undefined) return;
    const { key: vk, name: vendor } = spell(typed);
    const key = `${line}\u0000${vk}`;
    let s = out.get(key);
    if (!s) {
      s = { jobLine: line, vendor, amountCents: 0, description: null, parts: [] };
      out.set(key, s);
    }
    s.amountCents += result.lineCostCents[i] ?? 0;
    const d = l.description.trim();
    if (d && !s.parts.includes(d)) s.parts.push(d);
  });
  return [...out.values()]
    .filter((s) => s.amountCents > 0)
    .map(({ parts, ...s }) => ({ ...s, description: joinDescriptions(parts) }));
}

/** A supplier's quote carried to the won job as a purchase order (a job-cost commitment). */
export interface PurchaseOrderFromEstimate {
  /** Index into JobFromEstimate.lines: the schedule-of-values line the order is on. */
  jobLine: number;
  vendor: string;
  /** material or equipment: the order's cost type (one supplier with both makes two orders). */
  category: "material" | "equipment";
  /**
   * The sum of that supplier's lines in the bid item and category, as bid (cost, no markup), plus on
   * material its share of the item's sales tax: the item's tax × this order's cost / the item's
   * material cost, rounded down, so the orders on an item never pass the tax the bid carried.
   */
  amountCents: number;
  /** Of amountCents, the sales tax. */
  taxCents: number;
  /** The quoted lines' descriptions, joined, at most 300 characters. */
  description: string | null;
}

function joinDescriptions(parts: string[]): string | null {
  const joined = parts.join("; ");
  return joined === "" ? null : joined.length > 300 ? `${joined.slice(0, 299)}…` : joined;
}

/**
 * The purchase orders a won estimate starts the job with: one per bid item in the job, supplier
 * named on its material or equipment lines (matched by `vendorSpeller`, as for subcontracts) and
 * category, for the sum of those lines' cost and, on material, the share of the item's sales tax.
 * Lines with no supplier, items left out of the job and quotes that total $0 make none. In the order
 * the lines are written.
 */
export function purchaseOrdersFromEstimate(
  lines: EstimateLineInput[],
  result: EstimateResult,
  accepted: string[] = [],
  knownVendors: readonly string[] = [],
): PurchaseOrderFromEstimate[] {
  const spell = vendorSpeller(knownVendors);
  const on = new Set(accepted.map(bidItemKey));
  const jobLine = new Map<string, number>();
  const item = new Map<number, BidItemTotal>();
  result.bidItems
    .filter((b) => inJob(b, on))
    .forEach((b, i) => {
      jobLine.set(bidItemKey(b.description), i);
      item.set(i, b);
    });
  const out = new Map<
    string,
    Omit<PurchaseOrderFromEstimate, "description"> & { parts: string[] }
  >();
  // Each job line's material bought, before any credit line nets it down: the tax is shared out
  // against this, so the orders' shares never add up to more than the item's tax.
  const bought = new Map<number, number>();
  lines.forEach((l, i) => {
    const line = jobLine.get(bidItemKey(l.bidItem));
    const cost = result.lineCostCents[i] ?? 0;
    if (l.category === "material" && line !== undefined && cost > 0)
      bought.set(line, (bought.get(line) ?? 0) + cost);
  });
  lines.forEach((l, i) => {
    if (l.category !== "material" && l.category !== "equipment") return;
    const typed = lineVendor(l);
    if (!typed) return;
    const line = jobLine.get(bidItemKey(l.bidItem));
    if (line === undefined) return;
    const { key: vk, name: vendor } = spell(typed);
    const key = `${line}\u0000${l.category}\u0000${vk}`;
    let po = out.get(key);
    if (!po) {
      po = { jobLine: line, vendor, category: l.category, amountCents: 0, taxCents: 0, parts: [] };
      out.set(key, po);
    }
    po.amountCents += result.lineCostCents[i] ?? 0;
    const d = l.description.trim();
    if (d && !po.parts.includes(d)) po.parts.push(d);
  });
  return [...out.values()]
    .filter((po) => po.amountCents > 0)
    .map(({ parts, ...po }) => {
      const b = item.get(po.jobLine);
      const material = Math.max(b?.costByCategory.material ?? 0, bought.get(po.jobLine) ?? 0);
      // Exact integer share, rounded down (BigInt: cents × cents can pass 2^53).
      const tax =
        po.category === "material" && b && b.taxCents > 0 && material > 0
          ? Number((BigInt(b.taxCents) * BigInt(po.amountCents)) / BigInt(material))
          : 0;
      return {
        ...po,
        amountCents: po.amountCents + tax,
        taxCents: tax,
        description: joinDescriptions(parts),
      };
    });
}

/**
 * Why an estimate cannot become a job yet, or [] when it can. `accepted` names the alternates the GC
 * accepted (bid item descriptions or keys); left out, none are, which is the base bid.
 */
export function winProblems(result: EstimateResult, accepted: string[] = []): string[] {
  const out: string[] = [];
  if (result.bidItems.length === 0) out.push("Add at least one cost line before marking it won.");
  const alternates = new Set(
    result.bidItems.filter((b) => b.alternate).map((b) => bidItemKey(b.description)),
  );
  for (const a of accepted) {
    if (!alternates.has(bidItemKey(a))) out.push(`"${a}" is not an alternate on this estimate.`);
  }
  if (result.bidItems.length > 0 && result.bidItems.every((b) => b.alternate === "add"))
    out.push("The base bid is empty: make at least one bid item part of it.");
  const job = jobFromEstimate(result, accepted);
  // Each bid item becomes a schedule-of-values line, which takes at most MAX_CENTS.
  for (const l of job.lines)
    if (l.originalCents > MAX_CENTS)
      out.push(
        `"${l.description}" is priced over ${formatCents(MAX_CENTS)}, more than a schedule-of-values line takes; split it.`,
      );
  if (job.lines.length > MAX_BID_ITEMS)
    out.push(`A job takes at most ${MAX_BID_ITEMS} schedule-of-values lines; combine bid items.`);
  if (result.bidItems.length > 0 && job.contractSumCents <= 0)
    out.push(
      accepted.length
        ? "With those alternates the job totals $0."
        : "The estimate totals $0; enter unit costs first.",
    );
  for (const b of result.bidItems) {
    if (b.priceCents < 0) out.push(`Bid item "${b.description}" is below $0.`);
  }
  return out;
}

/** The alternates that name a bid item in these lines (by key), so a renamed item's is dropped. */
export function alternatesFor(lines: EstimateLineInput[], alternates: Alternates): Alternates {
  const keys = new Set(lines.map((l) => bidItemKey(l.bidItem)));
  const out: Alternates = {};
  for (const [k, kind] of Object.entries(alternates)) if (keys.has(k)) out[k] = kind;
  return out;
}

/** Problems with a set of lines before they are saved, or [] when there are none. */
export function lineProblems(lines: EstimateLineInput[]): string[] {
  const out: string[] = [];
  if (lines.length > MAX_ESTIMATE_LINES)
    out.push(`An estimate takes at most ${MAX_ESTIMATE_LINES} lines.`);
  const keys = new Set(lines.map((l) => bidItemKey(l.bidItem)));
  if (keys.size > MAX_BID_ITEMS)
    out.push(`An estimate takes at most ${MAX_BID_ITEMS} bid items; combine some.`);
  lines.forEach((l, i) => {
    if (!bidItemKey(l.bidItem)) out.push(`Line ${i + 1}: name its bid item.`);
    if (l.quantityMilli < 0) out.push(`Line ${i + 1}: the quantity is below 0.`);
    // The schema takes a quantity to 10^9 and a unit cost to $10M, whose product passes 2^53 cents
    // (every total would lose digits) and no SOV line could hold it: a typo, so ask.
    if (extendCents(l.quantityMilli, l.unitCostMicros) > MAX_CENTS)
      out.push(
        `Line ${i + 1}: quantity × unit cost is over ${formatCents(MAX_CENTS)}; check the quantity and unit cost.`,
      );
  });
  return out;
}

/** "EST-0007" */
export const estimateLabel = (n: number) => `EST-${String(n).padStart(4, "0")}`;

/** Days a proposal is open for acceptance by default (the PDF prints the date it lapses). */
export const DEFAULT_VALID_DAYS = 30;
