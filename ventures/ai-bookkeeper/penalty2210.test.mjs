import { test } from "node:test";
import assert from "node:assert/strict";
import { sectionA, creditsByColumn, penaltyWorksheet, form2210Penalty, ratePeriods } from "./penalty2210.mjs";

// Every figure below is printed in "Instructions for Form 2210 (2025)" (irs.gov/pub/irs-pdf/i2210.pdf,
// read with pdftotext 2026-11-11) or on irs.gov/payments/quarterly-interest-rates the same day.
const D = (x) => Math.round(x * 100);

test("Example 1: line 11 is withholding a quarter a date, last year's overpayment on April 15, payments in their window", () => {
  // Filed 2024 on April 1, 2025 with a $1,000 overpayment applied; $4,000 withheld; $500 on 9/15/25 and 1/15/26.
  const credits = creditsByColumn(2025, [{ date: "2025-04-15", cents: D(1000) }, { date: "2025-09-15", cents: D(500) }, { date: "2026-01-15", cents: D(500) }], D(4000));
  assert.deepEqual(credits, [D(2000), D(1000), D(1500), D(1500)]); // "enter $2,000 ... $1,000 ... $1,500"
});

test("Example 3: line 1a is 4,000 then 3,000 in columns (b) to (d), and line 1b applies payments to the earliest column", () => {
  const payments = [{ date: "2025-04-30", cents: D(2000) }, { date: "2025-06-15", cents: D(3000) }, { date: "2025-09-15", cents: D(4000) }, { date: "2026-01-15", cents: D(4000) }];
  const r = form2210Penalty(2025, [D(4000), D(4000), D(4000), D(4000)], { payments });
  assert.deepEqual(r.sectionA.map((c) => c.l17), [D(4000), D(3000), D(3000), D(3000)]);
  const [a, b, c, d] = r.worksheet;
  assert.deepEqual(a.paidBy, [{ date: "2025-04-30", cents: D(2000) }, { date: "2025-06-15", cents: D(2000) }]); // "04/30 $2,000" and "06/15 $2,000"
  assert.deepEqual(b.paidBy, [{ date: "2025-09-15", cents: D(3000) }]); // "09/15 $3,000"
  assert.deepEqual(c.paidBy, [{ date: "2026-01-15", cents: D(3000) }]); // "01/15 $3,000"
  assert.deepEqual(d.paidBy, []); // "Do not enter any payment on line 1b, column (d)"
  // Example 4: line 3, column (a) is "15" (04/15 to 04/30) and "61" (04/15 to 06/15).
  assert.deepEqual(a.lines[0].days, [15, 61]);
  // Hand check of the worksheet at 7%: amount x days / 365 x 0.07, each entry rounded to the cent.
  const amt = (cents, n) => Math.round((cents * n * 0.07) / 365);
  assert.equal(a.penalty, amt(D(2000), 15) + amt(D(2000), 61)); // one rounded entry per payment (line 4)
  // Line 1a of each column is Section A line 17 (Example 3: 4,000 then 3,000).
  assert.deepEqual(r.worksheet.map((col) => col.underpayment), [D(4000), D(3000), D(3000), D(3000)]);
  assert.equal(b.penalty, amt(D(3000), 15) + amt(D(3000), 77));
  assert.equal(c.penalty, amt(D(3000), 15) + amt(D(3000), 92) + amt(D(3000), 15));
  assert.equal(d.penalty, amt(D(3000), 90));
  assert.equal(r.penalty, a.penalty + b.penalty + c.penalty + d.penalty);
  assert.equal(r.warnings.length, 0);
});

test("Table 2: total days per rate period when nothing is ever paid", () => {
  const w = penaltyWorksheet(2025, [D(100), D(100), D(100), D(100)], []);
  const grid = w.columns.map((c) => c.lines.map((l) => (l.days[0] ?? 0)));
  assert.deepEqual(grid, [[76, 92, 92, 105], [15, 92, 92, 105], [0, 15, 92, 105], [0, 0, 0, 90]]);
  assert.ok(w.rates.every((p) => p.rate === 0.07)); // the 2025 worksheet prints 0.07 in every period
});

test("Section A carries an overpayment forward and a short payment's leftover underpayment (line 16)", () => {
  const over = sectionA([100, 100, 100, 100], [250, 0, 0, 100]);
  assert.deepEqual(over.map((c) => c.l17), [0, 0, 50, 50]); // (d): 100 paid, 50 of it first covers (c)
  assert.deepEqual(over.map((c) => c.l18), [150, 50, 0, 0]);
  const short = sectionA([100, 100, 100, 100], [0, 30, 0, 0]);
  assert.equal(short[1].l16, 70); // 30 paid against column (a)'s 100: 70 still owed on it
  assert.deepEqual(short.map((c) => c.l17), [100, 100, 100, 100]);
});

test("a payment made on the Monday after a Sunday due date is on time", () => {
  // June 15, 2025 was a Sunday, so the second payment was due Monday June 16.
  const r = form2210Penalty(2025, [0, D(1000), 0, 0], { payments: [{ date: "2025-06-16", cents: D(1000) }] });
  assert.equal(r.penalty, 0);
});

