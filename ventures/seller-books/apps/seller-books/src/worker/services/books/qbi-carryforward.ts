// The qualified business loss carried into a year (Form 8995 line 3) from the shop's earlier years. The
// database side (each earlier year's Schedule C profit and saved figures) is `priorQbiLoss` in service.ts;
// this file is the pure part, so the rules are tested without a database.
//
// The rules, from Form 8995 (2025, read 2026-12-01) and IRC 199A(c)(2):
// - Line 16, the loss carried to next year, is line 2 (this year's QBI) and line 3 (the loss carried in)
//   combined, when that is below zero. So a loss year carries its own loss, plus what it could not absorb.
// - A year's QBI is its Schedule C profit less the deductible half of self-employment tax and the
//   self-employed health insurance and retirement deductions saved for that year (`qbiOf`).
// The search reads earlier years newest first and stops at a year whose carry-in the seller typed (that
// figure is theirs, from the return they filed) or after QBI_LOOKBACK_YEARS; with no typed figure the
// oldest year read starts from nothing carried in. Years with no books add nothing (QBI 0).
// A worksheet for the seller or their preparer to check, not tax advice.

import { qbiCarry, type SelfEmployedAdjustments } from "@shared/estimated-tax";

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

/** One line of the Form 8995 figures under the Schedule C worksheet (our own labels, not the form's text). */
export interface Form8995Line {
  line: string;
  label: string;
  /** Cents; a loss carried in or out is negative, as the form shows it in parentheses. */
  amountCents: number;
  note?: string;
}

export interface Form8995Figures {
  year: number;
  lines: Form8995Line[];
  /** Where line 3 came from: "typed" = the seller's own figure for the year, "books" = earlier years' books. */
  source: "typed" | "books";
  /** False when the viewer is below admin: saved wages and typed carry-ins were left out (see the note). */
  savedFigures: boolean;
}

/**
 * Form 8995 lines 2, 3, 4 and 16 for this one business, for the Schedule C worksheet: what a preparer copies
 * onto the form, and the loss to keep for next year. `qbiCents` is line 31 less the deductible half of
 * self-employment tax (`qbiOf`); `carryInCents` the loss carried in (positive cents); `carryNote` the note
 * the carry-in came with (priorQbiLossNote), if any. Lines 5 to 15 need the whole return's taxable income,
 * so they stay on the estimated-tax page and with the preparer.
 */
export function form8995Figures(input: {
  year: number;
  qbiCents: number;
  /** The self-employed retirement and health insurance deductions already taken off `qbiCents`. */
  adjustments?: SelfEmployedAdjustments;
  carryInCents: number;
  source: "typed" | "books";
  savedFigures: boolean;
  carryNote?: string | null;
}): Form8995Figures {
  const adj = input.adjustments;
  const adjCents = adj ? adj.retirement + adj.healthInsurance : 0;
  const line2Note = !input.savedFigures
    ? "Before self-employed health insurance and retirement contributions: those saved on the estimated-tax page are seen only by owners and admins."
    : adjCents > 0 && adj
      ? `Less ${[
          adj.retirement > 0
            ? `${usd(adj.retirement)} of retirement contributions (Schedule 1 line 16)`
            : "",
          adj.healthInsurance > 0
            ? `${usd(adj.healthInsurance)} of self-employed health insurance (Schedule 1 line 17)`
            : "",
        ]
          .filter(Boolean)
          .join(
            " and ",
          )}, as saved on the estimated-tax page${adj.limited ? ", held to this business's profit less half the self-employment tax (Form 7206's limit)" : ""}.`
      : "No self-employed health insurance or retirement contributions are saved on the estimated-tax page for this year; any you paid also reduce this line.";
  const carry = qbiCarry(input.qbiCents, input.carryInCents);
  const carryIn = Math.max(0, Math.round(input.carryInCents));
  const line3Note =
    input.source === "typed"
      ? `The figure saved with ${input.year}'s estimated-tax figures (last year's Form 8995 line 16).`
      : input.savedFigures
        ? (input.carryNote ??
          `Worked out from this shop's books for the ${QBI_LOOKBACK_YEARS} years before ${input.year}: none carries in. If last year's Form 8995 line 16 shows a loss, save it on the estimated-tax page.`)
        : `Worked out from this shop's books alone. The wages and carry-ins saved on the estimated-tax page are seen only by owners and admins, so their worksheet can show a different figure.`;
  const lines: Form8995Line[] = [
    {
      line: "2",
      label:
        adjCents > 0
          ? "Qualified business income: line 31 less the deductible half of self-employment tax, retirement contributions and health insurance"
          : "Qualified business income: line 31 less the deductible half of self-employment tax",
      amountCents: input.qbiCents,
      note: line2Note,
    },
    {
      line: "3",
      label: "Qualified business loss carried in from earlier years",
      amountCents: carryIn > 0 ? -carryIn : 0,
      note: line3Note,
    },
    {
      line: "4",
      label: "Lines 2 and 3 combined (zero if below zero)",
      amountCents: carry.net,
    },
    {
      line: "16",
      label: `Qualified business loss to carry into ${input.year + 1}`,
      amountCents: carry.out > 0 ? -carry.out : 0,
      ...(carry.out > 0
        ? {
            note: `Keep this for next year's Form 8995 line 3: ${
              input.qbiCents >= 0
                ? "the part of the loss carried in that this year's income did not absorb"
                : carryIn > 0
                  ? "this year's loss plus the loss carried in"
                  : "this year's loss"
            }.`,
          }
        : {}),
    },
  ];
  return { year: input.year, lines, source: input.source, savedFigures: input.savedFigures };
}
