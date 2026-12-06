// The /how-to-quote-plastic-machining guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-plastic-example.test.ts checks the breaks against the app's
// costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE, pricePlasticExample } from "@site/plastic-example";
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

describe("/how-to-quote-plastic-machining", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-plastic-machining")) ?? "";
  const r = pricePlasticExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the material cost and titanium guides", () => {
    expect(page).toContain("<h1>How to quote plastic machining</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-plastic-machining`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-plastic-machining`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/machining-material-cost",
      "/how-to-quote-titanium-machining",
    ])
      expect(files.get(fileFor(from)), from).toContain(
        'href="/jobshop/how-to-quote-plastic-machining"',
      );
  });
  it("prints the engine-checked figures for both routes, the ratios and the material-swap shortfall, and labels them made up", () => {
    for (const m of [r.acetal, r.peek])
      for (const q of m.quotes) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
        for (const op of q.operations.filter((o) => o.machine === EXAMPLE.mill))
          expect(page).toContain(`${op.cycleMinutesPerPart.toFixed(2)} min a block`);
      }
    for (const ratio of r.ratios) expect(page).toContain(`${ratio.toFixed(1)}×`);
    for (const [i, s] of r.swapped.entries()) {
      if (i === 1) continue; // the page names the smallest and the largest swap
      const peek = r.peek.quotes[i]?.break.totalCents ?? 0;
      expect(page).toContain(usdCents(s.break.totalCents));
      expect(page).toContain(usdCents(peek - s.break.totalCents));
    }
    expect(page).toMatch(/Every\s+number\s+here is made up/);
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
  it("the claims the prose makes in words hold for the example", () => {
    // "The ratio is not a constant": it rises with the quantity.
    const [a, b, c] = r.ratios;
    expect(a).toBeLessThan(b ?? 0);
    expect(b).toBeLessThan(c ?? 0);
    // A short acetal run is topped up to the line minimum.
    const a0 = r.acetal.quotes[0]?.break;
    expect(a0?.minimumAdjustmentCents ?? 0).toBeGreaterThan(0);
    expect(a0?.materialCents).toBe(EXAMPLE.acetal.materialMinimumCents);
    // "most of it the setup and the plate's minimum"
    expect(
      ((a0?.setupCents ?? 0) + (a0?.materialCents ?? 0)) / (a0?.costCents ?? 1),
    ).toBeGreaterThan(0.5);
    // "In PEEK the plate is the quote"; in acetal the spindle time is the biggest line.
    const pL = r.peek.quotes[2]?.break;
    const aL = r.acetal.quotes[2]?.break;
    expect((pL?.materialCents ?? 0) / (pL?.costCents ?? 1)).toBeGreaterThan(0.5);
    expect(aL?.runCents ?? 0).toBeGreaterThan(aL?.materialCents ?? 0);
    // "Swapping the material is not requoting": the swap is short at every quantity.
    for (const [i, s] of r.swapped.entries())
      expect(s.break.totalCents).toBeLessThan(r.peek.quotes[i]?.break.totalCents ?? 0);
    // The oven charge per part falls with the load; the smallest run pays the whole load.
    const p0 = r.peek.quotes[0]?.break;
    expect(p0?.finishingCents).toBe(EXAMPLE.peek.anneal?.loadCents);
    expect((pL?.finishingCents ?? 0) / (pL?.quantity ?? 1)).toBeLessThan(
      (p0?.finishingCents ?? 0) / (p0?.quantity ?? 1),
    );
  });
});
