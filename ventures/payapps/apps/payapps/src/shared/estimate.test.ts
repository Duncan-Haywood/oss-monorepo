// Worked by hand: a small ductwork bid with two bid items, 7.5% tax on material, 15% on labor,
// 10% on material (tax included), 5% on the subcontractor, 0% on the rest.
import { describe, expect, it } from "vitest";
import { bulkSovSchema, estimateLinesSchema } from "./api/schemas";
import {
  alternatesFor,
  bidItemKey,
  computeEstimate,
  type EstimateLineInput,
  type EstimateRates,
  estimateLabel,
  jobFromEstimate,
  knownSpelling,
  lineProblems,
  lineVendor,
  MAX_BID_ITEM_LENGTH,
  MAX_BID_ITEMS,
  purchaseOrdersFromEstimate,
  subcontractsFromEstimate,
  vendorSpeller,
  winProblems,
  withKnownSpellings,
} from "./estimate";
import { vendorKey } from "./sub-certificates";

const rates: EstimateRates = {
  markupBps: { labor: 1500, material: 1000, equipment: 0, subcontract: 500, other: 0 },
  materialTaxBps: 750,
};

const line = (
  bidItem: string,
  category: EstimateLineInput["category"],
  qty: number,
  unitCost: number,
): EstimateLineInput => ({
  bidItem,
  category,
  description: `${category} for ${bidItem}`,
  quantityMilli: Math.round(qty * 1000),
  unit: "EA",
  unitCostMicros: Math.round(unitCost * 1_000_000),
});

describe("computeEstimate", () => {
  it("rolls cost lines into bid items with tax and markup by category", () => {
    const r = computeEstimate(
      [
        line("Ductwork", "labor", 120, 68.5), // 8,220.00
        line("Ductwork", "material", 1450, 4.875), // 7,068.75
        line("Equipment", "subcontract", 1, 3200), // 3,200.00
        line("ductwork ", "equipment", 3, 145.333), // 435.999 -> 436.00
      ],
      rates,
    );
    expect(r.lineCostCents).toEqual([822_000, 706_875, 320_000, 43_600]);
    expect(r.bidItems.map((b) => b.description)).toEqual(["Ductwork", "Equipment"]);
    const duct = r.bidItems[0];
    // tax 7,068.75 × 7.5% = 530.15625 -> 530.16
    expect(duct?.taxCents).toBe(53_016);
    // labor 8,220 × 15% = 1,233.00; material (7,068.75 + 530.16) × 10% = 759.891 -> 759.89
    expect(duct?.markupCents).toBe(123_300 + 75_989);
    expect(duct?.costCents).toBe(822_000 + 706_875 + 43_600);
    expect(duct?.priceCents).toBe(1_572_475 + 53_016 + 199_289);
    expect(duct?.lineCount).toBe(3);
    const eq = r.bidItems[1];
    expect(eq?.priceCents).toBe(320_000 + 16_000);
    expect(r.totals.priceCents).toBe((duct?.priceCents ?? 0) + (eq?.priceCents ?? 0));
    expect(r.totals.costByCategory.material).toBe(706_875);
    // margin = markup / price
    expect(r.totals.marginBps).toBe(
      Math.round(((199_289 + 16_000) / r.totals.priceCents) * 10_000),
    );
  });

  it("numbers bid items in order of first appearance", () => {
    const r = computeEstimate(
      [line("B", "labor", 1, 1), line("A", "labor", 1, 1), line("b", "other", 1, 1)],
      rates,
    );
    expect(r.bidItems.map((b) => [b.itemNumber, b.description, b.lineCount])).toEqual([
      ["1", "B", 2],
      ["2", "A", 1],
    ]);
  });

  it("totals nothing for no lines", () => {
    const r = computeEstimate([], rates);
    expect(r.bidItems).toEqual([]);
    expect(r.totals.priceCents).toBe(0);
    expect(r.totals.marginBps).toBeNull();
    expect(winProblems(r)).toHaveLength(1);
  });

  it("always prices the total as the sum of the items (random lines)", () => {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    const cats = ["labor", "material", "equipment", "subcontract", "other"] as const;
    for (let k = 0; k < 50; k++) {
      const lines = Array.from({ length: 1 + Math.floor(rnd() * 30) }, () =>
        line(
          `Item ${Math.floor(rnd() * 6)}`,
          cats[Math.floor(rnd() * 5)] ?? "other",
          Math.floor(rnd() * 100000) / 1000,
          Math.floor(rnd() * 10_000_000) / 1_000_000,
        ),
      );
      const r = computeEstimate(lines, rates);
      const sum = r.bidItems.reduce((s, b) => s + b.priceCents, 0);
      expect(sum).toBe(r.totals.priceCents);
      for (const b of r.bidItems)
        expect(b.priceCents).toBe(b.costCents + b.taxCents + b.markupCents);
      const job = jobFromEstimate(r);
      expect(job.lines.reduce((s, l) => s + l.originalCents, 0)).toBe(job.contractSumCents);
    }
  });
});

