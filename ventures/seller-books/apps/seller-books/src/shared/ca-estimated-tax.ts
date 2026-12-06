// California quarterly estimated tax (Form 540-ES) for a resident sole proprietor, figured the way the
// Franchise Tax Board's own "2026 California Estimated Tax Worksheet" does it. A worksheet, not a filing
// and not tax advice.
//
// California is not the federal schedule: the four payments are 30%, 40%, 0% and 30% of the year's
// required amount, due April 15, June 15, September 15 (nothing required) and January 15.
//
// Every figure below was read from FTB's own pages on 2026-12-05:
//  - The worksheet, the 2026 standard deduction ($5,706 single or married/RDP filing separately; $11,412
//    joint, head of household or qualifying surviving spouse), "figure your tax ... using the 2025 tax
//    table", the exemption credit "from the 2025 instructions for Form 540", the 1% Behavioral Health
//    Services Tax on taxable income over $1,000,000, the safe harbours (90% of this year, 100% of last
//    year, 110% when last year's California AGI was over $150,000 / $75,000 separate, this year only at a
//    California AGI of $1,000,000 / $500,000 separate or more), the $500 / $250 balance below which no
//    payment is due, and the 30/40/0/30 split: ftb.ca.gov/forms/2026/2026-540-es-instructions.html.
//  - The same rules and dates: ftb.ca.gov/pay/estimated-tax-payments.html (last updated 11/30/2026).
//  - 2025 rate schedules X, Y and Z: ftb.ca.gov/forms/2025/2025-540-tax-rate-schedules.pdf. FTB's Tax
//    Table (taxable income of $100,000 or less) rounds to $100 bands, so below that line its figure can
//    differ from the schedule's by a few dollars.
//  - Exemption credits, $153 per personal, blind or senior exemption and $475 per dependent: the 2025
//    Form 540, lines 7 to 10 (ftb.ca.gov/forms/2025/2025-540.pdf); the AGI limitation ($6 per $2,500,
//    $1,250 separate, of federal AGI over $252,203 / $504,411 joint or surviving spouse / $378,310 head of
//    household, per exemption): the 2025 Form 540 booklet, line 32.
// Not modelled (each result says so): itemized deductions beyond the amount typed, California credits
// (renter's, child care, other-state), AMT, the annualization option (form FTB 5805) and part-year or
// nonresident proration. Dollar amounts are integer cents.

import type { Filing } from "./estimated-tax.ts";

const D = (n: number) => n * 100;

/** A rate schedule row as FTB prints it: [over, base tax, rate]. Tax = base + rate x (taxable - over). */
type Schedule = [number, number, number][];

/** 2025 California Tax Rate Schedules X (single, separate), Y (joint, surviving spouse), Z (head of household). */
const SCHEDULE_X: Schedule = [
  [0, 0, 0.01],
  [D(11_079), 11_079, 0.02],
  [D(26_264), 41_449, 0.04],
  [D(41_452), 102_201, 0.06],
  [D(57_542), 198_741, 0.08],
  [D(72_724), 320_197, 0.093],
  [D(371_479), 3_098_619, 0.103],
  [D(445_771), 3_863_827, 0.113],
  [D(742_953), 7_221_984, 0.123],
];
const SCHEDULE_Y: Schedule = [
  [0, 0, 0.01],
  [D(22_158), 22_158, 0.02],
  [D(52_528), 82_898, 0.04],
  [D(82_904), 204_402, 0.06],
  [D(115_084), 397_482, 0.08],
  [D(145_448), 640_394, 0.093],
  [D(742_958), 6_197_237, 0.103],
  [D(891_542), 7_727_652, 0.113],
  [D(1_485_906), 14_443_965, 0.123],
];
const SCHEDULE_Z: Schedule = [
  [0, 0, 0.01],
  [D(22_173), 22_173, 0.02],
  [D(52_530), 82_887, 0.04],
  [D(67_716), 143_631, 0.06],
  [D(83_805), 240_165, 0.08],
  [D(98_990), 361_645, 0.093],
  [D(505_208), 4_139_472, 0.103],
  [D(606_251), 5_180_215, 0.113],
  [D(1_010_417), 9_747_291, 0.123],
];

const scheduleFor = (f: Filing): Schedule =>
  f === "mfj" || f === "qss" ? SCHEDULE_Y : f === "hoh" ? SCHEDULE_Z : SCHEDULE_X;

export interface YearRules {
  /** The standard deduction the worksheet names for this year. */
  std: (f: Filing) => number;
  personalCredit: number;
  dependentCredit: number;
  /** Federal AGI above which exemption credits are reduced. */
  phaseOutStart: (f: Filing) => number;
}

