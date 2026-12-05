// The /how-to-quote-hardware-insertion guide: its arithmetic checked by hand, and the page that prints
// it. (apps/jobshop-quote/test/unit/site-hardware-example.test.ts checks the same breaks against the
// app's costing engine.)
import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import { EXAMPLE, priceHardwareExample } from "@site/hardware-example";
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

describe("hardware insertion example arithmetic", () => {
  const r = priceHardwareExample(EXAMPLE);
  it("matches a hand check", () => {
    // 8 nuts × 12¢ + 4 studs × 18¢ = $1.68; × 1.03 = $1.7304 → $1.73.
    expect(r.stockedHardwareCents).toBe(173);
    // 4 screws × 5¢ + an 8¢ bag.
    expect(r.kitCents).toBe(28);
    // Three passes of 0.25 min, plus 48 + 28 + 16 = 92 s of inserts: 0.75 + 1.5333 = 2.2833 → 2.29.
    expect(r.pressMinutes).toBe(2.29);
    expect(r.pressSetupMinutes).toBe(30);
    // 412 standoffs at 200 panels with the allowance fit in one box of 500.
    expect(r.boxes[0]?.piecesAtLargest).toBe(412);
    const ten = r.breaks[0];
    // 10 panels: 1 sheet; extras 10 × ($1.73 + 28¢) + the $325 box.
    expect(ten?.materialCents).toBe(18_000);
    expect(ten?.extrasCents).toBe(10 * (173 + 28) + 32_500);
    // Conversion coat: 10 × $1.80 is under the $150 lot minimum.
    expect(ten?.finishingCents).toBe(15_000);
  });
});

describe("/how-to-quote-hardware-insertion", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-hardware-insertion")) ?? "";
  const r = priceHardwareExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer and the sheet-metal module", () => {
    expect(page).toContain("<h1>How to quote hardware insertion and kitting</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-hardware-insertion`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-hardware-insertion`);
    for (const from of ["/", "/sheet-metal-quoting-software"])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-hardware-insertion"');
  });
  it("prints the engine-checked figures and labels them made up", () => {
    for (const b of r.breaks) {
      expect(page).toContain(usdCents(b.totalCents));
      expect(page).toContain(usdCents(b.unitPriceCents));
    }
    expect(page).toContain("Every number here is made up");
    expect(page).toContain("2.29 min a panel");
    expect(page).not.toMatch(/industry standard|typically charge|PennEngineering|PEM®/i);
  });
});
