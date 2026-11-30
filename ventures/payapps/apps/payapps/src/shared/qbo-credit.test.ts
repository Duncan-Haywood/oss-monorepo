import { describe, expect, it } from "vitest";
import {
  planQboCertificateCredit,
  planQboCredit,
  QboCreditPlanError,
  qboCertificateCreditDocNumber,
  qboCreditDocNumber,
  rebillingApplication,
} from "./qbo-credit";

const base = {
  appNumber: 3,
  shortClosedCents: 500_000,
  reason: "backcharge" as const,
  note: " Cleanup, GC letter 2/18 ",
  invoiceTotalCents: 4_500_000,
  certifiedAmountCents: null,
  openCents: 500_000,
};

describe("planQboCredit", () => {
  it("credits exactly the balance closed short, naming the reason and the note", () => {
    expect(planQboCredit(base)).toEqual({
      totalCents: 500_000,
      lines: [
        {
          kind: "closed_short",
          description: "Backcharge, pay application #3: Cleanup, GC letter 2/18",
          amountCents: 500_000,
        },
      ],
    });
  });

  it("adds the certified-below-billed difference when that is what else is open", () => {
    const plan = planQboCredit({
      ...base,
      reason: "disputed",
      note: null,
      certifiedAmountCents: 4_300_000,
      openCents: 700_000,
    });
    expect(plan.totalCents).toBe(700_000);
    expect(plan.lines.map((l) => [l.kind, l.amountCents])).toEqual([
      ["closed_short", 500_000],
      ["certified_below_billed", 200_000],
    ]);
    expect(plan.lines[1]?.description).toMatch(/\$43,000\.00, below the \$45,000\.00 billed/);
  });

  it("refuses when QuickBooks shows more or less open than PayApps can account for", () => {
    expect(() => planQboCredit({ ...base, openCents: 400_000 })).toThrow(/less than/);
    expect(() => planQboCredit({ ...base, openCents: 600_000 })).toThrow(QboCreditPlanError);
    expect(() =>
      planQboCredit({ ...base, certifiedAmountCents: 4_400_000, openCents: 800_000 }),
    ).toThrow(/more than/);
    expect(() => planQboCredit({ ...base, shortClosedCents: 0 })).toThrow(/no balance/);
  });
});

describe("qboCreditDocNumber", () => {
  it("swaps the PA prefix for CR, keeping the length", () => {
    expect(qboCreditDocNumber("PA24-117-03")).toBe("CR24-117-03");
    expect(qboCreditDocNumber("PA1234567890123456-01")).toHaveLength(21);
    expect(qboCreditDocNumber("X".repeat(21))).toHaveLength(21);
  });
});

describe("the GC's cut, credited once billed again", () => {
  it("numbers the memo CC + the invoice tail", () => {
    expect(qboCertificateCreditDocNumber("PA24-117-03")).toBe("CC24-117-03");
    expect(qboCertificateCreditDocNumber("X".repeat(21))).toHaveLength(21);
  });

  it("credits exactly the cut, naming both applications", () => {
    expect(
      planQboCertificateCredit({
        appNumber: 3,
        invoiceTotalCents: 4_500_000,
        certifiedAmountCents: 4_000_000,
        openCents: 4_500_000,
        rebilledOnAppNumber: 4,
      }),
    ).toEqual({
      totalCents: 500_000,
      lines: [
        {
          kind: "certified_below_billed",
          description:
            "Certified by the GC at $40,000.00, below the $45,000.00 billed on pay application #3; billed again on pay application #4",
          amountCents: 500_000,
        },
      ],
    });
  });

  it("refuses no cut, and less open than the cut", () => {
    const i = {
      appNumber: 3,
      invoiceTotalCents: 4_500_000,
      certifiedAmountCents: 4_500_000,
      openCents: 500_000,
      rebilledOnAppNumber: 4,
    };
    expect(() => planQboCertificateCredit(i)).toThrow(QboCreditPlanError);
    expect(() =>
      planQboCertificateCredit({ ...i, certifiedAmountCents: 4_000_000, openCents: 400_000 }),
    ).toThrow(/less than the \$5,000\.00 the GC cut/);
  });

  it("finds the application whose line 7 first counts the certificate", () => {
    const cert = { number: 1, certifiedCents: 4_000_000, certifiedAt: "2026-10-05T00:00:00.000Z" };
    const later = [
      { id: "a3", number: 3, submittedAt: null },
      { id: "a2", number: 2, submittedAt: "2026-10-01T00:00:00.000Z" },
    ];
    // #2 went out before the certificate was recorded, so #3 (a draft) bills the cut.
    expect(rebillingApplication(cert, later)?.id).toBe("a3");
    expect(
      rebillingApplication({ ...cert, certifiedAt: "2026-09-30T00:00:00.000Z" }, later)?.id,
    ).toBe("a2");
    expect(rebillingApplication({ ...cert, certifiedCents: null }, later)).toBeNull();
    expect(rebillingApplication(cert, [later[1] as (typeof later)[number]])).toBeNull();
  });
});
