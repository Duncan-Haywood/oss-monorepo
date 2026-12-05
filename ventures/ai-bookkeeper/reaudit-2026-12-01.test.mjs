// Pins the defects the 2026-12-01 quality re-audit found open
// (portfolio/quality/audits/2026-12-01-ai-bookkeeper-reaudit.json).
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newBooks, importStatement } from "./engine.mjs";
import { estimatedTax } from "./estimatedtax.mjs";
import { suggest, GROCERY_CAUTION } from "./categorize.mjs";

const empty = newBooks();

test("a plan with no asOf says every installment is treated as due", () => {
  const r = estimatedTax(empty, { year: 2026, profit: 5000000 });
  assert.ok(r.payments.every((p) => p.status === "due"));
  assert.ok(r.warnings.some((w) => w.startsWith("No as-of date")));
});

test("a plan made on 2026-12-01 puts the whole balance on the January installment", () => {
  const r = estimatedTax(empty, { year: 2026, profit: 5000000, asOf: "2026-12-01" });
  assert.deepEqual(r.payments.map((p) => p.status), ["past", "past", "past", "due"]);
  assert.equal(r.payments[3].cents, r.safeHarbor.required);
  assert.ok(!r.warnings.some((w) => w.startsWith("No as-of date")));
});

test("the CLI's estimate dates the plan today when --as-of is not given", () => {
  const dir = mkdtempSync(join(tmpdir(), "abk-est-"));
  try {
    const year = new Date().getFullYear() - 1; // a year whose four dates have all passed
    const out = execFileSync(process.execPath, ["cli.mjs", "--books", join(dir, "b.json"), "estimate", "--year", String(year), "--other", "80000", "--json"], { encoding: "utf8", cwd: import.meta.dirname });
    const r = JSON.parse(out);
    assert.ok(r.payments.slice(0, 3).every((p) => p.status === "past"), JSON.stringify(r.payments));
    assert.ok(!r.warnings.some((w) => w.startsWith("No as-of date")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("no estimated payments are required at $999.99 owed, and are at exactly $1,000 (Form 1040-ES: 'at least $1,000')", () => {
  // Find, by bisection on other income, the profit-free return whose tax is exactly $1,000.00 or just under.
  const tax = (cents) => estimatedTax(empty, { year: 2026, otherIncome: cents, qbi: false });
  let lo = 0, hi = 5000000;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (tax(mid).totalTax < 100000) lo = mid; else hi = mid; }
  const under = tax(lo), at = tax(hi);
  assert.ok(under.totalTax < 100000 && at.totalTax >= 100000);
  assert.equal(under.safeHarbor.exempt, true);
  if (at.totalTax === 100000) assert.equal(at.safeHarbor.exempt, false);
  // An exact boundary case regardless of bracket rounding: $1,000.00 withheld short.
  const exact = estimatedTax(empty, { year: 2026, otherIncome: 5000000, qbi: false });
  const w = exact.totalTax - 100000;
  assert.equal(estimatedTax(empty, { year: 2026, otherIncome: 5000000, qbi: false, withholding: w }).safeHarbor.exempt, false);
  assert.equal(estimatedTax(empty, { year: 2026, otherIncome: 5000000, qbi: false, withholding: w + 1 }).safeHarbor.exempt, true);
});

test("grocery chains keep the Meals suggestion but say it is usually personal", () => {
  const m = { memory: new Map(), rules: [] };
  for (const d of ["WHOLE FOODS MARKET #10233", "TRADER JOE'S #552", "KROGER #714", "SAFEWAY 1234"]) {
    const s = suggest({ desc: d, cents: -4210 }, m);
    assert.equal(s.account, "6130", d);
    assert.ok(s.reason.endsWith(GROCERY_CAUTION), `${d}: ${s.reason}`);
  }
  for (const d of ["TAQUERIA EL SOL", "STARBUCKS STORE 1"]) assert.ok(!suggest({ desc: d, cents: -1200 }, m).reason.includes(GROCERY_CAUTION), d);
});
