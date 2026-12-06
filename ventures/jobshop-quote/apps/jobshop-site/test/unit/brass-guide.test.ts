// The /how-to-quote-brass-machining guide: the page that prints its arithmetic.
// (apps/jobshop-quote/test/unit/site-brass-example.test.ts checks both materials' breaks, and the
// crossover either side, against the app's costing engine.)

import {
  brassChips,
  brassDearerFrom,
  brassToSteel,
  EXAMPLE,
  priceBrassExample,
} from "@site/brass-example";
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

describe("/how-to-quote-brass-machining", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-brass-machining")) ?? "";
  const text = page.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the turning and material cost guides", () => {
    expect(page).toContain("<h1>How to quote brass machining</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-brass-machining`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-brass-machining`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-cnc-turning",
      "/machining-material-cost",
    ])
      expect(files.get(fileFor(from)), from).toContain(
        'href="/jobshop/how-to-quote-brass-machining"',
      );
  });

  it("prints the engine-checked figures, the ratios, the crossover and the chips, and labels them made up", () => {
    for (const r of priceBrassExample(EXAMPLE))
      for (const b of r.turning.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(usdCents(b.unitPriceCents));
      }
    expect(text).toContain(
      brassToSteel(EXAMPLE)
        .map((x) => x.toFixed(2))
        .join(", "),
    );
    const from = brassDearerFrom(EXAMPLE);
    expect(from).toBe(215);
    expect(text).toContain(`brass is the dearer quote from ${from} fittings on`);
    for (const c of brassChips(EXAMPLE).chipValueCents) expect(page).toContain(usdCents(c));
    expect(text).toMatch(/Every number here is made up/);
    expect(text).toContain("typed as 0.59 min a part");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