/** Tax years whose worksheet figures are on file. */
export const CA_RULES: Record<number, YearRules> = {
  2026: {
    std: (f) => (f === "single" || f === "mfs" ? D(5_706) : D(11_412)),
    personalCredit: D(153),
    dependentCredit: D(475),
    phaseOutStart: (f) =>
      f === "mfj" || f === "qss" ? D(504_411) : f === "hoh" ? D(378_310) : D(252_203),
  },
};

export const CA_ESTIMATED_TAX_DISCLAIMER =
  "Estimate only, for a full-year California resident: not tax advice and not a filing. It leaves out California credits, AMT and income these books do not hold. Check it against FTB's Form 540-ES worksheet or with your tax preparer before you pay.";

/**
 * California tax on taxable income from the rate schedule, FTB's way: the row's printed base amount plus
 * its rate on the excess, rounded to the cent (the schedule's "How to Figure Tax" steps).
 */
export function caScheduleTax(taxable: number, filing: Filing): number {
  if (taxable <= 0) return 0;
  let [over, base, rate] = [0, 0, 0.01];
  for (const r of scheduleFor(filing)) if (taxable > r[0]) [over, base, rate] = r;
  return Math.round(base + (taxable - over) * rate);
}

/** Exemption credits after the AGI limitation (2025 Form 540 booklet, line 32 worksheet). */
export function caExemptionCredits(
  rules: YearRules,
  filing: Filing,
  federalAgi: number,
  extraPersonal: number,
  dependents: number,
): number {
  const personalCount = (filing === "mfj" || filing === "qss" ? 2 : 1) + extraPersonal;
  const personal = personalCount * rules.personalCredit;
  const dependent = dependents * rules.dependentCredit;
  const over = federalAgi - rules.phaseOutStart(filing);
  if (over <= 0) return personal + dependent;
  const steps = Math.ceil(over / (filing === "mfs" ? D(1_250) : D(2_500)));
  const cut = steps * D(6);
  return Math.max(0, personal - cut * personalCount) + Math.max(0, dependent - cut * dependents);
}

/**
 * The four 540-ES due dates, moved past a weekend or a California legal holiday ("If the due date falls on
 * a weekend or legal holiday, use the next business day"). The only state holiday that can land on one
 * of them is Martin Luther King Jr. Day, the third Monday of January.
 */
export function caDueDates(year: number): string[] {
  return (
    [
      [year, 4, 15],
      [year, 6, 15],
      [year, 9, 15],
      [year + 1, 1, 15],
    ] as const
  ).map(([y, m, d]) => {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const mlk = (x: Date) =>
      x.getUTCMonth() === 0 && x.getUTCDay() === 1 && x.getUTCDate() >= 15 && x.getUTCDate() <= 21;
    while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6 || mlk(dt))
      dt.setUTCDate(dt.getUTCDate() + 1);
    return dt.toISOString().slice(0, 10);
  });
}

/** The share of the year's balance each 540-ES installment asks for. */
export const CA_SPLIT = [0.3, 0.4, 0, 0.3] as const;

export interface CaInput {
  year: number;
  filing: Filing;
  /** Projected federal AGI for the year (it drives the exemption-credit limitation). */
  federalAgi: number;
  /** California AGI when it differs from federal; null = the same. */
  caAgi?: number | null;
  /** Itemized deductions, when larger than the standard deduction; null = standard. */
  itemized?: number | null;
  /** Dependents claimed (2025 Form 540 line 10). */
  dependents?: number;
  /** Blind and 65-or-older exemptions (2025 Form 540 lines 8 and 9), each a $153 credit. */
  extraPersonal?: number;
  /** Last year's California tax: 2025 Form 540 lines 48, 61 and 62 added (worksheet line 19b); null = not typed. */
  priorYearTax: number | null;
  /** Last year's California AGI (2025 Form 540 line 17, worksheet line 19c); null = not typed. */
  priorYearAgi: number | null;
  /** California tax withheld for the year (worksheet line 20). */
  withholding: number;
  /** 540-ES payments already sent toward each of the four dates. */
  paid?: number[];
  /** Today (YYYY-MM-DD), to pick the next date. */
  asOf: string;
}

export interface CaRow {
  installment: 1 | 2 | 3 | 4;
  due: string;
  /** Worksheet line 22: this installment's share of the balance. */
  amount: number;
  /** What to have paid by this date in total. */
  cumulativeTarget: number;
  paidToDate: number;
  stillToPay: number;
}

