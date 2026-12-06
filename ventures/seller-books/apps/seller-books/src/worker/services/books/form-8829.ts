// Form 8829, Expenses for Business Use of Your Home: Schedule C line 30 by the regular (actual expense)
// method, from the seller's own figures. Line numbers follow the 2026 Form 8829 (irs.gov/pub/irs-pdf/f8829.pdf,
// "Created 4/15/26") and the Instructions for Form 8829 (2025), both read 2026-11-30. It is a worksheet for the
// seller or their preparer to check, not a filed form and not tax advice.
//
// What is built:
// - Part I for a space used regularly and exclusively for the business or for storing inventory (line 1),
//   over the whole home (line 2): line 3 and line 7 are the same percentage. Daycare (lines 4 to 6) is not.
// - Part II with line 8 = Schedule C line 29 (all of the gross income is from the business use of the home,
//   which is the case for a reseller whose home is the only fixed location; no gains or losses from Form 8949
//   or 4797 are tracked). Mortgage interest and real estate taxes go on lines 10 and 11 when the seller
//   itemizes, as they typed them in (what Schedule A would allow), and on lines 16 and 17 when the seller
//   takes the standard deduction (the instructions, "Taxpayers claiming the standard deduction"). Insurance,
//   rent, repairs, utilities and other costs of the whole home are indirect (column (b), times line 7);
//   repairs to the business space alone are direct (line 20, column (a), in full). Carryovers from last year's
//   Part IV go on lines 25 and 31. Casualty losses (lines 9, 29, 35) are not built.
// - Part III: home depreciation, 39-year nonresidential real property, mid-month convention. Line 41 is the
//   instructions' table: in the first year of business use, by the month it began (January 2.461% to
//   December 0.107%); in later years 2.564% for a home first used after 1993. Earlier homes (Pub. 946 or
//   Pub. 534 rates), a home the seller stopped using during the year, the 40th year, and additions or
//   improvements made after business use began are not worked out: the worksheet says so and leaves line 42 out.
// - Part IV: the operating expenses and the excess depreciation that carry to next year (lines 43 and 44).

export interface Form8829Input {
  /** True when the seller itemizes on Schedule A: mortgage interest and real estate taxes on lines 10 and 11. */
  itemizes: boolean;
  /** Whole-home amounts for the year (or the part of it the home was used for the business), in cents. */
  mortgageInterestCents: number;
  realEstateTaxesCents: number;
  insuranceCents: number;
  rentCents: number;
  repairsCents: number;
  utilitiesCents: number;
  otherCents: number;
  /** Repairs and maintenance to the business space only (line 20, column (a)). */
  directRepairsCents: number;
  /** Last year's Form 8829 line 43 (line 25 this year). */
  carryoverOperatingCents: number;
  /** Last year's Form 8829 line 44 (line 31 this year). */
  carryoverDepreciationCents: number;
  /** Part III; null for a renter or a seller who does not depreciate the home here. */
  depreciation: {
    /** Line 37: the smaller of the home's cost or other basis (land included) and its value when business use began. */
    basisCents: number;
    /** Line 38: the land's part of line 37. */
    landCents: number;
    /** The month business use of the home began, YYYY-MM. */
    firstUsed: string;
  } | null;
  /** Share of the year's depreciation counted (the quarterly estimates' periods); omitted = 1. */
  yearShare?: number;
}

export interface F8829Line {
  line: string;
  label: string;
  /** Column (a), direct expenses; only on lines 9 to 23. */
  direct?: number | null;
  /** Column (b), indirect expenses (whole-home figures); only on lines 9 to 23. */
  indirect?: number | null;
  /** The line's amount (cents), or a percentage in hundredths for lines 3, 7 and 41; null = blank. */
  amount: number | null;
  /**
   * "%" when `amount` is a percentage in hundredths (1250 = 12.50%), "%3" in thousandths (line 41: 2564 =
   * 2.564%), "sqft" for Part I's areas; omitted = cents.
   */
  unit?: "%" | "%3" | "sqft";
  note?: string;
}

export interface Form8829Result {
  lines: F8829Line[];
  /** Business percentage, line 7, in hundredths of a percent (1250 = 12.50%). */
  businessPctHundredths: number;
  /** Line 36: Schedule C line 30. */
  line36Cents: number;
  /** Line 42 (0 when not worked out). */
  depreciationCents: number;
  carryoverOperatingCents: number;
  carryoverDepreciationCents: number;
  warnings: string[];
}

