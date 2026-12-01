// The /how-to-quote-honing guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-honing-example.test.ts checks the breaks and the crossover
// against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE, finishBorePaysFrom, priceHoningExample } from "@site/honing-example";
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

describe("/how-to-quote-honing", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-honing")) ?? "";
  const r = priceHoningExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the turning and grinding guides", () => {
    expect(page).toContain("<h1>How to quote honing</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-honing`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-honing`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-cnc-turning",
      "/how-to-quote-cylindrical-grinding",
    ])
      expect(files.get(fileFor(from)), from).toContain('href="/jobshop/how-to-quote-honing"');
  });
  it("prints the engine-checked figures for both routes and the crossover, and labels them made up", () => {
    for (const route of [r.bored, r.finishBored])
      for (const q of route) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain(`Finish boring pays from ${finishBorePaysFrom(EXAMPLE)} sleeves`);
    expect(page).toContain(`= ${r.honeBored.minutesPerPart.toFixed(2)} min a sleeve`);
    expect(page).toContain(`= ${r.honeFinishBored.minutesPerPart.toFixed(2)} min`);
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
