// knowify.mjs prices against knowify.com/pricing as read 2026-11-29, worked by hand; and the
// page's claims bound to the app's own plan file so they cannot drift.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANS, breakEvenUsers, cheaperPlan, dollars, monthlyCents, parseUsers, quote } from "./knowify.mjs";

const core = PLANS.find((p) => p.key === "core");
const adv = PLANS.find((p) => p.key === "advanced");
const page = readFileSync(new URL("knowify-alternatives.html", import.meta.url), "utf8");
const plansTs = readFileSync(new URL("../payapps/apps/payapps/src/shared/plans.ts", import.meta.url), "utf8");

test("published base prices", () => {
  assert.equal(monthlyCents(core, 1, "yearly"), 9_900);
  assert.equal(monthlyCents(core, 1, "monthly"), 14_900);
  assert.equal(monthlyCents(adv, 1, "yearly"), 32_900);
  assert.equal(monthlyCents(adv, 10, "monthly"), 39_900);
});

test("extra users at $29 each past those included (hand-worked)", () => {
  // Core, 3 users, yearly: 99 + 2 x 29 = 157 a month, 1,884 a year.
  const [c3] = quote(3, "yearly");
  assert.equal(c3.monthlyCents, 15_700);
  assert.equal(c3.yearCents, 188_400);
  // Advanced, 12 users, monthly: 399 + 2 x 29 = 457.
  assert.equal(monthlyCents(adv, 12, "monthly"), 45_700);
});

test("Advanced becomes the cheaper plan at 9 users yearly and 10 monthly", () => {
  // Yearly: Core at 9 users = 99 + 8 x 29 = 331 > 329. At 8: 302 < 329.
  assert.equal(breakEvenUsers("yearly"), 9);
  assert.equal(cheaperPlan(8, "yearly").key, "core");
  // Monthly: Core at 10 = 149 + 9 x 29 = 410 > 399. At 9: 381 < 399.
  assert.equal(breakEvenUsers("monthly"), 10);
  assert.equal(cheaperPlan(9, "monthly").key, "core");
});

test("bad input refused", () => {
  for (const v of ["", "0", "-1", "2.5", "abc", "501", null]) assert.throws(() => parseUsers(v), v);
  assert.equal(parseUsers(" 4 "), 4);
  assert.throws(() => monthlyCents(core, 1, "weekly"));
});

test("dollars", () => {
  assert.equal(dollars(188_400), "$1,884");
  assert.equal(dollars(9_950), "$99.50");
  assert.equal(dollars(-924), "-$9.24");
  assert.equal(dollars(-0.1), "$0");
});

test("the page states the same prices and break-even", () => {
  for (const s of ["$99", "$149", "$329", "$399", "$29", "2026-11-29"]) assert.ok(page.includes(s), s);
  assert.match(page, /9 users/);
  assert.match(page, /knowify\.com\/pricing/);
});

test("the page's PayApps free-plan claim matches plans.ts, and no PayApps price is quoted", () => {
  const free = plansTs.match(/key: "free"[\s\S]*?maxActiveJobs: (\d+),\s*maxMembers: (\d+)/);
  assert.equal(free[1], "1");
  assert.equal(free[2], "1");
  assert.match(page, /free on one active job for one user/);
  assert.match(plansTs, /key: "crew"[\s\S]*?jobCosting: true/);
  assert.match(plansTs, /key: "solo"[\s\S]*?jobCosting: false/);
  // Paid PayApps plans are not on sale, so the page names no price for them.
  for (const cents of plansTs.matchAll(/priceCents: ([\d_]+),/g)) {
    const n = Number(cents[1].replace(/_/g, "")) / 100;
    if (n > 0) assert.ok(!page.includes(`PayApps $${n}`) && !page.includes(`$${n} a month in PayApps`), `${n}`);
  }
  assert.match(page, /not on sale yet/);
});
