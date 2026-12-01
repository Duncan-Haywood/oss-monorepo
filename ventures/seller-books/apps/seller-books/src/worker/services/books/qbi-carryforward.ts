// The qualified business loss carried into a year (Form 8995 line 3) from the shop's earlier years. The
// database side (each earlier year's Schedule C profit and saved figures) is `priorQbiLoss` in service.ts;
// this file is the pure part, so the rules are tested without a database.
//
// The rules, from Form 8995 (2025, read 2026-12-01) and IRC 199A(c)(2):
// - Line 16, the loss carried to next year, is line 2 (this year's QBI) and line 3 (the loss carried in)
//   combined, when that is below zero. So a loss year carries its own loss, plus what it could not absorb.
// - A year's QBI is its Schedule C profit less the deductible half of self-employment tax (`qbiOf`).
// The search reads earlier years newest first and stops at a year whose carry-in the seller typed (that
// figure is theirs, from the return they filed) or after QBI_LOOKBACK_YEARS; with no typed figure the
// oldest year read starts from nothing carried in. Years with no books add nothing (QBI 0).
// A worksheet for the seller or their preparer to check, not tax advice.

import { qbiCarry } from "@shared/estimated-tax";

/** How far back the search goes. */
export const QBI_LOOKBACK_YEARS = 5;

export interface EarlierQbiYear {
  /** That year's QBI from the books (cents; negative for a loss). */
  qbiCents: number;
  /** The carry-in the seller typed for that year (positive cents); null = not typed. */
  typedCarryInCents: number | null;
}

export interface PriorQbiLoss {
  /** The loss carried into the year asked about (positive cents; 0 = none). */
  cents: number;
  /** The years rolled forward, oldest first, with what each carried in and out. */
  years: { year: number; qbiCents: number; carryInCents: number; carryOutCents: number }[];
  /** The oldest year read, when its carry-in was the seller's typed figure; null = started from nothing. */
  typedFrom: number | null;
}

/** The loss carried into `year`, given a reader for each earlier year (called newest first). */
export async function findPriorQbiLoss(
  year: number,
  readYear: (y: number) => Promise<EarlierQbiYear>,
): Promise<PriorQbiLoss> {
  const read: { year: number; e: EarlierQbiYear }[] = [];
  for (let y = year - 1; y >= year - QBI_LOOKBACK_YEARS; y--) {
    const e = await readYear(y);
    read.unshift({ year: y, e });
    if (e.typedCarryInCents != null) break;
  }
  const first = read[0];
  const typedFrom = first && first.e.typedCarryInCents != null ? first.year : null;
  let carry = first?.e.typedCarryInCents ?? 0;
  const years: PriorQbiLoss["years"] = [];
  for (const { year: y, e } of read) {
    const out = qbiCarry(e.qbiCents, carry).out;
    years.push({ year: y, qbiCents: e.qbiCents, carryInCents: carry, carryOutCents: out });
    carry = out;
  }
  return { cents: carry, years, typedFrom };
}

const usd = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The note shown with an estimate whose carry-in came from the books. Null when nothing is carried. */
export function priorQbiLossNote(year: number, p: PriorQbiLoss): string | null {
  if (p.cents <= 0) return null;
  const lossYears = p.years.filter((y) => y.qbiCents < 0).map((y) => y.year);
  const first = p.years[0];
  const from =
    p.typedFrom != null && first
      ? `, starting from the ${usd(first.carryInCents)} you entered for ${p.typedFrom}`
      : "";
  const losses = lossYears.length ? ` (a loss in ${lossYears.join(", ")})` : "";
  return `A qualified business loss of ${usd(p.cents)} carries into ${year} (Form 8995 line 3), worked out from this shop's books for ${first?.year ?? year - 1} to ${year - 1}${from}${losses}. It comes off ${year}'s QBI before the 20% deduction. If last year's Form 8995 line 16 shows a different figure (another business, or years before these books), type that instead.`;
}
