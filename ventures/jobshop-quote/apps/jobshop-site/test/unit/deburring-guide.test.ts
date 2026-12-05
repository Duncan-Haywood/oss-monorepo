// The /how-to-quote-deburring guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-deburring-example.test.ts checks the breaks and the crossover
// against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE, priceDeburringExample } from "@site/deburring-example";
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

describe("/how-to-quote-deburring", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-deburring")) ?? "";
  const r = priceDeburringExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the CNC and anodizing guides", () => {
    expect(page).toContain("<h1>How to quote deburring</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-deburring`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-deburring`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-cnc-machining",
      "/how-to-quote-anodizing",
    ])
      expect(files.get(fileFor(from)), from).toContain('href="/jobshop/how-to-quote-deburring"');
  });
  it("prints the engine-checked figures for both routes and the crossover, and labels them made up", () => {
    for (const route of [r.handRoute, r.vibratoryRoute])
      for (const b of route.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(usdCents(b.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain("The bowl is cheaper from 36 parts.");
    expect(page).toMatch(/at\s+35 parts hand is still cheaper/);
    expect(page).toContain("108 brackets a load");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
