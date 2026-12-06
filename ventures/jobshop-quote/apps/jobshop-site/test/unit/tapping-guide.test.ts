// The /how-to-quote-tapping guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-tapping-example.test.ts checks the breaks, the quantity from which
// tapping stays cheaper and the machining where thread milling pays against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { usdCents } from "@site/quote-example";
import {
  EXAMPLE,
  priceTappingExample,
  tapPaysFrom,
  threadMillPaysFromMinutes,
} from "@site/tapping-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("/how-to-quote-tapping", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-tapping")) ?? "";
  const r = priceTappingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the cycle time and thread rolling guides", () => {
    expect(page).toContain("<h1>How to quote tapped holes</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-tapping`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-tapping`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-estimate-cnc-machining-time",
      "/how-to-quote-thread-rolling",
    ])
      expect(files.get(fileFor(from)), from).toContain('href="/jobshop/how-to-quote-tapping"');
  });
  it("prints the engine-checked figures for both routes, the crossovers, and labels them made up", () => {
    for (const route of [r.tapped, r.milled])
      for (const q of route) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here is made up/);
    expect(page).toContain(`From ${tapPaysFrom(EXAMPLE)} blocks tapping stays cheaper`);
    expect(page).toContain(
      `${threadMillPaysFromMinutes(EXAMPLE, 100)} minutes of milling instead of`,
    );
    expect(page).toContain(`typed as\n      ${r.tap.minutesPerPart.toFixed(2)} min a block`);
    expect(page).toContain(`typed as ${r.mill.minutesPerPart.toFixed(2)} min a block`);
    expect(page).toContain(`typed as ${r.tap.falloutBps / 100}% fallout`);
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
