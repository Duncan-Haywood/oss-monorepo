import { describe, expect, it } from "vitest";
import {
  AddressError,
  deliveryLines,
  invoiceAddressLines,
  parseAddressLines,
  shipToBlock,
} from "./customer-address";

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

describe("invoiceAddressLines", () => {
  it("puts the company first, then the saved lines, folding the overflow into the last slot", () => {
    expect(
      invoiceAddressLines(" Example  Robotics ", ["12 Mill St", "Dayton, OH 45402"], 4),
    ).toEqual(["Example Robotics", "12 Mill St", "Dayton, OH 45402"]);
    expect(
      invoiceAddressLines("A Co", ["Bldg 2", "12 Mill St", "Suite 4", "Dayton", "OH 45402"], 4),
    ).toEqual(["A Co", "Bldg 2", "12 Mill St", "Suite 4, Dayton, OH 45402"]);
    expect(invoiceAddressLines("A Co", ["1", "2", "3", "4"], 5)).toEqual([
      "A Co",
      "1",
      "2",
      "3",
      "4",
    ]);
  });

  it("is empty when nothing is saved, so no address of ours goes on the invoice", () => {
    expect(invoiceAddressLines("A Co", [], 5)).toEqual([]);
    expect(invoiceAddressLines("A Co", ["  ", ""], 5)).toEqual([]);
  });
});
