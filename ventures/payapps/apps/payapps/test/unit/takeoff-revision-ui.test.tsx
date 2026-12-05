// @vitest-environment happy-dom
// "Compare a revised takeoff" on an estimate: pasted revised rows show what moved; an open estimate
// takes the revised lines into its editor, a won one sends one pending change order with an item per
// bid item whose price moved, on the job's line of that name.
import type { EstimateLineInput, EstimateRates } from "@shared/estimate";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  type RevisionChangeOrder,
  TakeoffRevisionPanel,
} from "../../src/client/components/takeoff-revision";

const rates: EstimateRates = {
  markupBps: { labor: 0, material: 1000, equipment: 0, subcontract: 0, other: 0 },
  materialTaxBps: 500,
};
const bid: EstimateLineInput[] = [
  {
    bidItem: "Framing",
    category: "material",
    description: "Stud 2x4 8 ft",
    quantityMilli: 100_000,
    unit: "pcs",
    unitCostMicros: 4_000_000,
  },
  {
    bidItem: "Framing",
    category: "labor",
    description: "Frame walls",
    quantityMilli: 1000,
    unit: "LS",
    unitCostMicros: 2_000_000_000,
  },
];
const PASTE = "section,item,size,length,qty,unit,note,cost\nFraming,Stud,2x4,8 ft,120,pcs,,";

const compare = () => {
  fireEvent.click(screen.getByText("Compare a revised takeoff"));
  fireEvent.change(screen.getByLabelText("Revised takeoff rows"), { target: { value: PASTE } });
  fireEvent.click(screen.getByText("Compare pasted rows"));
};

it("shows the change and applies the revised lines to an open estimate", () => {
  const onApply = vi.fn<(l: EstimateLineInput[]) => void>();
  render(
    <TakeoffRevisionPanel
      label="EST-0007"
      bidLines={bid}
      rates={rates}
      alternates={{}}
      onApply={onApply}
    />,
  );
  compare();
  // 20 more studs at $4.00: $80 cost, $4 tax, $8.40 markup.
  expect(screen.getByText(/1 line moved, 0 unchanged\. Price change: \+\$92\.40/)).toBeTruthy();
  fireEvent.click(screen.getByText("Apply to the estimate's lines"));
  expect(onApply.mock.calls[0]?.[0].map((l) => [l.description, l.quantityMilli])).toEqual([
    ["Stud 2x4 8 ft", 120_000],
    ["Frame walls", 1000],
  ]);
});

it("sends a won bid's difference, with its cost budget, as one pending change order", () => {
  const onChangeOrder = vi.fn<(co: RevisionChangeOrder) => void>();
  render(
    <TakeoffRevisionPanel
      label="EST-0007"
      bidLines={bid}
      rates={rates}
      alternates={{}}
      won={{
        accepted: [],
        sov: [{ id: "sov_1", itemNumber: "1", description: "Framing" }],
        changeOrderNumbers: ["CO-1"],
        onChangeOrder,
        pending: false,
        created: false,
        budgets: true,
      }}
    />,
  );
  compare();
  expect(screen.queryByText("Apply to the estimate's lines")).toBeNull();
  // $80 cost and $4 tax: approval moves the job's cost budget by $84.00, on material.
  expect(screen.getByTestId("revision-budget-note").textContent).toContain("+$84.00");
  fireEvent.click(screen.getByText("Create pending change order for +$92.40"));
  expect(onChangeOrder.mock.calls[0]?.[0]).toEqual({
    number: "CO-2",
    description: "Revised takeoff against EST-0007: Framing +$92.40",
    items: [
      {
        sovLineId: "sov_1",
        amountCents: 9240,
        budgetCents: 8400,
        budgetSplit: { material: 8400 },
      },
    ],
  });
});

it("scales the bid item's labor with its material when the box is ticked", () => {
  const onApply = vi.fn<(l: EstimateLineInput[]) => void>();
  render(
    <TakeoffRevisionPanel
      label="EST-0007"
      bidLines={bid}
      rates={rates}
      alternates={{}}
      onApply={onApply}
    />,
  );
  fireEvent.click(screen.getByText("Compare a revised takeoff"));
  fireEvent.click(screen.getByLabelText("Scale labor with each bid item's material"));
  fireEvent.change(screen.getByLabelText("Revised takeoff rows"), { target: { value: PASTE } });
  fireEvent.click(screen.getByText("Compare pasted rows"));
  // 20% more studs: the $2,000 lump sum becomes 1.2 LS, +$400 with no labor markup, on top of $92.40.
  expect(screen.getByText(/2 lines moved, 0 unchanged\. Price change: \+\$492\.40/)).toBeTruthy();
  expect(
    screen.getByText("scaled with the bid item's material, +20.0%: check the hours"),
  ).toBeTruthy();
  fireEvent.click(screen.getByText("Apply to the estimate's lines"));
  expect(onApply.mock.calls[0]?.[0].map((l) => [l.description, l.quantityMilli])).toEqual([
    ["Stud 2x4 8 ft", 120_000],
    ["Frame walls", 1200],
  ]);
});
