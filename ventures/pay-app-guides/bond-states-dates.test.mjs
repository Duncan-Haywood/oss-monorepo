// Hand-counted dates for little Miller Act states other than Texas, run against the served rules
// module (bondrules.mjs) itself. bond-states.test.mjs compares that module with the PayApps source,
// but the comparison skips when this venture is used outside the monorepo, and it checks that the
// two agree, not that either is right. Quality audit 2026-12-01 (pay-app-guides): before this file,
// a mutant in any state but Texas survived here.
//
// One job for every state: a second-tier claimant (contracted with a sub), last day 2 March 2026,
// public body accepted the work 15 June 2026. Counted by hand from the statutes:
//   2 Mar + 90 days  = 31 May 2026, a Sunday -> act by Friday 29 May (Memorial Day is 25 May)
//   2 Mar + 120 days = 30 Jun 2026, a Tuesday
//   15 Jun + 30 days = 15 Jul 2026, a Wednesday
//   15 Jun + 90 days = 13 Sep 2026, a Sunday -> act by Friday 11 Sep
//   one year after 2 Mar 2026 = 2 Mar 2027, a Tuesday; after 15 Jun 2026 = 15 Jun 2027, a Tuesday
import { test } from "node:test";
import assert from "node:assert/strict";
import { stateBondClaim } from "./bondrules.mjs";

const job = { tier: "second", lastFurnishedOn: "2026-03-02", acceptedOn: "2026-06-15" };
const dated = (code) =>
  stateBondClaim(code, job).steps.filter((s) => s.statutoryOn).map((s) => [s.citation, s.statutoryOn, s.dueOn]);

test("Florida § 255.05: notice 90 days after the last day, suit within one year", () => {
  assert.deepEqual(dated("FL"), [
    ["Fla. Stat. § 255.05(2)(a)2", "2026-05-31", "2026-05-29"],
    ["Fla. Stat. § 255.05(10)", "2027-03-02", "2027-03-02"],
  ]);
});

test("Virginia § 2.2-4341: notice 90 days after the last day, suit within one year of it", () => {
  assert.deepEqual(dated("VA"), [
    ["Va. Code § 2.2-4341(B)", "2026-05-31", "2026-05-29"],
    ["Va. Code § 2.2-4341(C)", "2027-03-02", "2027-03-02"],
  ]);
});

test("New York State Fin. Law § 137: notice within 120 days, suit within one year of acceptance", () => {
  assert.deepEqual(dated("NY"), [
    ["N.Y. State Fin. Law § 137(3)", "2026-06-30", "2026-06-30"],
    ["N.Y. State Fin. Law § 137(4)(b)", "2027-06-15", "2027-06-15"],
  ]);
});

test("Washington RCW 39.08.030: claim to the public body within 30 days of acceptance", () => {
  assert.deepEqual(dated("WA"), [["RCW 39.08.030(1)", "2026-07-15", "2026-07-15"]]);
});

test("Ohio § 153.56: sworn statement within 90 days of acceptance, suit within one year of it", () => {
  assert.deepEqual(dated("OH"), [
    ["Ohio Rev. Code § 153.56(A)", "2026-09-13", "2026-09-11"],
    ["Ohio Rev. Code § 153.56(B)", "2027-06-15", "2027-06-15"],
  ]);
});
