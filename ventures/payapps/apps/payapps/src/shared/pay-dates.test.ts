// pay-dates.ts was split out of cash-report.ts so light pages skip the cash report; its behaviour is
// tested where it always was (cash-report.test.ts, through the re-exports). This pins that the
// re-exports are the same functions, plus a few direct cases.
import { describe, expect, it } from "vitest";
import * as cash from "./cash-report";
import * as dates from "./pay-dates";

describe("pay-dates", () => {
  it("is what cash-report re-exports", () => {
    const fromCash = new Map(Object.entries(cash));
    for (const [name, value] of Object.entries(dates)) expect(fromCash.get(name), name).toBe(value);
  });

  it("counts and adds calendar days", () => {
    expect(dates.daysBetween("2026-02-27", "2026-03-01")).toBe(2);
    expect(dates.daysBetween("2026-02-30", "2026-03-01")).toBe(0);
    expect(dates.addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("reads typed pay terms", () => {
    expect(dates.parsePayTermsDays("Net 30")).toBe(30);
    expect(dates.parsePayTermsDays("")).toBeNull();
    expect(dates.parsePayTermsDays("400")).toBeUndefined();
    expect(dates.parsePayTermsDays("365 days")).toBe(365);
    expect(dates.parsePayTermsDays("366")).toBeUndefined();
    // At most three digits: a four-digit term is a typo even when it reads as a small number.
    expect(dates.parsePayTermsDays("0030")).toBeUndefined();
    expect(dates.parsePayTermsDays("030")).toBe(30);
    expect(dates.parseOuterLimitDays("0")).toBeUndefined();
  });

  it("dates a pay-when-paid application by the earlier of owner payment and outer limit", () => {
    const app = {
      applicationDate: "2026-01-01",
      periodTo: "2025-12-31",
      ownerPaidOn: "2026-03-20",
    };
    expect(dates.payDueOn(7, "owner_paid", app, 60)).toBe("2026-03-02");
    expect(dates.payDueOn(7, "owner_paid", app)).toBe("2026-03-27");
    expect(dates.payDueOn(30, "period_end", app)).toBe("2026-01-30");
    expect(dates.termsPhrase(1, "period_end")).toBe("1 day after the period end");
  });
});
