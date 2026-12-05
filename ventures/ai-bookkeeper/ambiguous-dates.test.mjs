import { test } from "node:test";
import assert from "node:assert/strict";
import { readStatement } from "./bank.mjs";

const csv = (dates) => "Date,Description,Amount\n" + dates.map((d, i) => `${d},ITEM ${i},-${i + 1}.00`).join("\n") + "\n";

test("all-ambiguous dates that only pack into a short span day first are read day first", () => {
  const r = readStatement(csv(["05/03/2026", "06/03/2026", "08/03/2026", "09/03/2026"]));
  assert.deepEqual(r.rows.map((x) => x.date), ["2026-03-05", "2026-03-06", "2026-03-08", "2026-03-09"]);
  assert.match(r.inferred ?? "", /day first/);
});

test("the same shape month first stays month first", () => {
  const r = readStatement(csv(["03/05/2026", "03/06/2026", "03/08/2026", "03/09/2026"]));
  assert.deepEqual(r.rows.map((x) => x.date), ["2026-03-05", "2026-03-06", "2026-03-08", "2026-03-09"]);
});

test("a given dayFirst wins", () => {
  const r = readStatement(csv(["05/03/2026", "06/03/2026", "08/03/2026", "09/03/2026"]), { dayFirst: false });
  assert.equal(r.rows[0].date, "2026-05-03");
});

test("two rows are too few to override the month-first default", () => {
  assert.equal(readStatement(csv(["05/01/2026", "09/01/2026"])).rows[0].date, "2026-05-01");
});

test("a file whose dates read either way says so when it falls back to month first", () => {
  // Shape of OCA's meta_data_separated_credit_debit sample (4 rows, 01/04 and 02/04).
  const r = readStatement("Date,Label,Debit,Credit\n01/04/20,A,\"-50,00\",\n01/04/20,B,\"-100,00\",\n02/04/20,C,\"-80,68\",\n02/04/20,D,,\"1300,00\"\n", { decimalComma: true });
  assert.match(r.inferred ?? "", /day first or month first/);
});

test("no ambiguity note once a date settles the order", () => {
  const r = readStatement(csv(["13/03/2026", "06/03/2026", "08/03/2026", "09/03/2026"]));
  assert.doesNotMatch(r.inferred ?? "", /month first \(US\)/);
});

test("a two-row file whose dates read either way still says it read them month first", () => {
  // Quality re-audit 2026-12-01 (portfolio/quality/audits/2026-12-01-ai-bookkeeper-reaudit.json): only 3+ rows got the note.
  // Date,Description,Amount alone is read as an Amex file (US, month first, no note), so a generic Debit/Credit layout.
  const r = readStatement("Date,Memo,Debit,Credit\n03/04/2026,A,1.00,\n04/05/2026,B,,2.00\n");
  assert.deepEqual(r.rows.map((x) => x.date), ["2026-03-04", "2026-04-05"]);
  assert.match(r.inferred ?? "", /day first or month first/);
});

test("a single-row file gets no ambiguity note (one date has no order to settle)", () => {
  assert.doesNotMatch(readStatement("Date,Memo,Debit,Credit\n03/04/2026,A,1.00,\n").inferred ?? "", /day first or month first/);
});
