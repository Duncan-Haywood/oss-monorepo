// The /how-to-quote-heat-treating guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-heat-treating-example.test.ts checks the same breaks against the
// app's costing engine.)
import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import {
  EXAMPLE,
  type Furnace,
  furnaceCycle,
  priceHeatTreatingExample,
} from "@site/heat-treating-example";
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

describe("heat treating example arithmetic", () => {
  const r = priceHeatTreatingExample(EXAMPLE);
  it("matches a hand check", () => {
    // π × 0.75² × 10 = 17.67 cu in × 0.284 = 5.02 lb.
    expect(r.volumeIn3).toBeCloseTo(17.6715, 4);
    expect(r.weightLb).toBeCloseTo(5.0187, 4);
    // 400 ÷ 5.02 = 79 by weight; 60 spots bind. 20 + 60 + 60 × 1.5 + 10 = 180 min, 3 min a shaft.
    expect(r.harden).toMatchObject({ partsByWeight: 79, partsPerLoad: 60, limitedBy: "spots" });
    expect([r.harden.cycleMinutes, r.harden.shareMinutes]).toEqual([180, 3]);
    // Temper: 120 spots, 15 + 35 + 100 = 150 min, 1.25 min a shaft.
    expect([r.temper.partsPerLoad, r.temper.cycleMinutes, r.temper.shareMinutes]).toEqual([
      120, 150, 1.25,
    ]);
    // 2% re-treats: 25 → 26, 60 → 62, 235 → 240 starts.
    expect(r.breaks.map((b) => b.starts)).toEqual([26, 62, 240]);
    // 62 starts need a second hardening load; 240 fill four exactly.
    expect(r.loads.map((l) => [l.hardenLoads, l.temperLoads])).toEqual([
      [1, 1],
      [2, 1],
      [4, 2],
    ]);
    const [small, mid, large] = r.loads;
    expect(large?.shortCents).toBe(0);
    expect(Math.abs(large?.marginOverLoadsCents ?? 99)).toBeLessThan(100);
    // The lot charge and the re-treat spill both lose money against whole loads.
    expect(small?.marginOverLoadsCents).toBeLessThan(0);
    expect(mid?.marginOverLoadsCents).toBeLessThan(small?.marginOverLoadsCents ?? 0);
    // A 3 × 12 in shaft: 24.1 lb, 400 ÷ 24.1 = 16 a load by weight; 20 + 60 + 180 + 10 = 270 min.
    expect(r.heavyHarden).toMatchObject({
      partsPerLoad: 16,
      limitedBy: "weight",
      cycleMinutes: 270,
    });
  });
  it("refuses a part heavier than the load", () => {
    const f: Furnace = { ...EXAMPLE.harden, maxLoadLb: 4 };
    expect(() => furnaceCycle(f, 5, 1)).toThrow();
  });
});

describe("/how-to-quote-heat-treating", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-heat-treating")) ?? "";
  const r = priceHeatTreatingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the outside processing guide", () => {
    expect(page).toContain("<h1>How to quote heat treating</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-heat-treating`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-heat-treating`);
    for (const from of ["/", "/cnc-quoting-software", "/how-to-quote-outside-processing"])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-heat-treating"');
  });
  it("prints the engine-checked figures and the load check, and labels them made up", () => {
    for (const b of r.breaks) {
      expect(page).toContain(usdCents(b.totalCents));
      expect(page).toContain(usdCents(b.unitPriceCents));
    }
    for (const l of r.loads) expect(page).toContain(usdCents(l.byLoadCostCents));
    expect(page).toContain("Every number here is made up");
    expect(page).toContain("not a recipe for 4140");
    // 58 ÷ 0.98 → 60 starts, one load; 59 → 61 would spill.
    expect(page).toContain("Offer 58, the most");
    expect(page).not.toMatch(/industry standard|typically charge|AMS 2759|Bodycote/i);
  });
});
