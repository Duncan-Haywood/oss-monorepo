// The receipt texts below are made up for these tests, written the way US tills print and the way OCR
// mangles them (T0TAL, S for $, O for 0); they are not copies of any store's receipt.
import { describe, expect, it } from "vitest";
import { amountsOn, centsToField, datesOn, readReceipt } from "./receipt-read";

const TODAY = "2026-11-29";

describe("amountsOn", () => {
  it("reads plain, grouped, dollar-signed and discount amounts", () => {
    expect(amountsOn("SHIRT 4.99")).toEqual([499]);
    expect(amountsOn("PALLET $ 1,250.00")).toEqual([125000]);
    expect(amountsOn("SENIOR DISC 2.50-")).toEqual([-250]);
    expect(amountsOn("2 @ 3.00 6.00")).toEqual([300, 600]);
  });
  it("fixes O, l and a leading S inside an amount but leaves words alone", () => {
    expect(amountsOn("TOTAL S12.5O")).toEqual([1250]);
    expect(amountsOn("TOTAL l4.O0")).toEqual([1400]);
    expect(amountsOn("SOLD BY STORE")).toEqual([]);
  });
  it("does not read a date or a time as an amount", () => {
    expect(amountsOn("11.28.26 14:32")).toEqual([]);
    expect(amountsOn("11/28/2026")).toEqual([]);
    expect(amountsOn("TAX 8.25%")).toEqual([]);
  });
});

describe("datesOn", () => {
  it("reads US numeric, ISO and month-name dates", () => {
    expect(datesOn("11/28/2026 2:14 PM")).toEqual(["2026-11-28"]);
    expect(datesOn("DATE 11-28-26")).toEqual(["2026-11-28"]);
    expect(datesOn("2026-11-28T14:00")).toEqual(["2026-11-28"]);
    expect(datesOn("Nov 28, 2026")).toEqual(["2026-11-28"]);
    expect(datesOn("28 November 2026")).toEqual(["2026-11-28"]);
    expect(datesOn("1l/O2/2026".replace("l", "1"))).toEqual(["2026-11-02"]);
  });
  it("drops impossible dates", () => {
    expect(datesOn("02/30/2026")).toEqual([]);
    expect(datesOn("13/01/2026")).toEqual([]);
  });
});

describe("readReceipt", () => {
  it("reads a thrift-store till receipt", () => {
    const r = readReceipt(
      [
        "  Hilltop Thrift Shop",
        "123 Main St. Springfield",
        "(555) 010-2030",
        "11/28/2026 10:42 AM  REG 2",
        "MENS SHIRT        4.99",
        "MENS SHIRT        4.99",
        "HOUSEWARES       12.00",
        "SENIOR DISC       2.20-",
        "SUBTOTAL         19.78",
        "TAX               1.63",
        "T0TAL           S21.41",
        "VISA             21.41",
        "THANK YOU",
      ].join("\n"),
      TODAY,
    );
    expect(r.total).toEqual({ value: 2141, line: "T0TAL           S21.41", basis: "total" });
    expect(r.date?.value).toBe("2026-11-28");
    expect(r.store?.value).toBe("Hilltop Thrift Shop");
  });

  it("skips subtotal, savings and item-count lines", () => {
    const r = readReceipt(
      [
        "BARGAIN BARN",
        "SUBTOTAL 40.00",
        "TOTAL SAVINGS 10.00",
        "TOTAL ITEMS 8",
        "TOTAL 43.30",
        "CASH 50.00",
        "CHANGE 6.70",
      ].join("\n"),
      TODAY,
    );
    expect(r.total?.value).toBe(4330);
  });

  it("prefers a grand total to a running total, and reads a total printed on the next line", () => {
    expect(readReceipt("TOTAL 10.00\nSHIPPING 5.00\nGRAND TOTAL 15.00", TODAY).total?.value).toBe(
      1500,
    );
    expect(readReceipt("Estate sale\nAMOUNT DUE\n$ 85.00", TODAY).total?.value).toBe(8500);
  });

  it("falls back to the card line, then to the largest amount, and says so", () => {
    const card = readReceipt("FLEA MARKET\nLAMP 20.00\nVASE 15.00\nDEBIT 35.00", TODAY).total;
    expect(card).toEqual({ value: 3500, line: "DEBIT 35.00", basis: "payment" });
    const guess = readReceipt("yard sale\nlamp 20.00\nchair 35.00\ncash 60.00", TODAY).total;
    expect(guess).toEqual({ value: 3500, line: "chair 35.00", basis: "largest" });
  });

  it("leaves the date out when it is a return-by date or in the future", () => {
    expect(readReceipt("RETURN BY 12/28/2026\nTOTAL 5.00", TODAY).date).toBeNull();
    expect(readReceipt("01/15/2027\nTOTAL 5.00", TODAY).date).toBeNull();
    expect(readReceipt("RETURN BY 12/28/2026\n11/28/2026\nTOTAL 5.00", TODAY).date?.value).toBe(
      "2026-11-28",
    );
  });

  it("returns nothing it cannot read", () => {
    expect(readReceipt("", TODAY)).toEqual({ total: null, date: null, store: null });
    expect(readReceipt("~~ .. ~~", TODAY)).toEqual({ total: null, date: null, store: null });
  });

  it("formats cents for the form", () => {
    expect(centsToField(2141)).toBe("21.41");
    expect(centsToField(5)).toBe("0.05");
  });
});
