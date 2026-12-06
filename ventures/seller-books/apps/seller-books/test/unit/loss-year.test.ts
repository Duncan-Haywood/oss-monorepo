// A loss year: line 31 negative brings line 32 (at risk) onto the worksheet and a warning naming line 32, line G,
// Form 461 and the hobby presumption (Instructions for Schedule C (2025), "Line 31" and "Line 32"; 26 U.S.C.
// 183(d)). A profit year has neither. The /reseller-business-loss page on the marketing site works the same year.
import {
  buildScheduleC,
  LOSS_LINE_32_NOTE,
  lossWarning,
  type ScInput,
} from "@worker/services/books/schedule-c";
import { describe, expect, it } from "vitest";

const year = (salesCents: number): ScInput => ({
  year: 2026,
  sales: [
    {
      kind: "order",
      date: "2026-05-01",
      itemCents: salesCents,
      shippingChargedCents: 0,
      refundCents: 0,
      shippingLabelCents: 0,
      fees: [],
    },
  ],
  charges: [],
  expenses: [{ date: "2026-02-01", category: "software_subscriptions", amountCents: 60_000 }],
  items: [],
  unallocatedLots: [],
  businessMiles: 0,
  mileageRateCents: null,
});

describe("a loss on line 31", () => {
  it("adds line 32, unticked, and the loss warning", () => {
    const ws = buildScheduleC(year(20_000));
    expect(ws.lines.find((l) => l.line === "31")?.amountCents).toBe(-40_000);
    const l32 = ws.lines.find((l) => l.line === "32");
    expect(l32?.amountCents).toBeNull();
    expect(l32?.note).toBe(LOSS_LINE_32_NOTE);
    expect(ws.lines.at(-1)?.line).toBe("32");
    expect(ws.warnings).toContain(lossWarning(-40_000));
    expect(lossWarning(-40_000)).toMatch(/loss of \$400\.00/);
    expect(lossWarning(-40_000)).toMatch(/3 or more of 5 consecutive years/);
    expect(lossWarning(-40_000)).toMatch(/Form 461/);
  });

  it("is absent in a profit year and at exactly zero", () => {
    for (const sales of [100_000, 60_000]) {
      const ws = buildScheduleC(year(sales));
      expect(ws.lines.some((l) => l.line === "32")).toBe(false);
      expect(ws.warnings.some((w) => w.startsWith("Line 31 is a loss"))).toBe(false);
    }
  });
});
