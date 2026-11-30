import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { amountToCents, applyRateBps, centsToAmount } from "../src/money.ts";
import {
  AccountingValidationError,
  validateCreditApplicationInput,
  validateCreditMemoInput,
  validateInvoiceInput,
  validatePaymentInput,
} from "../src/port.ts";
import { planPayAppInvoice, retainageBalanceFromLines } from "../src/retainage.ts";

const RET = "ret-item";
const isValidation = (re: RegExp) => (err: unknown) =>
  err instanceof AccountingValidationError && re.test(err.message);

describe("money", () => {
  it("converts cents and amounts both ways without float noise", () => {
    assert.equal(centsToAmount(123456), 1234.56);
    assert.equal(amountToCents(1234.56), 123456);
    assert.equal(amountToCents(0.1 + 0.2), 30);
    assert.equal(amountToCents("-3000.00"), -300000);
    assert.equal(amountToCents(undefined), 0);
    // Red team 2026-11-30: past 2**53 cents the result was silently inexact; tiny negatives gave -0.
    assert.throws(() => amountToCents(1e21), RangeError);
    assert.throws(() => amountToCents("12345678901234567890.12"), RangeError);
    assert.ok(Object.is(amountToCents(-5e-7), 0));
    assert.ok(Object.is(amountToCents("-0.004"), 0));
    assert.equal(amountToCents("90071992547.41"), 9_007_199_254_741);
    assert.throws(() => centsToAmount(1.5), /integer/);
  });

  it("rounds an amount with more than two places half away from zero, as written", () => {
    // Binary 1.005 is 1.00499..., so n * 100 rounded down to 100 (red team, 2026-11-28).
    assert.equal(amountToCents(1.005), 101);
    assert.equal(amountToCents(-1.005), -101);
    // Math.round rounds -12.5 to -12: a credit and its debit disagreed by a cent.
    assert.equal(amountToCents(0.125), 13);
    assert.equal(amountToCents(-0.125), -13);
    assert.equal(amountToCents("12.345"), 1235);
    assert.equal(amountToCents("-12.344"), -1234);
    assert.equal(amountToCents(-0.004), 0);
    assert.ok(Object.is(amountToCents(-0.004), 0));
    assert.equal(amountToCents(7), 700);
    assert.equal(amountToCents("0.5"), 50);
    assert.equal(amountToCents(1e-7), 0);
    assert.throws(() => amountToCents(-2e21), RangeError); // -2e23 "cents" is not exact
    assert.throws(() => amountToCents("1,234.56"), RangeError);
  });

  it("rounds a rate half away from zero, symmetric for negatives", () => {
    assert.equal(applyRateBps(105, 1000), 11); // 10.5 -> 11
    assert.equal(applyRateBps(-105, 1000), -11);
    assert.equal(applyRateBps(104, 1000), 10);
    assert.equal(applyRateBps(0, 1000), 0);
    assert.equal(applyRateBps(1, 0), 0);
    // A single cent survives the zero check (red team, 2026-11-29: `r === 1 ? 0` escaped).
    assert.equal(applyRateBps(1, 10_000), 1);
    assert.equal(applyRateBps(-1, 10_000), -1);
  });

  it("stays exact when amount x rate passes 2**53 (red team, 2026-11-28)", () => {
    // The double product rounded 1028300628290.5... the wrong way: one cent high.
    assert.equal(applyRateBps(1_256_937_572_779, 8181), 1_028_300_628_290);
    assert.equal(applyRateBps(-1_256_937_572_779, 8181), -1_028_300_628_290);
    assert.equal(applyRateBps(Number.MAX_SAFE_INTEGER, 10_000), Number.MAX_SAFE_INTEGER);
    assert.equal(applyRateBps(7_445_912_308_986_909, 8478), 6_312_644_455_559_101);
    // Past 2**53 a remainder of half or more still rounds up (red team, 2026-11-29: a mutant that
    // never rounded up in the BigInt branch escaped, since every case above rounds down).
    assert.equal(applyRateBps(Number.MAX_SAFE_INTEGER, 5001), 4_504_500_347_295_970);
    assert.equal(applyRateBps(-Number.MAX_SAFE_INTEGER, 5001), -4_504_500_347_295_970);
  });
});

