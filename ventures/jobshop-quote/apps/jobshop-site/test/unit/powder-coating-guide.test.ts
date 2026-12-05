// The /how-to-quote-powder-coating guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-powder-coating-example.test.ts checks the same breaks against the
// app's costing engine.)
import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import {
  coverageFt2PerLb,
  EXAMPLE,
  panelAreaIn2,
  pricePowderCoatingExample,
} from "@site/powder-coating-example";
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

describe("powder coating example arithmetic", () => {
  const r = pricePowderCoatingExample(EXAMPLE);
  it("matches a hand check", () => {
    // 2 × (24 × 18 + 2 × (24 + 18) × 1) = 2 × (432 + 84) = 1032 sq in = 7.1667 sq ft.
    expect(panelAreaIn2(EXAMPLE.panel)).toBe(1032);
    expect(r.areaFt2).toBeCloseTo(7.1667, 4);
    // 192.2 ÷ (1.6 × 3) = 40.0417 sq ft a lb; 7.1667 ÷ 40.0417 = 0.1790 lb on the part.
    expect(coverageFt2PerLb(1.6, 3)).toBeCloseTo(40.0417, 4);
    expect(r.appliedLb).toBeCloseTo(0.179, 3);
    // 60% transfer: 0.1790 ÷ 0.6 − 0.1790 = 0.1193 lb overspray.
    expect(r.oversprayLb).toBeCloseTo(0.1193, 4);
    const [custom, black] = r.colours;
    // Custom: all of it bought, 0.2983 lb × $14 = $4.18. Black: half the overspray back, 0.2386 lb × $8 = $1.91.
    expect(custom?.powderCents).toBe(418);
    expect(black?.powderCents).toBe(191);
    // 6 caps × 0.3 min; 1.5 + 12 ÷ 8; 7.1667 ÷ 2.5 = 2.8667 → 2.87; 25 ÷ 16 = 1.5625 → 1.57.
    expect([r.maskMinutes, r.washMinutes, r.sprayMinutes, r.cureMinutes]).toEqual([
      1.8, 3, 2.87, 1.57,
    ]);
    expect(r.capsCents).toBe(42);
    // 3% recoats: 8 → 9, 48 → 50, 200 → 207 starts.
    expect(custom?.breaks.map((b) => b.starts)).toEqual([9, 50, 207]);
    // 48 panels fill three batches of 16; 50 starts spill 2 into a fourth.
    const mid = r.oven[1];
    expect(mid).toMatchObject({ batches: 4, lastBatchParts: 2, ovenMinutes: 100 });
    expect(mid?.chargedMinutes).toBe(78.5);
    expect(mid?.shortCents).toBe(3225);
    // The page says the $175 line minimum binds at none of the breaks.
    for (const c of r.colours) for (const b of c.breaks) expect(b.minimumAdjustmentCents).toBe(0);
  });
});

describe("/how-to-quote-powder-coating", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-powder-coating")) ?? "";
  const r = pricePowderCoatingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the sheet-metal module and the welding guide", () => {
    expect(page).toContain("<h1>How to quote powder coating</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-powder-coating`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-powder-coating`);
    for (const from of ["/", "/sheet-metal-quoting-software", "/how-to-quote-welding"])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-powder-coating"');
  });
  it("prints the engine-checked figures for both colours and labels them made up", () => {
    for (const c of r.colours)
      for (const b of c.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(usdCents(b.unitPriceCents));
      }
    expect(page).toContain("Every number here is made up");
    expect(page).toContain("1,032 sq in");
    expect(page).toContain("powder-coating-job-price-calculator");
    expect(page).not.toMatch(/industry standard|typically charge|Tiger Drylac|Cardinal|Prismatic/i);
  });
});