/** Line 41 in the first year of business use, by month (Instructions for Form 8829, Line 41). */
export const FIRST_YEAR_PCT = [
  2.461, 2.247, 2.033, 1.819, 1.605, 1.391, 1.177, 0.963, 0.749, 0.535, 0.321, 0.107,
];
/** Line 41 in a later year, for a home first used for business after May 12, 1993. */
export const LATER_YEAR_PCT = 2.564;

const usd = (cents: number) =>
  `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const nn = (c: number) => Math.max(0, Math.round(c || 0));

/** Line 41's percentage for `year`, or null with the reason when it is not worked out here. */
export function depreciationPct(
  firstUsed: string,
  year: number,
): { pct: number | null; note: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(firstUsed);
  const fy = m ? Number(m[1]) : NaN;
  const fm = m ? Number(m[2]) : NaN;
  if (!m || fm < 1 || fm > 12)
    return { pct: null, note: "The month business use began is not a valid YYYY-MM." };
  if (fy > year)
    return {
      pct: null,
      note: `Business use began in ${firstUsed}, after ${year}: no depreciation this year.`,
    };
  if (fy < 1994)
    return {
      pct: null,
      note: "Business use began before 1994: the percentage is in Pub. 946 (or Pub. 534 before 1987), not worked out here.",
    };
  if (fy === year)
    return {
      pct: FIRST_YEAR_PCT[fm - 1] ?? null,
      note: `First year of business use (began ${firstUsed}): the instructions' rate for that month. Also goes on Form 4562, line 19j, not on Schedule C line 13.`,
    };
  if (year - fy >= 39)
    return {
      pct: null,
      note: "The 40th year of the 39-year recovery period takes a partial rate (Pub. 946), not worked out here.",
    };
  return { pct: LATER_YEAR_PCT, note: `Business use began ${firstUsed}: the later-year rate.` };
}

/**
 * Form 8829 for one home. `officeSqft` is line 1, `homeSqft` line 2, `line29Cents` Schedule C line 29 (line 8).
 */
