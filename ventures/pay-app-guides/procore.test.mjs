// procore.mjs works out the Procore Pay fee per commitment, by hand; and the page's claims bound to
// the app's own plan and export files so they cannot drift.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { PROCORE_PAY, capReachedAt, commitmentFee, csvCell, estimate, feeSchedule, parseCommitments, parseMoney, toCsv, usd } from "./procore.mjs";

const page = readFileSync(new URL("procore-alternatives.html", import.meta.url), "utf8");
const app = new URL("../payapps/apps/payapps/src/shared/", import.meta.url);
const plansTs = readFileSync(new URL("plans.ts", app), "utf8");

test("amounts parse in the forms the page names, and refuse nonsense", () => {
  assert.equal(parseMoney("850000"), 850000);
  assert.equal(parseMoney("$850,000"), 850000);
  assert.equal(parseMoney(" 850k "), 850000);
  assert.equal(parseMoney("1.25M"), 1250000);
  assert.equal(parseMoney("186000.505"), 186000.51);
  for (const v of ["", "-5", "abc", "1e6", "12 34", null, "$"]) assert.throws(() => parseMoney(v), String(v));
});

test("the fee: 0.2% of what is paid out, capped at $4,000 a commitment", () => {
  assert.deepEqual(PROCORE_PAY, { rate: 0.002, capPerCommitment: 4000 });
  assert.equal(commitmentFee(500000), 1000);
  assert.equal(commitmentFee(186000), 372);
  assert.equal(commitmentFee(1999999), 4000); // 3,999.998 rounds to the cent, at the cap
  assert.equal(commitmentFee(2580000), 4000);
  assert.equal(commitmentFee(0), 0);
  assert.equal(capReachedAt(), 2000000);
  assert.throws(() => commitmentFee(-1));
});

test("per payout, the running total stops at the cap", () => {
  // $100,000 invoice: $200 (Procore's own example). Then $900,000 + $900,000 + $400,000.
  const s = feeSchedule([100000, 900000, 900000, 400000]);
  assert.deepEqual(s.map((r) => r.fee), [200, 1800, 1800, 200]);
  assert.deepEqual(s.map((r) => r.cumulative), [200, 2000, 3800, 4000]);
  assert.deepEqual(feeSchedule([1000.01, 1000.01]).map((r) => r.fee), [2, 2]);
  // The per-payout sum agrees with the whole-job figure when nothing rounds.
  assert.equal(feeSchedule([250000, 250000]).at(-1).cumulative, commitmentFee(500000));
});

test("subcontracts: header skipped, tabs read, optional columns, bad lines reported by number", () => {
  const { jobs, errors } = parseCommitments("Job,Subcontract,COs,Pay apps\nSchool,850000,42000,11\nClinic\t$1,250,000\t\t\nBad,lots\nShort\n\nZero apps,10000,0,0");
  assert.deepEqual(jobs.map((j) => [j.name, j.value, j.changeOrders, j.payApps]), [["School", 850000, 42000, 11], ["Clinic", 1250000, 0, null]]);
  assert.deepEqual(errors, [
    'Line 4: "lots" is not an amount: write it as 850000, $850,000 or 850k.',
    "Line 5: needs a name and a subcontract value",
    "Line 7: pay apps: a whole number from 1 to 999, or blank",
  ]);
});

