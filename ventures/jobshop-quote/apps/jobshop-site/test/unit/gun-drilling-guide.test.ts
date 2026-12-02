// The /how-to-quote-gun-drilling guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-gun-drilling-example.test.ts checks the breaks and the crossover
// against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE, gunDrillPaysFrom, priceGunDrillingExample } from "@site/gun-drilling-example";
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

describe("/how-to-quote-gun-drilling", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-gun-drilling")) ?? "";
  const r = priceGunDrillingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the turning and honing guides", () => {
    expect(page).toContain("<h1>How to quote gun drilling</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-gun-drilling`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-gun-drilling`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-cnc-turning",
      "/how-to-quote-honing",
    ])
      expect(files.get(fileFor(from)), from).toContain('href="/jobshop/how-to-quote-gun-drilling"');
  });
  it("prints the engine-checked figures for both routes and the crossover, and labels them made up", () => {
    for (const route of [r.pecked, r.gunDrilled])
      for (const q of route) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain(`Gun drilling pays from ${gunDrillPaysFrom(EXAMPLE)} shafts`);
    expect(page).toContain(`typed as\n      ${r.peck.minutesPerPart.toFixed(2)} min a shaft`);
    expect(page).toContain(`${r.peck.pecks} pecks`);
    expect(page).toContain(`${r.peck.rapidTravelIn.toFixed(0)} in of rapid travel`);
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
