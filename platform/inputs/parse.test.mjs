// node --test platform/inputs/parse.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { parseAmount, parseDate, detectDateOrder, parseCsv, checkNumberParser } from "./parse.mjs";

const v = (r) => (assert.equal(r.error, null, `unexpected error ${r.error}`), r.value);
const err = (r) => (assert.equal(r.value, null), r.error);

test("amounts: separators, currency, signs", () => {
  assert.equal(v(parseAmount("1200")), 1200);
  assert.equal(v(parseAmount("1,200")), 1200);
  assert.equal(v(parseAmount("12,345,678.9")), 12345678.9);
  assert.equal(v(parseAmount(" $1,200.50 ")), 1200.5);
  assert.equal(v(parseAmount("USD 1,200")), 1200);
  assert.equal(v(parseAmount("1 200")), 1200);
  assert.equal(v(parseAmount("1 200")), 1200);
  assert.equal(v(parseAmount("-5")), -5);
  assert.equal(v(parseAmount("−5")), -5);
  assert.equal(v(parseAmount("-$5.25")), -5.25);
  assert.equal(v(parseAmount("$-5.25")), -5.25);
  assert.equal(v(parseAmount("(1,200.00)")), -1200);
  assert.equal(v(parseAmount("+7")), 7);
  assert.equal(v(parseAmount(".5")), 0.5);
  assert.equal(v(parseAmount("5.")), 5);
  assert.equal(v(parseAmount(42)), 42);
  assert.ok(Object.is(v(parseAmount("-0")), 0));
});

test("amounts: blanks are errors, not defaults", () => {
  assert.equal(err(parseAmount("")), "required");
  assert.equal(err(parseAmount("   ")), "required");
  assert.equal(err(parseAmount(null)), "required");
  assert.equal(err(parseAmount(undefined)), "required");
  assert.deepEqual(parseAmount("", { required: false }), { value: null, error: null });
});

test("amounts: malformed input is rejected, never truncated", () => {
  assert.equal(err(parseAmount("1,2")), "misplaced comma");
  assert.equal(err(parseAmount("12,00,0")), "misplaced comma");
  assert.equal(err(parseAmount("12abc")), "not a number");
  assert.equal(err(parseAmount("abc")), "not a number");
  assert.equal(err(parseAmount("$")), "not a number");
  assert.equal(err(parseAmount("1.2.3")), "not a number");
  assert.equal(err(parseAmount("1e5")), "not a number");
  assert.equal(err(parseAmount(NaN)), "not a number");
  assert.equal(err(parseAmount("7%")), "not a number");
  assert.equal(v(parseAmount("7.5%", { percent: true })), 7.5);
});

test("amounts: decimal comma", () => {
  assert.equal(v(parseAmount("1.200,50", { decimal: "," })), 1200.5);
  assert.equal(v(parseAmount("12,5", { decimal: "," })), 12.5);
  assert.equal(v(parseAmount("1 200,50 €", { decimal: "," })), 1200.5);
  assert.equal(err(parseAmount("1,200.50", { decimal: "," })), "misplaced dot");
  assert.equal(err(parseAmount("1", { decimal: ";" })), 'unknown decimal mark ";"');
});

test("amounts: auto decimal", () => {
  assert.equal(v(parseAmount("1.200,50", { decimal: "auto" })), 1200.5);
  assert.equal(v(parseAmount("1,200.50", { decimal: "auto" })), 1200.5);
  assert.equal(v(parseAmount("12,50", { decimal: "auto" })), 12.5);
  assert.equal(v(parseAmount("1,200", { decimal: "auto" })), 1200);
  assert.equal(v(parseAmount("1.234.567", { decimal: "auto" })), 1234567);
  assert.equal(v(parseAmount("1.5", { decimal: "auto" })), 1.5);
});

