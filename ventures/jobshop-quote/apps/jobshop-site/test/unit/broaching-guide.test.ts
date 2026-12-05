// The /how-to-quote-broaching guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-broaching-example.test.ts checks the breaks and the crossover
// against the app's costing engine.)

import { broachPaysFrom, EXAMPLE, priceBroachingExample } from "@site/broaching-example";
import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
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

describe("/how-to-quote-broaching", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-broaching")) ?? "";
  const r = priceBroachingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the turning guide", () => {
    expect(page).toContain("<h1>How to quote broaching</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-broaching`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-broaching`);
    for (const from of ["/", "/cnc-quoting-software", "/how-to-quote-cnc-turning"])
      expect(files.get(fileFor(from)), from).toContain('href="/jobshop/how-to-quote-broaching"');
  });
  it("prints the engine-checked figures for both routes and the crossover, and labels them made up", () => {
    for (const route of [r.pushed, r.lathe])
      for (const q of route) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain(`Buying the broach pays from ${broachPaysFrom(EXAMPLE)} hubs`);
    expect(page).toContain("86 strokes");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
