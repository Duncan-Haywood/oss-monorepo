import { describe, expect, it } from "vitest";
import {
  type CustomerQuoteInput,
  customerList,
  filterCustomers,
  RECENT_QUOTES_PER_CUSTOMER,
  resolveMerges,
} from "./customers";

let n = 1000;
const q = (over: Partial<CustomerQuoteInput>): CustomerQuoteInput => ({
  id: `q${++n}`,
  quoteNumber: n,
  revNumber: 1,
  status: "draft",
  customerCompany: "Example Robotics LLC",
  customerContact: null,
  customerEmail: null,
  createdAt: "2026-11-01T12:00:00.000Z",
  headlineTotalCents: null,
  wonAmountCents: null,
  ...over,
});

describe("customerList", () => {
  it("groups spellings, counts each status and sums open and won value", () => {
    const rows = customerList(
      [
        q({
          status: "won",
          headlineTotalCents: 50_000,
          wonAmountCents: 48_000,
          createdAt: "2026-10-01T00:00:00.000Z",
          customerContact: "Old Contact",
        }),
        q({ status: "lost", headlineTotalCents: 20_000, createdAt: "2026-10-05T00:00:00.000Z" }),
        q({
          status: "sent",
          headlineTotalCents: 12_345,
          customerCompany: " example  robotics llc ",
          createdAt: "2026-11-20T00:00:00.000Z",
          customerContact: "Pat Buyer",
          customerEmail: "pat@example.com",
        }),
        q({ status: "expired", headlineTotalCents: 9_000, createdAt: "2026-09-01T00:00:00.000Z" }),
        q({
          status: "draft",
          createdAt: "2026-11-25T00:00:00.000Z",
          customerCompany: "EXAMPLE ROBOTICS LLC",
        }),
        q({
          status: "sent",
          headlineTotalCents: 700,
          customerCompany: "Sample Aero Inc",
          createdAt: "2026-11-10T00:00:00.000Z",
        }),
      ],
      [
        {
          customerKey: "example robotics llc",
          billTo: ["100 Main St"],
          shipTos: [["Dock 3"], ["Plant 2"]],
        },
      ],
    );
    expect(rows.map((r) => r.company)).toEqual(["EXAMPLE ROBOTICS LLC", "Sample Aero Inc"]);
    const [ex, aero] = rows;
    expect(ex).toMatchObject({
      key: "example robotics llc",
      contact: "Pat Buyer",
      email: "pat@example.com",
      quotes: 5,
      drafts: 1,
      open: 1,
      won: 1,
      lost: 1,
      expired: 1,
      winRate: 0.5,
      openCents: 12_345,
      wonCents: 48_000,
      firstQuoteAt: "2026-09-01T00:00:00.000Z",
      lastQuoteAt: "2026-11-25T00:00:00.000Z",
      billTo: ["100 Main St"],
      shipTo: ["Dock 3"],
      shipTos: [["Dock 3"], ["Plant 2"]],
    });
    expect(ex?.recent.map((r) => r.status)).toEqual(["draft", "sent", "lost", "won", "expired"]);
    // A won quote shows its PO amount.
    expect(ex?.recent[3]?.valueCents).toBe(48_000);
    expect(aero).toMatchObject({ quotes: 1, open: 1, winRate: null, billTo: [] });
  });

  it("counts a superseded quote by its revision, never twice", () => {
    const [c] = customerList(
      [
        q({
          quoteNumber: 1001,
          status: "superseded",
          headlineTotalCents: 10_000,
          createdAt: "2026-11-01T00:00:00.000Z",
        }),
        q({
          quoteNumber: 1001,
          revNumber: 2,
          status: "won",
          headlineTotalCents: 9_000,
          createdAt: "2026-11-02T00:00:00.000Z",
        }),
      ],
      [],
    );
    expect(c).toMatchObject({ quotes: 1, won: 1, wonCents: 9_000, winRate: 1 });
    expect(c?.recent.map((r) => r.label)).toEqual(["Q-1001 Rev 2", "Q-1001"]);
  });

  it("falls back to the quoted total for a won quote with no PO amount, and skips blank names", () => {
    const rows = customerList(
      [q({ status: "won", headlineTotalCents: 4_200 }), q({ customerCompany: "   " })],
      [],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.wonCents).toBe(4_200);
  });

  it("keeps the newest quotes only in the recent list", () => {
    const many = Array.from({ length: RECENT_QUOTES_PER_CUSTOMER + 3 }, (_, i) =>
      q({ createdAt: `2026-11-${String(i + 1).padStart(2, "0")}T00:00:00.000Z` }),
    );
    const [c] = customerList(many, []);
    expect(c?.quotes).toBe(RECENT_QUOTES_PER_CUSTOMER + 3);
    expect(c?.recent).toHaveLength(RECENT_QUOTES_PER_CUSTOMER);
    expect(c?.recent[0]?.createdAt).toBe("2026-11-13T00:00:00.000Z");
  });
});

