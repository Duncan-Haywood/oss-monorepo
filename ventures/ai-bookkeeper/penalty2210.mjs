// The underpayment-of-estimated-tax penalty (Form 2210, Part III) for an individual who files a
// calendar-year Form 1040. Section A (lines 10 to 18) finds each date's underpayment from the
// required installments and the payments credited by each date; Section B (the "Penalty
// Worksheet" in the instructions) charges each underpayment at the IRS underpayment rate for the
// days it stays unpaid, through April 15 of the next year, applying later payments to the earliest
// unpaid installment first.
//
// Source, read 2026-11-11 (pdftotext of irs.gov/pub/irs-pdf/f2210.pdf, "Form 2210 (2025) Created
// 10/21/25", and i2210.pdf, "Instructions for Form 2210 (2025)"): the line wording below, the
// worksheet's four rate periods (Apr 16-Jun 30, Jul 1-Sep 30, Oct 1-Dec 31, Jan 1-Apr 15) each
// multiplying "underpayment x days / 365 x 0.07" (366 in a leap year: the 2024 worksheet, i2210--2024.pdf
// from irs.gov/pub/irs-prior, read 2026-11-13, and its Example 5), Table 2 (total days per period) and Examples 1,
// 3 and 4, all reproduced in penalty2210.test.mjs. The quarterly underpayment rates are the IRS
// page irs.gov/payments/quarterly-interest-rates, read the same day: 8% through 2024, 7% for every
// quarter of 2025, 2026 Q1 7%, Q2 6%, Q3 7%, Q4 7%. A rate for a quarter not on file is taken as
// the last one on file, and the result says so; pass `rates` to replace it.
//
// Box D (added 2026-11-11): by default withholding counts as one quarter on each date (the
// instructions, "Line 11": "one-fourth of these amounts on each payment due date unless you can
// show otherwise"); pass `withheld` [{ date, cents }] to treat it as paid on the dates actually
// withheld, which is what checking box D does. Either way withholding never goes on the
// worksheet's line 1b ("Do not enter any withheld federal income tax ... on line 1b").
// January 31 rule (added 2026-11-11, same instructions, "Line 11"): "If you file your return and pay
// the tax due by January 31, 2026, include on line 11, column (d), the amount of tax you pay with
// your tax return. In this case, you won't owe a penalty for the payment due on January 15, 2026."
// A payment marked { withReturn: true } dated after the January due date and by January 31 goes in
// column (d), and the worksheet applies what is left of it to earlier columns only. Filed later it
// is an ordinary payment dated the filing day (Table 1). January 31 moves past a weekend or DC
// holiday (IRC 7503, `fileAndPayDeadline`): for 2025 the last day is Monday, February 2, 2026.
// Not modelled: waivers, fiscal
// years, farmers and fishers, Form 1040-NR's two-column variant. Day counts use the printed dates
// (4/15, 6/15, 9/15, 1/15) as the worksheet does; a payment made by the date moved for a weekend
// or holiday (IRC 7503, `estimatedDueDates`) counts as on time. Amounts are cents.
import { estimatedDueDates, fileAndPayDeadline } from "./taxforms.mjs";

// Underpayment rate per calendar quarter, "YYYY-Q" (IRC 6621(a)(2) for individuals).
export const UNDERPAYMENT_RATES = {
  "2024-1": 0.08, "2024-2": 0.08, "2024-3": 0.08, "2024-4": 0.08,
  "2025-1": 0.07, "2025-2": 0.07, "2025-3": 0.07, "2025-4": 0.07,
  "2026-1": 0.07, "2026-2": 0.06, "2026-3": 0.07, "2026-4": 0.07,
  // IR-2026-144 (Nov. 24, 2026), Rev. Rul. 2026-25 (IRB 2026-51): 8% from January 1, 2027.
  "2027-1": 0.08,
};
const LAST_ON_FILE = "2027-1";

const DAY = 86400000;
const t = (iso) => Date.parse(iso + "T00:00:00Z");
const days = (a, b) => Math.round((t(b) - t(a)) / DAY);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