test("the page's sample worked by hand", () => {
  const sample = page.match(/<textarea id="pc-jobs"[^>]*>([\s\S]*?)<\/textarea>/)[1];
  const { jobs, errors } = parseCommitments(sample);
  assert.equal(errors.length, 0);
  const r = estimate(jobs);
  // 2,580,000 -> cap 4,000; 892,000 -> 1,784; 186,000 -> 372; 1,315,000 -> 2,630.
  assert.deepEqual(r.rows.map((x) => x.fee), [4000, 1784, 372, 2630]);
  assert.deepEqual(r.rows.map((x) => x.capped), [true, false, false, false]);
  assert.deepEqual(r.rows.map((x) => x.perPayApp), [222.22, 162.18, 74.4, 187.86]);
  assert.equal(r.rows[0].effectivePct, 0.155);
  assert.equal(r.rows[1].effectivePct, 0.2);
  assert.equal(r.totalPaidOut, 4973000);
  assert.equal(r.totalFee, 8786);
  assert.equal(r.totalYours, 8786);
  assert.equal(r.cappedJobs, 1);
  const gc = estimate(jobs, { gcPays: true });
  assert.equal(gc.totalFee, 8786);
  assert.equal(gc.totalYours, 0);
  assert.ok(gc.rows.every((x) => x.yours === 0));
  assert.equal(usd(8786), "$8,786.00");
});

test("CSV: header, rows, total, formula injection defused", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("@sum"), "'@sum");
  assert.equal(csvCell("12.50"), "12.50");
  const { jobs } = parseCommitments("=evil\t500000\t\t4");
  assert.equal(toCsv(estimate(jobs)),
    "Commitment,Paid out over the job,Procore Pay fee,Your share,Fee per pay app,Capped\n'=evil,500000.00,1000.00,1000.00,250.00,no\nTotal,500000.00,1000.00,1000.00,,\n");
});

test("plan claims match plans.ts", () => {
  const free = plansTs.match(/key: "free"[\s\S]*?maxActiveJobs: (\d+),\s*maxMembers: (\d+)/);
  assert.deepEqual([free[1], free[2]], ["1", "1"]);
  assert.match(page, /Free on one active job for one user/);
  assert.match(plansTs, /key: "solo"[\s\S]*?maxActiveJobs: 5,[\s\S]*?maxMembers: 2,/);
  assert.match(plansTs, /key: "crew"[\s\S]*?maxActiveJobs: 20,[\s\S]*?maxMembers: 3,/);
  assert.match(page, /Solo: 5 active jobs, 2 users/);
  assert.match(page, /Crew: 20 active jobs, 3 users/);
  assert.match(plansTs, /key: "crew"[\s\S]*?lienWaivers: true/);
  assert.match(plansTs, /key: "solo"[\s\S]*?lienWaivers: false/);
});

test("Procore export claims match the app's gc-export files", () => {
  for (const f of ["gc-export/procore-ssov.ts", "gc-export/procore-invoice.ts"]) assert.ok(existsSync(new URL(f, app)), f);
  const ssov = readFileSync(new URL("gc-export/procore-ssov.ts", app), "utf8");
  const inv = readFileSync(new URL("gc-export/procore-invoice.ts", app), "utf8");
  assert.match(ssov, /write only the two\s+\/\/ subcontractor columns/);
  assert.match(inv, /Procore offers no CSV import for it/);
  assert.match(page, /leaves the GC's columns alone/);
  assert.match(page, /does <strong>not<\/strong> submit to Procore/);
});

test("the page dates and links its Procore sources, and names no PayApps price", () => {
  for (const u of ["procore.com/pricing", "what-is-a-procore-pay-agreement", "payee-user-guide/considerations", "what-fee-models-does-procore-offer"]) assert.ok(page.includes(u), u);
  assert.match(page, /2026-11-29/);
  assert.match(page, /not on sale yet/);
  // Dollar figures allowed: Procore's cap, its $100,000-style examples and the worked $500,000 job.
  const body = page.replace(/<!-- cta-status[\s\S]*?\/cta-status -->/, "").replace(/<textarea[\s\S]*?<\/textarea>/, "");
  const dollars = [...body.matchAll(/\$[\d,.]+/g)].map((m) => m[0]);
  for (const d of dollars) assert.ok(["$4,000", "$500,000", "$1,000", "$2,000,000", "$850000", "$0.00"].includes(d.replace(/\.$/, "")), d);
});
