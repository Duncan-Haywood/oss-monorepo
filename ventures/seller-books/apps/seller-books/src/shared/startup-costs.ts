// Business startup costs (IRC section 195) for a reseller's first year and the years after.
//
// What the money spent before the first sale was for decides where it goes, and only part of it is a
// startup cost. The rule, from the 2025 Instructions for Schedule C, Part V, "Business startup costs": "If
// your business began in 2025, you can elect to deduct up to $5,000 of certain business startup costs. The
// $5,000 limit is reduced (but not below zero) by the amount by which your total startup costs exceed $50,000.
// Your remaining startup costs can be amortized over a 180-month period beginning with the month the
// business began." The Instructions for Form 4562 add that no statement is needed to make the election and
// that "Once made, the election is irrevocable."
//
// Stock bought to resell is not a startup cost: a startup cost is one "a business could deduct if they paid
// or incurred it to operate an existing active trade or business" (IRS Tax Tip 2021-166), and an existing
// reseller does not deduct stock when it is bought; it goes through Part III (line 36) and becomes cost of
// goods sold as it sells. Equipment kept and used is not one either: it is recovered through depreciation or
// expensed under the de minimis safe harbor or section 179 (schedule-c.ts, depreciation.ts). This module only
// handles the rest: courses, market research, the sourcing trips and opening ads before the first sale.
//
// Amortization is ratable by month. Each year's share is worked from the months elapsed so far, rounded, less
// the share already taken, so 180 months of shares add up to the amortized amount to the cent.

/** The most that can be deducted in the year the business began. */
export const STARTUP_DEDUCTION_CAP_CENTS = 500_000;
/** Total startup costs above which the $5,000 is reduced dollar for dollar. */
export const STARTUP_PHASEOUT_FROM_CENTS = 5_000_000;
/** The rest is amortized over this many months, from the month the business began. */
export const STARTUP_AMORTIZATION_MONTHS = 180;

export interface StartupCostsInput {
  /** All startup costs paid or incurred before the business began (not stock, not equipment). */
  totalCents: number;
  /** The day the business began (YYYY-MM-DD): its first month starts the 180. */
  began: string;
}

export interface StartupElection {
  /** Deducted in the year the business began: up to $5,000, less the excess over $50,000. */
  deductedCents: number;
  /** The rest, amortized over 180 months. */
  amortizedCents: number;
}

export interface StartupCostsYear extends StartupElection {
  year: number;
  /** True in the calendar year the business began (the deduction, and Form 4562 for the amortization). */
  firstYear: boolean;
  /** Deducted this year: the election's deduction in the first year, else 0. */
  deductedThisYearCents: number;
  /** Months of amortization counted this year (through `throughMonth`). */
  months: number;
  /** This year's amortization. */
  amortizationCents: number;
  /** deductedThisYearCents + amortizationCents: what goes on Schedule C, Part V (line 27b from the 2025 form, 27a before). */
  totalThisYearCents: number;
  /** Amortization still to take after this year. */
  remainingCents: number;
}

/** The first-year deduction and the amount left to amortize, for a total of startup costs. */
export function startupElection(totalCents: number): StartupElection {
  const total = Math.max(0, Math.round(totalCents));
  const reduction = Math.max(0, total - STARTUP_PHASEOUT_FROM_CENTS);
  const deductedCents = Math.min(total, Math.max(0, STARTUP_DEDUCTION_CAP_CENTS - reduction));
  return { deductedCents, amortizedCents: total - deductedCents };
}

const ISO = /^(\d{4})-(\d{2})-\d{2}$/;

/** Months of amortization elapsed by the end of `month` (1 to 12) of `year`, at most 180. */
function elapsed(beganYear: number, beganMonth: number, year: number, month: number) {
  const n = (year - beganYear) * 12 + (month - beganMonth) + 1;
  return Math.min(STARTUP_AMORTIZATION_MONTHS, Math.max(0, n));
}

/**
 * The startup cost deduction and amortization for one calendar year. `throughMonth` (1 to 12) counts the year
 * to date for quarterly estimates; omitted = the whole year.
 */
export function startupCostsForYear(
  input: StartupCostsInput,
  year: number,
  throughMonth = 12,
): StartupCostsYear {
  const m = ISO.exec(input.began);
  if (!m) throw new Error("began must be a YYYY-MM-DD date");
  const by = Number(m[1]);
  const bm = Number(m[2]);
  if (bm < 1 || bm > 12) throw new Error("began must be a YYYY-MM-DD date");
  if (!Number.isInteger(throughMonth) || throughMonth < 1 || throughMonth > 12)
    throw new Error("throughMonth must be 1 to 12");
  const el = startupElection(input.totalCents);
  const share = (months: number) =>
    Math.round((el.amortizedCents * months) / STARTUP_AMORTIZATION_MONTHS);
  const before = share(elapsed(by, bm, year - 1, 12));
  const after = share(elapsed(by, bm, year, throughMonth));
  const months = elapsed(by, bm, year, throughMonth) - elapsed(by, bm, year - 1, 12);
  const firstYear = year === by;
  const deductedThisYearCents = firstYear ? el.deductedCents : 0;
  const amortizationCents = after - before;
  return {
    ...el,
    year,
    firstYear,
    deductedThisYearCents,
    months,
    amortizationCents,
    totalThisYearCents: deductedThisYearCents + amortizationCents,
    remainingCents: el.amortizedCents - after,
  };
}
