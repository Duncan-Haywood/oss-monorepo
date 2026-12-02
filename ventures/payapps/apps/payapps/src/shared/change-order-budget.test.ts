import { describe, expect, it } from "vitest";
import {
  budgetSplitSum,
  changeOrderBudgetNote,
  changeOrderBudgetTotal,
  itemMovesBudget,
  planBudgetMoves,
  splitDelta,
} from "./change-order-budget";
import {
  computeEstimate,
  type EstimateLineInput,
  type EstimateRates,
  jobFromEstimate,
} from "./estimate";
import { changeOrderItemsFromRevision, compareTakeoff } from "./takeoff-revision";

const item = (sovLineId: string, budgetCents: number | null, budgetSplit = null as never) => ({
  sovLineId,
  budgetCents,
  budgetSplit,
});

describe("planBudgetMoves", () => {
  const lines = [
    { sovLineId: "a", budgetCents: 4_500_000, split: { labor: 2_500_000, material: 2_000_000 } },
    { sovLineId: "b", budgetCents: 3_000_000, split: null },
    { sovLineId: "c", budgetCents: null, split: null },
  ];

  it("moves a split line type by type and an unsplit line by its total", () => {
    const plan = planBudgetMoves(
      [
        { sovLineId: "a", budgetCents: 92_400, budgetSplit: { material: 92_400 } },
        item("b", -40_000),
      ],
      lines,
    );
    expect(plan.skipped).toEqual([]);
    expect(plan.moves).toEqual([
      {
        sovLineId: "a",
        beforeCents: 4_500_000,
        afterCents: 4_592_400,
        split: { labor: 2_500_000, material: 2_092_400 },
      },
      { sovLineId: "b", beforeCents: 3_000_000, afterCents: 2_960_000, split: null },
    ]);
  });

  it("moves a split line's budget alone when the change is not split (the rest shows not split)", () => {
    const plan = planBudgetMoves([item("a", 10_000)], lines);
    expect(plan.moves).toEqual([
      { sovLineId: "a", beforeCents: 4_500_000, afterCents: 4_510_000, split: null },
    ]);
  });

  it("adds several items on one line, and treats the line as unsplit if any item is", () => {
    const plan = planBudgetMoves(
      [
        { sovLineId: "a", budgetCents: 1_000, budgetSplit: { labor: 1_000 } },
        { sovLineId: "a", budgetCents: 2_000, budgetSplit: { labor: 500, other: 1_500 } },
      ],
      lines,
    );
    expect(plan.moves[0]?.split).toEqual({ labor: 2_501_500, material: 2_000_000, other: 1_500 });
    expect(plan.moves[0]?.afterCents).toBe(4_503_000);
    const mixed = planBudgetMoves(
      [{ sovLineId: "a", budgetCents: 1_000, budgetSplit: { labor: 1_000 } }, item("a", 2_000)],
      lines,
    );
    expect(mixed.moves[0]).toMatchObject({ afterCents: 4_503_000, split: null });
  });

  it("gives a new line its change as budget, and skips an existing line with none", () => {
    const plan = planBudgetMoves(
      [
        {
          sovLineId: "new",
          budgetCents: 400_000,
          budgetSplit: { labor: 150_000, material: 250_000 },
        },
        item("c", 25_000),
      ],
      lines,
      new Set(["new"]),
    );
    expect(plan.moves).toEqual([
      {
        sovLineId: "new",
        beforeCents: null,
        afterCents: 400_000,
        split: { labor: 150_000, material: 250_000 },
      },
    ]);
    expect(plan.skipped).toEqual([{ sovLineId: "c", changeCents: 25_000, reason: "no-budget" }]);
  });

  it("skips a move below $0, on the line or on one type", () => {
    const plan = planBudgetMoves(
      [
        item("b", -3_000_001),
        { sovLineId: "a", budgetCents: -100, budgetSplit: { labor: 2_000_000, other: -2_000_100 } },
        item("new", -5),
      ],
      lines,
      new Set(["new"]),
    );
    expect(plan.moves).toEqual([]);
    expect(plan.skipped.map((s) => [s.sovLineId, s.reason])).toEqual([
      ["b", "below-zero"],
      ["a", "below-zero"],
      ["new", "below-zero"],
    ]);
  });

  it("ignores items with no change, or changes that cancel out", () => {
    expect(planBudgetMoves([item("a", null), item("b", 0)], lines)).toEqual({
      moves: [],
      skipped: [],
    });
    expect(planBudgetMoves([item("b", 5), item("b", -5)], lines).moves).toEqual([]);
  });

  it("moves a $0 change that shifts budget between cost types on a split line", () => {
    // $1,000 of labor becomes $1,000 of material: the line total stays, its split must not.
    const shift = { labor: -100_000, material: 100_000 };
    const plan = planBudgetMoves([item("a", 0, shift as never)], lines);
    expect(plan).toEqual({
      moves: [
        {
          sovLineId: "a",
          beforeCents: 4_500_000,
          afterCents: 4_500_000,
          split: { labor: 2_400_000, material: 2_100_000 },
        },
      ],
      skipped: [],
    });
    // Two items on one line that cancel in total but not by type move the split the same way.
    const two = planBudgetMoves(
      [
        item("a", 50_000, { labor: 50_000 } as never),
        item("a", -50_000, { material: -50_000 } as never),
      ],
      lines,
    );
    expect(two.moves.map((m) => m.split)).toEqual([{ labor: 2_550_000, material: 1_950_000 }]);
    // A shift that would take a type below $0 is listed, not dropped in silence.
    expect(
      planBudgetMoves([item("a", 0, { labor: -3_000_000, material: 3_000_000 } as never)], lines)
        .skipped,
    ).toEqual([{ sovLineId: "a", changeCents: 0, reason: "below-zero" }]);
    // On a line with no split (or no budget) a $0 shift has nothing to move.
    expect(
      planBudgetMoves([item("b", 0, shift as never), item("c", 0, shift as never)], lines),
    ).toEqual({
      moves: [],
      skipped: [],
    });
  });
});

