import { describe, expect, it } from "vitest";
import { yearEndRefundWarnings } from "../../src/worker/services/books/year-end-refunds";

const ebay = { platform: "ebay", decemberOrders: 3, lastDate: "2026-12-28" };

describe("yearEndRefundWarnings", () => {
  it("says nothing while the year is still running", () => {
    expect(yearEndRefundWarnings(2026, [ebay], "2026-12-31")).toEqual([]);
    expect(yearEndRefundWarnings(2026, [ebay], "2026-06-01")).toEqual([]);
  });

  it("names a platform whose rows stop by December 31 once the year is over", () => {
    const [w, ...rest] = yearEndRefundWarnings(2026, [ebay], "2027-01-05");
    expect(rest).toEqual([]);
    expect(w).toMatch(
      /^Your eBay rows stop on December 28, 2026, and 3 orders on eBay are from December 2026\./,
    );
    expect(w).toMatch(/Import eBay's report for January 2027 before you file\./);
    expect(w).toMatch(/2027's line 2/);
  });

  it("is quiet when the platform has rows after the year or no December orders", () => {
    expect(
      yearEndRefundWarnings(2026, [{ ...ebay, lastDate: "2027-01-02" }], "2027-02-01"),
    ).toEqual([]);
    expect(yearEndRefundWarnings(2026, [{ ...ebay, decemberOrders: 0 }], "2027-02-01")).toEqual([]);
  });

  it("leaves out direct sales, uses the singular, and sorts by platform", () => {
    const out = yearEndRefundWarnings(
      2025,
      [
        { platform: "poshmark", decemberOrders: 1, lastDate: "2025-12-31" },
        { platform: "direct", decemberOrders: 4, lastDate: "2025-12-20" },
        { platform: "ebay", decemberOrders: 2, lastDate: "2025-12-02" },
      ],
      "2026-03-01",
    );
    expect(out).toHaveLength(2);
    expect(out[0]).toMatch(/^Your eBay rows stop on December 2, 2025, and 2 orders on eBay are/);
    expect(out[1]).toMatch(
      /^Your Poshmark rows stop on December 31, 2025, and 1 order on Poshmark is from/,
    );
  });
});