describe("jobFromEstimate", () => {
  it("makes one SOV line per bid item at its price, budgeted at cost with tax", () => {
    const r = computeEstimate(
      [line("Rough-in", "labor", 10, 100), line("Rough-in", "material", 10, 50)],
      rates,
    );
    const job = jobFromEstimate(r);
    // cost 1,500; tax 37.50; markup 150 + 53.75 = 203.75; price 1,741.25
    expect(job).toEqual({
      contractSumCents: 174_125,
      lines: [
        {
          itemNumber: "1",
          description: "Rough-in",
          originalCents: 174_125,
          budgetCents: 153_750,
          // Split as bid: labor 1,000; material 500 + tax 37.50.
          budgetByCategory: { labor: 100_000, material: 53_750 },
        },
      ],
    });
    expect(winProblems(r)).toEqual([]);
  });
});

describe("checks", () => {
  it("refuses a blank bid item and a negative quantity", () => {
    expect(lineProblems([{ ...line("  ", "labor", 1, 1) }, line("A", "labor", -1, 1)])).toEqual([
      "Line 1: name its bid item.",
      "Line 2: the quantity is below 0.",
    ]);
  });
  // Red team 2026-12-01: the two boundaries below let seeded mutants through.
  it("takes a zero quantity (a placeholder line) without complaint", () => {
    expect(lineProblems([line("A", "labor", 0, 1)])).toEqual([]);
  });
  it("a job with exactly the maximum number of bid items can be won, one more cannot", () => {
    const items = (n: number) =>
      Array.from({ length: n }, (_, i) => line(`Item ${i}`, "labor", 1, 1));
    expect(winProblems(computeEstimate(items(MAX_BID_ITEMS), rates))).toEqual([]);
    expect(winProblems(computeEstimate(items(MAX_BID_ITEMS + 1), rates))).toEqual([
      `A job takes at most ${MAX_BID_ITEMS} schedule-of-values lines; combine bid items.`,
    ]);
  });
  // Red team 2026-12-03: MAX_BID_ITEMS and MAX_BID_ITEM_LENGTH were each raised by one in a seeded
  // mutant with no test failing, though a won estimate's bid items become schedule-of-values lines
  // that the bulk SOV add caps at 500 lines of 300 characters. Tie the limits to that schema.
  it("a job won at the limits fits the schedule-of-values schema; one more does not", () => {
    const long = (n: number) => "x".repeat(n);
    const items = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        line(`${i} ${long(MAX_BID_ITEM_LENGTH)}`.slice(0, MAX_BID_ITEM_LENGTH), "labor", 1, 1),
      );
    const sov = (n: number) =>
      bulkSovSchema.safeParse({
        lines: jobFromEstimate(computeEstimate(items(n), rates)).lines.map((l) => ({
          itemNumber: l.itemNumber,
          description: l.description,
          originalCents: l.originalCents,
        })),
      }).success;
    expect(sov(MAX_BID_ITEMS)).toBe(true);
    expect(sov(MAX_BID_ITEMS + 1)).toBe(false);
    const saved = (bidItem: string) =>
      estimateLinesSchema.safeParse({
        lines: [{ ...line(bidItem, "labor", 1, 1), description: "Crew" }],
      }).success;
    expect(saved(long(MAX_BID_ITEM_LENGTH))).toBe(true);
    expect(saved(long(301))).toBe(false);
  });
  // Red team 2026-12-03 (real defect): the line schema takes a quantity up to 10^9 and a unit cost
  // up to $10M, so one typo'd line (2,000,000 EA at $1M) priced a $2B bid item that winning turned
  // into a schedule-of-values line no SOV form accepts, and the largest line (10^9 x $10M) cost
  // more than 2^53 cents, so every total on the page lost its last digits.
  it("refuses a line, and a bid item to win, over the $1B a schedule-of-values line takes", () => {
    const huge = { ...line("Big", "material", 2_000_000, 1_000_000) };
    expect(lineProblems([huge])).toEqual([
      "Line 1: quantity × unit cost is over $1,000,000,000.00; check the quantity and unit cost.",
    ]);
    expect(lineProblems([line("Big", "material", 1, 1_000_000_000)])).toEqual([]);
    const marked = computeEstimate([line("Big", "material", 1, 1_000_000_000)], {
      markupBps: { labor: 0, material: 0, equipment: 0, subcontract: 0, other: 0 },
      materialTaxBps: 750,
    });
    expect(winProblems(marked)).toEqual([
      '"Big" is priced over $1,000,000,000.00, more than a schedule-of-values line takes; split it.',
    ]);
    const atCap = computeEstimate([line("Big", "labor", 1, 1_000_000_000)], {
      markupBps: { labor: 0, material: 0, equipment: 0, subcontract: 0, other: 0 },
      materialTaxBps: 0,
    });
    expect(winProblems(atCap)).toEqual([]);
  });
  it("labels and keys", () => {
    expect(estimateLabel(7)).toBe("EST-0007");
    expect(bidItemKey("  Duct   Work ")).toBe("duct work");
  });
});

