import { describe, expect, it } from "vitest";
import { parseLotLines, receiptDifference, receiptLines } from "./lot-lines";

describe("lot form lines", () => {
  it("reads typed lines with | between the parts", () => {
    expect(parseLotLines("Wool coat | COAT-1 | | 120.00\nLevi's 501 | JEANS-1\n\n")).toEqual([
      { title: "Wool coat", sku: "COAT-1", costCents: null, estimatedValueCents: 12000 },
      { title: "Levi's 501", sku: "JEANS-1", costCents: null, estimatedValueCents: null },
    ]);
  });

  it("reads cells pasted from a spreadsheet, leaving out a header row", () => {
    const pasted =
      "Item\tSKU\tCost\tExpected price\r\nWool coat\tCOAT-1\t\t$1,200.00\r\nShirt\t\t2.5\t5\r\n";
    expect(parseLotLines(pasted)).toEqual([
      { title: "Wool coat", sku: "COAT-1", costCents: null, estimatedValueCents: 120000 },
      { title: "Shirt", sku: null, costCents: 250, estimatedValueCents: 500 },
    ]);
  });

  it("keeps a pipe inside a pasted title, and names the line with a bad amount", () => {
    expect(parseLotLines("Mug | blue\t\t\t4")[0]?.title).toBe("Mug | blue");
    expect(() => parseLotLines("Coat | C-1 | | ten")).toThrow('Line 1: "ten" is not a price.');
    expect(() => parseLotLines("\t\t3")).toThrow("Line 1 has no item title.");
  });

  it("sends a receipt lot's cost column as each line's receipt price", () => {
    const lines = parseLotLines("Lego set | LEGO-1 | 39.99\nBlender | | 24.97\nMugs");
    expect(receiptLines(lines)).toEqual([
      {
        title: "Lego set",
        sku: "LEGO-1",
        costCents: null,
        receiptPriceCents: 3999,
        estimatedValueCents: null,
      },
      {
        title: "Blender",
        sku: null,
        costCents: null,
        receiptPriceCents: 2497,
        estimatedValueCents: null,
      },
      {
        title: "Mugs",
        sku: null,
        costCents: null,
        receiptPriceCents: null,
        estimatedValueCents: null,
      },
    ]);
    expect(receiptDifference(7000, lines)).toBeNull();
    expect(receiptDifference(6496 + 507, lines.slice(0, 2))).toBe(507);
    expect(receiptDifference(6000, lines.slice(0, 2))).toBe(-496);
  });
});
