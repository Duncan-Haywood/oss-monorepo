// The /how-to-quote-saw-cutting guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-saw-cutting-example.test.ts checks the breaks against the app's
// costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { usdCents } from "@site/quote-example";
import { EXAMPLE, flatCoversUpTo, priceSawCuttingExample } from "@site/saw-cutting-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("/how-to-quote-saw-cutting", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-saw-cutting")) ?? "";
  const r = priceSawCuttingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the turning and material cost guides", () => {
    expect(page).toContain("<h1>How to quote saw cutting</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-saw-cutting`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-saw-cutting`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-cnc-turning",
      "/machining-material-cost",
    ])
      expect(files.get(fileFor(from)), from).toContain('href="/jobshop/how-to-quote-saw-cutting"');
  });
  it("prints the engine-checked figures and the diameter table, and labels them made up", () => {
    for (const b of r.breaks) {
      expect(page).toContain(usdCents(b.totalCents));
      expect(page).toContain(usdCents(b.unitPriceCents));
    }
    for (const d of r.diameters) expect(page).toContain(usdCents(d.costPerCutCents));
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain("48 pieces a\n      bar");
    expect(page).toContain(`covers the saw up to ${flatCoversUpTo(EXAMPLE)} in bar`);
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
