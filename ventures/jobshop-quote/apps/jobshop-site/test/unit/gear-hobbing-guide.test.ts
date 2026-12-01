// The /how-to-quote-gear-hobbing guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-gear-hobbing-example.test.ts checks the breaks and the
// crossover against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE, priceGearHobbingExample } from "@site/gear-hobbing-example";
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

describe("/how-to-quote-gear-hobbing", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-gear-hobbing")) ?? "";
  const r = priceGearHobbingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the turning guide", () => {
    expect(page).toContain("<h1>How to quote gear hobbing</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-gear-hobbing`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-gear-hobbing`);
    for (const from of ["/", "/cnc-quoting-software", "/how-to-quote-cnc-turning"])
      expect(files.get(fileFor(from)), from).toContain('href="/jobshop/how-to-quote-gear-hobbing"');
  });
  it("prints the engine-checked figures for both routes and the crossover, and labels them made up", () => {
    for (const route of [r.single, r.stacked])
      for (const q of route) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain("Stacking pays from 5 gears");
    expect(page).toContain("0.658 in");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