test("2026 uses the IRS quarterly rates (6% in Q2, 8% from January 2027) with nothing missing", () => {
  // 2027 Q1: IR-2026-144, Nov. 24, 2026 ("8% for underpayments"), read 2026-11-30.
  const { periods, warnings } = ratePeriods(2026);
  assert.deepEqual(periods.map((p) => p.rate), [0.06, 0.07, 0.07, 0.08]);
  assert.deepEqual(warnings, []);
  assert.equal(ratePeriods(2026, { "2027-1": 0.05 }).periods[3].rate, 0.05);
  // A year whose rates are not out yet takes the last one on file and says so.
  const later = ratePeriods(2027);
  assert.deepEqual(later.periods.map((p) => p.rate), [0.08, 0.08, 0.08, 0.08]);
  assert.equal(later.warnings.length, 4);
  assert.match(later.warnings[0], /2027 Q2; 8% \(the last one on file, 2027 Q1\)/);
  assert.deepEqual(ratePeriods(2024).periods.map((p) => p.rate), [0.08, 0.08, 0.08, 0.07]);
});

test("a payment after April 15 of the next year stops the count at April 15", () => {
  const w = penaltyWorksheet(2025, [D(1000), 0, 0, 0], [{ date: "2026-06-01", cents: D(1000) }]);
  assert.deepEqual(w.columns[0].lines.map((l) => l.days[0]), [76, 92, 92, 105]);
});

test("2024 (a leap year): the worksheet divides 2024's periods by 366 and rounds each payment's entry (Example 5)", () => {
  // Instructions for Form 2210 (2024), irs.gov/pub/irs-prior/i2210--2024.pdf, read 2026-11-13: Example 3's
  // facts with 2024 dates; Example 5 enters "$6.56" ($2,000 x (15 / 366) x 0.08) and "$26.67"
  // ($2,000 x (61 / 366) x 0.08) on line 4, column (a). Rate Period 4 (Jan 1 - Apr 15, 2025) is "/ 365 x 0.07".
  const payments = [{ date: "2024-04-30", cents: D(2000) }, { date: "2024-06-15", cents: D(3000) }, { date: "2024-09-15", cents: D(4000) }, { date: "2025-01-15", cents: D(4000) }];
  const r = form2210Penalty(2024, [D(4000), D(4000), D(4000), D(4000)], { payments });
  assert.deepEqual(r.worksheet[0].lines[0].days, [15, 61]);
  assert.equal(r.worksheet[0].lines[0].cents, 656 + 2667);
  assert.deepEqual(r.rates.map((p) => p.yearDays), [366, 366, 366, 365]);
  assert.equal(r.warnings.length, 0);
  // Nothing paid: Table 2's days (the same 76, 92, 92, 105 as 2025) at 8% / 366, then 7% / 365.
  const w = penaltyWorksheet(2024, [D(1000), 0, 0, 0], []);
  assert.deepEqual(w.columns[0].lines.map((l) => l.cents), [76, 92, 92].map((n) => Math.round((D(1000) * n * 0.08) / 366)).concat(Math.round((D(1000) * 105 * 0.07) / 365)));
});

test("January 31 rule: tax paid with a return filed by January 31 goes in column (d) and the January 15 installment owes nothing", () => {
  // Instructions for Form 2210 (2025), "Line 11": "If you file your return and pay the tax due by
  // January 31, 2026, include on line 11, column (d) ... you won't owe a penalty for the payment
  // due on January 15, 2026."
  const req = [0, 0, 0, D(4000)];
  const at7 = (cents, n) => Math.round((cents * n * 0.07) / 365);
  const onTime = form2210Penalty(2025, req, { payments: [{ date: "2026-01-30", cents: D(4000), withReturn: true }] });
  assert.equal(onTime.credits[3], D(4000));
  assert.equal(onTime.penalty, 0);
  // January 31, 2026 is a Saturday, so IRC 7503 makes Monday, February 2 the last day: still on time.
  const monday = form2210Penalty(2025, req, { payments: [{ date: "2026-02-02", cents: D(4000), withReturn: true }] });
  assert.equal(monday.credits[3], D(4000));
  assert.equal(monday.penalty, 0);
  // Filed February 3: an ordinary payment dated the filing day (Table 1), 19 days late.
  const late = form2210Penalty(2025, req, { payments: [{ date: "2026-02-03", cents: D(4000), withReturn: true }] });
  assert.equal(late.credits[3], 0);
  assert.equal(late.penalty, at7(D(4000), 19));
  // Tax year 2024: January 31, 2025 was a Friday, so a return paid Saturday, February 1 is late.
  const sat = form2210Penalty(2024, req, { payments: [{ date: "2025-02-01", cents: D(4000), withReturn: true }] });
  assert.equal(sat.credits[3], 0);
  assert.ok(sat.penalty > 0);
  // The same January 30 payment not marked as paid with the return is an ordinary late payment.
  assert.equal(form2210Penalty(2025, req, { payments: [{ date: "2026-01-30", cents: D(4000) }] }).penalty, at7(D(4000), 15));
  // By January 31 it first pays earlier columns' shortfalls (line 1b), and never column (d) twice.
  const mixed = form2210Penalty(2025, [D(1000), 0, 0, D(1000)], { payments: [{ date: "2026-01-31", cents: D(2000), withReturn: true }] });
  assert.deepEqual(mixed.sectionA.map((c) => c.l17), [D(1000), 0, 0, 0]);
  assert.deepEqual(mixed.worksheet[0].paidBy, [{ date: "2026-01-31", cents: D(1000) }]);
  assert.deepEqual(mixed.worksheet[3].paidBy, []);
});

test("a missing quarter's rate prints as a plain percentage", () => {
  // The fallback is printed through toFixed: 0.07 * 100 alone is 7.000000000000001 in floating point.
  assert.match(ratePeriods(2028).warnings[0], /2028 Q2; 8% \(the last one on file, 2027 Q1\)/);
});
