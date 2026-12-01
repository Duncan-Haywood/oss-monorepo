// The /how-to-quote-plate-rolling guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-plate-rolling-example.test.ts checks the breaks and the
// crossover against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE, preBendPaysFrom, pricePlateRollingExample } from "@site/plate-rolling-example";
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

describe("/how-to-quote-plate-rolling", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-plate-rolling")) ?? "";
  const r = pricePlateRollingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the sheet metal module and the welding guide", () => {
    expect(page).toContain("<h1>How to quote plate rolling</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-plate-rolling`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-plate-rolling`);
    for (const from of ["/", "/sheet-metal-quoting-software", "/how-to-quote-welding"])
      expect(files.get(fileFor(from)), from).toContain(
        'href="/jobshop/how-to-quote-plate-rolling"',
      );
  });
  it("prints the engine-checked figures for both routes and the crossover, and labels them made up", () => {
    for (const route of [r.preBentQuotes, r.trimmedQuotes])
      for (const q of route) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain(`Pre-bending pays from ${preBendPaysFrom(EXAMPLE)} shells`);
    expect(page).toContain("π × 30.375 = 95.426 in");
    expect(page).toContain("1.178 in short");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
