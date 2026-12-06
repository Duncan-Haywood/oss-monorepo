import { describe, expect, it } from "vitest";
import {
  AddressError,
  deliveryLines,
  formatShipTos,
  invoiceBillTo,
  invoiceShipTo,
  MAX_SHIP_TOS,
  parseAddressLines,
  parseShipTos,
  readShipTos,
  shipToBlock,
  shipToLabel,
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
    expect(deliveryLines({ billTo: ["A"], shipTos: [] })).toEqual(["A"]);
    expect(deliveryLines({ billTo: ["A"], shipTos: [["B"]] })).toEqual(["B"]);
    expect(deliveryLines({ billTo: ["A"], shipTos: [["B"], ["C", "D"]] }, 1)).toEqual(["C", "D"]);
    // A picked address that is no longer saved never falls back to another dock.
    expect(deliveryLines({ billTo: ["A"], shipTos: [["B"]] }, 1)).toBeNull();
    expect(deliveryLines({ billTo: ["A"], shipTos: [] }, 1)).toBeNull();
    expect(shipToBlock("Acme", "Sam", ["B"])).toEqual(["Acme", "Attn: Sam", "B"]);
    expect(shipToBlock("Acme", null, [])).toEqual(["Acme"]);
  });
});

describe("several ship-to addresses", () => {
  it("splits on a blank line, even one holding spaces, and drops extra blank lines", () => {
    const text = "Dock 3\n12 Plant Rd\r\n \r\n\n\nPlant 2\n400 River Rd\n\n";
    expect(parseShipTos(text)).toEqual([
      ["Dock 3", "12 Plant Rd"],
      ["Plant 2", "400 River Rd"],
    ]);
    expect(parseShipTos("")).toEqual([]);
    expect(parseShipTos("\n \n")).toEqual([]);
    expect(parseShipTos("Dock 3")).toEqual([["Dock 3"]]);
  });

  it("round-trips through the stored column; a row saved before is one address", () => {
    const addresses = [["Dock 3", "12 Plant Rd"], ["Plant 2"]];
    expect(readShipTos(formatShipTos(addresses))).toEqual(addresses);
    expect(readShipTos("Dock 3\n12 Plant Rd")).toEqual([["Dock 3", "12 Plant Rd"]]);
    expect(readShipTos("")).toEqual([]);
  });

  it("refuses more than the limit, and names which address is too long", () => {
    const many = Array.from({ length: MAX_SHIP_TOS + 1 }, (_, i) => `Dock ${i}`).join("\n\n");
    expect(() => parseShipTos(many)).toThrow(/At most 10 ship-to/);
    expect(parseShipTos(many.split("\n\n").slice(1).join("\n\n"))).toHaveLength(MAX_SHIP_TOS);
    expect(() => parseShipTos(`ok\n\n${"y".repeat(71)}`)).toThrow(/ship-to 2 line/);
    expect(() => parseShipTos("1\n2\n3\n4\n5\n6\n\nok")).toThrow(/ship-to 1 address/);
  });

  it("labels an address for the picker by its first two lines", () => {
    expect(shipToLabel(["Plant 2", "400 River Rd", "Dayton, OH"])).toBe("Plant 2, 400 River Rd");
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
        shipTos: [["Dock 3, 40 Canal Rd", "Springfield, OH 45502"], ["Plant 2"]],
      }),
    ).toEqual(["Example Robotics LLC", "Dock 3, 40 Canal Rd", "Springfield, OH 45502"]);
  });
  it("ships to the bill-to when no ship-to is saved, as the packing slip does", () => {
    expect(
      invoiceShipTo("Example Robotics LLC", { billTo: ["12 Mill Road"], shipTos: [] }),
    ).toEqual(["Example Robotics LLC", "12 Mill Road"]);
  });
  it("writes nothing when no address is saved", () => {
    expect(invoiceShipTo("Example Robotics LLC", { billTo: [], shipTos: [] })).toEqual([]);
  });
});
