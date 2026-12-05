import { describe, expect, it } from "vitest";
import {
  centsToDecimal,
  formatBps,
  formatCents,
  parseDollarsToCents,
  parsePercentToBps,
} from "./money";

describe("money", () => {
  it("formats cents", () => {
    expect(formatCents(123_456)).toBe("$1,234.56");
    expect(formatCents(-5)).toBe("-$0.05");
    expect(centsToDecimal(123_456)).toBe("1234.56");
    expect(centsToDecimal(-5)).toBe("-0.05");
    expect(centsToDecimal(0)).toBe("0.00");
  });

  it("parses dollars", () => {
    expect(parseDollarsToCents("$1,234.5")).toBe(123_450);
    expect(parseDollarsToCents("20")).toBe(2000);
    expect(parseDollarsToCents("-20.01")).toBe(-2001);
    expect(parseDollarsToCents("(1,000.00)")).toBe(-100_000);
    expect(parseDollarsToCents(".5")).toBe(50);
    expect(parseDollarsToCents("1.234")).toBeNull();
    expect(parseDollarsToCents("abc")).toBeNull();
    expect(parseDollarsToCents("")).toBeNull();
    // Parentheses alone (no decimals) and a one-cent negative keep their sign and size.
    expect(parseDollarsToCents("(1000)")).toBe(-100_000);
    expect(parseDollarsToCents("-0.01")).toBe(-1);
    expect(parseDollarsToCents("(0.01)")).toBe(-1);
  });

  it("rejects commas that are not thousands separators", () => {
    // A comma-decimal cell ("1234,56", a pencil pasted from a European-locale sheet) or a
    // typo for a decimal point ("1,00") was read as 100 times the amount.
    expect(parseDollarsToCents("1234,56")).toBeNull();
    expect(parseDollarsToCents("1,00")).toBeNull();
    expect(parseDollarsToCents("12,34,567.00")).toBeNull();
    expect(parseDollarsToCents(",100")).toBeNull();
    expect(parseDollarsToCents("1,000,")).toBeNull();
    expect(parseDollarsToCents("1,234,567.89")).toBe(123_456_789);
    expect(parseDollarsToCents("$ 12,345")).toBe(1_234_500);
    expect(parseDollarsToCents("(1,000)")).toBe(-100_000);
    expect(parseDollarsToCents("-1,000.5")).toBe(-100_050);
  });

  it("formats and parses percentages as basis points", () => {
    expect(formatBps(1000)).toBe("10%");
    expect(formatBps(750)).toBe("7.5%");
    expect(formatBps(1234)).toBe("12.34%");
    expect(parsePercentToBps("10")).toBe(1000);
    expect(parsePercentToBps("7.5%")).toBe(750);
    expect(parsePercentToBps("101")).toBeNull();
    expect(parsePercentToBps("-1")).toBeNull();
    expect(parsePercentToBps("12.345")).toBeNull();
    expect(parsePercentToBps("12.34")).toBe(1234);
    // 0% is a real setting (a job with no retainage), not a blank (red team 2026-12-05: `>= 0` -> `> 0` escaped).
    expect(parsePercentToBps("0")).toBe(0);
    expect(parsePercentToBps("0%")).toBe(0);
    // A wider cap for markups (an estimate takes up to 500%).
    expect(parsePercentToBps("150", 50_000)).toBe(15_000);
    expect(parsePercentToBps("500", 50_000)).toBe(50_000);
    expect(parsePercentToBps("500.01", 50_000)).toBeNull();
  });
});
