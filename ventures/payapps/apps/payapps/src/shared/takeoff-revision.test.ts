// A revised takeoff against the bid, worked by hand: 5% tax on material, 10% markup on material
// (tax included), none on labor.
import { describe, expect, it } from "vitest";
import { changeOrderSchema } from "./api/schemas";
import { computeEstimate, type EstimateLineInput, type EstimateRates } from "./estimate";
import { readEstimatePaste } from "./estimate-import";
import {
  changeOrderItemsFromRevision,
  compareTakeoff,
  revisionDescription,
} from "./takeoff-revision";
import { extendCents } from "./unit-price";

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

  it("reports a removed line's unit cost only when the bid has one, and an added line from zero", () => {
    // Red-team 2026-12-02: the removed line's unit cost and the added line's "before" were unasserted.
    const twice = [
      line("Framing", "material", "Stud", 10, "pcs", 4),
      line("Framing", "material", "Stud", 10, "pcs", 5),
      line("Framing", "material", "OSB 7/16", 20, "sht", 15),
    ];
    const rev = compareTakeoff(
      twice,
      [
        line("Framing", "material", "Header", 2, "pcs", 30),
        line("Framing", "material", "Joist", 3, "pcs", 0),
      ],
      rates,
    );
    const by = new Map(rev.changes.map((c) => [c.description, c]));
    // Two unit costs on the bid: no single price to show.
    expect(by.get("Stud")).toMatchObject({
      kind: "removed",
      beforeMilli: 20000,
      unitCostMicros: 0,
    });
    expect(by.get("OSB 7/16")).toMatchObject({ kind: "removed", unitCostMicros: 15_000_000 });
    expect(by.get("Header")).toMatchObject({ kind: "added", beforeMilli: 0, afterMilli: 2000 });
    expect(by.get("Joist")).toMatchObject({ kind: "added", beforeMilli: 0, afterMilli: 3000 });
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

  it("gives a removed line priced at two unit costs no single unit cost", () => {
    const twice = [
      line("Framing", "material", "Stud", 10, "pcs", 4),
      line("Framing", "material", "Stud", 10, "pcs", 5),
    ];
    const rev = compareTakeoff(twice, [line("Framing", "material", "Nail", 1, "box", 9)], rates);
    const removed = rev.changes.find((c) => c.kind === "removed");
    expect(removed).toMatchObject({
      description: "Stud",
      unitCostMicros: 0,
      costDeltaCents: -9000,
    });
  });

  it("adds no left-as-bid note when the file covers every category in the bid", () => {
    const materialOnly = bid.filter((l) => l.category === "material");
    const rev = compareTakeoff(materialOnly, [...materialOnly], rates);
    expect(rev.notes).toEqual([]);
  });

  it("warns only when the revised estimate goes over the line limit", () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => line("Framing", "material", `Part ${i}`, 1, "ea", 1));
    const at = compareTakeoff(many(1000), many(1000), rates);
    expect(at.notes.join(" ")).not.toContain("over the 1000");
    const over = compareTakeoff(many(1000), many(1001), rates);
    expect(over.notes.join(" ")).toContain("1001 lines, over the 1000 an estimate takes");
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

describe("compareTakeoff with scaleLabor", () => {
  it("scales a bid item's labor by its material cost change, and flags it", () => {
    // Framing material 100 x $4 + 20 x $15 = $700 -> 120 x $4 + 20 x $15 = $780: x 780/700.
    const revised = [
      line("Framing", "material", "2x4 8 ft", 120, "pcs", 4),
      line("Framing", "material", "OSB 7/16", 20, "sht", 15),
    ];
    const plain = compareTakeoff(bid, revised, rates);
    const rev = compareTakeoff(bid, revised, rates, { scaleLabor: true });
    const labor = rev.changes.find((c) => c.category === "labor");
    // 1 LS x 780/700 = 1.114 LS (to the thousandth) at $2,000 = $2,228.00.
    expect(labor).toMatchObject({
      kind: "changed",
      description: "Frame walls",
      beforeMilli: 1000,
      afterMilli: 1114,
      unitCostMicros: 2_000_000_000,
      costDeltaCents: 22800,
    });
    expect(labor?.flags[0]).toBe("scaled with the bid item's material, +11.4%: check the hours");
    // Labor has no tax or markup here: the price moves by the labor cost on top of the material's.
    expect(rev.priceDeltaCents - plain.priceDeltaCents).toBe(22800);
    expect(rev.lines.find((l) => l.category === "labor")?.quantityMilli).toBe(1114);
    expect(rev.notes.join(" ")).toContain("Labor is scaled with each bid item's material cost");
    expect(rev.notes.join(" ")).not.toContain("labor lines are left as bid");
    // Siding has no labor; nothing else moves.
    expect(rev.changes).toHaveLength(2);
  });

  it("takes the labor off with the material, and leaves labor with no bid material", () => {
    const withPermit = [...bid, line("Permits", "labor", "Pull permit", 2, "hr", 60)];
    const revised = [line("Siding", "material", "Vinyl siding", 12, "sq", 100)];
    const rev = compareTakeoff(withPermit, revised, rates, {
      scaleLabor: true,
      removeMissingItems: true,
    });
    const labor = rev.changes.filter((c) => c.category === "labor");
    expect(labor.map((c) => [c.kind, c.description, c.afterMilli, c.costDeltaCents])).toEqual([
      ["removed", "Frame walls", 0, -200000],
    ]);
    expect(labor[0]?.flags[0]).toContain("material came off entirely");
    expect(rev.notes.join(" ")).toContain("Labor left as bid in Permits");
    expect(rev.lines.find((l) => l.description === "Pull permit")?.quantityMilli).toBe(2000);
  });

  it("says nothing about labor left as bid when every bid item with labor has material", () => {
    // Red-team 2026-12-02: an empty unscaled list printed "Labor left as bid in : ...".
    const revised = [line("Framing", "material", "2x4 8 ft", 120, "pcs", 4)];
    const rev = compareTakeoff(bid, revised, rates, { scaleLabor: true });
    expect(rev.changes.some((c) => c.category === "labor")).toBe(true);
    expect(rev.notes.join(" ")).not.toContain("Labor left as bid");
  });

  it("leaves labor alone when the bid item's material did not move or the item is not in the file", () => {
    const revised = [line("Siding", "material", "Vinyl siding", 12, "sq", 100)];
    const rev = compareTakeoff(bid, revised, rates, { scaleLabor: true });
    expect(rev.changes.filter((c) => c.category === "labor")).toEqual([]);
    expect(rev.missingItems).toEqual(["Framing"]);
  });

  it("does not scale when the file carries labor or no material", () => {
    const withLabor = [
      line("Framing", "material", "2x4 8 ft", 120, "pcs", 4),
      line("Framing", "labor", "Frame walls", 1, "LS", 2000),
    ];
    const a = compareTakeoff(bid, withLabor, rates, { scaleLabor: true });
    expect(a.notes.join(" ")).toContain("labor is compared line by line, not scaled");
    const subOnly = [line("Framing", "subcontract", "Crane", 1, "day", 900)];
    const b = compareTakeoff(bid, subOnly, rates, { scaleLabor: true });
    expect(b.changes.filter((c) => c.category === "labor")).toEqual([]);
    expect(b.notes.join(" ")).toContain("carries no material, so labor is not scaled");
  });

  it("matches the estimate's own totals and the material ratio on random revisions", () => {
    let seed = 7;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let t = 0; t < 200; t++) {
      const items = ["Framing", "Siding", "Roof"];
      const bidLines: EstimateLineInput[] = [];
      for (const it of items) {
        for (let j = 0; j < 1 + rnd(3); j++)
          bidLines.push(line(it, "material", `m${j}`, 1 + rnd(200), "ea", 1 + rnd(50)));
        for (let j = 0; j < rnd(3); j++)
          bidLines.push(line(it, "labor", `l${j}`, 1 + rnd(80), "hr", 40 + rnd(40)));
      }
      const revised = bidLines
        .filter((l) => l.category === "material" && rnd(5) > 0)
        .map((l) => ({
          ...l,
          quantityMilli: Math.max(0, l.quantityMilli + (rnd(41) - 20) * 1000),
        }));
      const rev = compareTakeoff(bidLines, revised, rates, { scaleLabor: true });
      const was = computeEstimate(bidLines, rates, {});
      const now = computeEstimate(rev.lines, rates, {});
      expect(rev.priceDeltaCents).toBe(now.totals.priceCents - was.totals.priceCents);
      for (const l of rev.lines.filter((x) => x.category === "labor")) {
        const orig = bidLines.find(
          (b) =>
            b.category === "labor" && b.bidItem === l.bidItem && b.description === l.description,
        ) as EstimateLineInput;
        const mat = (ls: EstimateLineInput[]) =>
          ls
            .filter((x) => x.category === "material" && x.bidItem === l.bidItem)
            .reduce((s, x) => s + extendCents(x.quantityMilli, x.unitCostMicros), 0);
        const ratio = mat(rev.lines) / mat(bidLines);
        expect(Math.abs(l.quantityMilli - orig.quantityMilli * ratio)).toBeLessThanOrEqual(0.5);
      }
    }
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
    // a plan edited in the suite says what changed on the house
    expect(revisionDescription(rev, "EST-0007", ["Left wall 24' 0\" to 32' 0\""])).toBe(
      "Revised takeoff against EST-0007: Framing +$120.00; Deck +$50.00. Plan changes: Left wall 24' 0\" to 32' 0\"",
    );
  });
  it("keeps the change order description inside the 500 characters the API takes", () => {
    const item = (name: string) => ({
      bidItem: name,
      isNew: false,
      inJob: true,
      costDeltaCents: 0,
      taxDeltaCents: 0,
      markupDeltaCents: 0,
      priceDeltaCents: 100,
      budgetDeltaCents: 0,
      budgetDeltaByCategory: null,
    });
    // "Revised takeoff against L: " is 27 characters and " +$1.00" is 7.
    const exact = revisionDescription({ items: [item("x".repeat(500 - 34))] }, "L");
    expect(exact).toHaveLength(500);
    expect(exact.endsWith("+$1.00")).toBe(true);
    const over = revisionDescription({ items: [item("x".repeat(501 - 34))] }, "L");
    expect(over).toHaveLength(500);
    expect(over.endsWith("...")).toBe(true);
  });

  it("keeps every item's price and budget when a revision moves more than 100 bid items", () => {
    const item = (n: number) => ({
      bidItem: `Item ${n}`,
      isNew: true,
      inJob: true,
      costDeltaCents: 0,
      taxDeltaCents: 0,
      markupDeltaCents: 0,
      priceDeltaCents: 100 + n,
      budgetDeltaCents: 80 + n,
      budgetDeltaByCategory: { material: 80 + n },
    });
    const rev = { items: Array.from({ length: 103 }, (_, i) => item(i + 1)) };
    const out = changeOrderItemsFromRevision(rev, []);
    // The change order API takes 100 items; none of the 103 price changes may fall off.
    expect(out).toHaveLength(100);
    const sum = (f: (i: (typeof out)[number]) => number) => out.reduce((s, i) => s + f(i), 0);
    const priceTotal = rev.items.reduce((s, i) => s + i.priceDeltaCents, 0);
    const budgetTotal = rev.items.reduce((s, i) => s + i.budgetDeltaCents, 0);
    expect(sum((i) => i.amountCents)).toBe(priceTotal);
    expect(sum((i) => i.budgetCents ?? 0)).toBe(budgetTotal);
    // What the page sends is what the change order API accepts.
    expect(
      changeOrderSchema.safeParse({ number: "CO-1", description: "d", items: out }).success,
    ).toBe(true);
    expect(out[99]).toEqual({
      newLine: {
        itemNumber: "100",
        description: "Other revised bid items (4): Item 100, Item 101, Item 102, Item 103",
      },
      amountCents: 200 + 201 + 202 + 203,
      budgetCents: 180 + 181 + 182 + 183,
      budgetSplit: { material: 180 + 181 + 182 + 183 },
    });
  });

  it("leaves the combined line unsplit when any item in it has no split", () => {
    const item = (n: number) => ({
      bidItem: `Item ${n}`,
      isNew: false,
      inJob: true,
      costDeltaCents: 0,
      taxDeltaCents: 0,
      markupDeltaCents: 0,
      priceDeltaCents: 10,
      budgetDeltaCents: 5,
      budgetDeltaByCategory: n === 101 ? null : { labor: 5 },
    });
    const rev = { items: Array.from({ length: 101 }, (_, i) => item(i + 1)) };
    const sov = [{ id: "sov_1", itemNumber: "1", description: "Item 1" }];
    const out = changeOrderItemsFromRevision(rev, sov);
    expect(out).toHaveLength(100);
    expect(out[0]).toMatchObject({ sovLineId: "sov_1" });
    expect(out[99]).toMatchObject({ amountCents: 20, budgetCents: 10, budgetSplit: null });
  });
});
