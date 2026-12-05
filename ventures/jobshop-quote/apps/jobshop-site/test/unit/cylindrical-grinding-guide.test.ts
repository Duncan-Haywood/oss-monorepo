// The /how-to-quote-cylindrical-grinding guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-cylindrical-grinding-example.test.ts checks the breaks and the
// crossover against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE, priceCylGrindingExample } from "@site/cylindrical-grinding-example";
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

describe("/how-to-quote-cylindrical-grinding", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-cylindrical-grinding")) ?? "";
  const r = priceCylGrindingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the turning and surface grinding guides", () => {
    expect(page).toContain("<h1>How to quote cylindrical grinding</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-cylindrical-grinding`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-cylindrical-grinding`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-cnc-turning",
      "/how-to-quote-surface-grinding",
    ])
      expect(files.get(fileFor(from)), from).toContain(
        'href="/jobshop/how-to-quote-cylindrical-grinding"',
      );
  });
  it("prints the engine-checked figures for both routes and the crossover, and labels them made up", () => {
    for (const route of [r.centers, r.centerless])
      for (const b of route.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(usdCents(b.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain("from 18 pins");
    expect(page).toContain("At 17 pins centers is still cheaper");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
