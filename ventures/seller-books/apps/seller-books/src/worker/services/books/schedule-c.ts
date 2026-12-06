// Schedule C (Form 1040) WORKSHEET for one calendar year. It gathers the seller's own numbers onto the
// lines where resellers commonly report them, so the seller or their preparer can check and copy them.
// It is not a tax return, not a filing and not tax advice: line placement (e.g. postage under "Other
// expenses", ad fees under "Advertising") is a convention the preparer may change.
//
// Other expenses (postage, subscriptions, small equipment) are listed in Part V, totalled on line 48 and carried
// to line 27b on the 2025 and later forms; line 27a is now the energy efficient commercial buildings deduction
// (Form 7205). The 2024 and earlier forms had them the other way round (27a other expenses, 27b the building
// deduction), so the line printed follows the worksheet's year (`otherExpensesLine`). The `27b:` bucket keys
// are internal names only. Source: Instructions for Schedule C (2025), "What's New"; the 2024, 2025 and 2026 forms.
//
// Cost of goods sold uses Part III with the seller's own inventory records (specific identification, at
// cost): 35 opening inventory + 36 purchases (less items withdrawn for personal use) + 38 materials and
// supplies + 39 other costs − 41 closing inventory = 42 COGS. Lines 38 and 39 are what the seller put into
// items after buying them (Add to cost), each amount in the year it is dated; line 37 (cost of labor) is not
// built: a one-person shop's own time is not a cost (Publication 334). Line 35 is last year's line 41: when the seller has entered the figure from the
// return they filed, that figure is line 35 and the books' own count on December 31 is shown beside it, with
// a warning when they differ (a return's opening inventory has to match the prior closing inventory, and
// the gap would otherwise pass unnoticed into line 42).
//
// Line 30 (business use of the home) is the simplified method only, from the seller's own figures: $5 a
// square foot, at most 300 square feet in any month, averaged over the 12 months (a month counts only with
// 15 or more days of business use), and never more than line 29, with no carryover (Rev. Proc. 2013-13;
// IRS "Simplified Option for Home Office Deduction"; Publication 587, "Simplified Amount"). Whether the
// space qualifies is the seller's or their preparer's call. With `regular` saved on the year's entry, line 30
// is Form 8829's line 36 instead (form-8829.ts, the regular method), and the simplified figure for the same
// space is shown beside it so the seller can see which is larger.
//
// Line 41 counts every item still marked in stock. A sale with no item linked (or fewer items than units
// sold) took something out of stock that the books still count, unless what it sold was never entered as an
// item. The worksheet cannot tell which, so it never moves the figure: it names the sales and the items that
// could have been the ones sold (in stock at the end of the period, bought on or before the last such sale),
// whose cost is the most line 41 can be overstated by (and line 42 understated).
//
// Donations (IRS Publication 526, "Inventory"): an item written off as donated stays out of line 41 like any
// write-off, so its cost is in line 42. Publication 526 allows a charitable deduction for donated stock only
// when it was in opening inventory, "the smaller of its FMV on the day you contributed it or its basis", and
// then "You must remove the amount of your charitable contribution deduction from your opening inventory";
// stock bought and donated the same year has a basis of zero for the deduction. Whether to take it on
// Schedule A depends on whether the seller itemizes, which the books cannot know, so the worksheet never
// moves line 35: it lists each donation with the most Schedule A can take, and says the cost counts once.
//
// Equipment (a camera, a label printer, shelving, a laptop: kept and used, not sold) is split by price. A
// purchase of $2,500 or less goes on line 27b as its own row, the amount a taxpayer without an applicable
// financial statement may deduct at once under the de minimis safe harbor (Treas. Reg. 1.263(a)-1(f);
// $2,500 per invoice or item since 2016, IRS Notice 2015-82), which needs an election statement with each
// year's return. A purchase over it is depreciated, or expensed by election (section 179, bonus
// depreciation), on Form 4562, whose result is line 13. Given the purchases with the seller's choices
// (`equipmentAssets`, depreciation.ts), the worksheet works out line 13 for every year's equipment still
// being depreciated and counts it in lines 28 to 31; without them, line 13 stays blank and names the
// purchases, lines 28 to 31 leave them out, and a warning says so. Each
// expense row is taken as one item; a row that adds up several items on one invoice may be split by the
// preparer.
import type { ExpenseCategory } from "@shared/enums";
import {
  describeMileagePricing,
  type PricedMileage,
  priceMileage,
} from "@shared/reference/mileage-rates";
import {
  type StartupCostsInput,
  type StartupCostsYear,
  startupCostsForYear,
} from "@shared/startup-costs";
import { type DepAsset, type DepResult, depreciationForYear } from "./depreciation";
import { type Form8829Input, type Form8829Result, form8829 } from "./form-8829";