export function form8829(
  input: Form8829Input,
  officeSqft: number,
  homeSqft: number,
  line29Cents: number,
  year: number,
): Form8829Result {
  const warnings: string[] = [];
  const area = Math.max(0, Math.floor(officeSqft));
  const whole = Math.max(1, Math.floor(homeSqft));
  if (area > whole)
    warnings.push("The business area entered is larger than the whole home; check both figures.");
  // Line 3 as a percentage to two decimals, the precision the form's box takes; lines 13, 24 and 40 use it.
  const pct = Math.min(10000, Math.round((area / whole) * 10000));
  const share = (cents: number) => Math.round((cents * pct) / 10000);

  const line8 = Math.round(line29Cents);
  const mortgage = nn(input.mortgageInterestCents);
  const taxes = nn(input.realEstateTaxesCents);
  const l10b = input.itemizes ? mortgage : 0;
  const l11b = input.itemizes ? taxes : 0;
  const l12b = l10b + l11b;
  const l13 = share(l12b);
  const l14 = l13; // no direct casualty, mortgage or tax amounts (column (a) of line 12 is 0)
  const l15 = Math.max(0, line8 - l14);
  const l16b = input.itemizes ? 0 : mortgage;
  const l17b = input.itemizes ? 0 : taxes;
  const l18b = nn(input.insuranceCents);
  const l19b = nn(input.rentCents);
  const l20a = nn(input.directRepairsCents);
  const l20b = nn(input.repairsCents);
  const l21b = nn(input.utilitiesCents);
  const l22b = nn(input.otherCents);
  const l23a = l20a;
  const l23b = l16b + l17b + l18b + l19b + l20b + l21b + l22b;
  const l24 = share(l23b);
  const l25 = nn(input.carryoverOperatingCents);
  const l26 = l23a + l24 + l25;
  const l27 = Math.min(l15, l26);
  const l28 = l15 - l27;

  // Part III
  let l37: number | null = null;
  let l38: number | null = null;
  let l39: number | null = null;
  let l40: number | null = null;
  let l41: number | null = null;
  let l42 = 0;
  let depNote = "No home depreciation entered (a renter, or not claimed here).";
  if (input.depreciation) {
    l37 = nn(input.depreciation.basisCents);
    l38 = Math.min(nn(input.depreciation.landCents), l37);
    if (nn(input.depreciation.landCents) > l37)
      warnings.push(
        "The land's value entered is more than the home's basis; line 38 is held to line 37.",
      );
    l39 = l37 - l38;
    l40 = share(l39);
    const r = depreciationPct(input.depreciation.firstUsed, year);
    depNote = r.note;
    if (r.pct == null) warnings.push(`Line 42 (home depreciation) is left out: ${r.note}`);
    else {
      l41 = Math.round(r.pct * 1000) / 1000;
      l42 = Math.round(((l40 * r.pct) / 100) * (input.yearShare ?? 1));
    }
  }
  const l29 = 0; // excess casualty losses: not built
  const l30 = l42;
  const l31 = nn(input.carryoverDepreciationCents);
  const l32 = l29 + l30 + l31;
  const l33 = Math.min(l28, l32);
  const l34 = l14 + l27 + l33;
  const l35 = 0;
  const l36 = l34 - l35;
  const l43 = Math.max(0, l26 - l27);
  const l44 = Math.max(0, l32 - l33);

  if (input.itemizes && (mortgage > 0 || taxes > 0))
    warnings.push(
      "Form 8829 lines 10 and 11 take what Schedule A would allow. If the mortgage interest limits or the state and local tax cap cut either, the part cut goes on line 16 or 17 instead (Instructions for Form 8829, Line 11 Worksheet); check with your preparer.",
    );
  if (!input.itemizes && (mortgage > 0 || taxes > 0))
    warnings.push(
      "With the standard deduction, the business share of mortgage interest and real estate taxes goes on lines 16 and 17, which the line 8 limit can cut; the rest of them is not deductible.",
    );
  if (l43 > 0 || l44 > 0)
    warnings.push(
      `Form 8829 is limited by line 8 (Schedule C line 29): ${usd(l43 + l44)} carries to next year (line 43 ${usd(l43)}, line 44 ${usd(l44)}). Enter them as next year's carryovers.`,
    );
  if (area > 0 && l40 != null && l42 > 0)
    warnings.push(
      'Depreciation claimed on the home (or allowable, even if not claimed) lowers its basis, and that part of a later gain on selling the home is taxed (Pub. 587, "Selling Your Home"); keep each year\'s Form 8829.',
    );

  const pctLine = (line: string, label: string, note?: string): F8829Line => ({
    line,
    label,
    amount: pct,
    unit: "%",
    ...(note ? { note } : {}),
  });
  const lines: F8829Line[] = [
    {
      line: "1",
      label: "Area used regularly and exclusively for business, or for storage of inventory",
      amount: area,
      unit: "sqft",
    },
    { line: "2", label: "Total area of home", amount: whole, unit: "sqft" },
    pctLine("3", "Line 1 divided by line 2"),
    pctLine("7", "Business percentage", "Lines 4 to 6 are for daycare only."),
    {
      line: "8",
      label: "Schedule C line 29 (the limit)",
      amount: line8,
      note: "All gross income is taken as coming from the business use of the home; no gains or losses from Form 8949 or 4797.",
    },
    {
      line: "10",
      label: "Deductible mortgage interest",
      direct: null,
      indirect: l10b,
      amount: null,
    },
    { line: "11", label: "Real estate taxes", direct: null, indirect: l11b, amount: null },
    { line: "12", label: "Add lines 9, 10 and 11", direct: 0, indirect: l12b, amount: null },
    { line: "13", label: "Line 12 column (b) times line 7", amount: l13 },
    { line: "14", label: "Line 12 column (a) plus line 13", amount: l14 },
    { line: "15", label: "Line 8 less line 14 (not below 0)", amount: l15 },
    { line: "16", label: "Excess mortgage interest", direct: null, indirect: l16b, amount: null },
    { line: "17", label: "Excess real estate taxes", direct: null, indirect: l17b, amount: null },
    { line: "18", label: "Insurance", direct: null, indirect: l18b, amount: null },
    { line: "19", label: "Rent", direct: null, indirect: l19b, amount: null },
    { line: "20", label: "Repairs and maintenance", direct: l20a, indirect: l20b, amount: null },
    { line: "21", label: "Utilities", direct: null, indirect: l21b, amount: null },
    { line: "22", label: "Other expenses", direct: null, indirect: l22b, amount: null },
    { line: "23", label: "Add lines 16 through 22", direct: l23a, indirect: l23b, amount: null },
    { line: "24", label: "Line 23 column (b) times line 7", amount: l24 },
    { line: "25", label: "Carryover of prior year operating expenses", amount: l25 },
    { line: "26", label: "Line 23 column (a), line 24 and line 25", amount: l26 },
    { line: "27", label: "Allowable operating expenses (smaller of line 15 or 26)", amount: l27 },
    {
      line: "28",
      label: "Limit on excess casualty losses and depreciation (line 15 less line 27)",
      amount: l28,
    },
    {
      line: "29",
      label: "Excess casualty losses",
      amount: null,
      note: "Casualty losses are not worked out here.",
    },
    { line: "30", label: "Depreciation of your home (line 42)", amount: l30 },
    {
      line: "31",
      label: "Carryover of prior year excess casualty losses and depreciation",
      amount: l31,
    },
    { line: "32", label: "Add lines 29 through 31", amount: l32 },
    {
      line: "33",
      label: "Allowable excess casualty losses and depreciation (smaller of line 28 or 32)",
      amount: l33,
    },
    { line: "34", label: "Add lines 14, 27 and 33", amount: l34 },
    { line: "35", label: "Casualty loss portion", amount: null },
    {
      line: "36",
      label: "Allowable expenses for business use of your home (to Schedule C line 30)",
      amount: l36,
    },
    { line: "37", label: "Smaller of the home's adjusted basis or fair market value", amount: l37 },
    { line: "38", label: "Value of land included on line 37", amount: l38 },
    { line: "39", label: "Basis of building", amount: l39 },
    { line: "40", label: "Business basis of building (line 39 times line 7)", amount: l40 },
    {
      line: "41",
      label: "Depreciation percentage",
      amount: l41 == null ? null : Math.round(l41 * 1000),
      unit: "%3",
      note: depNote,
    },
    {
      line: "42",
      label: "Depreciation allowable (line 40 times line 41)",
      amount: input.depreciation ? l42 : null,
    },
    { line: "43", label: "Operating expenses carried to next year", amount: l43 },
    {
      line: "44",
      label: "Excess casualty losses and depreciation carried to next year",
      amount: l44,
    },
  ];
  return {
    lines,
    businessPctHundredths: pct,
    line36Cents: l36,
    depreciationCents: l42,
    carryoverOperatingCents: l43,
    carryoverDepreciationCents: l44,
    warnings,
  };
}

