import { describe, expect, it } from "vitest";
import { customerRows, filterCustomers, type QuoteForCustomers } from "./customers";

const at = (iso: string) => new Date(iso);
const q = (
  id: string,
  quoteNumber: number,
  customerCompany: string,
  createdAt: string,
  status = "sent",
): QuoteForCustomers => ({ id, quoteNumber, customerCompany, createdAt: at(createdAt), status });

describe("customerRows", () => {
  it("groups by customer key, names by the latest quote, counts quote numbers", () => {
    const list = customerRows(
      [
        q("a", 1001, "example robotics llc", "2026-11-01T10:00:00Z", "superseded"),
        q("b", 1001, "Example Robotics LLC", "2026-11-03T10:00:00Z", "won"),
        q("c", 1002, "  Example   Robotics LLC ", "2026-11-05T10:00:00Z", "draft"),
        q("d", 1003, "Other Co", "2026-11-04T10:00:00Z", "lost"),
        q("e", 1004, "   ", "2026-11-06T10:00:00Z"),
      ],
      [
        {
          customerKey: "other co",
          billTo: ["9 Side St"],
          shipTo: [],
          updatedAt: at("2026-11-04T12:00:00Z"),
        },
      ],
    );
    expect(list.items.map((r) => r.company)).toEqual(["Example Robotics LLC", "Other Co"]);
    expect(list.items[0]).toMatchObject({
      quotes: 2,
      won: 1,
      lastQuoteId: "c",
      lastQuoteAt: "2026-11-05T10:00:00.000Z",
      billTo: [],
      addressUpdatedAt: null,
    });
    expect(list.items[1]).toMatchObject({ quotes: 1, won: 0, billTo: ["9 Side St"] });
    expect(list.withoutAddress).toBe(1);
  });

  it("keeps a saved address with no quotes left, after the quoted customers", () => {
    const list = customerRows(
      [q("a", 1001, "Acme", "2026-11-01T10:00:00Z")],
      [
        {
          customerKey: "zeta inc",
          billTo: ["1 Z Rd"],
          shipTo: ["Dock"],
          updatedAt: at("2026-10-01"),
        },
        { customerKey: "beta inc", billTo: ["1 B Rd"], shipTo: [], updatedAt: at("2026-10-01") },
      ],
    );
    expect(list.items.map((r) => [r.company, r.quotes, r.lastQuoteId])).toEqual([
      ["Acme", 1, "a"],
      ["beta inc", 0, null],
      ["zeta inc", 0, null],
    ]);
    expect(list.withoutAddress).toBe(1);
  });

  it("breaks a same-time tie by quote number", () => {
    const list = customerRows(
      [
        q("x", 1002, "Acme Inc", "2026-11-01T10:00:00Z"),
        q("y", 1001, "ACME INC", "2026-11-01T10:00:00Z"),
      ],
      [],
    );
    expect(list.items[0]).toMatchObject({ company: "Acme Inc", lastQuoteId: "x" });
  });

  it("is empty with no quotes and no addresses", () => {
    expect(customerRows([], [])).toEqual({ items: [], withoutAddress: 0 });
  });
});

describe("filterCustomers", () => {
  const { items } = customerRows(
    [q("a", 1, "Acme Inc", "2026-11-01T10:00:00Z"), q("b", 2, "Beta LLC", "2026-11-02T10:00:00Z")],
    [
      {
        customerKey: "beta llc",
        billTo: ["Springfield, OH"],
        shipTo: [],
        updatedAt: at("2026-11-02"),
      },
    ],
  );
  it("matches name and address lines, case-insensitively", () => {
    expect(filterCustomers(items, "acme").map((r) => r.company)).toEqual(["Acme Inc"]);
    expect(filterCustomers(items, "springfield").map((r) => r.company)).toEqual(["Beta LLC"]);
    expect(filterCustomers(items, "  ")).toHaveLength(2);
  });
});
