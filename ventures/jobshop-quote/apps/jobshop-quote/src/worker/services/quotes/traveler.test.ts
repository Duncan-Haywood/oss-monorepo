import { encodeQr } from "@shared/qr";
import { describe, expect, it } from "vitest";
import { isCalendarDay, opDoneUrl, parseTravelerQuery } from "./traveler";

describe("traveler due date", () => {
  it("accepts real days and refuses ones Date.parse would roll over", () => {
    expect(isCalendarDay("2026-02-28")).toBe(true);
    expect(isCalendarDay("2028-02-29")).toBe(true);
    expect(isCalendarDay("2026-02-29")).toBe(false);
    expect(isCalendarDay("2026-02-30")).toBe(false);
    expect(isCalendarDay("2026-04-31")).toBe(false);
    expect(isCalendarDay("2026-13-01")).toBe(false);
    expect(isCalendarDay("2026-1-01")).toBe(false);
  });

  it("is a 400 in the query, not a date in March", () => {
    expect(parseTravelerQuery({ due: "2026-03-02" }).due).toBe("2026-03-02");
    expect(() => parseTravelerQuery({ due: "2026-02-30" })).toThrow();
  });
});

describe("the link an operation's QR code opens", () => {
  it("names the shop, quote, part and operation count, and fits a version 8 code", () => {
    const id = (p: string) => `${p}_${"k".repeat(20)}`;
    const url = opDoneUrl(
      { APP_URL: "https://jobshop-quote.marisstella.app/" },
      id("org"),
      id("quo"),
      id("qln"),
      3,
    );
    expect(url).toBe(
      `https://jobshop-quote.marisstella.app/app/${id("org")}/quotes/${id("quo")}/op/${id("qln")}/3`,
    );
    expect(encodeQr(url, "M").version).toBe(8);
    expect(opDoneUrl({ APP_URL: "http://x" }, "a/b", "q", "l", 1)).toBe(
      "http://x/app/a%2Fb/quotes/q/op/l/1",
    );
  });

  it("is printed unless qr=0", () => {
    expect(parseTravelerQuery({}).noQr).toBeUndefined();
    expect(parseTravelerQuery({ qr: "0" }).noQr).toBe(true);
    expect(parseTravelerQuery({ qr: "1" }).noQr).toBeUndefined();
    expect(() => parseTravelerQuery({ qr: "yes" })).toThrow();
  });
});
