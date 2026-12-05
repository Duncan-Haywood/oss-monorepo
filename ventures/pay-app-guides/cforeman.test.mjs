// cforeman.mjs prices against contractorforeman.com/pricing as read 2026-12-02, worked by hand;
// and the page's claims bound to the module and to the app's own plan file so they cannot drift.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FEATURES, PLANS, READ_ON, aiaPremium, cheapest, dollars, fits, parseUsers } from "./cforeman.mjs";

const page = readFileSync(new URL("contractor-foreman-alternatives.html", import.meta.url), "utf8");
const plansTs = readFileSync(new URL("../payapps/apps/payapps/src/shared/plans.ts", import.meta.url), "utf8");
const plan = (k) => PLANS.find((p) => p.key === k);

test("published prices and user caps", () => {
  assert.deepEqual(PLANS.map((p) => p.yearlyCents / 100), [49, 105, 166, 221, 332]);
  assert.deepEqual(PLANS.map((p) => p.yearCents / 100), [588, 1264, 1997, 2654, 3984]);
  assert.deepEqual(PLANS.map((p) => p.monthlyCents && p.monthlyCents / 100), [null, 139, 199, 279, 399]);
  assert.deepEqual(PLANS.map((p) => p.maxUsers), [1, 3, 8, 15, null]);
  // The page's own "Save $X" figures: twelve monthly payments minus the yearly total.
  assert.equal(plan("standard").monthlyCents * 12 - plan("standard").yearCents, 40_400);
  assert.equal(plan("pro").monthlyCents * 12 - plan("pro").yearCents, 69_400);
  assert.equal(plan("unlimited").monthlyCents * 12 - plan("unlimited").yearCents, 80_400);
});

test("feature rows: G702/G703 from Pro, retainage and QuickBooks from Plus, SOV from Standard", () => {
  assert.equal(FEATURES.find((f) => f.key === "aia").from, "pro");
  assert.ok(!fits(plan("plus"), 1, ["aia"]));
  assert.ok(fits(plan("pro"), 1, ["aia"]));
  assert.ok(!fits(plan("standard"), 1, ["retainage"]));
  assert.ok(fits(plan("plus"), 1, ["retainage", "quickbooks", "changeOrders"]));
  assert.ok(fits(plan("standard"), 3, ["sov"]));
  assert.ok(!fits(plan("standard"), 4, ["sov"]));
  assert.throws(() => fits(plan("pro"), 1, ["payroll"]));
});

test("cheapest plan (hand-worked)", () => {
  // 1 user, nothing ticked, yearly: Basic, $588.
  assert.deepEqual(cheapest(1, [], "yearly"), { key: "basic", name: "Basic", perMonthCents: 4_900, yearCents: 58_800 });
  // Basic is not offered monthly: Standard at 139 x 12 = 1,668.
  assert.equal(cheapest(1, [], "monthly").yearCents, 166_800);
  // 3 users, retainage and QuickBooks, monthly: Plus, 199 x 12 = 2,388.
  assert.equal(cheapest(3, ["retainage", "quickbooks"], "monthly").yearCents, 238_800);
  // 10 users, SOV only, yearly: Plus caps at 8, so Pro, $2,654.
  assert.equal(cheapest(10, ["sov"], "yearly").key, "pro");
  // 16 users, G702, monthly: Unlimited, 399 x 12 = 4,788.
  assert.equal(cheapest(16, ["aia"], "monthly").yearCents, 478_800);
  assert.throws(() => cheapest(1, [], "weekly"));
});

test("what G702/G703 adds (hand-worked)", () => {
  // 1 user with retainage, yearly: Pro 2,654 minus Plus 1,997 = 657.
  const y = aiaPremium(1, ["aia", "retainage"], "yearly");
  assert.equal(y.without.key, "plus");
  assert.equal(y.withAia.key, "pro");
  assert.equal(y.extraYearCents, 65_700);
  // Monthly: (279 minus 199) x 12 = 960.
  assert.equal(aiaPremium(1, ["retainage"], "monthly").extraYearCents, 96_000);
  // 12 users already need Pro, so G702 adds nothing.
  assert.equal(aiaPremium(12, ["retainage"], "yearly").extraYearCents, 0);
});

test("bad input refused", () => {
  for (const v of ["", "0", "-1", "2.5", "abc", "501", null]) assert.throws(() => parseUsers(v), String(v));
  assert.equal(parseUsers(" 4 "), 4);
});

test("dollars", () => {
  assert.equal(dollars(265_400), "$2,654");
  assert.equal(dollars(9_950), "$99.50");
  assert.equal(dollars(-65_700), "-$657");
});

test("the page states the same prices, date and G702 finding", () => {
  for (const s of ["$49", "$105", "$166", "$221", "$332", "$139", "$199", "$279", "$399",
    "$588", "$1,264", "$1,997", "$2,654", "$3,984", "$657", READ_ON]) assert.ok(page.includes(s), s);
  assert.match(page, /contractorforeman\.com\/pricing/);
  assert.match(page, /G702 and G703\) is listed on Pro and Unlimited only/);
});

test("the page's PayApps claims match plans.ts, and no PayApps price is quoted", () => {
  const free = plansTs.match(/key: "free"[\s\S]*?maxActiveJobs: (\d+),\s*maxMembers: (\d+)/);
  assert.equal(free[1], "1");
  assert.equal(free[2], "1");
  assert.match(page, /free on one active job for one user/);
  assert.match(plansTs, /key: "crew"[\s\S]*?lienWaivers: true,\s*quickbooks: true,\s*jobCosting: true/);
  for (const cents of plansTs.matchAll(/priceCents: ([\d_]+),/g)) {
    const n = Number(cents[1].replace(/_/g, "")) / 100;
    if (n > 0) assert.ok(!page.includes(`PayApps $${n}`) && !page.includes(`$${n} a month in PayApps`), `${n}`);
  }
  assert.match(page, /not on sale yet/);
});
