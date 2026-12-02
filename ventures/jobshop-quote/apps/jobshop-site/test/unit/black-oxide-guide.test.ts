// The /how-to-quote-black-oxide guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-black-oxide-example.test.ts checks the same breaks against the app's
// costing engine.)

import {
  EXAMPLE,
  largestQuantityInLoads,
  priceBlackOxideExample,
  spacerAreaIn2,
} from "@site/black-oxide-example";
import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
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

describe("black oxide example arithmetic", () => {
  const r = priceBlackOxideExample(EXAMPLE);
  const [clean, scaled] = r.variants;
  it("matches a hand check", () => {
    // Outside π × 1.5 × 1 = 4.7124, bore π × 0.75 × 1 = 2.3562, ends 2 × π × (0.5625 − 0.140625) =
    // 2.6507: 9.7193 sq in, 0.06750 sq ft.
    expect(spacerAreaIn2(EXAMPLE.part)).toBeCloseTo(9.7193, 4);
    expect(r.areaFt2PerPart).toBeCloseTo(0.0675, 4);
    // π × 0.421875 × 1 = 1.3254 cu in × 0.284 = 0.3764 lb.
    expect(r.weightLbPerPart).toBeCloseTo(0.3764, 4);
    // 50 lb ÷ 0.3764 = 132.8 → 132 a basket; 2 baskets → 264 a trip.
    expect([r.partsPerBasket, r.partsPerLoad]).toEqual([132, 264]);
    // Clean: 30 + 15 = 45 min ÷ 264 = 0.1705 → 0.18. Scaled: + 15 pickle = 60 ÷ 264 = 0.2273 → 0.23.
    expect([
      clean?.cycleMinutes,
      clean?.lineMinutes,
      scaled?.cycleMinutes,
      scaled?.lineMinutes,
    ]).toEqual([45, 0.18, 60, 0.23]);
    // Chemistry: 0.0675 × 20¢ = 1.35¢ → 1¢; × 35¢ = 2.36¢ → 2¢.
    expect([clean?.chemistryCents, scaled?.chemistryCents]).toEqual([1, 2]);
    // 1% re-run: 100 → 102 (101.01 up), 1,000 → 1,011, 10,000 → 10,102.
    expect(clean?.breaks.map((b) => b.starts)).toEqual([102, 1011, 10102]);
    // Clean at 100: setup 15 min × $80/h = $20 + 10 × $55/h = $9.17 → $29.17; run 0.02 × 55/60 × 102 =
    // $1.87, 0.18 × 80/60 × 102 = $24.48, 0.04 × 55/60 × 102 = $3.74 → $30.09; extras 100 × 1¢ + $15 =
    // $16; cost $75.26, markup 20% of $16 = $3.20, so the $125 minimum adds $46.54.
    expect(clean?.breaks[0]).toMatchObject({
      setupCents: 2917,
      runCents: 3009,
      extrasCents: 1600,
      costCents: 7526,
      markupCents: 320,
      minimumAdjustmentCents: 4654,
      totalCents: 12500,
    });
    // Under a dollar each at 1,000 and 10,000: priced to the tenth of a cent ($358 ÷ 1,000 = $0.358).
    expect(clean?.breaks.map((b) => b.unitPriceMills)).toEqual([undefined, 358, 315]);
    expect(scaled?.breaks.map((b) => b.totalCents)).toEqual([12500, 43700, 395000]);
    // The flat list: 376.40 lb × 75¢ = $282.30; 3,764.02 lb × 75¢ = $2,823.02; 37.64 lb hits the minimum.
    expect(clean?.pounds.map((p) => p.flatCents)).toEqual([12500, 28230, 282302]);
    expect(clean?.pounds.map((p) => p.quotedCentsPerLb)).toEqual([332, 95, 84]);
    expect(scaled?.pounds.map((p) => p.flatShortCents)).toEqual([0, 15470, 112698]);
    // The list is under the clean quote's own cost at 10,000.
    expect((clean?.pounds[2]?.flatCents ?? 0) < (clean?.breaks[2]?.costCents ?? 0)).toBe(true);
    // 10,102 starts take 39 trips of 264, the last with 70; 9,931 parts start 10,032, 38 full trips.
    expect(clean?.loads[2]).toMatchObject({ loads: 39, lastLoadParts: 70, minutesRun: 1755 });
    expect(largestQuantityInLoads(38, 264, EXAMPLE.falloutBps)).toBe(9931);
    expect(startsFor(9931, EXAMPLE.falloutBps)).toBe(10032);
    expect(startsFor(9932, EXAMPLE.falloutBps)).toBe(10033);
    for (const v of r.variants)
      for (const l of v.loads) expect(l.loads).toBe(Math.ceil(l.starts / r.partsPerLoad));
  });
});

describe("/how-to-quote-black-oxide", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-black-oxide")) ?? "";
  const r = priceBlackOxideExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the passivation, plating and outside processing guides", () => {
    expect(page).toContain("<h1>How to quote black oxide</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-black-oxide`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-black-oxide`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-passivation",
      "/how-to-quote-plating",
      "/how-to-quote-outside-processing",
    ])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-black-oxide"');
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
    expect(page).toContain("A flat per-pound list undercharges the big orders here");
    expect(page).toMatch(/9,931 parts start\s+10,032 and fit in 38 full trips/);
    expect(page).toContain("Scale costs the same steel more");
    expect(page).not.toMatch(
      /industry standard|typically charge|MIL-DTL-13924|AMS 2485|ASTM D769/i,
    );
  });
});
