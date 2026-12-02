// The /how-to-quote-bead-blasting guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-bead-blasting-example.test.ts checks the same breaks against the
// app's costing engine.)

import { blockAreaIn2, EXAMPLE, priceBeadBlastingExample } from "@site/bead-blasting-example";
import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { usdCents } from "@site/quote-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("bead blasting example arithmetic", () => {
  const r = priceBeadBlastingExample(EXAMPLE);
  const [plain, masked] = r.variants;
  it("matches a hand check", () => {
    // 2 × (4 × 3 + 4 × 1.5 + 3 × 1.5) = 2 × 22.5 = 45 sq in; masked, 43.5 under the nozzle.
    expect(blockAreaIn2(EXAMPLE.part)).toBe(45);
    expect([plain?.blastedAreaIn2, masked?.blastedAreaIn2]).toEqual([45, 43.5]);
    // 45 ÷ 30 = 1.5 min + 0.5 handling = 2.00; 43.5 ÷ 30 = 1.45 + 0.5 = 1.95. Handling 0.5 ÷ 2 = 25%.
    expect([plain?.cabinetMinutes, masked?.cabinetMinutes]).toEqual([2, 1.95]);
    expect(plain?.handlingShareBps).toBe(2500);
    // Media 45 ÷ 144 × 30¢ = 9.4¢ → 9¢ (43.5 → 9.1¢ → 9¢); prep 0.3 + 1.5 masking = 1.8 min.
    expect([plain?.mediaCents, masked?.mediaCents]).toEqual([9, 9]);
    expect(masked?.operations[0]?.cycleMinutesPerPart).toBe(1.8);
    // 2% re-blast: 10 → 11 (10.2 up), 100 → 103 (102.04 up), 500 → 511 (510.2 up).
    expect(plain?.breaks.map((b) => b.starts)).toEqual([11, 103, 511]);
    // Plain at 10: setup 10 × $65/h = $10.83 + 5 × $55/h = $4.58 → $15.41; run 0.3 × 55/60 × 11 =
    // $3.03, 2 × 65/60 × 11 = $23.83, 0.4 × 55/60 × 11 = $4.03 → $30.89; extras 10 × 9¢ + $15 = $15.90;
    // cost $62.20, markup 20% of $15.90 = $3.18, so the $95 minimum adds $29.62.
    expect(plain?.breaks[0]).toMatchObject({
      setupCents: 1541,
      runCents: 3089,
      extrasCents: 1590,
      costCents: 6220,
      markupCents: 318,
      minimumAdjustmentCents: 2962,
      totalCents: 9500,
    });
    expect(plain?.breaks.map((b) => b.totalCents)).toEqual([9500, 33400, 152500]);
    expect(masked?.breaks.map((b) => b.totalCents)).toEqual([10090, 55600, 257500]);
    // Flat list 7¢ a sq in: 450 → $31.50, under the $95 minimum; 4,500 → $315; 22,500 → $1,575.
    expect(plain?.areas.map((a) => a.flatCents)).toEqual([9500, 31500, 157500]);
    // The list charges the plain 500 $50 more than the quote, and the masked 500 $1,000 less.
    expect(plain?.areas[2]?.flatShortCents).toBe(-5000);
    expect(masked?.areas[2]?.flatShortCents).toBe(100000);
    // And below the masked order's own cost.
    expect((masked?.areas[2]?.flatCents ?? 0) < (masked?.breaks[2]?.costCents ?? 0)).toBe(true);
    expect(plain?.areas.map((a) => a.quotedHundredthsCentPerIn2)).toEqual([2111, 742, 678]);
  });
});

describe("/how-to-quote-bead-blasting", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-bead-blasting")) ?? "";
  const r = priceBeadBlastingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the anodizing and deburring guides", () => {
    expect(page).toContain("<h1>How to quote bead blasting</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-bead-blasting`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-bead-blasting`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-anodizing",
      "/how-to-quote-deburring",
    ])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-bead-blasting"');
  });
  it("prints the engine-checked figures for both variants and labels them made up", () => {
    for (const v of r.variants)
      for (const b of v.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(usdCents(b.unitPriceCents));
      }
    expect(page).toContain("Every number here is made up");
    expect(page).toContain("Masking is the price, not the blasting");
    expect(page).toContain("A flat per-square-inch list cannot see the masking");
    expect(page).toMatch(
      /\$50\.00\s+more than the quote for the plain blocks, and \$1,000\.00 short/,
    );
    expect(page).not.toMatch(/industry standard|typically charge|MIL-STD|AMS 2430|SAE J444/i);
  });
});
