// The /how-to-quote-laser-marking guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-laser-marking-example.test.ts checks the breaks and the crossovers
// against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE, plateFrom, priceLaserMarkingExample } from "@site/laser-marking-example";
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

describe("/how-to-quote-laser-marking", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-laser-marking")) ?? "";
  const r = priceLaserMarkingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the laser cutting guide", () => {
    expect(page).toContain("<h1>How to quote laser marking</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-laser-marking`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-laser-marking`);
    for (const from of ["/", "/cnc-quoting-software", "/how-to-quote-laser-cutting"])
      expect(files.get(fileFor(from)), from).toContain(
        'href="/jobshop/how-to-quote-laser-marking"',
      );
  });
  it("prints the engine-checked figures for all three routes and both crossovers, and labels them made up", () => {
    for (const route of [r.single, r.plate, r.plateRepeat])
      for (const q of route) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain(`A new plate pays from ${plateFrom(EXAMPLE, "plate")} parts`);
    expect(page).toContain(`A kept plate pays from ${plateFrom(EXAMPLE, "plateRepeat")}`);
    expect(page).toContain("16.3 s a part");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
