import { describe, expect, it } from "vitest";
import { AddressError, deliveryLines, parseAddressLines, shipToBlock } from "./customer-address";

const RLO = String.fromCharCode(0x202e);

describe("customer address lines", () => {
  it("cleans and splits typed lines", () => {
    expect(parseAddressLines(` 100  Main St\r\n\n${RLO}Springfield\tOH `, "bill-to")).toEqual([
      "100 Main St",
      "Springfield OH",
    ]);
    expect(parseAddressLines("", "bill-to")).toEqual([]);
  });

  it("refuses too many or too long lines rather than cutting them", () => {
    expect(() => parseAddressLines("1\n2\n3\n4\n5\n6", "bill-to")).toThrow(AddressError);
    expect(() => parseAddressLines("x".repeat(71), "ship-to")).toThrow(/ship-to line/);
    expect(parseAddressLines("x".repeat(70), "ship-to")).toHaveLength(1);
  });

  it("ships to the ship-to, else the bill-to, under the company and contact", () => {
    expect(deliveryLines({ billTo: ["A"], shipTo: [] })).toEqual(["A"]);
    expect(deliveryLines({ billTo: ["A"], shipTo: ["B"] })).toEqual(["B"]);
    expect(shipToBlock("Acme", "Sam", ["B"])).toEqual(["Acme", "Attn: Sam", "B"]);
    expect(shipToBlock("Acme", null, [])).toEqual(["Acme"]);
  });
});
