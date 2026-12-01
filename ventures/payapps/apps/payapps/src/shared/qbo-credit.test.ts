import { describe, expect, it } from "vitest";
import {
  certificateCutCents,
  planQboCertificateCredit,
  planQboCredit,
  QboCreditPlanError,
  qboCertificateCreditDocNumber,
  qboCreditDocNumber,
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

  it("accounts for, or refuses, a one-cent gap like any other", () => {
    const plan = planQboCredit({ ...base, certifiedAmountCents: 4_499_999, openCents: 500_001 });
    expect(plan.totalCents).toBe(500_001);
    expect(plan.lines.map((l) => l.amountCents)).toEqual([500_000, 1]);
    expect(() => planQboCredit({ ...base, openCents: 500_001 })).toThrow(/more than/);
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

describe("planQboCertificateCredit", () => {
  const cert = {
    appNumber: 3,
    invoiceTotalCents: 4_500_000,
    certifiedAmountCents: 4_000_000,
    openCents: 4_500_000,
  };

  it("credits the cut alone, saying it is billed again", () => {
    const plan = planQboCertificateCredit(cert);
    expect(plan.totalCents).toBe(500_000);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0]?.kind).toBe("certified_below_billed");
    expect(plan.lines[0]?.description).toMatch(/billed again on the next application/);
    // Part paid already: still the cut.
    expect(planQboCertificateCredit({ ...cert, openCents: 1_500_000 }).totalCents).toBe(500_000);
  });

  it("refuses with no cut, a certificate above line 8, or less than the cut open", () => {
    expect(() => planQboCertificateCredit({ ...cert, certifiedAmountCents: null })).toThrow(
      QboCreditPlanError,
    );
    expect(() => planQboCertificateCredit({ ...cert, certifiedAmountCents: 4_600_000 })).toThrow(
      QboCreditPlanError,
    );
    expect(() => planQboCertificateCredit({ ...cert, openCents: 400_000 })).toThrow(
      /less than the \$5,000\.00 the GC cut/,
    );
  });

  it("numbers the memo CG + the invoice's tail and measures the cut", () => {
    expect(qboCertificateCreditDocNumber("PA24-117-03")).toBe("CG24-117-03");
    expect(qboCertificateCreditDocNumber("1047")).toBe("CG1047");
    expect(certificateCutCents(4_500_000, 4_000_000)).toBe(500_000);
    expect(certificateCutCents(4_500_000, 4_700_000)).toBe(0);
    expect(certificateCutCents(4_500_000, null)).toBe(0);
  });
});
