// The /how-to-quote-a-blanket-order guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-blanket-example.test.ts checks the same figures against the app's
// costing engine.)
import {
  averageMonthsHeld,
  BLANKET,
  breakEvenCarryingBps,
  compareBlanket,
  holdLine,
  releaseLine,
  releaseQuantity,
} from "@site/blanket-example";
import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { usdCents } from "@site/quote-example";
import { normalLine, priceLine } from "@site/rush-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("blanket example arithmetic", () => {
  const c = compareBlanket();
  it("splits the year into equal releases and holds the average part (n - 1) / 2 months", () => {
    expect(releaseQuantity()).toBe(100);
    expect(averageMonthsHeld()).toBe(5.5);
    expect(() => releaseQuantity({ ...BLANKET, releases: 7 })).toThrow();
  });
  it("matches a hand check of the holding cost", () => {
    // The year's run before markup: 1,238 starts at 3% fallout; its cost with no extras is the stock.
    expect(c.hold.starts).toBe(1_238);
    expect(c.holding.stockCostCents).toBe(c.mistake.costCents);
    // $80,222.88 × 1% × 5.5 months = $4,412.26; storage $30 × 11 months = $330.
    expect(c.holding.stockCostCents).toBe(8_022_288);
    expect(c.holding.carryingCents).toBe(441_226);
    expect(c.holding.storageCents).toBe(33_000);
    expect(c.hold.extrasCents).toBe(12 * 4_500 + 441_226 + 33_000);
  });
  it("prices each way and shows the mistake under cost", () => {
    expect(c.release.unitPriceCents).toBe(7_217);
    expect(c.perReleaseYearCents).toBe(12 * c.release.totalCents);
    expect(c.hold.unitPriceCents).toBe(7_361);
    expect(c.mistake.unitPriceCents).toBe(6_855);
    // Twelve setups against one: the release line's setup is the whole routing's.
    expect(c.setupsPerReleaseYearCents).toBe(12 * c.setupsHoldYearCents);
    // The yearly price charged for twelve release runs comes in under their cost.
    expect(c.mistakeMarginCents).toBeLessThan(0);
    // On this run-heavy bracket, holding at 1% a month costs more than the setups it saves.
    expect(c.holdSavesCents).toBeLessThan(0);
    expect(c.strandedParts).toBe(600);
    expect(c.strandedCostCents).toBe(4_011_144);
  });
  it("finds the carrying rate where running once stops paying", () => {
    const be = breakEvenCarryingBps();
    expect(be).toBe(66);
    const at = compareBlanket({ ...BLANKET, carryingBpsPerMonth: be ?? 0 });
    const above = compareBlanket({ ...BLANKET, carryingBpsPerMonth: (be ?? 0) + 1 });
    expect(at.holdYearCents).toBeLessThanOrEqual(at.perReleaseYearCents);
    expect(above.holdYearCents).toBeGreaterThan(above.perReleaseYearCents);
  });
  it("keeps the part the same as the CNC guide's", () => {
    const n = normalLine();
    for (const l of [releaseLine(), holdLine()]) {
      expect(l.operations).toEqual(n.operations);
      expect(l.blank).toEqual(n.blank);
    }
    expect(priceLine(releaseLine())[0]?.extrasCents).toBe(4_500);
  });
});

describe("/how-to-quote-a-blanket-order", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-a-blanket-order")) ?? "";
  it("is built, in the sitemap and llms.txt, and linked from the breaks guide and the footer", () => {
    expect(page).toContain("<h1>How to quote a blanket order in a machine shop</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-a-blanket-order`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-a-blanket-order`);
    for (const from of ["/quantity-price-breaks", "/"])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-a-blanket-order"');
  });
  it("prints the engine-checked figures and labels them made up", () => {
    const c = compareBlanket();
    for (const cents of [
      c.perReleaseYearCents,
      c.holdYearCents,
      c.mistakeYearCents,
      c.perReleaseCostCents,
      c.holding.carryingCents,
      c.strandedCostCents,
    ])
      expect(page).toContain(usdCents(cents));
    expect(page).toContain("0.66% a month");
    expect(page).toContain("under cost");
    expect(page).toContain("Every number is made up");
    expect(page).toContain("have a lawyer read");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