export interface ScInput {
  year: number;
  sales: {
    kind: "order" | "refund";
    date: string;
    itemCents: number;
    shippingChargedCents: number;
    refundCents: number;
    shippingLabelCents: number;
    fees: { kind: string; amountCents: number }[];
    /**
     * Cost of the linked items; null = an order with no item linked. Omitted (undefined) = the caller does
     * not track links, and the unlinked-sales check is skipped.
     */
    cogsCents?: number | null;
    /** Units of a linked order left without an item (an order for three with one item linked: 2). */
    unitsWithoutCost?: number;
  }[];
  charges: { date: string; kind: string; amountCents: number }[];
  expenses: { date: string; category: ExpenseCategory; amountCents: number }[];
  items: {
    acquiredDate: string;
    costCents: number;
    /**
     * Parts of `costCents` added after the purchase ("Add to cost"): materials and supplies (line 38) and other
     * costs such as hauling (line 39); omitted = 0. The dated part of each is in `additions`, counted in the year
     * of each date; the rest (added before amounts were dated) counts in the year the item was bought.
     */
    materialsCents?: number;
    otherCostsCents?: number;
    /**
     * Each amount added, dated (it is already in `costCents` and in the totals above). An item on hand on a day
     * before an addition's date is counted without it. Omitted = none.
     */
    additions?: CostAddition[];
    status: string;
    disposedDate: string | null;
    /**
     * Set when the item is a copy of a sold item that came back on a refund: it is on hand from that date
     * (its `acquiredDate`) but was bought before, so it is not a purchase (line 36). Its cost was in cost of
     * goods sold when it sold; being on hand again at year end takes it back out through line 41.
     */
    returnSaleId?: string | null;
    /** For the donations list: the item's name and SKU. */
    title?: string;
    sku?: string | null;
    /** Set on a written-off item that was donated: its fair market value that day. */
    donatedValueCents?: number | null;
    /**
     * Set on a written-off item that went back to the store in a later year than it was bought: the refund.
     * It lowers line 36 in the year of `disposedDate` (Publication 334, "Reduce your purchases by any returns").
     */
    storeRefundCents?: number | null;
  }[];
  /** Lot cost not carried by any item (counted as a purchase so it is not lost; flagged). */
  unallocatedLots: { acquiredDate: string; cents: number }[];
  businessMiles: number;
  /**
   * Cents per mile the seller typed in to use for every trip; null = price each trip at the IRS rate in force on
   * its date (`mileage` below). Without `mileage`, null leaves line 9 blank (callers that only count miles).
   */
  mileageRateCents: number | null;
  /** Each trip's date and counted miles (a round trip twice), for line 9 by the IRS rate on its date. */
  mileage?: { date: string; miles: number }[];
  /**
   * Last day counted (YYYY-MM-DD, inside `year`): the year to date, with closing inventory on that day.
   * The quarterly estimated-tax periods (Form 2210 Schedule AI) use it. Omitted = December 31.
   */
  through?: string;
  /** Business use of the home for line 30 (simplified method); omitted or null = not entered. */
  homeOffice?: HomeOfficeInput | null;
  /**
   * Line 41 of the return the seller filed for the year before, as they typed it in; omitted or null = not
   * entered, and line 35 comes from the books alone.
   */
  filedOpeningCents?: number | null;
  /**
   * Every equipment purchase over the de minimis limit, of any year, with the seller's depreciation choice
   * (depreciation.ts). Given = line 13 is worked out and counted in lines 28 to 31; omitted = line 13 is left
   * blank and those purchases are named, as before the Form 4562 helper.
   */
  equipmentAssets?: DepAsset[];
  /**
   * Business startup costs paid before the business began (section 195; not stock, not equipment), with the
   * day it began. Given = the first year's deduction and each year's amortization are Part V rows (line 27b
   * from the 2025 form, 27a before it; startup-costs.ts); omitted or null = none.
   */
  startupCosts?: StartupCostsInput | null;
}

export interface CostAddition {
  date: string;
  kind: "materials" | "other";
  amountCents: number;
}

/** An item's cost on `date`: its cost less any dated addition after that day. */
export function costOnDate(it: { costCents: number; additions?: CostAddition[] }, date: string) {
  let c = it.costCents;
  for (const a of it.additions ?? []) if (a.date > date) c -= a.amountCents;
  return c;
}

export interface HomeOfficeInput {
  /** Square feet used for the business. */
  officeSqft: number;
  /** Square feet of the whole home, shown as line 30 (a); null = not entered. */
  homeSqft: number | null;
  /** Months (1 = January) with 15 or more days of business use. */
  months: number[];
  /** Set = line 30 by the regular method (Form 8829), which needs `homeSqft`; omitted or null = simplified. */
  regular?: Form8829Input | null;
}

/** Simplified method: $5 a square foot (Rev. Proc. 2013-13). */
export const HOME_OFFICE_RATE_CENTS = 500;
/** At most 300 square feet count in any one month. */
export const HOME_OFFICE_MAX_SQFT = 300;

export interface HomeOfficeResult {
  /** Square feet counted per month (the business area, at most 300). */
  allowedSqft: number;
  monthsCounted: number;
  /** Before the line 29 limit. */
  fullCents: number;
  /** Line 30: the smaller of fullCents and line 29 (never below zero). */
  cents: number;
  /** What the limit cut, which the simplified method does not carry forward. */
  disallowedCents: number;
  warnings: string[];
}

/** Line 30 by the simplified method, limited by `line29Cents` (tentative profit). */
export function homeOfficeLine30(ho: HomeOfficeInput, line29Cents: number): HomeOfficeResult {
  const warnings: string[] = [];
  const months = new Set(ho.months.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12));
  const office = Math.max(0, Math.floor(ho.officeSqft));
  const allowedSqft = Math.min(office, HOME_OFFICE_MAX_SQFT);
  if (office > HOME_OFFICE_MAX_SQFT) {
    warnings.push(
      `Only ${HOME_OFFICE_MAX_SQFT} of the ${office} business square feet count under the simplified method.`,
    );
  }
  if (ho.homeSqft != null && office > ho.homeSqft) {
    warnings.push("The business area entered is larger than the whole home; check both figures.");
  }
  // The average monthly allowable square footage (each month's, summed, over 12) times the rate.
  const fullCents = Math.round((allowedSqft * months.size * HOME_OFFICE_RATE_CENTS) / 12);
  const cents = Math.min(fullCents, Math.max(0, line29Cents));
  if (cents < fullCents) {
    warnings.push(
      `Line 30 is limited to line 29: ${usd(fullCents - cents)} of the simplified home office amount is not deductible this year, and the simplified method does not carry it forward.`,
    );
  }
  return {
    allowedSqft,
    monthsCounted: months.size,
    fullCents,
    cents,
    disallowedCents: fullCents - cents,
    warnings,
  };
}