describe("alternates", () => {
  // Ductwork 17,811.80 (as above, without the equipment line); Equipment 3,360.00; Controls (other,
  // no markup) 1,500.00.
  const lines = [
    line("Ductwork", "labor", 120, 68.5),
    line("Ductwork", "material", 1450, 4.875),
    line("Equipment", "subcontract", 1, 3200),
    line("Controls", "other", 1, 1500),
  ];
  const alts = { equipment: "deduct", controls: "add" } as const;

  it("leaves add alternates out of the base bid and numbers alternates apart", () => {
    const r = computeEstimate(lines, rates, alts);
    expect(
      r.bidItems.map((b) => [b.itemNumber, b.description, b.alternate, b.alternateNumber]),
    ).toEqual([
      ["1", "Ductwork", null, null],
      ["2", "Equipment", "deduct", 1],
      ["Alt 2", "Controls", "add", 2],
    ]);
    expect(r.bidItems.map((b) => b.priceCents)).toEqual([1_781_180, 336_000, 150_000]);
    // The base bid: Ductwork and the deductible Equipment, not Controls.
    expect(r.totals.priceCents).toBe(2_117_180);
    expect(r.totals.costByCategory.other).toBe(0);
    expect(r.totals.addAlternatesCents).toBe(150_000);
    expect(r.totals.deductAlternatesCents).toBe(336_000);
    // Without alternates the same lines total all three items.
    expect(computeEstimate(lines, rates).totals.priceCents).toBe(2_267_180);
  });

  it("builds the job from the base bid and the alternates accepted", () => {
    const r = computeEstimate(lines, rates, alts);
    expect(jobFromEstimate(r).contractSumCents).toBe(2_117_180);
    const withAdd = jobFromEstimate(r, ["Controls"]);
    expect(withAdd.lines.map((l) => [l.itemNumber, l.description])).toEqual([
      ["1", "Ductwork"],
      ["2", "Equipment"],
      ["3", "Controls"],
    ]);
    expect(withAdd.contractSumCents).toBe(2_267_180);
    const both = jobFromEstimate(r, ["equipment", " CONTROLS "]);
    expect(both.lines.map((l) => [l.itemNumber, l.description, l.originalCents])).toEqual([
      ["1", "Ductwork", 1_781_180],
      ["2", "Controls", 150_000],
    ]);
    expect(both.contractSumCents).toBe(1_931_180);
    expect(winProblems(r, ["Controls", "Equipment"])).toEqual([]);
  });

  it("refuses accepting a base item, an empty base bid, and a job deducted to nothing", () => {
    const r = computeEstimate(lines, rates, alts);
    expect(winProblems(r, ["Ductwork"])).toEqual([
      '"Ductwork" is not an alternate on this estimate.',
    ]);
    const onlyAdds = computeEstimate([line("A", "labor", 1, 10)], rates, { a: "add" });
    expect(winProblems(onlyAdds)).toContain(
      "The base bid is empty: make at least one bid item part of it.",
    );
    const allDeduct = computeEstimate([line("A", "labor", 1, 10)], rates, { a: "deduct" });
    expect(winProblems(allDeduct)).toEqual([]);
    expect(winProblems(allDeduct, ["A"])).toEqual(["With those alternates the job totals $0."]);
  });

  it("drops an alternate whose bid item is gone", () => {
    expect(alternatesFor(lines, { controls: "add", "old name": "deduct" })).toEqual({
      controls: "add",
    });
  });

  it("keeps the contract sum the sum of the job's lines (random alternates)", () => {
    let seed = 11;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    for (let k = 0; k < 50; k++) {
      const ls = Array.from({ length: 1 + Math.floor(rnd() * 20) }, () =>
        line(`Item ${Math.floor(rnd() * 6)}`, "labor", Math.floor(rnd() * 9000) / 100, 12.34),
      );
      const a: Record<string, "add" | "deduct"> = {};
      for (let i = 0; i < 6; i++) {
        const x = rnd();
        if (x < 0.3) a[`item ${i}`] = "add";
        else if (x < 0.5) a[`item ${i}`] = "deduct";
      }
      const r = computeEstimate(ls, rates, alternatesFor(ls, a));
      const base = r.bidItems.filter((b) => b.alternate !== "add");
      expect(base.reduce((s, b) => s + b.priceCents, 0)).toBe(r.totals.priceCents);
      const accepted = Object.keys(a).filter(() => rnd() < 0.5);
      const job = jobFromEstimate(r, accepted);
      expect(job.lines.reduce((s, l) => s + l.originalCents, 0)).toBe(job.contractSumCents);
      expect(job.lines.map((l) => l.itemNumber)).toEqual(job.lines.map((_, i) => String(i + 1)));
    }
  });
});

