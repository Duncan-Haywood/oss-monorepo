// The Zelle taxes page: its worked example goes through the app's own deposit check at each step, so the
// page and the check cannot drift apart; Zelle's and the IRS's wording appear word for word.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  IRS_PERSONAL_PAYMENTS_QUOTE,
  ZELLE_EXAMPLE,
  ZELLE_FAQ_URL,
  ZELLE_LAW_QUOTE,
  ZELLE_NO_REPORT_QUOTE,
  ZELLE_YOUR_JOB_QUOTE,
  zelleExampleSteps,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === "/zelle-taxes");
const html = () => read(fileFor("/zelle-taxes"));
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-zelle-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

/** The app's deposit check on the example, with `exclude` unticked and `lampCents` added to direct sales. */
async function appCheck(exclude, extraDirectCents = 0) {
  const { reconcilePayouts } = await import("../../seller-books/src/shared/reconcile-payouts.ts");
  const { PLATFORMS, PLATFORM_LABELS } = await import("../../seller-books/src/shared/enums.ts");
  const ex = ZELLE_EXAMPLE;
  return reconcilePayouts({
    from: ex.from,
    to: ex.to,
    deposits: ex.deposits,
    books: ex.books.map((b) =>
      b.platform === "direct" ? { ...b, revenueCents: b.revenueCents + extraDirectCents } : b,
    ),
    exclude,
    platforms: PLATFORMS,
    labels: PLATFORM_LABELS,
  });
}

describe("the Zelle taxes page", () => {
  test("each step's figures are what the app's deposit check gives", async () => {
    const [s1, s2, s3] = zelleExampleSteps();
    assert.deepEqual(s1, {
      zelleCents: 13000,
      zelleCount: 3,
      directSalesCents: 4500,
      uncoveredCents: 8500,
    });
    assert.deepEqual(s2, {
      zelleCents: 7000,
      zelleCount: 2,
      directSalesCents: 4500,
      uncoveredCents: 2500,
    });
    assert.deepEqual(s3, {
      zelleCents: 7000,
      zelleCount: 2,
      directSalesCents: 7000,
      uncoveredCents: 0,
    });
    const steps = [
      await appCheck([]),
      await appCheck([ZELLE_EXAMPLE.notASale]),
      await appCheck([ZELLE_EXAMPLE.notASale], ZELLE_EXAMPLE.lampCents),
    ];
    for (const [i, mine] of [s1, s2, s3].entries()) {
      const { months, ...total } = steps[i].zelle;
      assert.deepEqual(total, mine, `step ${i + 1}`);
      assert.equal(months.length, 1);
    }
    // The eBay payout matches its sales, as the page says, and a flag shows only while money is uncovered.
    assert.equal(steps[0].platforms[0].status, "matches");
    assert.ok(steps[0].findings.some((f) => f.startsWith("Zelle, 2026-09: $130.00")));
    assert.ok(steps[1].findings.some((f) => f.includes("up to $25.00")));
    assert.ok(!steps[2].findings.some((f) => f.startsWith("Zelle, ")));
  });

  test("quotes Zelle and the IRS word for word and links Zelle's FAQ", () => {
    const h = html();
    for (const q of [
      ZELLE_NO_REPORT_QUOTE,
      ZELLE_LAW_QUOTE,
      ZELLE_YOUR_JOB_QUOTE,
      IRS_PERSONAL_PAYMENTS_QUOTE,
    ])
      assert.ok(h.includes(quoted(q).replaceAll("®", "®")) || h.includes(q), q);
    assert.ok(h.includes(`href="${ZELLE_FAQ_URL}"`));
    assert.ok(h.includes("$85.00") && h.includes("$25.00") && h.includes("$0.00"));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(quoted(NOT_TAX_ADVICE)) || h.includes(NOT_TAX_ADVICE));
  });

  test("does not market on fear and claims no form for Zelle", () => {
    const text = page().text.toLowerCase();
    assert.ok(!/loophole|crack ?down|audit|penalt/.test(text));
    assert.ok(!/zelle (sends|issues) (a|your) (form )?1099/.test(text));
  });

  test("is linked from the footer, the deposit-check guide, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/zelle-taxes"`;
    assert.ok(read(fileFor("/reconcile-payouts")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/zelle-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/zelle-taxes<`));
    assert.match(read("llms-full.txt"), /# Zelle taxes for resellers/);
  });
});