export interface ScLine {
  line: string;
  label: string;
  amountCents: number | null;
  note?: string;
}

export interface ScWorksheet {
  year: number;
  disclaimer: string;
  lines: ScLine[];
  partIII: ScLine[];
  otherExpenses: ScLine[];
  warnings: string[];
  /** Line 35's two sources: the books' count on December 31 of the year before, and the filed figure. */
  openingInventory: { booksCents: number; filedCents: number | null };
  /**
   * Orders in the period with no item (or too few items) linked, and the items in line 41 that could be what
   * they sold. Null when every order is linked or the caller does not track links.
   */
  unlinkedSales: UnlinkedSales | null;
  /** How line 9 was priced (miles per rate, miles with no rate); null when the caller gave no trips. */
  mileagePricing: PricedMileage | null;
  /** Equipment on line 27b and left for Form 4562; null when there is none and nothing looks like it. */
  equipment: EquipmentSummary | null;
  /** Form 4562 worked out for line 13; null when the caller gave no `equipmentAssets` or there is nothing. */
  depreciation: DepResult | null;
  /** Items written off as donated in the period (Publication 526); null when there are none. */
  donations: Donations | null;
  /** Startup costs counted this year (section 195); null when none were entered or none fall in the year. */
  startupCosts?: StartupCostsYear | null;
  /** Form 8829 when line 30 is by the regular method, with the simplified figure for the same space. */
  form8829?: (Form8829Result & { simplifiedCents: number }) | null;
}

export interface Donation {
  title: string;
  sku: string | null;
  acquiredDate: string;
  donatedDate: string;
  costCents: number;
  valueCents: number;
  /** On hand on December 31 of the year before, so Publication 526's opening-inventory rule applies. */
  fromOpening: boolean;
  /** The most a charitable deduction can be: the smaller of value and cost from opening inventory, else 0. */
  deductibleCents: number;
}

export interface Donations {
  items: Donation[];
  /** Cost of every donated item, all of it in line 42 as the worksheet stands. */
  costCents: number;
  /** Cost of the donations from opening inventory. */
  openingCostCents: number;
  /** The sum of `deductibleCents`: what line 35 drops by if all of it is claimed on Schedule A. */
  deductibleCents: number;
}

/**
 * Items written off as donated in the period, with Publication 526's ceiling on each. A pure listing: it moves
 * no line. `end` is the last day counted (December 31, or `through`).
 */
export function listDonations(
  items: ScInput["items"],
  year: number,
  end: string,
): Donations | null {
  const startOfYear = `${year - 1}-12-31`;
  const out: Donation[] = [];
  for (const it of items) {
    if (it.status !== "written_off" || it.donatedValueCents == null || !it.disposedDate) continue;
    if (!it.disposedDate.startsWith(`${year}-`) || it.disposedDate > end) continue;
    const fromOpening = onHandAt(it, startOfYear);
    out.push({
      title: it.title ?? "",
      sku: it.sku ?? null,
      acquiredDate: it.acquiredDate,
      donatedDate: it.disposedDate,
      costCents: it.costCents,
      valueCents: it.donatedValueCents,
      fromOpening,
      deductibleCents: fromOpening ? Math.min(it.donatedValueCents, it.costCents) : 0,
    });
  }
  if (!out.length) return null;
  out.sort((a, b) => a.donatedDate.localeCompare(b.donatedDate) || a.title.localeCompare(b.title));
  const sum = (f: (d: Donation) => number) => out.reduce((s, d) => s + f(d), 0);
  return {
    items: out,
    costCents: sum((d) => d.costCents),
    openingCostCents: sum((d) => (d.fromOpening ? d.costCents : 0)),
    deductibleCents: sum((d) => d.deductibleCents),
  };
}

export interface UnlinkedSales {
  /** Orders in the period with no item linked, or fewer items than units sold. */
  orders: number;
  /** The last such order's date. */
  lastDate: string;
  /** Items counted in line 41 that were bought on or before `lastDate`. */
  itemsOnHand: number;
  /** Their cost: the most line 41 can be overstated by. */
  itemsOnHandCents: number;
}

export const SCHEDULE_C_DISCLAIMER =
  "Worksheet only: these are your own records arranged by Schedule C line. It is not a tax return and not tax advice. Check every line with your tax preparer or the IRS instructions before you file.";

/**
 * Whether an item is in inventory at the end of `day` (YYYY-MM-DD): bought by then and not yet sold, written
 * off or taken for personal use. An item marked as gone without a date counts as still on hand (the worksheet
 * warns). Lines 35 and 41 and the year-end inventory list all use this one rule.
 */
export function onHandAt(
  it: { acquiredDate: string; status: string; disposedDate: string | null },
  day: string,
): boolean {
  if (it.acquiredDate > day) return false;
  return !(it.status !== "in_stock" && it.disposedDate != null && it.disposedDate <= day);
}

