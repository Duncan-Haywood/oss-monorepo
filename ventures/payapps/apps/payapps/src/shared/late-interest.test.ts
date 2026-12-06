import { describe, expect, it } from "vitest";
import { updateProjectSchema } from "./api/schemas";
import {
  LATE_INTEREST_PRESETS,
  type LateInterestTerms,
  lateInterest,
  lateInterestTermsOf,
  MAX_LATE_INTEREST_SOURCE,
  parseRatePct,
  presetSource,
  rateLabel,
} from "./late-interest";

const tx: LateInterestTerms = { bps: 150, per: "month", method: "prorata", source: null };

describe("lateInterest", () => {
  it("matches the free guide's Texas example: $40,000, 45 days late at 1.5% a month is $900", () => {
    // ventures/pay-app-guides/prompt-pay.test.mjs: 4,000,000 x 0.015 x 45/30 = 90,000 cents.
    expect(lateInterest(tx, "2026-03-08", 4_000_000, [], "2026-04-22")).toEqual({
      interestCents: 90_000,
      daysLate: 45,
    });
  });

  it("owes nothing before or on the due date, and is null without a rate or a due date", () => {
    expect(lateInterest(tx, "2026-03-08", 4_000_000, [], "2026-03-08")).toEqual({
      interestCents: 0,
      daysLate: 0,
    });
    expect(lateInterest(tx, "2026-03-08", 4_000_000, [], "2026-03-01")?.interestCents).toBe(0);
    expect(lateInterest(null, "2026-03-08", 4_000_000, [], "2026-04-22")).toBeNull();
    expect(lateInterest(tx, null, 4_000_000, [], "2026-04-22")).toBeNull();
  });

  it("accrues from the first day late, and counts days across a leap day and a century", () => {
    // 4,000,000 x 0.015 x 1/30 = 2,000 cents for one day.
    expect(lateInterest(tx, "2026-03-08", 4_000_000, [], "2026-03-09")).toEqual({
      interestCents: 2_000,
      daysLate: 1,
    });
    expect(lateInterest(tx, "2000-02-28", 4_000_000, [], "2000-03-01")?.daysLate).toBe(2);
    expect(lateInterest(tx, "2099-12-31", 4_000_000, [], "2100-01-01")?.daysLate).toBe(1);
  });

  it("a payment after the due date lowers the balance from the day it came in", () => {
    // $10,000 due 2026-01-01; $6,000 in on day 30; asOf day 60.
    // 1,000,000 x 0.015 x 30/30 + 400,000 x 0.015 x 30/30 = 15,000 + 6,000.
    const r = lateInterest(
      tx,
      "2026-01-01",
      1_000_000,
      [{ amountCents: 600_000, receivedOn: "2026-01-31" }],
      "2026-03-02",
    );
    expect(r).toEqual({ interestCents: 21_000, daysLate: 60 });
  });

  it("payments on or before the due date come off before anything accrues", () => {
    const r = lateInterest(
      tx,
      "2026-01-01",
      1_000_000,
      [{ amountCents: 400_000, receivedOn: "2025-12-20" }],
      "2026-01-31",
    );
    // 600,000 x 0.015 x 30/30.
    expect(r?.interestCents).toBe(9_000);
  });

  it("payments are read in date order whatever order they are stored in", () => {
    const pays = [
      { amountCents: 200_000, receivedOn: "2026-02-15" },
      { amountCents: 300_000, receivedOn: "2026-01-16" },
    ];
    const a = lateInterest(tx, "2026-01-01", 1_000_000, pays, "2026-03-02");
    const b = lateInterest(tx, "2026-01-01", 1_000_000, [...pays].reverse(), "2026-03-02");
    expect(a).toEqual(b);
    // 1,000,000 x 15 + 700,000 x 30 + 500,000 x 15, all x 0.015 / 30.
    expect(a?.interestCents).toBe(Math.round((15_000_000 + 21_000_000 + 7_500_000) * 0.0005));
  });

  it("a per-year rate prorates by 365 days (Illinois 10%)", () => {
    // $36,500, 73 days late at 10% a year = $730.
    const il: LateInterestTerms = { bps: 1000, per: "year", method: "prorata", source: null };
    expect(lateInterest(il, "2026-05-16", 3_650_000, [], "2026-07-28")?.interestCents).toBe(73_000);
  });

  it("North Carolina's month-or-part counts a started month in full, on its highest balance", () => {
    const nc: LateInterestTerms = { bps: 100, per: "month", method: "fraction", source: null };
    // 31 days late on $10,000 = two months at 1%.
    expect(lateInterest(nc, "2026-01-08", 1_000_000, [], "2026-02-08")?.interestCents).toBe(20_000);
    // Half paid on day 10: month 1 on $10,000, month 2 on $5,000.
    expect(
      lateInterest(
        nc,
        "2026-01-08",
        1_000_000,
        [{ amountCents: 500_000, receivedOn: "2026-01-18" }],
        "2026-02-08",
      )?.interestCents,
    ).toBe(15_000);
  });
});

