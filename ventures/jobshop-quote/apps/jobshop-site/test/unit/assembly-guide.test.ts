// The /how-to-quote-assembly guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-assembly-example.test.ts checks every line's breaks against the
// app's costing engine.)
import { EXAMPLE, priceAssemblyExample } from "@site/assembly-example";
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

describe("assembly example arithmetic", () => {
  const r = priceAssemblyExample(EXAMPLE);
  it("matches a hand check", () => {
    // 2 × $4.20 + 2 × 18¢ + 4 × 22¢ + 4 × 4¢ = $9.80; × 1.02 = $9.996 → $10.00.
    expect(r.boughtNoLossCents).toBe(980);
    expect(r.boughtCents).toBe(1000);
    // 90 + 40 + 100 + 60 + 30 = 320 s = 5.333 min → 5.34.
    expect(r.buildSecondsTotal).toBe(320);
    expect(r.buildMinutes).toBe(5.34);
    // Two brackets an assembly: the bracket line is quoted at 10, 50 and 200.
    expect(r.lines[0]?.quantities).toEqual([10, 50, 200]);
    expect(r.lines[1]?.quantities).toEqual([5, 25, 100]);
    // At 5 assemblies the shaft and the assembly lines are each topped up to the $250 minimum.
    expect(r.lines[1]?.breaks[0]?.totalCents).toBe(25_000);
    expect(r.lines[2]?.breaks[0]?.totalCents).toBe(25_000);
    // 200 brackets: 200 × $1.50 anodize is over the $125 lot minimum.
    expect(r.lines[0]?.breaks[2]?.finishingCents).toBe(30_000);
  });
  it("prices less, wrongly, with made parts counted once per assembly", () => {
    const wrong = priceAssemblyExample({
      ...EXAMPLE,
      made: EXAMPLE.made.map((m) => ({ ...m, perAssembly: 1 })),
    });
    expect(wrong.rollUps[2]?.totalCents).toBeLessThan(r.rollUps[2]?.totalCents ?? 0);
  });
  it("refuses a fractional quantity per assembly", () => {
    const bad = { ...EXAMPLE, made: EXAMPLE.made.map((m) => ({ ...m, perAssembly: 1.5 })) };
    expect(() => priceAssemblyExample(bad)).toThrow(/whole number/);
  });
});

describe("/how-to-quote-assembly", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-assembly")) ?? "";
  const r = priceAssemblyExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer and the quoting module", () => {
    expect(page).toContain("<h1>How to quote an assembly</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-assembly`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-assembly`);
    for (const from of ["/", "/cnc-quoting-software"])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-assembly"');
  });
  it("prints the engine-checked figures and labels them made up", () => {
    for (const u of r.rollUps) {
      expect(page).toContain(usdCents(u.totalCents));
      expect(page).toContain(usdCents(u.perAssemblyCents));
    }
    for (const l of r.lines)
      for (const b of l.breaks) expect(page).toContain(usdCents(b.unitPriceCents));
    expect(page).toContain("Every number here is made up");
    expect(page).toContain("5.34 min an assembly");
    expect(page).not.toMatch(/industry standard|typically charge/i);
  });
});
