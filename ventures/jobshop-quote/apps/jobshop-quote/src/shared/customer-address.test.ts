import { describe, expect, it } from "vitest";
import {
  AddressError,
  deliveryLines,
  invoiceBillTo,
  invoiceShipTo,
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

describe("invoiceBillTo", () => {
  it("puts the company over the saved bill-to, as the quote PDF does", () => {
    expect(
      invoiceBillTo("Example  Robotics LLC ", ["12 Mill Road", "Springfield, OH 45501"]),
    ).toEqual(["Example Robotics LLC", "12 Mill Road", "Springfield, OH 45501"]);
  });
  it("writes nothing when no bill-to is saved", () => {
    expect(invoiceBillTo("Example Robotics LLC", [])).toEqual([]);
  });
  it("leaves the company off when it would make a sixth line, and never cuts the address", () => {
    const five = ["a", "b", "c", "d", "e"];
    expect(invoiceBillTo("Example Robotics LLC", five)).toEqual(five);
    expect(invoiceBillTo("Example Robotics LLC", five.slice(0, 4))).toHaveLength(5);
  });
  it("uses the address alone for a blank company", () => {
    expect(invoiceBillTo("  ", ["12 Mill Road"])).toEqual(["12 Mill Road"]);
  });
});

describe("invoiceShipTo", () => {
  it("puts the company over the saved ship-to", () => {
    expect(
      invoiceShipTo("Example Robotics LLC", {
        billTo: ["12 Mill Road"],
        shipTo: ["Dock 3, 40 Canal Rd", "Springfield, OH 45502"],
      }),
    ).toEqual(["Example Robotics LLC", "Dock 3, 40 Canal Rd", "Springfield, OH 45502"]);
  });
  it("ships to the bill-to when no ship-to is saved, as the packing slip does", () => {
    expect(invoiceShipTo("Example Robotics LLC", { billTo: ["12 Mill Road"], shipTo: [] })).toEqual(
      ["Example Robotics LLC", "12 Mill Road"],
    );
  });
  it("writes nothing when no address is saved", () => {
    expect(invoiceShipTo("Example Robotics LLC", { billTo: [], shipTo: [] })).toEqual([]);
  });
});
