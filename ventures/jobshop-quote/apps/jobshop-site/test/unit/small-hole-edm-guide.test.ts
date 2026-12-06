// The /how-to-quote-small-hole-edm guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-small-hole-edm-example.test.ts checks the breaks and the crossover
// against the app's costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { usdCents } from "@site/quote-example";
import {
  EXAMPLE,
  priceSmallHoleEdmExample,
  sendingOutPaysFrom,
} from "@site/small-hole-edm-example";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const OPEN: Launch = {
  appUrl: "https://app.example.test",
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};

describe("/how-to-quote-small-hole-edm", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-small-hole-edm")) ?? "";
  const r = priceSmallHoleEdmExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the wire and sinker EDM guides", () => {
    expect(page).toContain("<h1>How to quote small-hole EDM</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-small-hole-edm`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-small-hole-edm`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-wire-edm",
      "/how-to-quote-sinker-edm",
    ])
      expect(files.get(fileFor(from)), from).toContain(
        'href="/jobshop/how-to-quote-small-hole-edm"',
      );
  });
  it("prints the engine-checked figures for both routes and the crossover, and labels them made up", () => {
    for (const route of [r.inHouse, r.outside])
      for (const q of route) {
        expect(page).toContain(usdCents(q.break.totalCents));
        expect(page).toContain(usdCents(q.break.unitPriceCents));
      }
    expect(page).toMatch(/Every\s+number here\s+is made up/);
    expect(page).toContain(`Sending out pays from ${sendingOutPaysFrom(EXAMPLE)} plates`);
    expect(page).toContain(`${r.popper.minutesPerPart.toFixed(2)} min a plate`);
    expect(page).toContain(usdCents(r.popper.electrodePerPartCents));
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