export interface CaEstimate {
  year: number;
  disclaimer: string;
  /** Worksheet line 1: California AGI used. */
  agi: number;
  /** Line 2c. */
  deduction: number;
  deductionKind: "standard" | "itemized";
  /** Line 3. */
  taxable: number;
  /** Line 4: tax from the 2025 rate schedule. */
  scheduleTax: number;
  /** Line 6a. */
  exemptionCredits: number;
  /** Line 17. */
  behavioralHealthTax: number;
  /** Line 18: the year's estimated California tax. */
  tax: number;
  safeHarbor: {
    /** Line 19a. */
    current90: number;
    /** Line 19b or 19e, null when last year's tax is not typed. */
    prior: number | null;
    priorPercent: 100 | 110;
    /** True at a California AGI of $1,000,000 ($500,000 separate) or more: only line 19a counts. */
    highIncome: boolean;
    /** Line 19d or 19f. */
    required: number;
  };
  /** Line 21. */
  balance: number;
  /** Balance under $500 ($250 separate): no payment due. */
  noPaymentDue: boolean;
  rows: CaRow[];
  next: { due: string; stillToPay: number } | null;
  warnings: string[];
}

const nonNeg = (v: number | null | undefined) =>
  v != null && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;

/** The 540-ES worksheet for a full-year resident, or null when the year's figures are not on file. */
export function caEstimate(input: CaInput): CaEstimate | null {
  const rules = CA_RULES[input.year];
  if (!rules) return null;
  const { filing } = input;
  const warnings: string[] = [];
  const agi = Math.round(input.caAgi ?? input.federalAgi);
  const std = rules.std(filing);
  const itemized =
    input.itemized != null && input.itemized > std ? Math.round(input.itemized) : null;
  const deduction = itemized ?? std;
  const taxable = Math.max(0, agi - deduction);
  const scheduleTax = caScheduleTax(taxable, filing);
  const exemptionCredits = caExemptionCredits(
    rules,
    filing,
    Math.round(input.federalAgi),
    nonNeg(input.extraPersonal),
    nonNeg(input.dependents),
  );
  const line8 = Math.max(0, scheduleTax - exemptionCredits);
  const behavioralHealthTax = Math.round(Math.max(0, taxable - D(1_000_000)) * 0.01);
  const tax = line8 + behavioralHealthTax;

  const current90 = Math.round(tax * 0.9);
  const priorAgiLine = filing === "mfs" ? D(75_000) : D(150_000);
  const priorPercent: 100 | 110 =
    input.priorYearAgi != null && input.priorYearAgi > priorAgiLine ? 110 : 100;
  const prior =
    input.priorYearTax == null
      ? null
      : Math.round((nonNeg(input.priorYearTax) * priorPercent) / 100);
  const highIncome = agi >= (filing === "mfs" ? D(500_000) : D(1_000_000));
  const required = highIncome || prior == null ? current90 : Math.min(current90, prior);
  if (prior == null && !highIncome)
    warnings.push(
      "Last year's California tax is not typed, so only 90% of this year's is used; 100% (or 110%) of last year's may be lower.",
    );
  if (input.priorYearTax != null && input.priorYearAgi == null)
    warnings.push(
      "Last year's California AGI is not typed: 100% of last year's tax is used. Over $150,000 ($75,000 separate) it is 110%.",
    );
  if (input.caAgi == null)
    warnings.push(
      "California AGI is taken as the federal AGI from these books; type it if California adjusts yours.",
    );

  const withholding = nonNeg(input.withholding);
  const balance = Math.max(0, required - withholding);
  const noPaymentDue = balance < (filing === "mfs" ? D(250) : D(500));
  const dates = caDueDates(input.year);
  const paid = [0, 1, 2, 3].map((i) => nonNeg(input.paid?.[i]));
  let target = 0;
  let paidSoFar = 0;
  const rows: CaRow[] = dates.map((due, i) => {
    const amount = noPaymentDue ? 0 : Math.round(balance * (CA_SPLIT[i] ?? 0));
    target += amount;
    paidSoFar += paid[i] ?? 0;
    return {
      installment: (i + 1) as 1 | 2 | 3 | 4,
      due,
      amount,
      cumulativeTarget: target,
      paidToDate: paidSoFar,
      stillToPay: Math.max(0, target - paidSoFar),
    };
  });
  // The rounded shares can miss the balance by a cent: the last installment takes it up.
  const last = rows[3];
  if (!noPaymentDue && last) {
    const drift = balance - target;
    last.amount += drift;
    last.cumulativeTarget += drift;
    last.stillToPay = Math.max(0, last.cumulativeTarget - last.paidToDate);
  }
  const nextRow = rows.find((r) => r.due >= input.asOf && r.amount > 0) ?? null;
  return {
    year: input.year,
    disclaimer: CA_ESTIMATED_TAX_DISCLAIMER,
    agi,
    deduction,
    deductionKind: itemized == null ? "standard" : "itemized",
    taxable,
    scheduleTax,
    exemptionCredits,
    behavioralHealthTax,
    tax,
    safeHarbor: { current90, prior, priorPercent, highIncome, required },
    balance,
    noPaymentDue,
    rows,
    next: nextRow ? { due: nextRow.due, stillToPay: nextRow.stillToPay } : null,
    warnings,
  };
}
