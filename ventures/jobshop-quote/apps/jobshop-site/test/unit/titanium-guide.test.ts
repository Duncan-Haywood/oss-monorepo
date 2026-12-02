// The /how-to-quote-titanium-machining guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-titanium-example.test.ts checks the breaks against the app's
// costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { usdCents } from "@site/quote-example";
import { EXAMPLE, flatMultiplierTotalCents, priceTitaniumExample } from "@site/titanium-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("/how-to-quote-titanium-machining", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-titanium-machining")) ?? "";
  const r = priceTitaniumExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the material cost and gun drilling guides", () => {
    expect(page).toContain("<h1>How to quote titanium machining</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-titanium-machining`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-titanium-machining`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/machining-material-cost",
      "/how-to-quote-gun-drilling",
    ])
      expect(files.get(fileFor(from)), from).toContain(
        'href="/jobshop/how-to-quote-titanium-machining"',
      );
  });
  it("prints the engine-checked figures for both materials, the ratios and the flat-multiplier shortfall, and labels them made up", () => {
    for (const m of [r.aluminum, r.titanium]) {
      for (const q of m.quotes) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
      expect(page).toContain(`typed as\n      ${m.plan.minutesPerPart.toFixed(2)} min a bracket`);
      expect(page).toContain(usdCents(m.plan.toolPerPartCents));
    }
    for (const ratio of r.ratios) expect(page).toContain(`${ratio.toFixed(1)}×`);
    const large = EXAMPLE.quantities[EXAMPLE.quantities.length - 1] ?? 0;
    const flat = flatMultiplierTotalCents(EXAMPLE, large);
    const ti = r.titanium.quotes[r.titanium.quotes.length - 1]?.break.totalCents ?? 0;
    expect(page).toContain(usdCents(flat));
    expect(page).toContain(`${usdCents(ti - flat)} short on one`);
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
  it("the claims the prose makes in words hold for the example", () => {
    // "The ratio is not a constant": it rises with the quantity.
    const [a, b, c] = r.ratios;
    expect(a).toBeLessThan(b ?? 0);
    expect(b).toBeLessThan(c ?? 0);
    // At the smallest quantity the aluminum quote is mostly setup and its material minimum.
    const a0 = r.aluminum.quotes[0]?.break;
    expect(
      ((a0?.setupCents ?? 0) + (a0?.materialCents ?? 0)) / (a0?.costCents ?? 1),
    ).toBeGreaterThan(0.5);
    // "nearly quadruples"
    const spindle = r.titanium.plan.minutesPerPart / r.aluminum.plan.minutesPerPart;
    expect(spindle).toBeGreaterThan(3.5);
    expect(spindle).toBeLessThan(4);
    // At the smallest quantity titanium's bar beats its minimum and aluminum's sits on its minimum.
    const [aSmall] = r.aluminum.quotes;
    const [tSmall] = r.titanium.quotes;
    expect(aSmall?.break.materialCents).toBe(EXAMPLE.aluminum.materialMinimumCents);
    expect(tSmall?.break.materialCents ?? 0).toBeGreaterThan(EXAMPLE.titanium.materialMinimumCents);
    // "The bar is the biggest change" at the largest quantity.
    const tLarge = r.titanium.quotes[2]?.break;
    expect(tLarge?.materialCents ?? 0).toBeGreaterThan(tLarge?.runCents ?? 0);
    expect(tLarge?.materialCents ?? 0).toBeGreaterThan(tLarge?.extrasCents ?? 0);
  });
});
