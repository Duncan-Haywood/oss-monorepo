// The /how-to-quote-passivation guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-passivation-example.test.ts checks the same breaks against the app's
// costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import {
  EXAMPLE,
  fittingAreaIn2,
  largestQuantityInLoads,
  pricePassivationExample,
} from "@site/passivation-example";
import { startsFor, usdCents } from "@site/quote-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("passivation example arithmetic", () => {
  const r = pricePassivationExample(EXAMPLE);
  const [citric, nitric] = r.variants;
  it("matches a hand check", () => {
    // Outside π × 1 × 2 = 6.2832, bore π × 0.5 × 2 = 3.1416, ends 2 × π × (0.25 − 0.0625) = 1.1781:
    // 10.6029 sq in, 0.07363 sq ft.
    expect(fittingAreaIn2(EXAMPLE.part)).toBeCloseTo(10.6029, 4);
    expect(r.areaFt2PerPart).toBeCloseTo(0.07363, 5);
    // π × 0.1875 × 2 = 1.1781 cu in × 0.29 = 0.3416 lb.
    expect(r.weightLbPerPart).toBeCloseTo(0.3416, 4);
    // 60 lb ÷ 0.3416 = 175.6 → 175 by weight; 120 spots set it; 2 baskets → 240 a trip.
    expect([
      r.partsByWeight,
      r.partsBySpots,
      r.partsPerBasket,
      r.basketLimit,
      r.partsPerLoad,
    ]).toEqual([175, 120, 120, "spots", 240]);
    // Citric: 40 + 20 = 60 min ÷ 240 = 0.25. Nitric: 40 + 30 = 70 ÷ 240 = 0.29167 → 0.30.
    expect([
      citric?.cycleMinutes,
      citric?.lineMinutes,
      nitric?.cycleMinutes,
      nitric?.lineMinutes,
    ]).toEqual([60, 0.25, 70, 0.3]);
    // Chemistry: 0.07363 × 15¢ = 1.1¢ → 1¢; × 30¢ = 2.2¢ → 2¢.
    expect([citric?.chemistryCents, nitric?.chemistryCents]).toEqual([1, 2]);
    // 1% coming back: 50 → 51, 500 → 506 (505.05 up), 5,000 → 5,051.
    expect(citric?.breaks.map((b) => b.starts)).toEqual([51, 506, 5051]);
    // Citric at 50: setup 15 min × $75/h = $18.75 + 20 × $55/h = $18.33 → $37.08; run per start
    // 0.1 × 55/60 + 0.25 × 75/60 + 0.15 × 55/60 = $0.5417 × 51 = $27.63; extras 50 × 1¢ + $15 = $15.50;
    // cost $80.21, markup 20% of $15.50 = $3.10, so the $150 minimum adds $66.69.
    expect(citric?.breaks[0]).toMatchObject({
      setupCents: 3708,
      runCents: 2763,
      extrasCents: 1550,
      costCents: 8021,
      markupCents: 310,
      minimumAdjustmentCents: 6669,
      totalCents: 15000,
    });
    // Under a dollar each at 500 and 5,000: priced to the tenth of a cent ($335.50 ÷ 500 = $0.671).
    expect(citric?.breaks.map((b) => b.unitPriceMills)).toEqual([undefined, 671, 571]);
    // Nitric at 50: the lab's $185 + 15% sets the price above the minimum, $300.
    expect(nitric?.breaks[0]).toMatchObject({
      finishingCents: 18500,
      minimumAdjustmentCents: 0,
      totalCents: 30000,
    });
    // 506 starts take 3 trips of 240, the last with 26; 475 parts start 480, two full trips.
    expect(citric?.loads[1]).toMatchObject({ loads: 3, lastLoadParts: 26, minutesRun: 180 });
    expect(largestQuantityInLoads(2, 240, EXAMPLE.falloutBps)).toBe(475);
    expect(startsFor(475, EXAMPLE.falloutBps)).toBe(480);
    expect(startsFor(476, EXAMPLE.falloutBps)).toBe(481);
    for (const v of r.variants)
      for (const l of v.loads) expect(l.loads).toBe(Math.ceil(l.starts / r.partsPerLoad));
  });
});

describe("/how-to-quote-passivation", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-passivation")) ?? "";
  const r = pricePassivationExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the turning, Swiss and outside processing guides", () => {
    expect(page).toContain("<h1>How to quote passivation</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-passivation`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-passivation`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-outside-processing",
      "/how-to-quote-cnc-turning",
      "/how-to-quote-swiss-machining",
    ])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-passivation"');
  });
  it("prints the engine-checked figures for both variants and labels them made up", () => {
    for (const v of r.variants)
      for (const b of v.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(
          b.unitPriceMills != null
            ? `$${(b.unitPriceMills / 1000).toFixed(3)}`
            : usdCents(b.unitPriceCents),
        );
      }
    expect(page).toContain("Every number here is made up");
    expect(page).toContain("The last trip is the expensive one");
    expect(page).toMatch(/475 parts start\s+480 and fit in 2 full trips/);
    expect(page).toContain("Spots, not weight, fill the basket");
    expect(page).not.toMatch(
      /industry standard|typically charge|ASTM A967|ASTM A380|AMS 2700|AMS-QQ-P-35/i,
    );
  });
});