// The worksheet's printed due dates: 4/15, 6/15, 9/15 and 1/15 of the next year.
export function printedDueDates(year) {
  return [`${year}-04-15`, `${year}-06-15`, `${year}-09-15`, `${year + 1}-01-15`];
}

// The rate periods a tax year's penalty runs over: the rest of Q2 from April 16, Q3, Q4 and the
// next year's Q1 extended to April 15 (the worksheet's Rate Periods 1 to 4). Each is
// { start, end, rate, key } where days are counted from `start` (exclusive) to `end` (inclusive).
export function ratePeriods(year, rates = {}) {
  const warnings = [];
  const spec = [
    [`${year}-04-15`, `${year}-06-30`, `${year}-2`],
    [`${year}-06-30`, `${year}-09-30`, `${year}-3`],
    [`${year}-09-30`, `${year}-12-31`, `${year}-4`],
    [`${year}-12-31`, `${year + 1}-04-15`, `${year + 1}-1`],
  ];
  const periods = spec.map(([start, end, key]) => {
    let rate = rates[key] ?? UNDERPAYMENT_RATES[key];
    if (rate === undefined) {
      rate = UNDERPAYMENT_RATES[LAST_ON_FILE];
      warnings.push(`No IRS underpayment rate on file for ${key.replace("-", " Q")}; ${+(rate * 100).toFixed(4)}% (the last one on file, ${LAST_ON_FILE.replace("-", " Q")}) is used. Check irs.gov/payments/quarterly-interest-rates or pass rates.`);
    }
    // Each period sits inside one calendar year and divides by that year's length: the 2024
    // worksheet prints "÷ 366" for its three 2024 periods and "÷ 365" for January to April 2025.
    const y = +end.slice(0, 4);
    const yearDays = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
    return { start, end, rate, key, yearDays };
  });
  return { periods, warnings };
}

// Section A, lines 10 to 18. required[4] are line 10, credits[4] line 11 (payments and withholding
// credited to each column). Returns one object per column with the form's line numbers.
export function sectionA(required, credits) {
  const cols = [];
  for (let j = 0; j < 4; j++) {
    const l10 = required[j], l11 = credits[j];
    const prev = cols[j - 1];
    const l12 = j === 0 ? 0 : prev.l18;
    const l13 = l11 + l12;
    const l14 = j === 0 ? 0 : prev.l16 + prev.l17;
    const l15 = j === 0 ? l11 : Math.max(0, l13 - l14);
    const l16 = j > 0 && l15 === 0 ? l14 - l13 : 0;
    const l17 = l10 >= l15 ? l10 - l15 : 0;
    const l18 = l15 > l10 ? l15 - l10 : 0;
    cols.push({ l10, l11, l12, l13, l14, l15, l16, l17, l18 });
  }
  return cols;
}

// Line 11 of each column: estimated payments made by that column's due date and after the
// previous one's, plus a quarter of the year's withholding on each date. Payments are
// [{ date: "YYYY-MM-DD", cents }]; an overpayment from last year's return is a payment dated
// April 15 (instructions, Table 1). With `withheld` (box D, an array of the same shape) each
// withholding counts in the column whose window holds its date, like a payment.
const withEarlyReturn = (due, p) => !!p.withReturn && p.date > due[3] && p.date <= fileAndPayDeadline(+due[3].slice(0, 4) - 1);
const inColumn = (due, j) => (p) => (withEarlyReturn(due, p) ? j === 3 : p.date <= due[j] && (j === 0 || p.date > due[j - 1]));
const total = (xs) => xs.reduce((s, p) => s + Math.max(0, p.cents || 0), 0);
export function creditsByColumn(year, payments = [], withholding = 0, withheld = null) {
  const due = estimatedDueDates(year);
  const wh = Math.max(0, withholding || 0);
  const quarter = (j) => Math.round((wh * (j + 1)) / 4) - Math.round((wh * j) / 4);
  return due.map((d, j) => total(payments.filter(inColumn(due, j))) + (withheld ? total(withheld.filter(inColumn(due, j))) : quarter(j)));
}