describe("planPayAppInvoice", () => {
  it("holds retainage as a negative line on the retainage item", () => {
    const plan = planPayAppInvoice({
      applicationNumber: 2,
      retainageItemId: RET,
      retainageRateBps: 1000,
      workLines: [{ itemId: "framing", description: "Framing", amountCents: 3_000_000 }],
    });
    assert.deepEqual(plan.lines, [
      { itemId: "framing", description: "Framing", amountCents: 3_000_000 },
      {
        itemId: RET,
        description: "Retainage held (10%), pay application #2",
        amountCents: -300_000,
      },
    ]);
    assert.deepEqual(plan.summary, {
      grossCents: 3_000_000,
      retainageHeldCents: 300_000,
      retainageReleasedCents: 0,
      netCents: 2_700_000,
      retainageBalanceAfterCents: null,
    });
  });

  it("groups held retainage by rate (e.g. stored materials at 5%)", () => {
    const plan = planPayAppInvoice({
      applicationNumber: 1,
      retainageItemId: RET,
      retainageRateBps: 1000,
      workLines: [
        { itemId: "a", description: "Labor", amountCents: 1_000_000 },
        { itemId: "b", description: "Stored lumber", amountCents: 400_000, retainageRateBps: 500 },
        { itemId: "c", description: "Labor, phase 2", amountCents: 200_000 },
      ],
    });
    const heldLines = plan.lines.filter((l) => l.itemId === RET);
    assert.deepEqual(
      heldLines.map((l) => [l.description, l.amountCents]),
      [
        ["Retainage held (10%), pay application #1", -120_000],
        ["Retainage held (5%), pay application #1", -20_000],
      ],
    );
    assert.equal(plan.summary.netCents, 1_600_000 - 140_000);
  });

  it("lists held lines highest rate first, whatever order the work lines came in", () => {
    const plan = planPayAppInvoice({
      applicationNumber: 2,
      retainageItemId: RET,
      retainageRateBps: 1000,
      workLines: [
        { itemId: "b", description: "Stored lumber", amountCents: 400_000, retainageRateBps: 500 },
        { itemId: "d", description: "Steel on site", amountCents: 300_000, retainageRateBps: 250 },
        { itemId: "a", description: "Labor", amountCents: 1_000_000 },
      ],
    });
    assert.deepEqual(
      plan.lines.filter((l) => l.itemId === RET).map((l) => l.description),
      [
        "Retainage held (10%), pay application #2",
        "Retainage held (5%), pay application #2",
        "Retainage held (2.5%), pay application #2",
      ],
    );
  });

  it("formats fractional rates", () => {
    const plan = planPayAppInvoice({
      applicationNumber: 1,
      retainageItemId: RET,
      retainageRateBps: 750,
      workLines: [{ itemId: "a", description: "Work", amountCents: 100_000 }],
    });
    assert.equal(plan.lines[1]?.description, "Retainage held (7.5%), pay application #1");
  });

  it("omits the held line at 0% and handles a negative change-order line", () => {
    const zero = planPayAppInvoice({
      applicationNumber: 1,
      retainageItemId: RET,
      retainageRateBps: 0,
      workLines: [{ itemId: "a", description: "Work", amountCents: 100_000 }],
    });
    assert.equal(zero.lines.length, 1);

    const co = planPayAppInvoice({
      applicationNumber: 3,
      retainageItemId: RET,
      retainageRateBps: 1000,
      workLines: [
        { itemId: "a", description: "Work", amountCents: 500_000 },
        { itemId: "co", description: "Deductive change order #4", amountCents: -100_000 },
      ],
    });
    assert.equal(co.summary.retainageHeldCents, 40_000);
    assert.equal(co.summary.netCents, 360_000);
  });

  it("releases retainage as a positive line and tracks the receivable balance", () => {
    const plan = planPayAppInvoice({
      applicationNumber: 6,
      retainageItemId: RET,
      retainageRateBps: 1000,
      workLines: [{ itemId: "a", description: "Punch list", amountCents: 100_000 }],
      retainageHeldToDateCents: 900_000,
      retainageReleasedCents: 910_000,
    });
    assert.deepEqual(plan.lines.at(-1), {
      itemId: RET,
      description: "Retainage released, pay application #6",
      amountCents: 910_000,
    });
    assert.equal(plan.summary.netCents, 100_000 - 10_000 + 910_000);
    assert.equal(plan.summary.retainageBalanceAfterCents, 0);
  });

  it("supports a release-only invoice", () => {
    const plan = planPayAppInvoice({
      applicationNumber: 7,
      retainageItemId: RET,
      retainageRateBps: 1000,
      workLines: [],
      retainageHeldToDateCents: 500_000,
      retainageReleasedCents: 250_000,
    });
    assert.equal(plan.lines.length, 1);
    assert.equal(plan.summary.netCents, 250_000);
    assert.equal(plan.summary.retainageBalanceAfterCents, 250_000);
  });

  it("refuses a negative held-to-date and a plan that drives the receivable below zero", () => {
    // Red team 2026-11-28: a deductive change order at a rate with no retainage behind it
    // posted a positive "held" line, releasing retainage never held, and the plan reported a
    // negative Retainage Receivable balance instead of refusing.
    const base = {
      applicationNumber: 2,
      retainageItemId: RET,
      retainageRateBps: 1000,
      workLines: [
        { itemId: "a", description: "Work", amountCents: 100_000, retainageRateBps: 0 },
        { itemId: "co", description: "Deductive change order", amountCents: -50_000 },
      ],
    };
    assert.throws(
      () => planPayAppInvoice({ ...base, retainageHeldToDateCents: 0 }),
      isValidation(/Retainage Receivable below zero/),
    );
    assert.equal(
      planPayAppInvoice({ ...base, retainageHeldToDateCents: 5_000 }).summary
        .retainageBalanceAfterCents,
      0,
    );
    assert.throws(
      () =>
        planPayAppInvoice({
          applicationNumber: 1,
          retainageItemId: RET,
          retainageRateBps: 1000,
          workLines: [{ itemId: "a", description: "Work", amountCents: 100_000 }],
          retainageHeldToDateCents: -1,
        }),
      isValidation(/retainageHeldToDateCents cannot be negative/),
    );
  });

  it("accepts the 100% rate bound and an invoice that nets to exactly zero", () => {
    // 10000 bps is inside 0..10000; with all of it held the invoice nets to 0, which is not negative.
    const plan = planPayAppInvoice({
      applicationNumber: 1,
      retainageItemId: RET,
      retainageRateBps: 10_000,
      workLines: [{ itemId: "a", description: "Work", amountCents: 100_000 }],
    });
    assert.equal(plan.summary.retainageHeldCents, 100_000);
    assert.equal(plan.summary.netCents, 0);
    assert.equal(plan.lines[1]?.description, "Retainage held (100%), pay application #1");
  });

  it("refuses releases it cannot check, over-releases, and negative nets", () => {
    const base = {
      applicationNumber: 1,
      retainageItemId: RET,
      retainageRateBps: 1000,
      workLines: [{ itemId: "a", description: "Work", amountCents: 100_000 }],
    };
    assert.throws(
      () => planPayAppInvoice({ ...base, retainageReleasedCents: 1 }),
      isValidation(/retainageHeldToDateCents is required/),
    );
    assert.throws(
      () =>
        planPayAppInvoice({ ...base, retainageHeldToDateCents: 5, retainageReleasedCents: 10_006 }),
      isValidation(/exceeds retainage held to date \(10005\)/),
    );
    assert.throws(
      () =>
        planPayAppInvoice({
          ...base,
          workLines: [{ itemId: "a", description: "Credit", amountCents: -100_000 }],
        }),
      isValidation(/negative invoice/),
    );
    assert.throws(
      () => planPayAppInvoice({ ...base, retainageRateBps: 10_001 }),
      isValidation(/rate/),
    );
    // Each bound on its own: an integer below 0 and a fraction inside the range are both refused.
    for (const bad of [-1, -500, 12.5, Number.NaN]) {
      assert.throws(
        () => planPayAppInvoice({ ...base, retainageRateBps: bad }),
        isValidation(/rate/),
      );
    }
    assert.throws(
      () => planPayAppInvoice({ ...base, applicationNumber: 0 }),
      isValidation(/application/),
    );
    assert.throws(
      () => planPayAppInvoice({ ...base, workLines: [] }),
      isValidation(/nothing to bill/),
    );
    assert.throws(
      () =>
        planPayAppInvoice({
          ...base,
          workLines: [{ itemId: "a", description: "x", amountCents: 1.5 }],
        }),
      isValidation(/integer cents/),
    );
    // 1e20 is an integer but not an exact one: past 2**53 a double cannot hold every cent, so the
    // invoice total would be off by dollars with no error (red team, 2026-11-28).
    assert.throws(
      () =>
        planPayAppInvoice({
          ...base,
          workLines: [{ itemId: "a", description: "x", amountCents: 1e20 }],
        }),
      isValidation(/integer cents/),
    );
    // Two safe lines whose sum is not safe.
    const big = Number.MAX_SAFE_INTEGER;
    assert.throws(
      () =>
        planPayAppInvoice({
          ...base,
          workLines: [
            { itemId: "a", description: "x", amountCents: big },
            { itemId: "b", description: "y", amountCents: big },
          ],
        }),
      isValidation(/too large/),
    );
    assert.throws(
      () => planPayAppInvoice({ ...base, retainageHeldToDateCents: 2 ** 60 }),
      isValidation(/integer cents/),
    );
  });

  it("a whole job bills the contract sum and ends with a zero retainage balance", () => {
    const contract = 10_000_000; // $100,000.00
    const periods = [4_000_000, 3_500_000, 2_500_000];
    let heldToDate = 0;
    let billed = 0;
    const allLines: { itemId: string; amountCents: number }[] = [];
    periods.forEach((work, i) => {
      const last = i === periods.length - 1;
      const plan = planPayAppInvoice({
        applicationNumber: i + 1,
        retainageItemId: RET,
        retainageRateBps: 1000,
        workLines: [{ itemId: "contract", description: `Period ${i + 1}`, amountCents: work }],
        retainageHeldToDateCents: heldToDate,
        ...(last ? { retainageReleasedCents: heldToDate + Math.round(work / 10) } : {}),
      });
      heldToDate = plan.summary.retainageBalanceAfterCents ?? Number.NaN;
      billed += plan.summary.netCents;
      allLines.push(...plan.lines);
    });
    assert.equal(heldToDate, 0);
    assert.equal(billed, contract);
    assert.equal(retainageBalanceFromLines(allLines, RET), 0);
  });
});

