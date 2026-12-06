import { describe, expect, it } from "vitest";
import { changeOrderSchema } from "./api/schemas";
import {
  budgetSplitSum,
  changeOrderBudgetNote,
  changeOrderBudgetTotal,
  changesBudget,
  planBudgetMoves,
  splitDelta,
  typedBudgetChange,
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
    // A $0 total whose split names some types at $0 and leaves the rest out moves no type: a
    // missing type is no change, not a change (red team 2026-12-06: `?? 1` there went unseen).
    const zeros = { sovLineId: "a", budgetCents: 0, budgetSplit: { material: 0 } };
    expect(changesBudget(zeros)).toBe(false);
    expect(planBudgetMoves([zeros], lines)).toEqual({ moves: [], skipped: [] });
  });

  it("lets a deduct take a line's budget to exactly $0", () => {
    expect(planBudgetMoves([item("b", -3_000_000)], lines)).toEqual({
      moves: [{ sovLineId: "b", beforeCents: 3_000_000, afterCents: 0, split: null }],
      skipped: [],
    });
  });

  it("moves a split line type by type when the change only moves cost between types ($0 total)", () => {
    // A revised takeoff that turns $5,000 of material into $5,000 of subcontract: the line's total
    // budget stays, its types move (red team 2026-12-06: the $0 total used to drop the move).
    const swap = { material: -500_000, subcontract: 500_000 };
    expect(planBudgetMoves([{ sovLineId: "a", budgetCents: 0, budgetSplit: swap }], lines)).toEqual(
      {
        moves: [
          {
            sovLineId: "a",
            beforeCents: 4_500_000,
            afterCents: 4_500_000,
            split: { labor: 2_500_000, material: 1_500_000, subcontract: 500_000 },
          },
        ],
        skipped: [],
      },
    );
    // The same swap on a line with no split has nothing to move by type, and its total is unchanged.
    expect(planBudgetMoves([{ sovLineId: "b", budgetCents: 0, budgetSplit: swap }], lines)).toEqual(
      {
        moves: [],
        skipped: [],
      },
    );
    // A swap that takes one type below $0 is listed, as any other move would be.
    const tooMuch = { material: -2_000_001, subcontract: 2_000_001 };
    expect(
      planBudgetMoves([{ sovLineId: "a", budgetCents: 0, budgetSplit: tooMuch }], lines).skipped,
    ).toEqual([{ sovLineId: "a", changeCents: 0, reason: "below-zero" }]);
  });
});

describe("the change order a budget split comes in on (schema)", () => {
  const co = (budgetCents: number | null, budgetSplit: Record<string, number> | null) => ({
    number: "7",
    description: "Swap fixtures",
    items: [{ sovLineId: "a", amountCents: 0, budgetCents, budgetSplit }],
  });
  const ok = (b: number | null, s: Record<string, number> | null) =>
    changeOrderSchema.safeParse(co(b, s)).success;

  it("takes a split that adds up to the budget change", () => {
    expect(ok(50_000, { labor: 20_000, material: 30_000 })).toBe(true);
    expect(ok(-10_000, { labor: -10_000 })).toBe(true);
    expect(ok(50_000, { labor: 20_000 })).toBe(false);
    expect(ok(null, { labor: 0 })).toBe(false);
  });
});

describe("helpers", () => {
  it("splitDelta and changeOrderBudgetTotal", () => {
    expect(splitDelta({ labor: 5, material: 3 }, { labor: 5, material: 7, other: 1 })).toEqual({
      material: 4,
      other: 1,
    });
    expect(splitDelta({ labor: 5 }, { labor: 5 })).toBeNull();
    expect(budgetSplitSum({ labor: 5, material: -2 })).toBe(3);
    expect(budgetSplitSum({})).toBe(0);
    expect(budgetSplitSum(null)).toBe(0);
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

describe("typedBudgetChange (a hand-typed change order's budget box and its cost types)", () => {
  it("reads the budget box alone, blank as none", () => {
    expect(typedBudgetChange("")).toEqual({ ok: true, budgetCents: null, budgetSplit: null });
    expect(typedBudgetChange("1,250.50")).toEqual({
      ok: true,
      budgetCents: 125050,
      budgetSplit: null,
    });
    expect(typedBudgetChange("-300")).toEqual({ ok: true, budgetCents: -30000, budgetSplit: null });
    expect(typedBudgetChange("abc").ok).toBe(false);
  });

  it("takes the types' sum when the budget box is blank, leaving blank and $0 types out", () => {
    expect(
      typedBudgetChange("", { labor: "400", material: "$600.25", equipment: " ", other: "0" }),
    ).toEqual({ ok: true, budgetCents: 100025, budgetSplit: { labor: 40000, material: 60025 } });
  });

  it("accepts types that match the budget box to the cent, refuses ones that do not", () => {
    expect(typedBudgetChange("1000", { labor: "400", subcontract: "600" })).toEqual({
      ok: true,
      budgetCents: 100000,
      budgetSplit: { labor: 40000, subcontract: 60000 },
    });
    const off = typedBudgetChange("1000", { labor: "400", subcontract: "600.01" });
    expect(off).toEqual({
      ok: false,
      error:
        "The cost types add up to +$1,000.01, not the cost budget change of +$1,000.00: fix one, or clear the budget box to use their sum",
    });
  });

  it("names the type it cannot read, and refuses types adding to $0", () => {
    const bad = typedBudgetChange("", { equipment: "ten" });
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.error).toMatch(/equipment budget change/);
    expect(typedBudgetChange("", { labor: "100", material: "-100" }).ok).toBe(false);
  });

  it("a deduct split by type takes each type off, and approval moves the split line type by type", () => {
    const t = typedBudgetChange("-500", { labor: "-200", material: "-300" });
    expect(t).toEqual({
      ok: true,
      budgetCents: -50000,
      budgetSplit: { labor: -20000, material: -30000 },
    });
    if (!t.ok) throw new Error("unreachable");
    const plan = planBudgetMoves(
      [{ sovLineId: "a", budgetCents: t.budgetCents, budgetSplit: t.budgetSplit }],
      [{ sovLineId: "a", budgetCents: 300000, split: { labor: 100000, material: 200000 } }],
    );
    expect(plan.moves).toEqual([
      {
        sovLineId: "a",
        beforeCents: 300000,
        afterCents: 250000,
        split: { labor: 80000, material: 170000 },
      },
    ]);
  });
});