describe("subcontractsFromEstimate", () => {
  const sub = (bidItem: string, vendor: string | null, cost: number, description = "quote") => ({
    ...line(bidItem, "subcontract", 1, cost),
    unit: "LS",
    description,
    vendor,
  });

  it("makes one subcontract per sub and job line, at the quoted cost without markup", () => {
    const lines = [
      line("Ductwork", "labor", 10, 50), // no sub
      sub("Ductwork", "Acme Insulation", 4200, "Duct wrap"),
      sub("Ductwork", " acme   insulation ", 300, "Pipe wrap"), // same sub, other spelling
      sub("Controls", "Bright Controls", 9875.5, "BAS"),
      sub("Controls", null, 100), // no sub named
      { ...line("Controls", "material", 1, 50), vendor: "Supply House" }, // not a subcontract line
    ];
    const r = computeEstimate(lines, rates);
    expect(subcontractsFromEstimate(lines, r)).toEqual([
      {
        jobLine: 0,
        vendor: "Acme Insulation",
        amountCents: 450_000,
        description: "Duct wrap; Pipe wrap",
      },
      { jobLine: 1, vendor: "Bright Controls", amountCents: 987_550, description: "BAS" },
    ]);
  });

  it("follows the alternates the GC accepted onto the job's lines", () => {
    const lines = [
      sub("Base", "Base Sub", 1000),
      sub("Generator", "Gen Co", 5000),
      sub("Canopy", "Canopy Co", 2000),
    ];
    const alts = { generator: "deduct" as const, canopy: "add" as const };
    const r = computeEstimate(lines, rates, alts);
    // Base bid: the deduct alternate stays in, the add alternate is out.
    expect(subcontractsFromEstimate(lines, r).map((s) => [s.vendor, s.jobLine])).toEqual([
      ["Base Sub", 0],
      ["Gen Co", 1],
    ]);
    // Both accepted: the generator is deducted, the canopy added, and the lines renumber.
    expect(
      subcontractsFromEstimate(lines, r, ["Generator", "Canopy"]).map((s) => [s.vendor, s.jobLine]),
    ).toEqual([
      ["Base Sub", 0],
      ["Canopy Co", 1],
    ]);
  });

  it("skips a quote that totals $0 and trims long descriptions", () => {
    const long = "x".repeat(400);
    const lines = [sub("A", "Zero Co", 0), sub("A", "Long Co", 10, long)];
    const out = subcontractsFromEstimate(lines, computeEstimate(lines, rates));
    expect(out.map((s) => s.vendor)).toEqual(["Long Co"]);
    expect(out[0]?.description).toHaveLength(300);
  });

  it("reads the vendor on subcontract, material and equipment lines only", () => {
    expect(lineVendor({ category: "subcontract", vendor: "  A  B " })).toBe("A B");
    expect(lineVendor({ category: "subcontract", vendor: " " })).toBeNull();
    expect(lineVendor({ category: "material", vendor: "Supply House" })).toBe("Supply House");
    expect(lineVendor({ category: "equipment", vendor: "Rentals" })).toBe("Rentals");
    expect(lineVendor({ category: "labor", vendor: "Crew" })).toBeNull();
    expect(lineVendor({ category: "other", vendor: "Permit office" })).toBeNull();
    expect(lineVendor({ category: "subcontract" })).toBeNull();
  });
});

