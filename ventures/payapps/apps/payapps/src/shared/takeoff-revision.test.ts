// A revised takeoff against the bid, worked by hand: 5% tax on material, 10% markup on material
// (tax included), none on labor.
import { describe, expect, it } from "vitest";
import { computeEstimate, type EstimateLineInput, type EstimateRates } from "./estimate";
import { readEstimatePaste } from "./estimate-import";
import {
  changeOrderItemsFromRevision,
  compareTakeoff,
  revisionDescription,
} from "./takeoff-revision";

const rates: EstimateRates = {
  markupBps: { labor: 0, material: 1000, equipment: 0, subcontract: 0, other: 0 },
  materialTaxBps: 500,
};

const line = (
  bidItem: string,
  category: EstimateLineInput["category"],
  description: string,
  qty: number,
  unit: string | null,
  unitCost: number,
): EstimateLineInput => ({
  bidItem,
  category,
  description,
  quantityMilli: Math.round(qty * 1000),
  unit,
  unitCostMicros: Math.round(unitCost * 1_000_000),
});

const bid = [
  line("Framing", "material", "2x4 8 ft", 100, "pcs", 4),
  line("Framing", "material", "OSB 7/16", 20, "sht", 15),
  line("Framing", "labor", "Frame walls", 1, "LS", 2000),
  line("Siding", "material", "Vinyl siding", 10, "sq", 100),
];

describe("compareTakeoff", () => {
  it("prices a changed quantity at the bid's unit cost, removes, adds and leaves the rest", () => {
    const revised = [
      line("framing", "material", "2X4  8 FT", 120, "PCS", 4.25),
      line("Framing", "material", "Hurricane tie", 50, "ea", 1),
    ];
    const rev = compareTakeoff(bid, revised, rates);
    expect(rev.changes.map((c) => [c.kind, c.description, c.costDeltaCents])).toEqual([
      ["changed", "2x4 8 ft", 8000],
      ["removed", "OSB 7/16", -30000],
      ["added", "Hurricane tie", 5000],
    ]);
    expect(rev.changes[0]?.flags[0]).toContain("$4.25: kept at the bid's $4.00");
    // Framing material 700 -> 530: tax 35.00 -> 26.50, markup 73.50 -> 55.65.
    expect(rev.items).toEqual([
      {
        bidItem: "Framing",
        isNew: false,
        inJob: true,
        costDeltaCents: -17000,
        taxDeltaCents: -850,
        markupDeltaCents: -1785,
        priceDeltaCents: -19635,
        // The cost budget moves by the cost with tax, all of it material.
        budgetDeltaCents: -17850,
        budgetDeltaByCategory: { material: -17850 },
      },
    ]);
    expect(rev.priceDeltaCents).toBe(-19635);
    expect(rev.budgetDeltaCents).toBe(-17850);
    // Labor (not in the file) and Siding (no rows in the file) are left as bid.
    expect(rev.missingItems).toEqual(["Siding"]);
    expect(rev.lines.map((l) => l.description)).toEqual([
      "2x4 8 ft",
      "Frame walls",
      "Vinyl siding",
      "Hurricane tie",
    ]);
    expect(rev.notes.join(" ")).toContain("labor lines are left as bid");
  });

  it("removes a missing bid item only when asked", () => {
    const revised = [line("Framing", "material", "2x4 8 ft", 100, "pcs", 4)];
    const kept = compareTakeoff(bid, revised, rates);
    expect(kept.items.map((i) => i.bidItem)).toEqual(["Framing"]); // the OSB only
    const dropped = compareTakeoff(bid, revised, rates, { removeMissingItems: true });
    const siding = dropped.items.find((i) => i.bidItem === "Siding");
    // 1000 + 50 tax + 105 markup.
    expect(siding?.priceDeltaCents).toBe(-115500);
    expect(dropped.missingItems).toEqual([]);
  });

  it("finds nothing when the file is the bid's own material", () => {
    const revised = bid.filter((l) => l.category === "material");
    const rev = compareTakeoff(bid, revised, rates);
    expect(rev.changes).toEqual([]);
    expect(rev.items).toEqual([]);
    expect(rev.unchanged).toBe(3);
    expect(rev.lines).toEqual(bid);
  });

  it("adds up two bid lines with one key and flags a mixed unit cost", () => {
    const twice = [
      line("Framing", "material", "Stud", 10, "pcs", 4),
      line("Framing", "material", "Stud", 10, "pcs", 5),
    ];
    const rev = compareTakeoff(twice, [line("Framing", "material", "Stud", 30, "pcs", 0)], rates);
    const c = rev.changes[0];
    expect(c?.beforeMilli).toBe(20000);
    expect(c?.unitCostMicros).toBe(4_500_000);
    expect(c?.costDeltaCents).toBe(13500 - 9000);
    expect(c?.flags[0]).toContain("average, $4.50");
    expect(rev.lines).toHaveLength(1);
  });

  it("flags a new line with no price and makes a new bid item", () => {
    const rev = compareTakeoff(bid, [line("Deck", "material", "Joist hanger", 12, "ea", 0)], rates);
    expect(rev.changes[0]?.flags).toEqual(["no unit cost in the file: price it before sending"]);
    expect(rev.items).toEqual([]); // $0 moves nothing
    const priced = compareTakeoff(
      bid,
      [line("Deck", "material", "Joist hanger", 12, "ea", 2)],
      rates,
    );
    expect(priced.items[0]).toMatchObject({ bidItem: "Deck", isNew: true, inJob: true });
  });

  it("leaves an add alternate the GC did not accept out of the total", () => {
    const alternates = { siding: "add" as const };
    const revised = [line("Siding", "material", "Vinyl siding", 12, "sq", 100)];
    const out = compareTakeoff(bid, revised, rates, { alternates, accepted: [] });
    expect(out.items[0]?.inJob).toBe(false);
    expect(out.priceDeltaCents).toBe(0);
    const taken = compareTakeoff(bid, revised, rates, { alternates, accepted: ["Siding"] });
    expect(taken.priceDeltaCents).toBe(23100); // 200 + 10 tax + 21 markup
  });

  it("matches the estimate's own totals on random revisions", () => {
    let seed = 7;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    const items = ["Framing", "Roof", "Siding"];
    const descs = ["2x4", "2x6", "OSB", "Nails", "Wrap"];
    for (let t = 0; t < 200; t++) {
      const mk = () =>
        line(
          items[rnd(3)] as string,
          rnd(5) === 0 ? "labor" : "material",
          descs[rnd(5)] as string,
          rnd(400) / 4,
          "ea",
          rnd(5000) / 100,
        );
      const b = Array.from({ length: 1 + rnd(8) }, mk);
      const r = Array.from({ length: rnd(8) }, mk).filter((l) => l.category === "material");
      const rev = compareTakeoff(b, r, rates, { removeMissingItems: rnd(2) === 0 });
      const want =
        computeEstimate(rev.lines, rates).totals.priceCents -
        computeEstimate(b, rates).totals.priceCents;
      expect(rev.priceDeltaCents).toBe(want);
      expect(rev.costDeltaCents).toBe(rev.changes.reduce((s, c) => s + c.costDeltaCents, 0));
    }
  });

  it("reads the takeoff's material list CSV through the estimate import", () => {
    const csv = [
      "section,item,size,length,qty,unit,note,cost",
      "Framing,Stud,2x4,8 ft,120,pcs,,",
      "Framing,Sheathing,OSB 7/16,,22,sht,,",
    ].join("\n");
    const read = readEstimatePaste(csv);
    if (!read.ok) throw new Error(read.error);
    const takeoffBid = [
      line("Framing", "material", "Stud 2x4 8 ft", 100, "pcs", 4),
      line("Framing", "material", "Sheathing OSB 7/16", 20, "sht", 15),
    ];
    const rev = compareTakeoff(takeoffBid, read.lines, rates);
    expect(rev.changes.map((c) => [c.kind, c.costDeltaCents])).toEqual([
      ["changed", 8000],
      ["changed", 3000],
    ]);
  });
});

