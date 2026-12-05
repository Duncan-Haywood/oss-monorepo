// The /how-to-quote-plating guide: its arithmetic checked by hand, and the page that prints it.
// (apps/jobshop-quote/test/unit/site-plating-example.test.ts checks the same breaks against the app's
// costing engine.)

import { buildSite, fileFor } from "@site/build";
import type { Launch } from "@site/config";
import {
  EXAMPLE,
  pinAreaIn2,
  pricePlatingExample,
  zincInchesPerMinute,
} from "@site/plating-example";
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

describe("plating example arithmetic", () => {
  const r = pricePlatingExample(EXAMPLE);
  it("matches a hand check", () => {
    // π × 0.25 × 1.5 + 2 × π × 0.125² = 1.1781 + 0.0982 = 1.2763 sq in; a hundred 0.8863 sq ft.
    expect(pinAreaIn2(EXAMPLE.pin)).toBeCloseTo(1.2763, 4);
    expect(r.areaFt2PerUnit).toBeCloseTo(0.8863, 4);
    // π × 0.125² × 1.5 = 0.07363 cu in × 0.284 = 0.02091 lb; a hundred 2.091 lb.
    expect(r.weightLbPerUnit).toBeCloseTo(2.091, 3);
    // 40 lb ÷ 2.091 = 19.1 → 19 hundreds; 0.8863 × 8 = 7.09 A, 150 ÷ 7.09 = 21.2 → 21. Weight sets it.
    expect([r.unitsByWeight, r.unitsByAmps, r.unitsPerLoad, r.loadLimit]).toEqual([
      19,
      21,
      19,
      "weight",
    ]);
    // Faraday at 8 ASF, 75%: 8/929.03 A/cm² × 0.75 × 65.38 / (2 × 96485.33 × 7.14) = 3.065e-7 cm/s,
    // 7.24e-6 in/min; 0.0003 in takes 41.4 min → 42.
    expect(zincInchesPerMinute(8, 0.75)).toBeCloseTo(7.239e-6, 9);
    expect(r.plateMinutesExact).toBeCloseTo(41.44, 2);
    expect(r.plateMinutes).toBe(42);
    // (42 + 30) ÷ 19 = 3.7895 → 3.79 a hundred; oven 400 lb → 191 hundreds, 240 ÷ 191 → 1.26.
    expect([r.loadCycleMinutes, r.lineMinutes, r.unitsPerBake, r.bakeMinutes]).toEqual([
      72, 3.79, 191, 1.26,
    ]);
    // Zinc: 127.63 sq in × 0.0003 in × 16.387 × 7.14 = 4.48 g → 1.78¢ → 2¢.
    expect(r.zincGramsPerUnit).toBeCloseTo(4.48, 2);
    expect([r.zincCents, r.powerCents, r.chemistryCents, r.chromateCents]).toEqual([2, 1, 22, 18]);
    // 2% rework and loss: 10 → 11, 100 → 103, 1,000 → 1,021 hundreds started.
    expect(r.variants[0]?.breaks.map((b) => b.starts)).toEqual([11, 103, 1021]);
    // Per pin, the line share 0.0379 min types as 0.04.
    expect(r.perPartLineMinutes).toBe(0.04);
    // The $250 lot charge binds at 1,000 pins only, in both variants, which then price the same.
    for (const v of r.variants)
      expect(v.breaks.map((b) => b.minimumAdjustmentCents > 0)).toEqual([true, false, false]);
    expect(r.variants[0]?.breaks[0]?.totalCents).toBe(r.variants[1]?.breaks[0]?.totalCents);
    // 10,000 pins: one oven load of 103 hundreds, the full 240 min run.
    expect(r.bakeLoads[1]).toMatchObject({ loads: 1, minutesRun: 240 });
    for (const l of r.loads) expect(l.loads).toBe(Math.ceil(l.starts / r.unitsPerLoad));
  });
});

describe("/how-to-quote-plating", () => {
  const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
  const page = files.get(fileFor("/how-to-quote-plating")) ?? "";
  const r = pricePlatingExample(EXAMPLE);
  it("is built, in the sitemap and llms.txt, and linked from the footer, the CNC module and the outside processing and anodizing guides", () => {
    expect(page).toContain("<h1>How to quote plating</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/how-to-quote-plating`);
    expect(files.get("llms.txt")).toContain(`${SITE}/how-to-quote-plating`);
    for (const from of [
      "/",
      "/cnc-quoting-software",
      "/how-to-quote-outside-processing",
      "/how-to-quote-anodizing",
    ])
      expect(files.get(fileFor(from))).toContain('href="/jobshop/how-to-quote-plating"');
  });
  it("prints the engine-checked figures for both variants and labels them made up", () => {
    for (const v of r.variants)
      for (const b of v.breaks) {
        expect(page).toContain(usdCents(b.totalCents));
        expect(page).toContain(usdCents(b.unitPriceCents));
      }
    expect(page).toContain("Every number here is made up");
    expect(page).toContain("Price per hundred, not per pin");
    expect(page).toContain("A bake is a lot of its own");
    expect(page).not.toMatch(/industry standard|typically charge|ASTM B633|ASTM F1941|ASTM B850/i);
  });
});