describe("purchaseOrdersFromEstimate", () => {
  const buy = (
    bidItem: string,
    category: "material" | "equipment" | "subcontract",
    vendor: string | null,
    qty: number,
    unitCost: number,
    description = "quote",
  ) => ({ ...line(bidItem, category, qty, unitCost), description, vendor });

  // Worked by hand. Ductwork's material: 1,250.00 + 33.33 (ABC) + 416.67 (Ferguson) + 100.00 (no
  // supplier) = 1,800.00, taxed 7.5% = 135.00. ABC's share: 135.00 × 1,283.33 / 1,800.00 = 96.249..,
  // down to 96.24; Ferguson's: 135.00 × 416.67 / 1,800.00 = 31.250.., down to 31.25. Equipment is not
  // taxed. The 7.49 of tax left is the unsupplied line's and the rounding.
  it("makes one order per supplier, job line and cost type, at cost with the tax share", () => {
    const lines = [
      line("Ductwork", "labor", 10, 50), // labor names no supplier
      buy("Ductwork", "material", "ABC Supply", 100, 12.5, "Galvanized sheet"),
      buy("Ductwork", "material", " abc  supply ", 10, 3.333, "Screws"), // same supplier
      buy("Ductwork", "material", "Ferguson", 1, 416.67, "Registers"),
      buy("Ductwork", "material", null, 1, 100), // no supplier named
      buy("Ductwork", "equipment", "Sunbelt Rentals", 2, 150, "Scissor lift"),
      buy("Ductwork", "subcontract", "Acme Insulation", 1, 4200), // a subcontract, not an order
      buy("Controls", "equipment", "abc supply", 1, 50, "Lift"), // other item: its own order
    ];
    const r = computeEstimate(lines, rates);
    expect(r.bidItems[0]?.taxCents).toBe(13_500);
    expect(purchaseOrdersFromEstimate(lines, r)).toEqual([
      {
        jobLine: 0,
        vendor: "ABC Supply",
        category: "material",
        amountCents: 128_333 + 9_624,
        taxCents: 9_624,
        description: "Galvanized sheet; Screws",
      },
      {
        jobLine: 0,
        vendor: "Ferguson",
        category: "material",
        amountCents: 41_667 + 3_125,
        taxCents: 3_125,
        description: "Registers",
      },
      {
        jobLine: 0,
        vendor: "Sunbelt Rentals",
        category: "equipment",
        amountCents: 30_000,
        taxCents: 0,
        description: "Scissor lift",
      },
      {
        // One company, one spelling across the job: the bid's first.
        jobLine: 1,
        vendor: "ABC Supply",
        category: "equipment",
        amountCents: 5_000,
        taxCents: 0,
        description: "Lift",
      },
    ]);
    // The subcontract is still made from its own line, and only it.
    expect(subcontractsFromEstimate(lines, r).map((s) => s.vendor)).toEqual(["Acme Insulation"]);
  });

  // Red team 2026-12-03: a one-cent order, and its tax share on one cent of material, were dropped
  // by seeded mutants (`> 0` to `> 1`) with no test failing. 100% tax is the most the rate takes.
  it("keeps a one-cent order and its tax share on one cent of material", () => {
    const lines = [buy("Trim", "material", "Yard", 1, 0.01)];
    const r = computeEstimate(lines, { ...rates, materialTaxBps: 10_000 });
    expect(r.bidItems[0]?.taxCents).toBe(1);
    expect(purchaseOrdersFromEstimate(lines, r)).toEqual([
      expect.objectContaining({ vendor: "Yard", amountCents: 2, taxCents: 1 }),
    ]);
  });

  it("gives a supplier of all an item's material exactly the item's tax", () => {
    const lines = [
      buy("Framing", "material", "Yard", 37, 7.19),
      buy("Framing", "material", "yard", 3, 41.5),
    ];
    const r = computeEstimate(lines, rates);
    const [po] = purchaseOrdersFromEstimate(lines, r);
    expect(po?.taxCents).toBe(r.bidItems[0]?.taxCents);
    expect(po?.amountCents).toBe((r.bidItems[0]?.costCents ?? 0) + (r.bidItems[0]?.taxCents ?? 0));
  });

  // Red-team 2026-12-02: a one-cent tax was dropped when the share test read `taxCents > 1`.
  it("passes a one-cent tax to the only supplier", () => {
    const lines = [buy("Caulk", "material", "Yard", 1, 0.14)];
    const r = computeEstimate(lines, rates);
    expect(r.bidItems[0]?.taxCents).toBe(1);
    const [po] = purchaseOrdersFromEstimate(lines, r);
    expect(po?.taxCents).toBe(1);
    expect(po?.amountCents).toBe(14 + 1);
  });

  // Red-team 2026-12-02: a credit line (returned stock, no supplier) shrank the item's material,
  // and the supplier's tax share, worked out against that smaller total, came to double the item's
  // whole tax: 1,000.00 of material less a 500.00 credit is taxed 37.50, and the order took 75.00.
  it("never gives an order more than the item's tax when a credit line nets the material down", () => {
    const lines = [
      buy("Trim", "material", "Yard", 1, 1000, "Casing"),
      buy("Trim", "material", null, 1, -500, "Returned casing"),
    ];
    const r = computeEstimate(lines, rates);
    expect(r.bidItems[0]?.taxCents).toBe(3_750);
    const [po] = purchaseOrdersFromEstimate(lines, r);
    expect(po?.taxCents).toBeLessThanOrEqual(3_750);
    expect(po?.taxCents).toBe(3_750);
  });

  it("never passes an item's tax across random suppliers", () => {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    const names = ["A", "B", "C", null];
    for (let t = 0; t < 200; t++) {
      const lines = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () =>
        buy("X", "material", names[Math.floor(rnd() * 4)] ?? null, 1 + rnd() * 50, rnd() * 900),
      );
      const r = computeEstimate(lines, { ...rates, materialTaxBps: Math.floor(rnd() * 1500) });
      const pos = purchaseOrdersFromEstimate(lines, r);
      const tax = pos.reduce((s, p) => s + p.taxCents, 0);
      expect(tax).toBeLessThanOrEqual(r.bidItems[0]?.taxCents ?? 0);
      expect(pos.reduce((s, p) => s + p.amountCents, 0)).toBeLessThanOrEqual(
        (r.bidItems[0]?.costCents ?? 0) + (r.bidItems[0]?.taxCents ?? 0),
      );
    }
  });

  it("never passes an item's tax across random suppliers and credit lines", () => {
    let seed = 11;
    const rnd = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    const names = ["A", "B", null];
    for (let t = 0; t < 300; t++) {
      const lines = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () =>
        buy(
          "X",
          "material",
          names[Math.floor(rnd() * 3)] ?? null,
          1 + rnd() * 20,
          rnd() * 900 - 300,
        ),
      );
      const r = computeEstimate(lines, { ...rates, materialTaxBps: Math.floor(rnd() * 1500) });
      const tax = purchaseOrdersFromEstimate(lines, r).reduce((s, p) => s + p.taxCents, 0);
      expect(tax).toBeLessThanOrEqual(Math.max(0, r.bidItems[0]?.taxCents ?? 0));
    }
  });

  it("follows the accepted alternates and skips $0 quotes", () => {
    const lines = [
      buy("Base", "material", "Base Yard", 1, 100),
      buy("Canopy", "material", "Canopy Steel", 1, 900),
      buy("Base", "material", "Free Co", 1, 0),
    ];
    const r = computeEstimate(lines, rates, { canopy: "add" });
    expect(purchaseOrdersFromEstimate(lines, r).map((p) => [p.vendor, p.jobLine])).toEqual([
      ["Base Yard", 0],
    ]);
    expect(
      purchaseOrdersFromEstimate(lines, r, ["Canopy"]).map((p) => [p.vendor, p.jobLine]),
    ).toEqual([
      ["Base Yard", 0],
      ["Canopy Steel", 1],
    ]);
  });
});