describe("filterCustomers", () => {
  const rows = customerList(
    [
      q({ customerCompany: "Example Robotics LLC", customerContact: "Pat Buyer" }),
      q({ customerCompany: "Sample Aero Inc", customerEmail: "rfq@aero.example" }),
    ],
    [
      {
        customerKey: "sample aero inc",
        billTo: ["12 Plant Rd", "Dayton, OH"],
        shipTos: [["Dock 9", "Xenia, OH"]],
      },
    ],
  );
  it("matches every word against name, contact, email and address", () => {
    expect(filterCustomers(rows, "").length).toBe(2);
    expect(filterCustomers(rows, "pat").map((c) => c.company)).toEqual(["Example Robotics LLC"]);
    expect(filterCustomers(rows, "AERO dayton").map((c) => c.company)).toEqual(["Sample Aero Inc"]);
    expect(filterCustomers(rows, "robotics dayton")).toEqual([]);
    // A second or later ship-to is searched too.
    expect(filterCustomers(rows, "xenia").map((c) => c.company)).toEqual(["Sample Aero Inc"]);
  });
  it("narrows to customers with no bill-to saved, with or without words", () => {
    expect(filterCustomers(rows, "", true).map((c) => c.company)).toEqual(["Example Robotics LLC"]);
    expect(filterCustomers(rows, "pat", true).map((c) => c.company)).toEqual([
      "Example Robotics LLC",
    ]);
    expect(filterCustomers(rows, "aero", true)).toEqual([]);
  });
});

describe("customer merges", () => {
  const quotes = () => [
    q({
      customerCompany: "Beta Inc",
      status: "won",
      headlineTotalCents: 10_000,
      wonAmountCents: 9_000,
      createdAt: "2026-11-20T00:00:00.000Z",
      customerContact: "Pat Buyer",
    }),
    q({
      customerCompany: "Beta Machining",
      status: "lost",
      headlineTotalCents: 5_000,
      createdAt: "2026-11-10T00:00:00.000Z",
    }),
    q({
      customerCompany: "beta  machining",
      status: "sent",
      headlineTotalCents: 7_000,
      createdAt: "2026-11-01T00:00:00.000Z",
    }),
    q({ customerCompany: "Gamma Aero", createdAt: "2026-11-25T00:00:00.000Z" }),
  ];

  it("counts a merged spelling under the customer it was merged into, named as that customer", () => {
    const rows = customerList(quotes(), [], [{ fromKey: "beta inc", intoKey: "beta machining" }]);
    expect(rows.map((r) => r.company)).toEqual(["Gamma Aero", "Beta Machining"]);
    const beta = rows[1];
    expect(beta).toMatchObject({
      key: "beta machining",
      quotes: 3,
      won: 1,
      lost: 1,
      open: 1,
      winRate: 0.5,
      wonCents: 9_000,
      openCents: 7_000,
      contact: "Pat Buyer",
      lastQuoteAt: "2026-11-20T00:00:00.000Z",
      firstQuoteAt: "2026-11-01T00:00:00.000Z",
      mergedFrom: ["Beta Inc"],
    });
    expect(beta?.recent.map((r) => r.status)).toEqual(["won", "lost", "sent"]);
    expect(rows[0]?.mergedFrom).toEqual([]);
  });

  it("without the merge the two spellings are two customers", () => {
    expect(customerList(quotes(), []).map((r) => r.company)).toEqual([
      "Gamma Aero",
      "Beta Inc",
      "Beta Machining",
    ]);
  });

  it("uses the customer's own address, else one saved under the merged spelling", () => {
    const merges = [{ fromKey: "beta inc", intoKey: "beta machining" }];
    const old = { customerKey: "beta inc", billTo: ["1 Old Rd"], shipTos: [] };
    const own = { customerKey: "beta machining", billTo: ["2 New Rd"], shipTos: [["Dock 4"]] };
    expect(customerList(quotes(), [old], merges)[1]?.billTo).toEqual(["1 Old Rd"]);
    expect(customerList(quotes(), [old, own], merges)[1]).toMatchObject({
      billTo: ["2 New Rd"],
      shipTo: ["Dock 4"],
    });
  });

  it("finds a customer by a merged spelling", () => {
    const rows = customerList(quotes(), [], [{ fromKey: "beta inc", intoKey: "beta machining" }]);
    expect(filterCustomers(rows, "beta inc").map((r) => r.company)).toEqual(["Beta Machining"]);
  });

  it("names the row by a merged spelling when the customer's own quotes are gone", () => {
    const rows = customerList(
      [q({ customerCompany: "Beta Inc" })],
      [],
      [{ fromKey: "beta inc", intoKey: "beta machining" }],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ key: "beta machining", company: "Beta Inc" });
  });

  it("follows a chain and ignores a loop", () => {
    expect(
      resolveMerges([
        { fromKey: "a", intoKey: "b" },
        { fromKey: "b", intoKey: "c" },
      ]),
    ).toEqual(
      new Map([
        ["a", "c"],
        ["b", "c"],
      ]),
    );
    expect(
      resolveMerges([
        { fromKey: "a", intoKey: "b" },
        { fromKey: "b", intoKey: "a" },
      ]).size,
    ).toBe(0);
    expect(resolveMerges([{ fromKey: "a", intoKey: "a" }]).size).toBe(0);
  });
});
