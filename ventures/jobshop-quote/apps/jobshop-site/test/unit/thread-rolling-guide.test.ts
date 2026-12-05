// The /how-to-quote-thread-rolling guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-thread-rolling-example.test.ts checks the breaks and the
// crossover against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { usdCents } from "@site/quote-example";
import { EXAMPLE, priceThreadRollingExample } from "@site/thread-rolling-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("/how-to-quote-thread-rolling", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-thread-rolling")) ?? "";
  const r = priceThreadRollingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the turning and Swiss guides", () => {
    expect(page).toContain("<h1>How to quote thread rolling</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-thread-rolling`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-thread-rolling`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-cnc-turning",
      "/how-to-quote-swiss-machining",
    ])
      expect(files.get(fileFor(from)), from).toContain(
        'href="/jobshop/how-to-quote-thread-rolling"',
      );
  });
  it("prints the engine-checked figures for both routes and the crossover, and labels them made up", () => {
    for (const route of [r.singlePoint, r.rolling])
      for (const b of route.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(usdCents(b.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain("from 71 studs rolling is");
    expect(page).toContain("At 70 studs cutting is still cheaper");
    expect(page).toContain("3/8-16 UNC-2A");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