describe("matching a bid's subs and suppliers to the company's own", () => {
  const buy = (
    bidItem: string,
    category: "material" | "equipment" | "subcontract",
    vendor: string | null,
    qty: number,
    unitCost: number,
  ) => ({ ...line(bidItem, category, qty, unitCost), description: "quote", vendor });

  it("spells a name as the company does, ignoring case, punctuation and suffixes", () => {
    const spell = vendorSpeller(["ABC Supply", "Summit Rigging, LLC", "Smith & Sons"]);
    expect(spell("abc supply, inc.").name).toBe("ABC Supply");
    expect(spell("A.B.C. Supply Co").name).toBe("ABC Supply");
    expect(spell("Summit Rigging").name).toBe("Summit Rigging, LLC");
    expect(spell("smith and sons").name).toBe("Smith & Sons");
    // A new name keeps its first spelling, and a later spelling of it follows.
    expect(spell("Graybar Electric").name).toBe("Graybar Electric");
    expect(spell("GRAYBAR ELECTRIC INC").name).toBe("Graybar Electric");
    // A different company is not merged: "ABC Supply West" is not "ABC Supply".
    expect(spell("ABC Supply West").name).toBe("ABC Supply West");
    // A name of only a suffix still matches itself, not every other name.
    expect(spell("Inc.").name).toBe("Inc.");
    expect(spell("inc.").name).toBe("Inc.");
  });

  it("the first known spelling of a company wins", () => {
    expect(vendorSpeller(["Ferguson", "FERGUSON INC"])("ferguson enterprises").name).toBe(
      "ferguson enterprises",
    );
    expect(vendorSpeller(["Ferguson", "FERGUSON INC"])("ferguson, inc").name).toBe("Ferguson");
  });

  it("makes one order and one subcontract per company, written as on its jobs", () => {
    const lines = [
      buy("Ductwork", "material", "abc supply inc", 10, 10),
      buy("Ductwork", "material", "ABC Supply, Inc.", 5, 10), // the same order
      buy("Ductwork", "subcontract", "acme insulation", 1, 500),
      buy("Ductwork", "subcontract", "Acme Insulation LLC", 1, 250), // the same subcontract
    ];
    const r = computeEstimate(lines, rates);
    const known = ["ABC Supply", "Acme Insulation, L.L.C."];
    const pos = purchaseOrdersFromEstimate(lines, r, [], known);
    expect(pos.map((p) => [p.vendor, p.amountCents - p.taxCents])).toEqual([
      ["ABC Supply", 15_000],
    ]);
    const subs = subcontractsFromEstimate(lines, r, [], known);
    expect(subs.map((s) => [s.vendor, s.amountCents])).toEqual([
      ["Acme Insulation, L.L.C.", 75_000],
    ]);
    // With nothing on the company's jobs, the two spellings still make one of each.
    expect(purchaseOrdersFromEstimate(lines, r).map((p) => p.vendor)).toEqual(["abc supply inc"]);
    expect(subcontractsFromEstimate(lines, r).map((s) => s.vendor)).toEqual(["acme insulation"]);
  });

  it("never changes an amount: random spellings total the same as one spelling", () => {
    const forms = [
      "ABC Supply",
      "abc supply",
      "A.B.C. Supply, Inc.",
      "ABC SUPPLY LLC",
      " abc  supply co ",
    ];
    let seed = 7;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    for (let n = 0; n < 100; n++) {
      const lines = Array.from({ length: 1 + Math.floor(rand() * 8) }, () =>
        buy(
          rand() < 0.5 ? "A" : "B",
          "material",
          forms[Math.floor(rand() * forms.length)] ?? null,
          1 + Math.floor(rand() * 40),
          Math.round(rand() * 9_000) / 100,
        ),
      );
      const r = computeEstimate(lines, rates);
      const one = lines.map((l) => ({ ...l, vendor: "ABC Supply" }));
      const r1 = computeEstimate(one, rates);
      const got = purchaseOrdersFromEstimate(lines, r, [], ["ABC Supply"]);
      const want = purchaseOrdersFromEstimate(one, r1);
      expect(got).toEqual(want);
    }
  });

  it("tells the editor the spelling the won job will use", () => {
    const known = ["ABC Supply", "Ferguson"];
    expect(knownSpelling("abc supply, inc.", known)).toBe("ABC Supply");
    expect(knownSpelling("ABC Supply", known)).toBeNull(); // already so
    expect(knownSpelling("  ABC   Supply ", known)).toBeNull();
    expect(knownSpelling("Graybar", known)).toBeNull();
    expect(knownSpelling("", known)).toBeNull();
  });
});

