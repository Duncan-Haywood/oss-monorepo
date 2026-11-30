// The /how-to-quote-metal-stamping guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-stamping-example.test.ts checks the same breaks against the app's
// costing engine.)
import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { usdCents } from "@site/quote-example";
import { EXAMPLE, layOut, priceStampingExample } from "@site/stamping-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("metal stamping example arithmetic", () => {
  const r = priceStampingExample(EXAMPLE);
  it("matches a hand check", () => {
    // Short side along: pitch 2 + 0.125 = 2.125, width 3 + 2 × 0.1875 = 3.375, 7.171875 sq in.
    const [a, b] = r.layouts;
    expect([a?.pitchIn, a?.stripWidthIn, a?.stripAreaIn2]).toEqual([2.125, 3.375, 7.171875]);
    // Long side along: 3.125 × 2.375 = 7.421875 sq in, so the short side is chosen.
    expect(b?.stripAreaIn2).toBe(7.421875);
    expect(r.chosen.label).toBe("Short side along the strip");
    // 7.171875 × 0.06 × 0.284 = 0.12221 lb; 4.6 ÷ 7.171875 = 64% yield.
    expect(r.chosen.steelLb).toBeCloseTo(0.1222087, 6);
    expect(r.chosen.yieldShare).toBeCloseTo(0.6414, 4);
    // 1,000 × 0.12221 lb × 55¢ = $67.21.
    expect(r.chosen.steelPer1000Cents).toBe(6721);
    // 50 strokes a minute, one part a stroke.
    expect(r.minutesPerPart).toBe(0.02);
    // 0.5% setup strips: 1,000 → 1,006, 10,000 → 10,051, 50,000 → 50,252.
    expect(r.breaks.map((x) => x.starts)).toEqual([1006, 10051, 50252]);
    // The steel minimum binds at 1,000 only.
    expect(r.breaks.map((x) => x.materialCents === EXAMPLE.coil.minChargeCents)).toEqual([
      true,
      false,
      false,
    ]);
    // Rounding the price each up to the cent: the line total less the priced cost, never negative.
    for (const [i, x] of r.breaks.entries()) {
      expect(r.roundUpCents[i]).toBe(
        x.totalCents - x.costCents - x.markupCents - x.minimumAdjustmentCents,
      );
      expect(r.roundUpCents[i]).toBeGreaterThanOrEqual(0);
      // Priced to the tenth of a cent: under a tenth of a cent a part, where whole cents was up to a cent.
      expect(r.roundUpCents[i]).toBeLessThan(x.quantity / 10);
      expect(r.wholeCentRoundUpCents[i]).toBeGreaterThanOrEqual(r.roundUpCents[i] ?? 0);
    }
    // $24,000 ÷ 120,000 = 20¢ a part; 40,000 bought pays back $8,000 and leaves $16,000.
    expect(r.die).toMatchObject({
      perPartCents: 20,
      perPartMarkedUpCents: 23,
      recoveredCents: 800_000,
      unpaidCents: 1_600_000,
    });
    // Spread, the die adds more than the bracket's own price at the largest break.
    const big = r.breaks[2];
    const bigDie = r.dieBreaks[2];
    expect((bigDie?.unitPriceCents ?? 0) - (big?.unitPriceCents ?? 0)).toBeGreaterThan(
      big?.unitPriceCents ?? 0,
    );
  });
  it("refuses a net area larger than the outline", () => {
    expect(() =>
      layOut({ ...EXAMPLE.part, netAreaIn2: 7 }, EXAMPLE.layouts[0], EXAMPLE.coil.pricePerLbCents),
    ).toThrow();
  });
});

describe("/how-to-quote-metal-stamping", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-metal-stamping")) ?? "";
  const r = priceStampingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the sheet-metal module and two guides", () => {
    expect(page).toContain("<h1>How to quote metal stamping</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-metal-stamping`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-metal-stamping`);
    for (const from of [
      "/",
      "/sheet-metal-quoting-software",
      "/how-to-quote-sheet-metal",
      "/how-to-quote-tooling-and-nre",
    ])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-metal-stamping"');
  });
  it("prints the engine-checked figures, the layout and die checks, and labels them made up", () => {
    for (const b of [...r.breaks, ...r.dieBreaks]) {
      expect(page).toContain(usdCents(b.totalCents));
      expect(page).toContain(`$${((b.unitPriceMills ?? 0) / 1000).toFixed(3)}`);
    }
    for (const l of r.layouts) expect(page).toContain(usdCents(l.steelPer1000Cents));
    expect(page).toContain(usdCents(r.die.unpaidCents));
    expect(page).toContain(usdCents(r.roundUpCents[2] ?? 0));
    expect(page).toContain(usdCents(r.wholeCentRoundUpCents[2] ?? 0));
    expect(page).toContain("15.392¢ a\n      bracket");
    expect(page).toContain("Every number here is made up");
    expect(page).not.toMatch(/industry standard|typically charge|Aida|Bruderer|Minster/i);
  });
});