// Box D input check: each withholding needs an ISO date inside the tax year and a finite amount.
export function checkWithheld(year, withheld) {
  if (!Array.isArray(withheld)) throw new Error("withheld takes [{ date: \"YYYY-MM-DD\", cents }].");
  for (const w of withheld) {
    if (!/^\d{4}-\d\d-\d\d$/.test(w?.date ?? "") || !Number.isFinite(w.cents)) throw new Error(`Each withholding needs a date (YYYY-MM-DD) and an amount; got ${JSON.stringify(w)}.`);
    if (!w.date.startsWith(`${year}-`)) throw new Error(`Withholding dated ${w.date} is outside ${year}; only tax withheld during the year counts (box D).`);
  }
  return withheld;
}

// Section B, the penalty worksheet. underpayments[4] are Section A line 17. Payments made after a
// column's date pay its underpayment in the order made, earliest column first (line 1b); withheld
// tax is never applied there. Returns each column's line 1b entries and its four rate-period
// amounts (lines 4, 7, 10, 13) and the total (line 14).
export function penaltyWorksheet(year, underpayments, payments = [], opts = {}) {
  const { periods, warnings } = ratePeriods(year, opts.rates);
  const printed = printedDueDates(year);
  const due = estimatedDueDates(year);
  const stop = `${year + 1}-04-15`;
  const left = underpayments.map((u) => Math.max(0, u));
  const applied = [[], [], [], []];
  const sorted = payments.filter((p) => (p.cents || 0) > 0).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const p of sorted) {
    let amount = p.cents;
    for (let j = 0; j < 4 && amount > 0; j++) {
      if (!(p.date > due[j]) || left[j] <= 0) continue;
      if (j === 3 && withEarlyReturn(due, p)) continue; // already on line 11, column (d)
      const use = Math.min(left[j], amount);
      applied[j].push({ date: p.date, cents: use });
      left[j] -= use;
      amount -= use;
    }
  }
  const cols = underpayments.map((u, j) => {
    const pieces = [...applied[j]];
    if (left[j] > 0) pieces.push({ date: null, cents: left[j] }); // unpaid: runs to April 15
    const lines = periods.map((per) => {
      let amount = 0;
      const dayCounts = [];
      for (const piece of pieces) {
        const paid = piece.date && piece.date < stop ? piece.date : stop;
        const from = printed[j] > per.start ? printed[j] : per.start;
        const to = paid < per.end ? paid : per.end;
        const n = Math.max(0, days(from, to));
        if (!n) continue;
        dayCounts.push(n);
        // One computation per payment, each rounded to the cent (instructions, "Line 4" and Example 5).
        amount += Math.round((piece.cents * n * per.rate) / per.yearDays);
      }
      return { period: `${iso(t(per.start) + DAY)} to ${per.end}`, rate: per.rate, days: dayCounts, cents: amount };
    });
    return { due: printed[j], underpayment: Math.max(0, u), paidBy: applied[j], unpaid: left[j], lines, penalty: lines.reduce((s, l) => s + l.cents, 0) };
  });
  return { columns: cols, penalty: cols.reduce((s, c) => s + c.penalty, 0), rates: periods, warnings };
}

// The whole of Part III for one set of required installments (25% each, or Schedule AI line 27).
// `withheld` [{ date, cents }] figures it with box D checked (withholding on its actual dates).
export function form2210Penalty(year, required, { payments = [], withholding = 0, withheld = null, rates } = {}) {
  if (withheld) checkWithheld(year, withheld);
  const credits = creditsByColumn(year, payments, withholding, withheld);
  const a = sectionA(required, credits);
  const b = penaltyWorksheet(year, a.map((c) => c.l17), payments, { rates });
  return { required, credits, boxD: !!withheld, sectionA: a, worksheet: b.columns, penalty: b.penalty, rates: b.rates, warnings: b.warnings };
}
