// The /how-to-quote-anodizing guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-anodizing-example.test.ts checks the same breaks against the app's
// costing engine.)

import { blockAreaIn2, EXAMPLE, priceAnodizingExample } from "@site/anodizing-example";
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

describe("anodizing example arithmetic", () => {
  const r = priceAnodizingExample(EXAMPLE);
  it("matches a hand check", () => {
    // 2 × (5 × 3 + 5 × 1.25 + 3 × 1.25) = 2 × 25 = 50 sq in = 0.3472 sq ft.
    expect(blockAreaIn2(EXAMPLE.block)).toBe(50);
    expect(r.areaFt2).toBeCloseTo(0.3472, 4);
    // 0.3472 × 18 ASF = 6.25 A; 300 A ÷ 6.25 = 48 parts, fewer than the 60 rack spots.
    expect(r.ampsPerPart).toBeCloseTo(6.25, 10);
    expect(r.partsByAmps).toBe(48);
    expect(r.partsPerLoad).toBe(48);
    expect(r.loadLimit).toBe("amps");
    // 80 ÷ 48 = 1.6667 → 1.67; clear seal 25 ÷ 48 → 0.53; black (15 + 25) ÷ 48 → 0.84.
    expect(r.lineMinutes).toBe(1.67);
    const [clear, black] = r.finishes;
    expect(clear?.dyeSealMinutes).toBe(0.53);
    expect(black?.dyeSealMinutes).toBe(0.84);
    // 6.25 A × 16 V × 50/60 h = 83.3 Wh = 0.0833 kWh × 14¢ = 1.17¢ → 1¢.
    expect(r.kwhPerPart).toBeCloseTo(0.0833, 4);
    expect([r.powerCents, r.chemistryCents, r.plugsCents, black?.dyeCents]).toEqual([
      1, 10, 20, 14,
    ]);
    // 4% redo: 12 → 13, 96 → 100, 400 → 417 starts.
    expect(clear?.breaks.map((b) => b.starts)).toEqual([13, 100, 417]);
    // 100 starts spill 4 into a third load; 92 parts fill two loads exactly.
    expect(r.loads[1]).toMatchObject({ loads: 3, lastLoadParts: 4, lineMinutes: 240 });
    expect(r.loads[1]?.chargedMinutes).toBe(167);
    expect(startsFor(92, EXAMPLE.falloutBps)).toBe(96);
    // The $250 lot charge binds at 12 parts only, in both finishes, which then price the same.
    for (const f of r.finishes)
      expect(f.breaks.map((b) => b.minimumAdjustmentCents > 0)).toEqual([true, false, false]);
    expect(clear?.breaks[0]?.totalCents).toBe(black?.breaks[0]?.totalCents);
  });
});

describe("/how-to-quote-anodizing", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-anodizing")) ?? "";
  const r = priceAnodizingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the outside processing guide", () => {
    expect(page).toContain("<h1>How to quote anodizing</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-anodizing`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-anodizing`);
    for (const from of ["/", "/cnc-quoting-software", "/how-to-quote-outside-processing"])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-anodizing"');
  });
  it("prints the engine-checked figures for both finishes and labels them made up", () => {
    for (const f of r.finishes)
      for (const b of f.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(usdCents(b.unitPriceCents));
      }
    expect(page).toContain("Every number here is made up");
    expect(page).toContain("50 sq in");
    expect(page).toContain("At 92 parts the starts fill two loads");
    expect(page).not.toMatch(/industry standard|typically charge|MIL-A-8625|MIL-PRF-8625/i);
  });
});
