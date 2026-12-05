import { describe, expect, it } from "vitest";
import { invoiceTerms, parseCustomerTerms, TermsError } from "./customer-terms";
import { dueDaysFromTerms, termsDueDays } from "./qbo-invoice";

describe("customer payment terms", () => {
  it("cleans the terms to one line and refuses more than QuickBooks names hold", () => {
    expect(parseCustomerTerms("  Net\t45\n")).toBe("Net 45");
    expect(parseCustomerTerms(`${String.fromCharCode(0x202e)}Net 30`)).toBe("Net 30");
    expect(parseCustomerTerms("   ")).toBe("");
    expect(parseCustomerTerms("x".repeat(31))).toHaveLength(31);
    expect(() => parseCustomerTerms("x".repeat(32))).toThrow(TermsError);
  });

  it("reads the due days the terms name, or none", () => {
    expect(termsDueDays("Net 45")).toBe(45);
    expect(termsDueDays("1% 10 Net 30")).toBe(30);
    expect(termsDueDays("Due on receipt")).toBe(0);
    expect(termsDueDays("COD")).toBe(0);
    expect(termsDueDays("2% 10th Prox")).toBeNull();
    expect(termsDueDays(null)).toBeNull();
    // The shop-wide default keeps its 30-day fallback.
    expect(dueDaysFromTerms("2% 10th Prox")).toBe(30);
  });

  it("lets saved terms win over the card, and keeps the card's days when they name none", () => {
    expect(invoiceTerms("Net 60", 15, "Net 15")).toEqual({ dueDays: 60, terms: "Net 60" });
    expect(invoiceTerms("Due on receipt", 15)).toEqual({ dueDays: 0, terms: "Due on receipt" });
    expect(invoiceTerms("2% 10th Prox", 15, "Net 15")).toEqual({
      dueDays: 15,
      terms: "2% 10th Prox",
    });
    expect(invoiceTerms(null, 15, "Net 15")).toEqual({ dueDays: 15, terms: "Net 15" });
    expect(invoiceTerms(undefined, 30)).toEqual({ dueDays: 30, terms: undefined });
  });
});
