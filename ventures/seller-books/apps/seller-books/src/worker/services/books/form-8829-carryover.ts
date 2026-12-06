// Form 8829's carryover from an earlier year: what last year's lines 43 and 44 bring to this year's lines 25
// and 31. The database side (finding the year and working out its Form 8829) is `priorForm8829Carryover` in
// service.ts; this file is the pure part, so the rules are tested without a database.
//
// The rules, from the Instructions for Form 8829 (2025, read 2026-11-30 for form-8829.ts) and Pub. 587:
// - Line 25 is last year's line 43 (operating expenses the line 8 limit cut) and line 31 last year's line 44
//   (excess casualty losses and depreciation).
// - A year by the simplified method cannot use a carryover; it is held for the next year Form 8829 is used.
//   So the year to read is the latest earlier year with a Form 8829, stepping back over simplified years.
// - A year with no home office entry in the app stops the search: the app cannot tell what the seller filed
//   then, so it offers nothing rather than guess.
// It is a worksheet for the seller or their preparer to check, not tax advice.

import type { Form8829Input } from "./form-8829";

export interface PriorForm8829Carryover {
  /** The year whose Form 8829 lines 43 and 44 these are. */
  fromYear: number;
  operatingCents: number;
  depreciationCents: number;
  /** Simplified-method years between `fromYear` and the year being worked out, oldest first. */
  heldThrough: number[];
  /**
   * Cents a mile `fromYear`'s car expense (line 9, and so its line 8 limit) was priced at: the rate saved
   * with that year's estimated-tax figures; null = the IRS table's rate on each trip's date.
   */
  mileageRateCents: number | null;
}

/** How far back the search goes. */
export const CARRYOVER_LOOKBACK_YEARS = 5;

/** One earlier year as the search sees it: no entry, the simplified method, or Form 8829's lines 43 and 44. */
export type EarlierYear =
  | { kind: "none" }
  | { kind: "simplified" }
  | {
      kind: "form8829";
      line43Cents: number;
      line44Cents: number;
      /** The one rate that year's car expense was priced at; null or left out = the IRS table by date. */
      mileageRateCents?: number | null;
    };

/**
 * The carryover into `year`, given a reader for each earlier year (called newest first, at most
 * CARRYOVER_LOOKBACK_YEARS times). Null when there is nothing to carry or the app cannot tell.
 */
export async function findPriorCarryover(
  year: number,
  readYear: (y: number) => Promise<EarlierYear>,
): Promise<PriorForm8829Carryover | null> {
  const held: number[] = [];
  for (let y = year - 1; y >= year - CARRYOVER_LOOKBACK_YEARS; y--) {
    const e = await readYear(y);
    if (e.kind === "none") return null;
    if (e.kind === "simplified") {
      held.unshift(y);
      continue;
    }
    if (e.line43Cents <= 0 && e.line44Cents <= 0) return null;
    return {
      fromYear: y,
      operatingCents: Math.max(0, e.line43Cents),
      depreciationCents: Math.max(0, e.line44Cents),
      heldThrough: held,
      mileageRateCents: e.mileageRateCents ?? null,
    };
  }
  return null;
}

const usd = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * How the earlier year's car expense was priced, which moves its line 8 limit and so its carryover. Said
 * only when a saved rate was used; the IRS table by date is the app's default everywhere.
 */
export function priorRateNote(prior: PriorForm8829Carryover): string {
  return prior.mileageRateCents == null
    ? ""
    : ` (its car expense at the ${prior.mileageRateCents} cents a mile saved with your ${prior.fromYear} estimated-tax figures)`;
}

/**
 * The worksheet's note on an earlier year's carryover against this year's entry: none when lines 25 and 31
 * already match it, or when the year has no home office entry.
 */
export function carryoverWarnings(
  year: number,
  regular: Form8829Input | null | undefined,
  hasEntry: boolean,
  prior: PriorForm8829Carryover,
): string[] {
  if (!hasEntry) return [];
  const from = `Your ${prior.fromYear} Form 8829 in the app carries ${usd(prior.operatingCents)} (line 43) and ${usd(prior.depreciationCents)} (line 44)${priorRateNote(prior)}`;
  const held = prior.heldThrough.length
    ? `, held through ${prior.heldThrough.join(", ")} by the simplified method`
    : "";
  if (!regular)
    return [
      `${from}${held}. The simplified method cannot use it in ${year}; it waits for the next year you use Form 8829 (Instructions for Form 8829).`,
    ];
  if (
    regular.carryoverOperatingCents === prior.operatingCents &&
    regular.carryoverDepreciationCents === prior.depreciationCents
  )
    return [];
  return [
    `${from}${held}, but ${year}'s lines 25 and 31 are ${usd(regular.carryoverOperatingCents)} and ${usd(regular.carryoverDepreciationCents)}. Use the ${prior.fromYear} figures (the "Use ${prior.fromYear}'s" button on the home office form) unless the return you filed for ${prior.fromYear} shows others.`,
  ];
}
