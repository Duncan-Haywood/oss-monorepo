// demoqs.mjs (the demo question list) and buildertrend-alternatives.html's claims: what Buildertrend's
// own pages said on 2026-11-30, and PayApps' plan claims bound to the app's plan file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NEEDS, pick, questionList } from "./demoqs.mjs";

const page = readFileSync(new URL("buildertrend-alternatives.html", import.meta.url), "utf8");
const plansTs = readFileSync(new URL("../payapps/apps/payapps/src/shared/plans.ts", import.meta.url), "utf8");

test("every need has a unique key, a label and a question", () => {
  const keys = NEEDS.map((n) => n.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const n of NEEDS) {
    assert.ok(n.label.length > 10, n.key);
    assert.match(n.question, /\?$/, n.key);
  }
});

test("pick keeps the list's order and refuses unknown keys", () => {
  assert.deepEqual(pick(["leaving", "aia"]).map((n) => n.key), ["aia", "leaving"]);
  assert.throws(() => pick(["aia", "nope"]), /unknown need: nope/);
});

test("questionList numbers the ticked questions under the vendor's name", () => {
  const text = questionList(["retainage", "aia"], "  Buildertrend  ");
  const lines = text.split("\n");
  assert.equal(lines[0], "Questions for Buildertrend, from a subcontractor that bills general contractors:");
  assert.equal(lines[1], "");
  assert.match(lines[2], /^1\. Can you show me a pay application/);
  assert.match(lines[3], /^2\. Where is retainage held per line/);
  assert.equal(lines.length, 4);
});

test("questionList with no vendor, a long vendor, or nothing ticked", () => {
  assert.match(questionList(["users"], ""), /^Questions for the vendor,/);
  assert.match(questionList(["users"], null), /^Questions for the vendor,/);
  assert.equal(questionList(["users"], "x".repeat(200)).split(",")[0].length, "Questions for ".length + 60);
  assert.match(questionList([]), /^Tick at least one/);
});

test("the page states what Buildertrend's pages said, with the date and sources", () => {
  for (const s of [
    "2026-11-30",
    "https://buildertrend.com/pricing/",
    "https://buildertrend.com/financial-tools/construction-invoice-software/",
    "Unlimited users, unlimited projects",
    "10% off when you pay annually upfront",
    "Not published",
    "QuickBooks or Xero",
  ]) assert.ok(page.includes(s), s);
  // No price is quoted anywhere on the page: Buildertrend publishes none, and PayApps' paid plans are not on sale.
  assert.doesNotMatch(page, /\$\d/);
  // AIA, retainage and waivers are named as unstated, not claimed missing.
  assert.match(page, /Not mentioned on either page, either way/);
  assert.doesNotMatch(page, /Buildertrend (does not|doesn&#x27;t|cannot) (do|print|support) AIA/i);
});

test("the page's PayApps claims match plans.ts, and no PayApps price is quoted", () => {
  const free = plansTs.match(/key: "free"[\s\S]*?maxActiveJobs: (\d+),\s*maxMembers: (\d+)/);
  assert.equal(free[1], "1");
  assert.equal(free[2], "1");
  assert.match(page, /free on one active job for one user/i);
  assert.match(plansTs, /key: "crew"[\s\S]*?jobCosting: true/);
  for (const cents of plansTs.matchAll(/priceCents: ([\d_]+),/g)) {
    const n = Number(cents[1].replace(/_/g, "")) / 100;
    if (n > 0) assert.ok(!page.includes(`$${n}`), `${n}`);
  }
  assert.match(page, /not on sale yet/);
});

test("the page's script imports what demoqs.mjs exports", () => {
  assert.match(page, /import \{ NEEDS, questionList \} from "\.\/demoqs\.mjs"/);
  assert.match(page, /record\("guide_buildertrend_viewed"\)/);
});