describe("withKnownSpellings: the editor's 'Use your jobs' spellings'", () => {
  const known = ["ABC Supply", "Ferguson", "Smith Electric LLC"];
  const rows = [
    { category: "material" as const, vendor: "abc supply, inc.", costCents: 100 },
    { category: "material" as const, vendor: "A.B.C. Supply Co", costCents: 200 },
    { category: "material" as const, vendor: "ABC Supply West", costCents: 300 },
    { category: "subcontract" as const, vendor: "smith electric", costCents: 400 },
    { category: "labor" as const, vendor: "abc supply", costCents: 500 },
    { category: "equipment" as const, vendor: "", costCents: 600 },
    { category: "material" as const, vendor: "Ferguson", costCents: 700 },
    { category: "material" as const, vendor: "Graybar", costCents: 800 },
  ];

  it("rewrites every other spelling of a known company, and nothing else", () => {
    const out = withKnownSpellings(rows, known);
    expect(out.changed).toBe(3);
    expect(out.rows.map((r) => r.vendor)).toEqual([
      "ABC Supply",
      "ABC Supply",
      "ABC Supply West", // a different company
      "Smith Electric LLC",
      "abc supply", // labor lines carry no supplier
      "",
      "Ferguson", // already the company's spelling
      "Graybar", // new to the company
    ]);
    expect(out.rows.map((r) => r.costCents)).toEqual(rows.map((r) => r.costCents));
    expect(rows[0]?.vendor).toBe("abc supply, inc."); // input untouched
  });

  it("with onlyKey moves only that company's lines", () => {
    const out = withKnownSpellings(rows, known, vendorKey("abc supply, inc."));
    expect(out.changed).toBe(2);
    expect(out.rows[3]?.vendor).toBe("smith electric");
    expect(out.rows[1]?.vendor).toBe("ABC Supply");
  });

  it("changes nothing with no known names, and a second pass changes nothing", () => {
    expect(withKnownSpellings(rows, []).changed).toBe(0);
    expect(withKnownSpellings(withKnownSpellings(rows, known).rows, known).changed).toBe(0);
  });
});