test("dates: ISO and month names need no order", () => {
  assert.equal(v(parseDate("2026-04-03")), "2026-04-03");
  assert.equal(v(parseDate("2026-4-3T10:00:00Z")), "2026-04-03");
  assert.equal(v(parseDate("3 Apr 2026")), "2026-04-03");
  assert.equal(v(parseDate("3-Sept-2026")), "2026-09-03");
  assert.equal(v(parseDate("April 3, 2026")), "2026-04-03");
  assert.equal(v(parseDate("June 30 2026")), "2026-06-30");
  assert.equal(err(parseDate("3 Foo 2026")), "unknown month");
});

test("dates: numeric dates need an explicit order", () => {
  assert.match(err(parseDate("03/04/2026")), /order needed/);
  assert.equal(v(parseDate("03/04/2026", "DMY")), "2026-04-03");
  assert.equal(v(parseDate("03/04/2026", "MDY")), "2026-03-04");
  assert.equal(v(parseDate("2026/04/03", "YMD")), "2026-04-03");
  assert.equal(v(parseDate("29.02.2024", "DMY")), "2024-02-29");
  assert.equal(err(parseDate("29.02.2026", "DMY")), "day out of range");
  assert.equal(err(parseDate("13/04/2026", "MDY")), "month out of range");
  assert.equal(err(parseDate("03/04/26", "DMY")), "year must have four digits");
  assert.equal(err(parseDate("")), "required");
  assert.equal(err(parseDate("soon")), "not a date");
  assert.equal(err(parseDate("1/2/2026", "XYZ")), 'unknown date order "XYZ"');
});

test("dates: detecting a column's order", () => {
  assert.equal(detectDateOrder(["01/02/2026", "25/02/2026"]), "DMY");
  assert.equal(detectDateOrder(["01/02/2026", "02/25/2026"]), "MDY");
  assert.equal(detectDateOrder(["01/02/2026", "03/04/2026"]), null);
  assert.equal(detectDateOrder(["13/02/2026", "02/25/2026"]), null);
  assert.equal(detectDateOrder(["2026/02/01", ""]), "YMD");
});

test("csv: quotes, escapes, line endings, BOM", () => {
  const r = parseCsv('\uFEFFname,amount\r\n"Smith, J",1200\n"say ""hi""","line\nbreak"\rlast,1');
  assert.equal(r.error, null);
  assert.equal(r.delimiter, ",");
  assert.deepEqual(r.rows, [["name", "amount"], ["Smith, J", "1200"], ['say "hi"', "line\nbreak"], ["last", "1"]]);
  assert.deepEqual(parseCsv("a;b\n1,5;2").rows, [["a", "b"], ["1,5", "2"]]);
  assert.equal(parseCsv("a\tb\n1\t2").delimiter, "\t");
  assert.deepEqual(parseCsv("a,b\n1,2\n").rows, [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCsv("a,b\n1,\n").rows, [["a", "b"], ["1", ""]]);
  assert.deepEqual(parseCsv("").rows, []);
  assert.match(parseCsv('a,b\n1,"open\n2,3').error, /unclosed quote starting on line 2/);
  assert.deepEqual(parseCsv('"a,b";c', { delimiter: ";" }).rows, [["a,b", "c"]]);
});

test("contract: this module's parser passes, the audits' bugs are caught", () => {
  assert.deepEqual(checkNumberParser(parseAmount), []);
  const cases = (fn) => checkNumberParser(fn).map((f) => f.case);
  assert.deepEqual(cases((s) => parseFloat(s)), ["thousands comma", "thousands comma with cents", "currency symbol", "trailing junk is not a number"]);
  assert.deepEqual(cases((s) => Number(String(s).replace(/,/g, "")) || 0), ["currency symbol", "blank is not a number", "words are not a number", "trailing junk is not a number"]);
  // A copy that returns cents, or throws on bad input, is judged on its own scale.
  assert.deepEqual(cases((s) => { const r = parseAmount(s); if (r.error) throw new Error(r.error); return r.value * 100; }), []);
});