describe("parseRatePct and rateLabel", () => {
  it("reads a percent and refuses typos", () => {
    expect(parseRatePct("1.5", "month")).toBe(150);
    expect(parseRatePct(" 1.5% ", "month")).toBe(150);
    expect(parseRatePct("", "month")).toBeNull();
    expect(parseRatePct("15", "month")).toBeUndefined(); // 15% a month is a typo
    expect(parseRatePct("15", "year")).toBe(1500);
    expect(parseRatePct("1e1", "year")).toBeUndefined();
    expect(parseRatePct("0", "month")).toBeUndefined();
    expect(parseRatePct("1.555", "month")).toBeUndefined();
  });

  it("caps a monthly rate at 5% and a yearly one at 60%, the caps themselves allowed", () => {
    expect(parseRatePct("5", "month")).toBe(500);
    expect(parseRatePct("5.01", "month")).toBeUndefined();
    expect(parseRatePct("60", "year")).toBe(6000);
    expect(parseRatePct("60.01", "year")).toBeUndefined();
  });

  it("keeps the rate's source to MAX_LATE_INTEREST_SOURCE (200) characters on save", () => {
    expect(updateProjectSchema.safeParse({ lateInterestSource: "x".repeat(200) }).success).toBe(
      true,
    );
    expect(updateProjectSchema.safeParse({ lateInterestSource: "x".repeat(201) }).success).toBe(
      false,
    );
  });

  it("says the rate in words", () => {
    expect(rateLabel(tx)).toBe("1.5% a month");
    expect(rateLabel({ bps: 1000, per: "year", method: "prorata" })).toBe("10% a year");
    expect(rateLabel({ bps: 100, per: "month", method: "fraction" })).toBe(
      "1% a month or part of a month",
    );
  });

  it("a yearly rate is never counted by the month-or-part rule", () => {
    expect(
      lateInterestTermsOf({
        lateInterestBps: 900,
        lateInterestPer: "year",
        lateInterestMethod: "fraction",
      }),
    ).toEqual({ bps: 900, per: "year", method: "prorata", source: null });
    expect(lateInterestTermsOf({ lateInterestBps: null })).toBeNull();
  });
});

describe("presets", () => {
  it("each links the legislature's own site and stays under the typo cap", () => {
    for (const p of LATE_INTEREST_PRESETS) {
      expect(p.url).toMatch(
        /^https:\/\/(statutes\.capitol\.texas\.gov|www\.ilga\.gov|www\.ncleg\.gov|law\.lis\.virginia\.gov|www\.revisor\.mn\.gov|codes\.ohio\.gov|www\.nysenate\.gov|ksrevisor\.gov)\//,
      );
      expect(parseRatePct(String(p.bps / 100), p.per)).toBe(p.bps);
    }
  });
});

describe("the 2026-11-28 presets", () => {
  const preset = (key: string) => {
    const p = LATE_INTEREST_PRESETS.find((x) => x.key === key);
    if (!p) throw new Error(`no preset ${key}`);
    return { bps: p.bps, per: p.per, method: p.method, source: presetSource(p) };
  };

  it("Ohio: 18% a year on $10,000, 73 days late, is $360", () => {
    // § 4113.61(A)(1): eighteen per cent per annum from the 11th day after the GC is paid.
    // 1,000,000 x 0.18 x 73/365 = 36,000 cents.
    expect(lateInterest(preset("oh"), "2026-03-11", 1_000_000, [], "2026-05-23")).toEqual({
      interestCents: 36_000,
      daysLate: 73,
    });
  });

  it('New York: 31 days late counts as two months at 1% ("or fraction of a month")', () => {
    expect(lateInterest(preset("ny"), "2026-03-08", 1_000_000, [], "2026-04-08")).toEqual({
      interestCents: 20_000,
      daysLate: 31,
    });
  });

  it("Minnesota: 1.5% a month by the day; Kansas: 18% a year", () => {
    expect(
      lateInterest(preset("mn"), "2026-03-01", 1_000_000, [], "2026-03-16")?.interestCents,
    ).toBe(7_500);
    expect(
      lateInterest(preset("ks"), "2026-01-01", 1_000_000, [], "2027-01-01")?.interestCents,
    ).toBe(180_000);
  });

  it("every preset's source fits the job's source field, and keys are unique", () => {
    for (const p of LATE_INTEREST_PRESETS) {
      expect(presetSource(p).length).toBeLessThanOrEqual(MAX_LATE_INTEREST_SOURCE);
    }
    expect(new Set(LATE_INTEREST_PRESETS.map((p) => p.key)).size).toBe(
      LATE_INTEREST_PRESETS.length,
    );
  });
});
