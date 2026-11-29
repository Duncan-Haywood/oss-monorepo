// siteline.mjs counts pay apps and open jobs per month, worked by hand; and the page's claims bound
// to the app's own plan file so they cannot drift.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAYAPPS_JOB_LIMITS, csvCell, monthLabel, parseJobs, parseLag, parseMonth, planForOpenJobs, toCsv, volume } from "./siteline.mjs";

const page = readFileSync(new URL("siteline-alternatives.html", import.meta.url), "utf8");
const plansTs = readFileSync(new URL("../payapps/apps/payapps/src/shared/plans.ts", import.meta.url), "utf8");

test("months parse both ways and refuse nonsense", () => {
  assert.equal(parseMonth("2027-03"), 2027 * 12 + 2);
  assert.equal(parseMonth("3/2027"), 2027 * 12 + 2);
  assert.equal(parseMonth(" 2027-3 "), 2027 * 12 + 2);
  assert.equal(monthLabel(parseMonth("2027-12")), "Dec 2027");
  assert.equal(parseLag(""), null);
  assert.equal(parseLag(" 3 "), 3);
  for (const v of ["0", "25", "1e1", "0x7", "2.5", "-1"]) assert.throws(() => parseLag(v), v);
  for (const v of ["", "2027-13", "2027-00", "March 2027", "27-03", null]) assert.throws(() => parseMonth(v), String(v));
});

test("jobs: header skipped, tabs read, bad lines reported by number", () => {
  const { jobs, errors } = parseJobs("Job,First,Last\nSchool,2027-01,2027-06\nClinic\t2027-03\t2027-04\nBad,2027-05,2027-02\n\nShort,2027-01");
  assert.deepEqual(jobs.map((j) => j.name), ["School", "Clinic"]);
  assert.deepEqual(errors, ["Line 4: the last month is before the first", "Line 6: needs a name, a first month and a last month"]);
  // The first non-blank line that does not parse is read as a header (the page says so).
  assert.equal(parseJobs("").jobs.length, 0);
});

test("volume worked by hand, no retainage billing", () => {
  // School Jan-Jun, Clinic Mar-Apr, Warehouse Jun-Sep; 6 months from Jan 2027.
  const { jobs } = parseJobs("School,2027-01,2027-06\nClinic,2027-03,2027-04\nWarehouse,2027-06,2027-09");
  const r = volume(jobs, { start: parseMonth("2027-01"), months: 6 });
  assert.deepEqual(r.rows.map((x) => x.payApps), [1, 1, 2, 2, 1, 2]);
  assert.deepEqual(r.rows.map((x) => x.openJobs), [1, 1, 2, 2, 1, 2]);
  assert.equal(r.total, 9);
  assert.equal(r.average, 1.5);
  assert.equal(r.peakPayApps, 2);
  assert.equal(r.peakMonth, "Mar 2027"); // first month reaching the peak
});

test("retainage billing adds one pay app and keeps the job open until then", () => {
  // Clinic Mar-Apr with retainage 3 months later: one pay app in Jul, open May-Jul with no regular billing.
  const { jobs } = parseJobs("Clinic,2027-03,2027-04");
  const r = volume(jobs, { start: parseMonth("2027-01"), months: 8, retainageLag: 3 });
  assert.deepEqual(r.rows.map((x) => x.payApps), [0, 0, 1, 1, 0, 0, 1, 0]);
  assert.deepEqual(r.rows.map((x) => x.openJobs), [0, 0, 1, 1, 1, 1, 1, 0]);
  assert.equal(r.total, 3);
  assert.throws(() => volume(jobs, { start: 1, retainageLag: 0 }));
  assert.throws(() => volume(jobs, { start: 1, months: 37 }));
});

test("plan by open jobs and the CSV", () => {
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell("-12.5"), "-12.5");
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(planForOpenJobs(1).name, "Free");
  assert.equal(planForOpenJobs(2).name, "Solo");
  assert.equal(planForOpenJobs(5).name, "Solo");
  assert.equal(planForOpenJobs(6).name, "Crew");
  assert.equal(planForOpenJobs(21).name, "Company");
  const { jobs } = parseJobs("A,2027-01,2027-01");
  assert.equal(toCsv(volume(jobs, { start: parseMonth("2027-01"), months: 2 })), "Month,Pay apps,Open jobs\nJan 2027,1,1\nFeb 2027,0,0\n");
});

test("active-job and seat limits match plans.ts", () => {
  for (const p of PAYAPPS_JOB_LIMITS) {
    const m = plansTs.match(new RegExp(`key: "${p.key}"[\\s\\S]*?maxActiveJobs: (\\d+|null)`));
    assert.ok(m, p.key);
    assert.equal(m[1] === "null" ? null : Number(m[1]), p.maxActiveJobs, p.key);
  }
  const free = plansTs.match(/key: "free"[\s\S]*?maxActiveJobs: (\d+),\s*maxMembers: (\d+)/);
  assert.equal(free[1], "1");
  assert.equal(free[2], "1");
  assert.match(page, /free on one active job for one user/);
  assert.match(plansTs, /key: "crew"[\s\S]*?lienWaivers: true/);
  assert.match(plansTs, /key: "solo"[\s\S]*?lienWaivers: false/);
  // The page's seat claims for the paid plans.
  assert.match(plansTs, /key: "solo"[\s\S]*?maxMembers: 2,/);
  assert.match(plansTs, /key: "crew"[\s\S]*?maxMembers: 3,/);
  assert.match(page, /Solo: 5 active jobs, 2 users/);
  assert.match(page, /Crew: 20 active jobs, 3 users/);
});

test("the page names no price for Siteline or PayApps, and cites its Siteline sources", () => {
  // The one dollar figure allowed is Siteline's 2022 funding round, cited to Business Wire.
  const body = page.replace(/<!-- cta-status[\s\S]*?\/cta-status -->/, "").replaceAll("$18.4M", "");
  assert.doesNotMatch(body, /\$\d/);
  assert.match(page, /not on sale yet/);
  for (const u of ["siteline.com/compare/procore", "siteline.com/integrations/sage-100-contractor", "businesswire.com"]) assert.ok(page.includes(u), u);
  assert.match(page, /2026-11-29/);
});