describe("changeOrderItemsFromRevision", () => {
  it("puts each item on the job's line of the same name, else a new numbered line", () => {
    const rev = {
      items: [
        {
          bidItem: "Framing",
          isNew: false,
          inJob: true,
          costDeltaCents: 0,
          taxDeltaCents: 0,
          markupDeltaCents: 0,
          priceDeltaCents: 12000,
          budgetDeltaCents: 10000,
          budgetDeltaByCategory: { material: 10000 },
        },
        {
          bidItem: "Deck",
          isNew: true,
          inJob: true,
          costDeltaCents: 0,
          taxDeltaCents: 0,
          markupDeltaCents: 0,
          priceDeltaCents: 5000,
          budgetDeltaCents: 4000,
          budgetDeltaByCategory: null,
        },
        {
          bidItem: "Alt",
          isNew: false,
          inJob: false,
          costDeltaCents: 0,
          taxDeltaCents: 0,
          markupDeltaCents: 0,
          priceDeltaCents: 9,
          budgetDeltaCents: 7,
          budgetDeltaByCategory: { material: 7 },
        },
      ],
    };
    const sov = [
      { id: "sov_1", itemNumber: "1", description: "FRAMING" },
      { id: "sov_2", itemNumber: "2", description: "Siding" },
      { id: "sov_3", itemNumber: "CO-1", description: "Extra" },
    ];
    expect(changeOrderItemsFromRevision(rev, sov)).toEqual([
      {
        sovLineId: "sov_1",
        amountCents: 12000,
        budgetCents: 10000,
        budgetSplit: { material: 10000 },
      },
      {
        newLine: { itemNumber: "3", description: "Deck" },
        amountCents: 5000,
        budgetCents: 4000,
        budgetSplit: null,
      },
    ]);
    expect(revisionDescription(rev, "EST-0007")).toBe(
      "Revised takeoff against EST-0007: Framing +$120.00; Deck +$50.00",
    );
  });
});
