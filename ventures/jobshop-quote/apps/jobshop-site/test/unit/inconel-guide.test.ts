// The /how-to-quote-inconel-machining guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-inconel-example.test.ts checks every material's breaks against
// the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE } from "@site/inconel-example";
import { usdCents } from "@site/quote-example";
import { priceStainlessExample, totalRatios } from "@site/stainless-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("/how-to-quote-inconel-machining", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-inconel-machining")) ?? "";
  const r = priceStainlessExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the stainless, titanium and material cost guides", () => {
    expect(page).toContain("<h1>How to quote Inconel machining</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-inconel-machining`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-inconel-machining`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-stainless-steel-machining",
      "/how-to-quote-titanium-machining",
      "/machining-material-cost",
    ])
      expect(files.get(fileFor(from)), from).toContain(
        'href="/jobshop/how-to-quote-inconel-machining"',
      );
  });
  it("prints the engine-checked figures for every material, the ratios, and labels them made up", () => {
    for (const m of r.byMaterial)
      for (const q of m.quotes) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    const ratios = totalRatios(EXAMPLE, "in718", "ss304")
      .map((x) => x.toFixed(2))
      .join(", ");
    expect(page).toContain(ratios);
    expect(page).toContain("typed as 43.00 min a fitting");
    expect(page).toContain(usdCents(12_000));
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