describe("retainageBalanceFromLines", () => {
  it("is held minus released, ignoring other items", () => {
    assert.equal(
      retainageBalanceFromLines(
        [
          { itemId: "a", amountCents: 1_000 },
          { itemId: RET, amountCents: -100 },
          { itemId: RET, amountCents: -50 },
          { itemId: RET, amountCents: 30 },
        ],
        RET,
      ),
      120,
    );
  });
});

describe("cents past 2**53 (red team, 2026-11-28)", () => {
  // Number.isInteger(1e20) is true, but a double that large cannot hold every cent, so a total
  // built from it is off with no error. Every money entry point takes safe integers only.
  const huge = 1e20;
  const max = Number.MAX_SAFE_INTEGER;
  it("money.centsToAmount refuses an unsafe integer", () => {
    assert.throws(() => centsToAmount(huge), /integer/);
  });
  it("port validators refuse unsafe amounts and unsafe totals", () => {
    const inv = (amounts: number[]) => ({
      customerId: "c",
      lines: amounts.map((amountCents) => ({ itemId: "i", description: "d", amountCents })),
    });
    assert.throws(() => validateInvoiceInput(inv([huge]) as never), isValidation(/integer/));
    assert.throws(() => validateInvoiceInput(inv([max, max]) as never), isValidation(/too large/));
    validateInvoiceInput(inv([100, 200]) as never);
    assert.throws(
      () => validatePaymentInput({ customerId: "c", totalCents: huge, applyTo: [] } as never),
      isValidation(/integer/),
    );
    assert.throws(
      () =>
        validatePaymentInput({
          customerId: "c",
          totalCents: max,
          applyTo: [
            { invoiceId: "a", amountCents: max },
            { invoiceId: "b", amountCents: max },
          ],
        } as never),
      isValidation(/too large/),
    );
    assert.throws(
      () => validateCreditMemoInput(inv([huge]) as never),
      isValidation(/positive integer/),
    );
    assert.throws(
      () =>
        validateCreditApplicationInput({
          customerId: "c",
          invoiceId: "i",
          creditMemoId: "m",
          amountCents: huge,
        } as never),
      isValidation(/positive integer/),
    );
  });
});