const dollars = (cents: number) => (cents / 100).toFixed(2);

/** A line's amount as text for the CSV and PDF: dollars, a percentage, square feet or the two columns. */
export function f8829Text(l: F8829Line): string {
  if (l.direct !== undefined || l.indirect !== undefined) {
    const cols = [
      l.direct ? `(a) ${dollars(l.direct)}` : "",
      l.indirect ? `(b) ${dollars(l.indirect)}` : "",
    ].filter(Boolean);
    return cols.join("  ");
  }
  if (l.amount == null) return "";
  if (l.unit === "%") return `${(l.amount / 100).toFixed(2)}%`;
  if (l.unit === "%3") return `${(l.amount / 1000).toFixed(3)}%`;
  if (l.unit === "sqft") return `${l.amount} sq ft`;
  return dollars(l.amount);
}

/**
 * The year to `months` twelfths: each whole-year expense and the depreciation scaled, carryovers kept, for the
 * quarterly estimates (a period's line 30 estimated from the year's figures, since the seller enters a year's).
 * `months` is the period's share of the months of business use in twelfths, not calendar months: the caller
 * (`homeOfficeThrough`) passes 12 x (business months counted by the date) / (business months in the year).
 */
export function form8829Through(input: Form8829Input, months: number): Form8829Input {
  const k = Math.max(0, Math.min(12, months)) / 12;
  const s = (c: number) => Math.round(nn(c) * k);
  return {
    ...input,
    mortgageInterestCents: s(input.mortgageInterestCents),
    realEstateTaxesCents: s(input.realEstateTaxesCents),
    insuranceCents: s(input.insuranceCents),
    rentCents: s(input.rentCents),
    repairsCents: s(input.repairsCents),
    utilitiesCents: s(input.utilitiesCents),
    otherCents: s(input.otherCents),
    directRepairsCents: s(input.directRepairsCents),
    yearShare: k,
  };
}
