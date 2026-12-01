import { describe, expect, it } from "vitest";
import {
  addHolidaysSchema,
  isCalendarDate,
  isoDate,
  ownerPaidSchema,
  txNoticeSendSchema,
} from "./schemas";

describe("isoDate (every date field in the API)", () => {
  it("accepts real calendar days, leap days included", () => {
    for (const d of ["2026-01-01", "2026-12-31", "2028-02-29", "2026-11-27"]) {
      expect(isCalendarDate(d)).toBe(true);
      expect(isoDate.safeParse(d).success).toBe(true);
    }
  });
  it("refuses a day that does not exist (red team 2026-11-27: 2026-13-01 crashed the cash page)", () => {
    for (const d of [
      "2026-13-01",
      "2026-00-10",
      "2026-02-29",
      "2026-02-31",
      "2026-04-31",
      "2026-09-99",
    ]) {
      expect(isoDate.safeParse(d).success).toBe(false);
    }
    expect(isoDate.safeParse("2026-1-01").success).toBe(false);
  });
  it("refuses a two-digit year typo (red team 2026-11-28: 0026-05-01 dated a Miller suit in 1927)", () => {
    for (const d of ["0026-05-01", "0002-05-01", "0202-05-01", "1899-12-31"]) {
      expect(isCalendarDate(d)).toBe(false);
      expect(isoDate.safeParse(d).success).toBe(false);
    }
    expect(isCalendarDate("1900-01-01")).toBe(true);
  });
  it("applies to the schemas built on it", () => {
    expect(ownerPaidSchema.safeParse({ ownerPaidOn: "2026-13-01" }).success).toBe(false);
    expect(ownerPaidSchema.safeParse({ ownerPaidOn: null }).success).toBe(true);
    expect(
      addHolidaysSchema.safeParse({ holidays: [{ on: "2026-02-30", name: "x" }] }).success,
    ).toBe(false);
  });
});

describe("txNoticeSendSchema workMonth", () => {
  const send = (workMonth: string) => ({
    kind: "labor-materials",
    workMonth,
    recipient: "owner",
    recipientNameAddress: "Owner, 1 Main St",
    method: "certified-mail",
    sentOn: "2026-06-01",
  });
  it("refuses a two-digit year typo (red team 2026-12-01: 0026-03 work was due in 1926)", () => {
    for (const m of ["0026-03", "0002-11", "1899-12"]) {
      expect(txNoticeSendSchema.safeParse(send(m)).success).toBe(false);
    }
    expect(txNoticeSendSchema.safeParse(send("2026-03")).success).toBe(true);
    expect(txNoticeSendSchema.safeParse(send("1900-01")).success).toBe(true);
  });
});
