import { describe, expect, it } from "vitest";
import { importedVendorName, qboVendorRef, savedAs, savedAsNote } from "./qbo-vendor";

describe("qboVendorRef", () => {
  it("joins the realm and the vendor id, null without an id", () => {
    expect(qboVendorRef("9130", "56")).toBe("9130:56");
    expect(qboVendorRef("9130", undefined)).toBeNull();
    expect(qboVendorRef("9130", "")).toBeNull();
  });
});

describe("importedVendorName", () => {
  const known = ["ABC Supply", "Ferguson"];
  it("takes the name saved for the QuickBooks vendor first", () => {
    expect(importedVendorName("Graybar Electric Co", "Graybar", known)).toBe("Graybar");
    // Even when QuickBooks names no vendor on the line any more.
    expect(importedVendorName(undefined, "Graybar", known)).toBe("Graybar");
  });
  it("else the company's spelling of the same company", () => {
    expect(importedVendorName("abc supply, inc.", null, known)).toBe("ABC Supply");
    expect(importedVendorName("A.B.C. Supply Co", null, known)).toBe("ABC Supply");
  });
  it("never folds in a different company, and keeps QuickBooks' spelling, tidied", () => {
    expect(importedVendorName("ABC Supply West", null, known)).toBe("ABC Supply West");
    expect(importedVendorName("  Sunbelt   Rentals ", "  ", known)).toBe("Sunbelt Rentals");
    expect(importedVendorName(undefined, null, known)).toBeNull();
    expect(importedVendorName("   ", undefined, [])).toBeNull();
  });
});

describe("savedAs and its note", () => {
  it("names the saved spelling only when it differs", () => {
    expect(savedAs("abc supply, inc.", "ABC Supply")).toBe("ABC Supply");
    expect(savedAs("ABC Supply", "ABC Supply")).toBeNull();
    expect(savedAs(" ABC  Supply ", "ABC Supply")).toBeNull();
    expect(savedAs(null, null)).toBeNull();
    expect(savedAs(null, "Graybar")).toBe("Graybar");
  });
  it("shows the note only on lines not yet imported", () => {
    expect(savedAsNote({ savedAs: "ABC Supply", imported: null })).toBe(
      "Imported as ABC Supply, the name on your jobs",
    );
    expect(savedAsNote({ savedAs: "ABC Supply", imported: { entryId: "jce_1" } })).toBeNull();
    expect(savedAsNote({ savedAs: null, imported: null })).toBeNull();
  });
});
