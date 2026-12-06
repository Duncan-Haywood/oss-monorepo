// The /how-to-quote-chem-film guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-chem-film-example.test.ts checks the same breaks against the app's
// costing engine.)

import { buildSite, fileFor } from "@site/build";
import {
  EXAMPLE,
  largestQuantityInLoads,
  lineCentsPerPart,
  plateAreaIn2,
  priceChemFilmExample,
} from "@site/chem-film-example";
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

describe("chem film example arithmetic", () => {
  const r = priceChemFilmExample(EXAMPLE);
  const [heavy, light] = r.variants;
  it("matches a hand check", () => {
    // 2 × (4 × 3 + 4 × 0.25 + 3 × 0.25) = 2 × 13.75 = 27.5 sq in, 0.19097 sq ft.
    expect(plateAreaIn2(EXAMPLE.part)).toBe(27.5);
    expect(r.areaFt2PerPart).toBeCloseTo(0.19097, 5);
    // 20 a rack × 3 racks = 60 a load.
    expect(r.partsPerLoad).toBe(60);
    // Longer dip: 25 + 4 = 29 min ÷ 60 = 0.4833 → 0.49. Shorter: 25 + 1 = 26 ÷ 60 = 0.4333 → 0.44.
    expect([
      heavy?.cycleMinutes,
      heavy?.lineMinutes,
      light?.cycleMinutes,
      light?.lineMinutes,
    ]).toEqual([29, 0.49, 26, 0.44]);
    // Chemistry: 0.19097 × 30¢ = 5.73¢ → 6¢; × 25¢ = 4.77¢ → 5¢.
    expect([heavy?.chemistryCents, light?.chemistryCents]).toEqual([6, 5]);
    // 2% re-run: 25 → 26 (25.51 up), 250 → 256 (255.10 up), 2,500 → 2,552 (2,551.02 up).
    expect(heavy?.breaks.map((b) => b.starts)).toEqual([26, 256, 2552]);
    // Longer dip at 25: setup 15 min × $90/h = $22.50 + 10 × $55/h = $9.17 → $31.67; run 0.75 × 55/60 ×
    // 26 = $17.88, 0.49 × 90/60 × 26 = $19.11, 0.3 × 55/60 × 26 = $7.15 → $44.14; extras 25 × 6¢ + $15 =
    // $16.50; cost $92.31, markup 20% of $16.50 = $3.30, so the $150 minimum adds $54.39.
    expect(heavy?.breaks[0]).toMatchObject({
      setupCents: 3167,
      runCents: 4414,
      extrasCents: 1650,
      costCents: 9231,
      markupCents: 330,
      minimumAdjustmentCents: 5439,
      unitPriceCents: 600,
      totalCents: 15000,
    });
    // Over a dollar each at every break, so priced to the cent: $496.23 + $6 = $502.23 → $2.01 × 250.
    expect(heavy?.breaks.map((b) => b.unitPriceMills)).toEqual([undefined, undefined, undefined]);
    expect(heavy?.breaks.map((b) => b.totalCents)).toEqual([15000, 50250, 457500]);
    expect(light?.breaks.map((b) => b.totalCents)).toEqual([15000, 48250, 435000]);
    // Station cost a part: racking 0.75 × 55/60 = 68.75¢ → 68.8¢; unracking 0.3 × 55/60 = 27.5¢; the
    // line 0.49 × 90/60 = 73.5¢ against 0.44 × 90/60 = 66¢. The hands (96.3¢) cost more than the line.
    expect([r.rackCentsPerPart, r.finishCentsPerPart]).toEqual([68.8, 27.5]);
    if (!heavy || !light) throw new Error("two variants");
    expect([lineCentsPerPart(EXAMPLE, heavy), lineCentsPerPart(EXAMPLE, light)]).toEqual([
      73.5, 66,
    ]);
    expect(r.rackCentsPerPart + r.finishCentsPerPart).toBeGreaterThan(
      lineCentsPerPart(EXAMPLE, heavy),
    );
    // The list: 25 → 2 racks, the $150 minimum; 250 → 13 racks, $520; 2,500 → 125 racks, $5,000.
    expect(heavy.racks.map((k) => [k.racks, k.listCents])).toEqual([
      [2, 15000],
      [13, 52000],
      [125, 500000],
    ]);
    expect(heavy.racks.map((k) => k.listShortCents)).toEqual([0, -1750, -42500]);
    expect(light.racks[2]?.listShortCents).toBe(-65000);
    // 2,552 starts take 43 loads of 60, the last with 32; 2,469 parts start 2,520, 42 full loads.
    expect(heavy.loads[2]).toMatchObject({ loads: 43, lastLoadParts: 32, minutesRun: 1247 });
    expect(heavy.loads[2]?.shortMinutes).toBeLessThan(0);
    expect(heavy.loads[1]).toMatchObject({ loads: 5, lastLoadParts: 16, shortCents: 2934 });
    expect(largestQuantityInLoads(42, 60, EXAMPLE.falloutBps)).toBe(2469);
    expect(startsFor(2469, EXAMPLE.falloutBps)).toBe(2520);
    expect(startsFor(2470, EXAMPLE.falloutBps)).toBe(2521);
    for (const v of r.variants)
      for (const l of v.loads) expect(l.loads).toBe(Math.ceil(l.starts / r.partsPerLoad));
  });
});

describe("/how-to-quote-chem-film", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-chem-film")) ?? "";
  const r = priceChemFilmExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the anodizing and outside processing guides", () => {
    expect(page).toContain("<h1>How to quote chem film</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-chem-film`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-chem-film`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-anodizing",
      "/how-to-quote-outside-processing",
    ])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-chem-film"');
  });
  it("prints the engine-checked figures for both variants and labels them made up", () => {
    for (const v of r.variants)
      for (const b of v.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(usdCents(b.unitPriceCents));
      }
    expect(page).toContain("Every number here is made up");
    expect(page).toContain("The hands cost more than the tank");
    expect(page).toMatch(/68\.8¢ of racking and 27\.5¢ of unracking and bagging,\s+96\.3¢/);
    expect(page).toMatch(/2,469 parts\s+start 2,520 and fit in 42 full loads/);
    expect(page).toContain("A flat per-rack list overcharges here");
    expect(page).toMatch(/\$4,575\.00 against\s+\$4,350\.00, \$225\.00 or 4\.9% more/);
    expect(page).not.toMatch(/industry standard|typically charge|coating weight of \d/i);
  });
});