/** The Schedule C line Part V's total (line 48) goes on: 27b from the 2025 form, 27a before it. */
export function otherExpensesLine(year: number): "27a" | "27b" {
  return year <= 2024 ? "27a" : "27b";
}

/** The Schedule C line each expense category lands on ("27b:postage" is line 27b, the postage row). */
export const EXPENSE_LINE: Record<ExpenseCategory, string> = {
  advertising: "8",
  commissions_fees: "10",
  insurance: "15",
  legal_professional: "17",
  office: "18",
  rent: "20b",
  repairs: "21",
  supplies: "22",
  taxes_licenses: "23",
  travel: "24a",
  meals: "24b",
  utilities: "25",
  shipping_postage: "27b:postage",
  software_subscriptions: "27b:software",
  equipment: "27b:equipment",
  other: "27b:other",
};

/**
 * The most a taxpayer without an applicable financial statement may deduct at once per invoice or item under
 * the de minimis safe harbor (Treas. Reg. 1.263(a)-1(f)(1)(ii)(D), $2,500 since 2016 by IRS Notice 2015-82).
 */
export const DE_MINIMIS_LIMIT_CENTS = 250_000;
/** The title the regulation gives the election statement attached to the return (1.263(a)-1(f)(5)). */
export const DE_MINIMIS_ELECTION_TITLE = "Section 1.263(a)-1(f) de minimis safe harbor election";
/** The worksheet bucket for equipment over the de minimis limit: Form 4562, then line 13 (not summed here). */
export const FORM_4562_LINE = "13:form4562";

/**
 * The worksheet line one expense lands on. Every category has one line, except equipment: at or under the de
 * minimis limit it is a line 27b row, over it it is for Form 4562 (line 13), which the worksheet leaves out.
 */
export function expenseLine(category: ExpenseCategory, amountCents: number): string {
  if (category === "equipment" && amountCents > DE_MINIMIS_LIMIT_CENTS) return FORM_4562_LINE;
  return EXPENSE_LINE[category];
}

/** Categories where one purchase over the de minimis limit is more likely equipment than a running cost. */
const MAYBE_EQUIPMENT: readonly ExpenseCategory[] = ["office", "supplies", "other"];

export interface EquipmentSummary {
  /** Equipment at or under the limit, on line 27b. */
  deMinimisCount: number;
  deMinimisCents: number;
  /** Equipment over the limit, left for Form 4562 and line 13. */
  form4562Count: number;
  form4562Cents: number;
  /** Office, supplies or other expenses over the limit: possibly equipment filed as a running cost. */
  largeOtherCount: number;
  largeOtherCents: number;
}

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

// A loss on line 31 (Instructions for Schedule C (2025), "Line 31" and "Line 32", read 2026-12-02): the form
// asks line 32 before the loss goes on Schedule 1 line 3 and Schedule SE line 2. A reseller who buys stock with
// their own money has "all investment at risk" (32a); 32b is for nonrecourse loans, guaranteed money or loans
// from someone with an interest in the business, and needs Form 6198. The worksheet cannot know which applies,
// so it names the question instead of ticking a box. The hobby rule (26 U.S.C. 183(d)) is why a loss year is
// worth a note: profit in 3 of 5 consecutive years is presumed for profit, and the books are themselves a factor.
export const LOSS_LINE_32_NOTE =
  "Not ticked here. 32a if all the money in the business is at risk (stock and costs paid with your own money, or loans you are personally responsible to repay); 32b, with Form 6198, if some is not (a nonrecourse loan not secured by your own property, money protected against loss by a guarantee, or a loan from someone with an interest in the business).";

export function lossWarning(line31Cents: number): string {
  return `Line 31 is a loss of ${usd(-line31Cents)}. Before it goes on Schedule 1 (Form 1040) line 3 and Schedule SE line 2, the form asks line 32 (whether all your investment is at risk) and line G (whether you materially participated); the Schedule C instructions also point a loss to Form 461 for the excess business loss limit. A loss is deductible only from an activity carried on to make a profit: one that makes a profit in 3 or more of 5 consecutive years is presumed to be (26 U.S.C. 183(d)), and businesslike books are one of the factors otherwise. Ask your preparer before claiming it.`;
}