describe("helpers", () => {
  it("splitDelta and changeOrderBudgetTotal", () => {
    expect(splitDelta({ labor: 5, material: 3 }, { labor: 5, material: 7, other: 1 })).toEqual({
      material: 4,
      other: 1,
    });
    expect(splitDelta({ labor: 5 }, { labor: 5 })).toBeNull();
    expect(budgetSplitSum(null)).toBe(0);
    expect(budgetSplitSum(undefined)).toBe(0);
    expect(budgetSplitSum({ labor: 5, material: -2 })).toBe(3);
    expect(itemMovesBudget({ budgetCents: null, budgetSplit: { labor: 5 } })).toBe(false);
    expect(itemMovesBudget({ budgetCents: 0, budgetSplit: null })).toBe(false);
    expect(itemMovesBudget({ budgetCents: 0, budgetSplit: { labor: 0 } })).toBe(false);
    expect(itemMovesBudget({ budgetCents: 0, budgetSplit: { labor: -5, other: 5 } })).toBe(true);
    expect(itemMovesBudget({ budgetCents: 7, budgetSplit: null })).toBe(true);
    expect(changeOrderBudgetTotal([{ budgetCents: null }])).toBeNull();
    expect(
      changeOrderBudgetTotal([{ budgetCents: 5 }, { budgetCents: null }, { budgetCents: -2 }]),
    ).toBe(3);
  });

  it("changeOrderBudgetNote says what approval will move, moved, or could not", () => {
    const n = (status: "pending" | "approved" | "rejected", b: number | null, m: number | null) =>
      changeOrderBudgetNote({ status, budgetCents: b, budgetMovedCents: m });
    expect(n("pending", null, null)).toBeNull();
    expect(n("pending", 92_400, null)).toBe("cost budget +$924.00 when approved");
    expect(n("approved", -40_000, -40_000)).toBe("moved the cost budgets -$400.00");
    expect(n("approved", 50_000, 25_000)).toBe(
      "moved the cost budgets +$250.00 of +$500.00: re-budget the rest by hand",
    );
    expect(n("approved", 50_000, null)).toBe(
      "cost budget +$500.00 not moved: re-budget the lines by hand",
    );
    expect(n("rejected", 50_000, null)).toBeNull();
  });
});

describe("a revised takeoff's change order moves the budget a re-won bid would have", () => {
  const rates: EstimateRates = {
    materialTaxBps: 825,
    markupBps: { labor: 1500, material: 1000, equipment: 1000, subcontract: 500, other: 1000 },
  } as EstimateRates;
  const line = (
    bidItem: string,
    category: EstimateLineInput["category"],
    description: string,
    qty: number,
    unitCostCents: number,
  ): EstimateLineInput =>
    ({
      bidItem,
      category,
      description,
      quantityMilli: qty * 1000,
      unit: "ea",
      unitCostMicros: unitCostCents * 10_000,
      vendor: null,
    }) as EstimateLineInput;

  it("each line's budget after approval equals the revised bid's own budget (200 random revisions)", () => {
    let seed = 7;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let run = 0; run < 200; run++) {
      const items = ["Framing", "Siding", "Roofing"];
      const bid: EstimateLineInput[] = [];
      for (const it of items) {
        bid.push(line(it, "labor", `${it} crew`, 1 + rnd(40), 3_000 + rnd(9_000)));
        for (let k = 0; k < 3; k++)
          bid.push(line(it, "material", `${it} part ${k}`, 1 + rnd(200), 50 + rnd(5_000)));
      }
      // The revised takeoff: material only, some quantities moved, one part dropped, one added.
      const revised = bid
        .filter((l) => l.category === "material" && rnd(8) !== 0)
        .map((l) => ({
          ...l,
          quantityMilli: rnd(3) === 0 ? (1 + rnd(300)) * 1000 : l.quantityMilli,
        }));
      revised.push(
        line(items[rnd(3)] as string, "material", "New part", 1 + rnd(50), 100 + rnd(900)),
      );

      const won = jobFromEstimate(computeEstimate(bid, rates, {}));
      const sov = won.lines.map((l, i) => ({
        id: `sov${i}`,
        itemNumber: l.itemNumber,
        description: l.description,
      }));
      const now = won.lines.map((l, i) => ({
        sovLineId: `sov${i}`,
        budgetCents: l.budgetCents,
        split: l.budgetByCategory,
      }));
      const rev = compareTakeoff(bid, revised, rates);
      const coItems = changeOrderItemsFromRevision(rev, sov).map((i) => ({
        sovLineId: "sovLineId" in i ? i.sovLineId : "new",
        budgetCents: i.budgetCents,
        budgetSplit: i.budgetSplit,
      }));
      const plan = planBudgetMoves(coItems, now);
      expect(plan.skipped).toEqual([]);
      const rewon = jobFromEstimate(computeEstimate(rev.lines, rates, {}));
      won.lines.forEach((l, i) => {
        const move = plan.moves.find((m) => m.sovLineId === `sov${i}`);
        const target = rewon.lines.find((r) => r.description === l.description);
        expect(move ? move.afterCents : l.budgetCents).toBe(target?.budgetCents);
        if (move?.split) {
          const clean = Object.fromEntries(Object.entries(move.split).filter(([, v]) => v !== 0));
          expect(clean).toEqual(target?.budgetByCategory);
        }
      });
    }
  });
});
