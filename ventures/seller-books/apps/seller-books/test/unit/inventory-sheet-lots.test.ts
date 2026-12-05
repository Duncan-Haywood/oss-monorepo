// Sourcing sheet: the expected price column and the lot column (inventory-sheet.ts).
import { allocateLotCost } from "@worker/services/books/lots";
import { parseInventorySheet } from "@worker/services/importers/inventory-sheet";
import { describe, expect, it } from "vitest";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("sourcing sheet: expected price", () => {
  it("reads it onto each item, copies included, and counts the unreadable ones", () => {
    const r = parseInventorySheet(
      [
        "Item,SKU,Qty,Cost,Date Bought,List Price",
        "Wool coat,COAT-1,1,8.00,2026-01-04,$120.00",
        "Pyrex bowl,PYREX-1,2,3.00,2026-01-04,25",
        "Mug,MUG-1,1,1.00,2026-01-04,twenty",
        "Plate,PLATE-1,1,1.00,2026-01-04,",
      ].join("\n"),
    );
    expect(r.matched.expected).toBe("List Price");
    expect(r.items.map((i) => i.estimatedValueCents)).toEqual([12000, 2500, 2500, null, null]);
    expect(r.items.every((i) => i.lot == null && i.costIsManual)).toBe(true);
    expect(r.lots).toEqual([]);
    expect(r.warnings.join(" ")).toMatch(/1 row's expected price could not be read/);
  });

  it("does not take a bare price or sale price column for one", () => {
    const r = parseInventorySheet("Item,Cost,Date Bought,Sale Price\nCoat,8,2026-01-04,90\n");
    expect(r.matched.expected).toBeUndefined();
    expect(r.items[0]?.estimatedValueCents).toBeNull();
  });
});

describe("sourcing sheet: lots", () => {
  // The cost-of-goods guide's lot: a $40 bin, one coat expected at $200 and nineteen shirts at $5 each.
  const bin = [
    "Item,SKU,Qty,Cost,Date Bought,Lot,Expected Price,Source",
    "Wool coat,COAT-1,1,40.00,2026-02-07,Goodwill bin 2/7,200,Goodwill outlet",
    "Shirt,SHIRT-1,19,,2026-02-07,Goodwill bin 2/7,5,",
    "Vase,VASE-1,1,4.00,2026-02-07,,,",
  ].join("\n");

  it("makes one lot from the rows that name it, its cost from the row that has one, split by value", () => {
    const r = parseInventorySheet(bin);
    expect(r.skipped).toEqual([]);
    expect(r.lots).toHaveLength(1);
    const lot = r.lots[0];
    expect(lot).toMatchObject({
      name: "Goodwill bin 2/7",
      acquiredDate: "2026-02-07",
      totalCostCents: 4000,
      splitBy: "value",
      vendor: "Goodwill outlet",
      itemCount: 20,
    });
    expect(lot?.note).toMatch(/\$40\.00 from line 2, shared by its items by expected price/);
    const inLot = r.items.filter((i) => i.lot === 0);
    expect(inLot).toHaveLength(20);
    expect(inLot.every((i) => !i.costIsManual)).toBe(true);
    expect(sum(inLot.map((i) => i.costCents))).toBe(4000);
    // The same shares the lot page computes (lots.ts), so a later reallocation changes nothing.
    const again = allocateLotCost(
      4000,
      inLot.map((i, k) => ({
        id: String(k),
        manualCostCents: null,
        estimatedValueCents: i.estimatedValueCents,
      })),
      "value",
    );
    expect(inLot.map((_, k) => again.costs.get(String(k)))).toEqual(inLot.map((i) => i.costCents));
    // $40 x 200/295 = $27.12 on the coat, against $2.00 split evenly.
    expect(inLot[0]?.costCents).toBe(2712);
    // The vase outside the lot is unchanged.
    expect(r.items.find((i) => i.sku === "VASE-1")).toMatchObject({
      lot: null,
      costCents: 400,
      costIsManual: true,
    });
  });

  it("splits evenly, and says why, when an item in the lot has no expected price", () => {
    const r = parseInventorySheet(bin.replace("Goodwill bin 2/7,5,", "Goodwill bin 2/7,,"));
    expect(r.lots[0]?.splitBy).toBe("even");
    expect(r.lots[0]?.note).toMatch(/evenly \(19 of 20 items have no expected price\)/);
    expect(r.items.filter((i) => i.lot === 0).map((i) => i.costCents)).toEqual(Array(20).fill(200));
  });

  it("keeps each row's own cost when every row in the lot has one", () => {
    const r = parseInventorySheet(
      [
        "Item,Cost,Date Bought,Lot",
        "Lamp,12.00,2026-03-01,Estate sale",
        "Rug,30.00,2026-03-01,Estate sale",
      ].join("\n"),
    );
    expect(r.lots[0]).toMatchObject({ totalCostCents: 4200, splitBy: "even", itemCount: 2 });
    expect(r.lots[0]?.note).toMatch(/every row has its own cost/);
    expect(r.items.map((i) => [i.costCents, i.costIsManual])).toEqual([
      [1200, true],
      [3000, true],
    ]);
  });

  it('reads a "lot cost" column as the lot total, written once or repeated', () => {
    const once = parseInventorySheet(
      [
        "Item,Lot Cost,Date Bought,Lot",
        "Lamp,25.00,2026-03-01,Pallet 7",
        "Rug,,2026-03-01,Pallet 7",
        "Chair,,2026-03-01,Pallet 7",
      ].join("\n"),
    );
    const repeated = parseInventorySheet(
      [
        "Item,Lot Cost,Date Bought,Lot",
        "Lamp,25.00,2026-03-01,Pallet 7",
        "Rug,25.00,2026-03-01,pallet  7",
        "Chair,25.00,2026-03-01,PALLET 7",
      ].join("\n"),
    );
    for (const r of [once, repeated]) {
      expect(r.lots).toHaveLength(1);
      expect(r.lots[0]).toMatchObject({ totalCostCents: 2500, itemCount: 3 });
      expect(r.lots[0]?.note).toMatch(/"Lot Cost" column/);
      expect(r.items.map((i) => i.costCents)).toEqual([834, 833, 833]);
    }
    const differ = parseInventorySheet(
      "Item,Lot Cost,Date Bought,Lot\nLamp,25,2026-03-01,P\nRug,30,2026-03-01,P\n",
    );
    expect(differ.lots).toEqual([]);
    expect(differ.items).toEqual([]);
    expect(differ.skipped.map((s) => s.line)).toEqual([2, 3]);
    expect(differ.skipped[0]?.reason).toMatch(/different lot costs \(\$25\.00, \$30\.00\)/);
  });

  it("names a lot with no cost on any row, and still skips a costless row outside a lot", () => {
    const r = parseInventorySheet(
      "Item,Cost,Date Bought,Lot\nLamp,,2026-03-01,Bin\nRug,,2026-03-01,Bin\nMug,,2026-03-01,\n",
    );
    expect(r.items).toEqual([]);
    expect(r.skipped).toEqual([
      { line: 2, reason: 'Lot "Bin" (2026-03-01) has no cost on any of its rows.' },
      { line: 3, reason: 'Lot "Bin" (2026-03-01) has no cost on any of its rows.' },
      { line: 4, reason: "No cost on this row." },
    ]);
  });

  it("keeps the same lot name on two dates as two lots", () => {
    const r = parseInventorySheet(
      "Item,Cost,Date Bought,Lot\nLamp,5,2026-03-01,Bin\nRug,,2026-03-01,Bin\nMug,6,2026-03-08,Bin\n",
    );
    expect(r.lots.map((l) => [l.acquiredDate, l.totalCostCents, l.itemCount])).toEqual([
      ["2026-03-01", 500, 2],
      ["2026-03-08", 600, 1],
    ]);
  });
});

describe("sourcing sheet: a lot bought over several days (sourcing-sheet-lots-part-2)", () => {
  // An estate sale run Friday to Sunday: the $300 receipt on Friday's first row, the rest typed with no cost.
  const weekend = [
    "Item,Cost,Date Bought,Lot,Expected Price",
    "Dresser,300.00,2026-05-01,Oak St estate sale,150",
    "Lamp,,2026-05-01,Oak St estate sale,30",
    "Rug,,2026-05-02,oak st  estate sale,60",
    "Mirror,,2026-05-03,Oak St estate sale,60",
  ].join("\n");

  it("joins the later days' costless rows to the day that paid, dated the first day", () => {
    const r = parseInventorySheet(weekend);
    expect(r.skipped).toEqual([]);
    expect(r.lots).toHaveLength(1);
    expect(r.lots[0]).toMatchObject({
      name: "Oak St estate sale",
      acquiredDate: "2026-05-01",
      totalCostCents: 30000,
      splitBy: "value",
      itemCount: 4,
    });
    expect(r.lots[0]?.note).toMatch(
      /its rows dated 2026-05-02, 2026-05-03 had no cost of their own and are read as part of the same purchase/,
    );
    // $300 split 150:30:60:60 of $300 expected = $150, $30, $60, $60; each item keeps its own date.
    expect(r.items.map((i) => [i.title, i.acquiredDate, i.costCents, i.lot])).toEqual([
      ["Dresser", "2026-05-01", 15000, 0],
      ["Lamp", "2026-05-01", 3000, 0],
      ["Rug", "2026-05-02", 6000, 0],
      ["Mirror", "2026-05-03", 6000, 0],
    ]);
    expect(sum(r.items.map((i) => i.costCents))).toBe(30000);
  });

  it("dates the lot by its first day when the receipt is on the last day's rows", () => {
    const r = parseInventorySheet(
      "Item,Lot Cost,Date Bought,Lot\nLamp,,2026-05-01,Haul\nRug,90,2026-05-02,Haul\n",
    );
    expect(r.lots.map((l) => [l.acquiredDate, l.totalCostCents, l.itemCount])).toEqual([
      ["2026-05-01", 9000, 2],
    ]);
    expect(r.lots[0]?.note).toMatch(/rows dated 2026-05-02 had no cost/);
  });

  it("does not join across more than three days or across a year end", () => {
    const far = parseInventorySheet(
      "Item,Cost,Date Bought,Lot\nLamp,40,2026-05-01,Bin\nRug,,2026-05-05,Bin\n",
    );
    expect(far.lots.map((l) => l.acquiredDate)).toEqual(["2026-05-01"]);
    expect(far.skipped).toEqual([
      { line: 3, reason: 'Lot "Bin" (2026-05-05) has no cost on any of its rows.' },
    ]);
    const yearEnd = parseInventorySheet(
      "Item,Cost,Date Bought,Lot\nLamp,40,2026-12-31,Bin\nRug,,2027-01-01,Bin\n",
    );
    expect(yearEnd.lots.map((l) => [l.acquiredDate, l.itemCount])).toEqual([["2026-12-31", 1]]);
    expect(yearEnd.skipped.map((s) => s.line)).toEqual([3]);
  });

  it("leaves two same-named purchases that each have a cost as two lots", () => {
    const r = parseInventorySheet(
      "Item,Cost,Date Bought,Lot\nLamp,20,2026-05-04,Goodwill bin\nRug,20,2026-05-05,Goodwill bin\n",
    );
    expect(r.lots.map((l) => [l.acquiredDate, l.totalCostCents])).toEqual([
      ["2026-05-04", 2000],
      ["2026-05-05", 2000],
    ]);
    // Each row its own cost: no double-count warning.
    expect(r.warnings.join(" ")).not.toMatch(/counted twice/);
  });

  it("does not guess between two paid days a costless day sits between, and says so", () => {
    const r = parseInventorySheet(
      [
        "Item,Cost,Date Bought,Lot",
        "Lamp,40,2026-05-01,Bin",
        "Rug,,2026-05-02,Bin",
        "Mug,30,2026-05-03,Bin",
      ].join("\n"),
    );
    expect(r.lots.map((l) => [l.acquiredDate, l.totalCostCents, l.itemCount])).toEqual([
      ["2026-05-01", 4000, 1],
      ["2026-05-03", 3000, 1],
    ]);
    expect(r.skipped).toHaveLength(1);
    expect(r.skipped[0]?.line).toBe(3);
    expect(r.skipped[0]?.reason).toMatch(
      /bought on 2026-05-01 and 2026-05-03 could both be the purchase it belongs to/,
    );
  });

  it("warns when one lot cost looks written on each day's rows", () => {
    const r = parseInventorySheet(
      [
        "Item,Lot Cost,Date Bought,Lot",
        "Lamp,300,2026-05-01,Oak St",
        "Rug,300,2026-05-02,Oak St",
        "Mug,300,2026-05-09,Oak St",
      ].join("\n"),
    );
    expect(r.lots).toHaveLength(3);
    const twice = r.warnings.filter((w) => /counted twice/.test(w));
    expect(twice).toEqual([
      'Lots "Oak St" (2026-05-01) and "Oak St" (2026-05-02) both cost $300.00. If they are one purchase with its cost written on each day\'s rows, it is counted twice: write the cost on one day\'s rows only, or give them one date.',
    ]);
  });
});