export function buildScheduleC(input: ScInput): ScWorksheet {
  const y = String(input.year);
  const start = `${y}-01-01`;
  const end = input.through ?? `${y}-12-31`;
  if (end < start || end > `${y}-12-31`) throw new Error(`through must fall inside ${y}`);
  const inYear = (d: string) => d >= start && d <= end;
  const otherLine = otherExpensesLine(input.year);
  const warnings: string[] = [];
  const bucket = new Map<string, number>();
  const add = (line: string, cents: number) => bucket.set(line, (bucket.get(line) ?? 0) + cents);

  let gross = 0;
  let returns = 0;
  let unlinkedOrders = 0;
  let lastUnlinked = "";
  for (const s of input.sales) {
    if (!inYear(s.date)) continue;
    if (s.kind === "order") {
      gross += s.itemCents + s.shippingChargedCents;
      if (s.cogsCents === null || (s.cogsCents !== undefined && (s.unitsWithoutCost ?? 0) > 0)) {
        unlinkedOrders++;
        if (s.date > lastUnlinked) lastUnlinked = s.date;
      }
    } else returns += s.refundCents;
    add("27b:postage", s.shippingLabelCents);
    for (const f of s.fees) add(f.kind === "advertising" ? "8" : "10", f.amountCents);
  }
  for (const c of input.charges) {
    if (!inYear(c.date)) continue;
    if (c.kind === "shipping_label") add("27b:postage", c.amountCents);
    else if (c.kind === "subscription") add("27b:software", c.amountCents);
    else add(c.kind === "advertising" ? "8" : "10", c.amountCents);
  }
  let mealsFull = 0;
  const eq: EquipmentSummary = {
    deMinimisCount: 0,
    deMinimisCents: 0,
    form4562Count: 0,
    form4562Cents: 0,
    largeOtherCount: 0,
    largeOtherCents: 0,
  };
  for (const e of input.expenses) {
    if (!inYear(e.date)) continue;
    if (e.category === "meals") {
      mealsFull += e.amountCents;
      continue;
    }
    const line = expenseLine(e.category, e.amountCents);
    if (line === FORM_4562_LINE) {
      eq.form4562Count++;
      eq.form4562Cents += e.amountCents;
      continue;
    }
    if (e.category === "equipment") {
      eq.deMinimisCount++;
      eq.deMinimisCents += e.amountCents;
    } else if (MAYBE_EQUIPMENT.includes(e.category) && e.amountCents > DE_MINIMIS_LIMIT_CENTS) {
      eq.largeOtherCount++;
      eq.largeOtherCents += e.amountCents;
    }
    add(line, e.amountCents);
  }
  const limit = usd(DE_MINIMIS_LIMIT_CENTS);
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  if (eq.deMinimisCount > 0) {
    warnings.push(
      `${n(eq.deMinimisCount, "equipment purchase", "equipment purchases")} of ${limit} or less (${usd(eq.deMinimisCents)} in all) ${eq.deMinimisCount === 1 ? "is" : "are"} on line ${otherLine} under the de minimis safe harbor. That needs an election each year: a statement titled "${DE_MINIMIS_ELECTION_TITLE}" with your name, address and taxpayer identification number, attached to your timely filed original return. Without it, equipment is depreciated on Form 4562 instead. The ${limit} limit is per invoice or per item on an invoice; ask your preparer.`,
    );
  }
  if (eq.form4562Count > 0 && !input.equipmentAssets) {
    warnings.push(
      `${n(eq.form4562Count, "equipment purchase", "equipment purchases")} over ${limit} (${usd(eq.form4562Cents)} in all) ${eq.form4562Count === 1 ? "is" : "are"} not on this worksheet: equipment over the de minimis limit is depreciated, or expensed by election (section 179 or bonus depreciation), on Form 4562, and the result goes on line 13. Lines 28, 29 and 31 here leave ${eq.form4562Count === 1 ? "it" : "them"} out, so they read higher than your return will. Work out Form 4562 with your preparer; the expense list names each purchase.`,
    );
  }
  if (eq.largeOtherCount > 0) {
    warnings.push(
      `${n(eq.largeOtherCount, "expense", "expenses")} over ${limit} (${usd(eq.largeOtherCents)} in all) ${eq.largeOtherCount === 1 ? "is" : "are"} filed as office, supplies or other. If one is equipment you keep and use (a computer, camera, printer or shelving), change its category to Equipment: over ${limit} it is depreciated on Form 4562, not deducted on this line.`,
    );
  }
  if (mealsFull) {
    // Business meals are generally 50% deductible; the full amount is shown in the note.
    add("24b", Math.round(mealsFull / 2));
  }

  // Part III: inventory at cost.
  let opening = 0;
  let purchases = 0;
  let personalUse = 0;
  let restocked = 0;
  let storeReturns = 0;
  let materials = 0;
  let otherCosts = 0;
  let closing = 0;
  let suspectItems = 0;
  let suspectCents = 0;
  for (const it of input.items) {
    if (onHandAt(it, `${input.year - 1}-12-31`))
      opening += costOnDate(it, `${input.year - 1}-12-31`);
    const dated = { materials: 0, other: 0 };
    for (const a of it.additions ?? []) dated[a.kind] += a.amountCents;
    // Totals omitted = the dated amounts are all there is.
    const m = it.materialsCents ?? dated.materials;
    const o = it.otherCostsCents ?? dated.other;
    if (inYear(it.acquiredDate)) {
      if (it.returnSaleId) restocked += it.costCents;
      else {
        purchases += it.costCents - m - o;
        // What was added before amounts were dated counts in the year the item was bought.
        materials += m - dated.materials;
        otherCosts += o - dated.other;
      }
    }
    if (!it.returnSaleId)
      for (const a of it.additions ?? [])
        if (inYear(a.date)) {
          if (a.kind === "materials") materials += a.amountCents;
          else otherCosts += a.amountCents;
        }
    if (it.status === "personal_use" && it.disposedDate && inYear(it.disposedDate))
      personalUse += it.costCents;
    if (
      it.status === "written_off" &&
      it.storeRefundCents &&
      it.disposedDate &&
      inYear(it.disposedDate) &&
      !inYear(it.acquiredDate)
    )
      storeReturns += it.storeRefundCents;
    if (onHandAt(it, end)) {
      const cost = costOnDate(it, end);
      closing += cost;
      if (unlinkedOrders > 0 && it.acquiredDate <= lastUnlinked) {
        suspectItems++;
        suspectCents += cost;
      }
    }
    if (it.status !== "in_stock" && !it.disposedDate) {
      warnings.push(
        "Some items are marked sold/written off without a date; they are treated as still on hand.",
      );
    }
  }
  for (const l of input.unallocatedLots) {
    if (inYear(l.acquiredDate)) {
      purchases += l.cents;
      warnings.push(
        "Some lot cost is not assigned to any item. It is counted as a purchase this year and, with no item to carry it, never sits in closing inventory. Add the lot's items to fix this.",
      );
    }
  }
  const unlinkedSales: UnlinkedSales | null =
    unlinkedOrders > 0
      ? {
          orders: unlinkedOrders,
          lastDate: lastUnlinked,
          itemsOnHand: suspectItems,
          itemsOnHandCents: suspectCents,
        }
      : null;
  const endLabel = input.through ? end : `December 31, ${y}`;
  let closingNote: string | undefined;
  if (unlinkedSales && suspectItems > 0) {
    const sales = unlinkedOrders === 1 ? "1 sale" : `${unlinkedOrders} sales`;
    const items = suspectItems === 1 ? "1 item" : `${suspectItems} items`;
    warnings.push(
      `${sales} in ${y} ${unlinkedOrders === 1 ? "has" : "have"} no stock item linked (or fewer items than units sold), while ${items} costing ${usd(suspectCents)}, bought on or before ${lastUnlinked}, ${suspectItems === 1 ? "is" : "are"} still in stock on ${endLabel} and counted in line 41. If any of them is what sold, line 41 is overstated and line 42 understated by its cost (up to ${usd(suspectCents)} in all). Link those sales to their items on the Sales page ("Only orders without an item") before you use Part III; a sale of something never entered as an item needs no change.`,
    );
    closingNote = `Includes ${usd(suspectCents)} of stock that could be what ${sales} with no item linked sold.`;
  }
  const booksOpening = opening;
  const filedOpening = input.filedOpeningCents ?? null;
  const prior = input.year - 1;
  let openingNote: string | undefined;
  if (filedOpening != null) {
    opening = filedOpening;
    openingNote = `Line 41 of your ${prior} return, as you entered it. Your books show ${usd(booksOpening)} on hand at December 31, ${prior}.`;
    const gap = filedOpening - booksOpening;
    if (gap !== 0) {
      warnings.push(
        `Line 35 uses the ${usd(filedOpening)} you entered from your ${prior} return, but your books show ${usd(booksOpening)} of stock on hand at December 31, ${prior}: ${usd(Math.abs(gap))} ${gap > 0 ? "more on the return" : "less on the return"}. The difference ${gap > 0 ? "raises" : "lowers"} cost of goods sold (line 42) this year. If stock bought before ${input.year} is missing from your items (or is marked sold too early), fix the items; if the ${prior} return was wrong, ask your preparer how to correct it.`,
      );
    }
  }
  const donations = listDonations(input.items, input.year, end);
  if (donations?.items.some((d) => d.fromOpening)) {
    const n = donations.items.filter((d) => d.fromOpening).length;
    warnings.push(
      `${n === 1 ? "1 item" : `${n} items`} donated in ${y} came from stock on hand at December 31, ${prior} (cost ${usd(donations.openingCostCents)}, in cost of goods sold on this worksheet). If you itemize and claim ${n === 1 ? "it" : "them"} on Schedule A, Publication 526 limits the deduction to the smaller of value and cost (${usd(donations.deductibleCents)} in all) and says to remove that amount from opening inventory, line 35. This worksheet leaves line 35 as it is: count each item's cost once, in cost of goods sold or as a donation, never both. The worksheet's donations list names each one for your preparer.`,
    );
  }
  const line36 = purchases - personalUse - storeReturns;
  if (line36 < 0 && storeReturns > 0) {
    // A year with fewer purchases than refunds for stock bought earlier (2026-11-30, negative-line-36-returns).
    // The arithmetic stays as it is, so line 42 is right; the form's line 36 is not meant to go below zero.
    warnings.push(
      `Line 36 is below zero (minus ${usd(-line36)}): the store gave back ${usd(storeReturns)} in ${y} for stock bought before ${y}, more than the ${usd(purchases - personalUse)} of purchases it comes off. Cost of goods sold (line 42) is still right, since the returned items' cost leaves inventory and the refund comes off it. Tax software may refuse a negative purchases line; ask your preparer where to put the ${usd(-line36)} the refunds exceed purchases by before you file.`,
    );
  } else if (line36 < 0) {
    // Stock bought in an earlier year taken for personal use in a year with fewer purchases (red team
    // 2026-12-05): the same negative line 36, which the warning above did not name because no store refund
    // caused it.
    warnings.push(
      `Line 36 is below zero (minus ${usd(-line36)}): ${usd(personalUse)} of stock was taken for personal use in ${y}, more than the ${usd(purchases)} of purchases it comes off, because some of it was bought before ${y}. Cost of goods sold (line 42) is still right, since that stock leaves inventory without being sold. Tax software may refuse a negative purchases line; ask your preparer where to put the ${usd(-line36)} the personal-use withdrawals exceed purchases by before you file.`,
    );
  }
  const line40 = opening + line36 + materials + otherCosts;
  const cogs = line40 - closing;

  let car: number | null = null;
  let carNote = `${input.businessMiles.toFixed(1)} business miles (line 44a)`;
  let mileagePricing: PricedMileage | null = null;
  if (input.mileage) {
    mileagePricing = priceMileage(
      input.mileage.filter((t) => inYear(t.date)),
      input.mileageRateCents,
    );
    car = mileagePricing.cents;
    if (mileagePricing.byRate.length) carNote += `: ${describeMileagePricing(mileagePricing)}`;
    if (mileagePricing.unpricedRange) {
      const r = mileagePricing.unpricedRange;
      warnings.push(
        `${mileagePricing.unpricedMiles.toFixed(1)} business miles driven ${r.from === r.to ? `on ${r.from}` : `from ${r.from} to ${r.to}`} have no IRS standard mileage rate in this app yet (the IRS announces each year's rate near its start), so they are left out of line 9. Type in the rate from irs.gov to price every trip at it.`,
      );
    }
  } else if (input.businessMiles > 0) {
    if (input.mileageRateCents == null) {
      warnings.push(
        "Mileage logged but no standard mileage rate chosen for this year: line 9 is left blank.",
      );
    } else {
      car = Math.round(input.businessMiles * input.mileageRateCents);
    }
  }
  if (car != null) add("9", car);

  const get = (l: string) => bucket.get(l) ?? 0;
  let startup: StartupCostsYear | null = null;
  if (input.startupCosts && input.startupCosts.totalCents > 0) {
    const r = startupCostsForYear(input.startupCosts, input.year, Number(end.slice(5, 7)));
    if (r.totalThisYearCents > 0) startup = r;
    if (r.firstYear && r.amortizedCents > 0) {
      warnings.push(
        `Startup costs of ${usd(r.deductedCents + r.amortizedCents)} are over what can be deducted the year the business began: ${usd(r.deductedCents)} is deducted and ${usd(r.amortizedCents)} is amortized over 180 months from ${input.startupCosts.began.slice(0, 7)}. Amortization that begins this year goes on Form 4562, Part VI, attached to the return.`,
      );
    }
  }
  const otherExpenses: ScLine[] = [
    { line: otherLine, label: "Postage and shipping labels", amountCents: get("27b:postage") },
    {
      line: otherLine,
      label: "Software and platform subscriptions",
      amountCents: get("27b:software"),
    },
    {
      line: otherLine,
      label: `Equipment expensed under the de minimis safe harbor (${limit} or less an item)`,
      amountCents: get("27b:equipment"),
    },
    { line: otherLine, label: "Other", amountCents: get("27b:other") },
    ...(startup
      ? [
          {
            line: otherLine,
            label: "Business startup costs deducted (section 195, the year the business began)",
            amountCents: startup.deductedThisYearCents,
          },
          {
            line: otherLine,
            label: `Amortization of startup costs (section 195, ${startup.months} of 180 months)`,
            amountCents: startup.amortizationCents,
          },
        ]
      : []),
  ].filter((l) => l.amountCents !== 0);
  const line27b = otherExpenses.reduce((s, l) => s + (l.amountCents ?? 0), 0);

  const expenseLines: [string, string][] = [
    ["8", "Advertising (incl. promoted / boosted listing fees)"],
    ["9", "Car and truck expenses (standard mileage)"],
    ["10", "Commissions and fees (marketplace fees)"],
    ["15", "Insurance (other than health)"],
    ["17", "Legal and professional services"],
    ["18", "Office expense"],
    ["20b", "Rent or lease: other business property"],
    ["21", "Repairs and maintenance"],
    ["22", "Supplies"],
    ["23", "Taxes and licenses"],
    ["24a", "Travel"],
    ["24b", "Deductible meals"],
    ["25", "Utilities"],
  ];
  const line3 = gross - returns;
  const line5 = line3 - cogs;
  const line7 = line5; // line 6 other income is not tracked here
  const expensesBefore13 = expenseLines.reduce((s, [l]) => s + get(l), 0) + line27b;
  // Line 13 (Form 4562): bonus and MACRS first, then section 179 limited to the profit left after them.
  let dep: DepResult | null = null;
  if (input.equipmentAssets) {
    const opts = { through: end };
    const pre = depreciationForYear(input.equipmentAssets, input.year, opts);
    dep = depreciationForYear(input.equipmentAssets, input.year, {
      ...opts,
      profitBefore179Cents: line7 - expensesBefore13 - pre.otherCents,
    });
    if (dep.rows.length === 0) dep = null;
    else warnings.push(...dep.warnings);
  }
  const line13 = dep?.line13Cents ?? 0;
  const expenses = expensesBefore13 + line13;
  const line29 = line7 - expenses;
  const ho = input.homeOffice ?? null;
  const simple = ho ? homeOfficeLine30(ho, line29) : null;
  let f8829: (Form8829Result & { simplifiedCents: number }) | null = null;
  if (ho?.regular && ho.homeSqft == null)
    warnings.push(
      "Form 8829 needs the whole home's square feet; line 30 uses the simplified method until it is entered.",
    );
  else if (ho?.regular && ho.homeSqft != null && simple) {
    f8829 = {
      ...form8829(ho.regular, ho.officeSqft, ho.homeSqft, line29, input.year),
      simplifiedCents: simple.cents,
    };
  }
  const home = f8829 ? { cents: f8829.line36Cents } : simple;
  const line31 = line29 - (home?.cents ?? 0);
  if (f8829) warnings.push(...f8829.warnings);
  else if (simple) warnings.push(...simple.warnings);
  const lines: ScLine[] = [
    {
      line: "1",
      label: "Gross receipts or sales",
      amountCents: gross,
      note: "Item sales plus shipping charged to buyers. Sales tax collected by marketplaces is excluded.",
    },
    { line: "2", label: "Returns and allowances", amountCents: returns },
    { line: "3", label: "Subtract line 2 from line 1", amountCents: line3 },
    { line: "4", label: "Cost of goods sold (from line 42)", amountCents: cogs },
    { line: "5", label: "Gross profit", amountCents: line5 },
    {
      line: "7",
      label: "Gross income",
      amountCents: line7,
      note: "Line 6 (other income) is not tracked.",
    },
    ...expenseLines.flatMap(([line, label]): ScLine[] => [
      {
        line,
        label,
        amountCents: line === "9" ? car : get(line),
        ...(line === "24b" && mealsFull
          ? { note: `50% of ${usd(mealsFull)} of meals entered` }
          : {}),
        ...(line === "9" ? { note: carNote } : {}),
      },
      ...(line === "10" && dep
        ? [
            {
              line: "13",
              label: "Depreciation and section 179 expense (from Form 4562)",
              amountCents: line13,
              note: [
                `${n(dep.rows.filter((r) => r.totalCents !== null).length, "equipment purchase", "equipment purchases")} worked out below`,
                dep.section179AllowedCents ? `section 179 ${usd(dep.section179AllowedCents)}` : "",
                dep.otherCents ? `bonus and MACRS ${usd(dep.otherCents)}` : "",
              ]
                .filter(Boolean)
                .join("; "),
            },
          ]
        : line === "10" && eq.form4562Count > 0
          ? [
              {
                line: "13",
                label: "Depreciation and section 179 expense (from Form 4562)",
                amountCents: null,
                note: `Not worked out here: ${n(eq.form4562Count, "equipment purchase", "equipment purchases")} over ${limit}, ${usd(eq.form4562Cents)} of cost, go on Form 4562. Left out of lines 28 to 31.`,
              },
            ]
          : []),
    ]),
    {
      line: otherLine,
      label: "Other expenses (from line 48, the Part V list)",
      amountCents: line27b,
      note:
        otherLine === "27b"
          ? "Line 27b on the 2025 and later forms; line 27a is now the energy efficient commercial buildings deduction (Form 7205), which this worksheet does not use."
          : "Line 27a on the 2024 and earlier forms (line 27b there is the energy efficient commercial buildings deduction).",
    },
    { line: "28", label: "Total expenses", amountCents: expenses },
    {
      line: "29",
      label: "Tentative profit or (loss)",
      amountCents: line29,
    },
    ho && f8829
      ? {
          line: "30",
          label: "Business use of home (Form 8829)",
          amountCents: f8829.line36Cents,
          note: `Form 8829 line 36: ${(f8829.businessPctHundredths / 100).toFixed(2)}% of the home (${Math.floor(ho.officeSqft)} of ${ho.homeSqft} sq ft); the simplified method would give ${usd(f8829.simplifiedCents)}`,
        }
      : ho && simple
        ? {
            line: "30",
            label: "Business use of home (simplified method)",
            amountCents: simple.cents,
            note: `${simple.allowedSqft} sq ft × $${HOME_OFFICE_RATE_CENTS / 100} × ${simple.monthsCounted}/12 months${
              ho.homeSqft != null
                ? `; (a) home ${ho.homeSqft} sq ft, (b) business ${Math.floor(ho.officeSqft)} sq ft`
                : ""
            }`,
          }
        : {
            line: "30",
            label: "Business use of home",
            amountCents: null,
            note: "Not entered: add the space you use below, by the simplified method or Form 8829.",
          },
    {
      line: "31",
      label: "Net profit or (loss)",
      amountCents: line31,
    },
    ...(line31 < 0
      ? [
          {
            line: "32",
            label:
              "If you have a loss, check the box that describes your investment in this activity",
            amountCents: null,
            note: LOSS_LINE_32_NOTE,
          },
        ]
      : []),
  ];
  if (line31 < 0) warnings.push(lossWarning(line31));
  const partIII: ScLine[] = [
    {
      line: "35",
      label: "Inventory at beginning of year",
      amountCents: opening,
      ...(openingNote ? { note: openingNote } : {}),
    },
    {
      line: "36",
      label: "Purchases less cost of items withdrawn for personal use",
      amountCents: line36,
      ...(personalUse || restocked || storeReturns
        ? {
            note: [
              personalUse ? `${usd(personalUse)} withdrawn for personal use` : "",
              storeReturns
                ? `Less ${usd(storeReturns)} the store gave back for stock bought before ${y} and returned this year (Publication 334: reduce your purchases by any returns)`
                : "",
              restocked
                ? `Leaves out ${usd(restocked)} of items that came back on refunds: they were bought before, so they are not purchases`
                : "",
            ]
              .filter(Boolean)
              .join(". "),
          }
        : {}),
    },
    ...(materials
      ? [
          {
            line: "38",
            label: "Materials and supplies",
            amountCents: materials,
            note: "Put into items after they were bought (paint, parts, hardware), in the year spent; in their cost until they sell",
          },
        ]
      : []),
    ...(otherCosts
      ? [
          {
            line: "39",
            label: "Other costs",
            amountCents: otherCosts,
            note: "Hauling and other costs put into items, in the year spent; in their cost until they sell",
          },
        ]
      : []),
    { line: "40", label: "Add lines 35 through 39", amountCents: line40 },
    {
      line: "41",
      label: "Inventory at end of year",
      amountCents: closing,
      ...(closingNote ? { note: closingNote } : {}),
    },
    { line: "42", label: "Cost of goods sold", amountCents: cogs },
  ];
  return {
    year: input.year,
    disclaimer: SCHEDULE_C_DISCLAIMER,
    lines,
    partIII,
    otherExpenses,
    warnings: [...new Set(warnings)],
    openingInventory: { booksCents: booksOpening, filedCents: filedOpening },
    unlinkedSales,
    mileagePricing,
    equipment: eq.deMinimisCount + eq.form4562Count + eq.largeOtherCount > 0 ? eq : null,
    depreciation: dep,
    donations,
    startupCosts: startup,
    form8829: f8829,
  };
}
