// A crosslisted item that sells on two platforms at once: the second order is cancelled and refunded in full.
// Nothing sold on it, so the P&L and the Schedule C worksheet must not count it as a sale missing its cost.
import { fullyRefundedOrderIds } from "@worker/services/books/refunded";
import { buildScheduleC } from "@worker/services/books/schedule-c";
import { describe, expect, it } from "vitest";

const row = (
  id: string,
  kind: "order" | "refund",
  extra: Partial<Parameters<typeof fullyRefundedOrderIds>[0][number]> = {},
) => ({
  id,
  platform: "ebay",
  kind,
  orderId: id.replace(/-r\d*$/, ""),
  itemCents: kind === "order" ? 8500 : 0,
  shippingChargedCents: kind === "order" ? 900 : 0,
  refundCents: 0,
  ...extra,
});

describe("orders refunded in full", () => {
  it("finds an order whose refunds cover its item and shipping", () => {
    const ids = fullyRefundedOrderIds([
      row("A", "order"),
      row("A-r", "refund", { refundCents: 9400 }),
      row("B", "order"),
      row("B-r", "refund", { refundCents: 4000 }),
    ]);
    expect([...ids]).toEqual(["A"]);
  });

  it("adds up several refunds on one order, and a refund with tax in it still counts", () => {
    expect(
      fullyRefundedOrderIds([
        row("A", "order"),
        row("A-r1", "refund", { refundCents: 4000 }),
        row("A-r2", "refund", { refundCents: 5400 }),
      ]).has("A"),
    ).toBe(true);
    expect(
      fullyRefundedOrderIds([row("A", "order"), row("A-r", "refund", { refundCents: 10152 })]).has(
        "A",
      ),
    ).toBe(true);
  });

  it("matches only the same platform's order id, and never an order without an id", () => {
    const ids = fullyRefundedOrderIds([
      row("A", "order"),
      row("A-r", "refund", { platform: "poshmark", refundCents: 9400 }),
      row("C", "order", { orderId: null }),
      row("C-r", "refund", { orderId: null, refundCents: 9400 }),
    ]);
    expect(ids.size).toBe(0);
  });

  it("counts a refund dated after the period, passed apart, without returning it", () => {
    const ids = fullyRefundedOrderIds(
      [row("A", "order"), row("B", "order")],
      [row("A-r", "refund", { refundCents: 9400 }), row("B-r", "refund", { refundCents: 4000 })],
    );
    expect([...ids]).toEqual(["A"]);
  });

  it("an order refunded in full, given a cost of zero, is not a sale missing its item", () => {
    const sale = {
      date: "2026-04-18",
      itemCents: 8500,
      shippingChargedCents: 900,
      shippingLabelCents: 0,
      fees: [],
    };
    const ws = buildScheduleC({
      year: 2026,
      sales: [
        { ...sale, kind: "order", refundCents: 0, cogsCents: 0, unitsWithoutCost: 0 },
        { ...sale, kind: "refund", itemCents: 0, shippingChargedCents: 0, refundCents: 9400 },
      ],
      charges: [],
      expenses: [],
      items: [
        { acquiredDate: "2026-01-05", costCents: 2200, status: "in_stock", disposedDate: null },
      ],
      unallocatedLots: [],
      businessMiles: 0,
      mileageRateCents: null,
    });
    expect(ws.unlinkedSales).toBeNull();
    const line = (n: string) => ws.lines.find((l) => l.line === n)?.amountCents;
    expect(line("1")).toBe(9400);
    expect(line("2")).toBe(9400);
    expect(line("3")).toBe(0);
  });
});
