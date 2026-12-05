import { describe, expect, it } from "vitest";
import {
  iifField,
  invoiceIif,
  invoicesIif,
  QBD_ADDRESS_LINES,
  QBD_BATCH_MAX_INVOICES,
  QBD_DEFAULTS,
  suggestedTermsName,
  toWindows1252,
} from "./qbd-iif";

const base = {
  docNumber: "Q1001",
  customer: "Example Robotics LLC",
  invoiceDay: "2026-11-30",
  dueDays: 30,
  memo: "Your PO PO-7781. Per our quote Q-1001.",
  itemName: QBD_DEFAULTS.item,
  incomeAccount: QBD_DEFAULTS.incomeAccount,
  lines: [
    { description: "BRK-1 Rev C, Bracket", quantity: 50, unitPriceCents: 1234, totalCents: 61700 },
    {
      description: "SPC-2",
      quantity: 1000,
      unitPriceCents: 15,
      unitPriceMills: 153,
      totalCents: 15300,
    },
  ],
};

const rows = (iif: string) =>
  iif
    .trimEnd()
    .split("\r\n")
    .map((r) => r.split("\t"));

describe("invoiceIif", () => {
  it("writes the headers, one TRNS row, an SPL row per line and ENDTRNS, balanced to the cent", () => {
    const iif = invoiceIif(base);
    expect(iif.endsWith("\r\n")).toBe(true);
    const r = rows(iif);
    expect(r[0]?.[0]).toBe("!TRNS");
    expect(r[1]?.[0]).toBe("!SPL");
    expect(r[2]).toEqual(["!ENDTRNS"]);
    expect(r[3]).toEqual([
      "TRNS",
      "",
      "INVOICE",
      "11/30/2026",
      "Accounts Receivable",
      "Example Robotics LLC",
      "770.00",
      "Q1001",
      "Your PO PO-7781. Per our quote Q-1001.",
      "N",
      "N",
      "",
      "",
      "",
      "",
      "12/30/2026",
      "",
    ]);
    expect(r[4]).toEqual([
      "SPL",
      "",
      "INVOICE",
      "11/30/2026",
      "Sales",
      "Example Robotics LLC",
      "-617.00",
      "Q1001",
      "BRK-1 Rev C, Bracket",
      "N",
      "-50",
      "12.34",
      "Machined parts",
    ]);
    // A part priced to the tenth of a cent keeps its exact rate.
    expect(r[5]?.slice(6, 7)).toEqual(["-153.00"]);
    expect(r[5]?.slice(10, 12)).toEqual(["-1000", "0.153"]);
    expect(r[6]).toEqual(["ENDTRNS"]);
    // Every row has as many fields as its header, and the amounts sum to zero.
    expect(r[3]).toHaveLength(r[0]?.length ?? 0);
    expect(r[4]).toHaveLength(r[1]?.length ?? 0);
    const sum = [r[3], r[4], r[5]].reduce((s, row) => s + Math.round(Number(row?.[6]) * 100), 0);
    expect(sum).toBe(0);
  });

  it("uses the shop's names for customer, item and accounts, and refuses ones QuickBooks would cut", () => {
    const r = rows(
      invoiceIif({
        ...base,
        customer: "Example Robotics:Job 42",
        itemName: "Parts:Machined",
        incomeAccount: "Sales:Machining",
        arAccount: "A/R",
      }),
    );
    expect(r[3]?.[4]).toBe("A/R");
    expect(r[3]?.[5]).toBe("Example Robotics:Job 42");
    expect(r[4]?.[4]).toBe("Sales:Machining");
    expect(r[4]?.[12]).toBe("Parts:Machined");
    expect(() => invoiceIif({ ...base, customer: "A".repeat(42) })).toThrow(/at most 41/);
    expect(() => invoiceIif({ ...base, itemName: "I".repeat(32) })).toThrow(/at most 31/);
    expect(() => invoiceIif({ ...base, incomeAccount: "S".repeat(32) })).toThrow(/at most 31/);
    expect(() => invoiceIif({ ...base, arAccount: "R".repeat(32) })).toThrow(/at most 31/);
    expect(invoiceIif({ ...base, incomeAccount: "S".repeat(31) })).toContain("S".repeat(31));
    expect(() => invoiceIif({ ...base, incomeAccount: " " })).toThrow(/empty/);
    expect(() => invoiceIif({ ...base, docNumber: "Q123456789-R2" })).toThrow(/at most 11/);
  });

  it("writes the payment terms as the shop's Terms list names them, beside the due date", () => {
    const head = rows(invoiceIif(base))[0] ?? [];
    expect(head.slice(-2)).toEqual(["DUEDATE", "TERMS"]);
    const r = rows(invoiceIif({ ...base, dueDays: 0, terms: "  Due on receipt " }));
    expect(r[3]?.slice(-2)).toEqual(["11/30/2026", "Due on receipt"]);
    expect(r[3]).toHaveLength(head.length);
    // Blank writes none: the invoice keeps its due date and the column stays empty.
    expect(rows(invoiceIif({ ...base, terms: "  " }))[3]?.slice(-2)).toEqual(["12/30/2026", ""]);
    expect(rows(invoiceIif({ ...base, terms: "2%\t10 Net 30" }))[3]?.at(-1)).toBe("2% 10 Net 30");
    // A longer name would be a new Terms entry: refused, never cut.
    expect(() => invoiceIif({ ...base, terms: "T".repeat(32) })).toThrow(/at most 31/);
    expect(invoiceIif({ ...base, terms: "T".repeat(31) })).toContain("T".repeat(31));
  });

  it("writes the bill-to in ADDR1 to ADDR4, before the due date, and refuses a fifth line", () => {
    const head = rows(invoiceIif(base))[0] ?? [];
    expect(QBD_ADDRESS_LINES).toBe(4);
    expect(head.slice(-6)).toEqual(["ADDR1", "ADDR2", "ADDR3", "ADDR4", "DUEDATE", "TERMS"]);
    const r = rows(
      invoiceIif({
        ...base,
        billTo: ["Example Robotics LLC", "12 Mill St\tUnit 4", "Dayton, OH 45402"],
      }),
    )[3];
    expect(r).toHaveLength(head.length);
    expect(r?.slice(-6)).toEqual([
      "Example Robotics LLC",
      "12 Mill St Unit 4",
      "Dayton, OH 45402",
      "",
      "12/30/2026",
      "",
    ]);
    // The batch file carries each invoice's own address.
    const two = rows(
      invoicesIif([
        { ...base, billTo: ["A Co", "1 Main"] },
        { ...base, docNumber: "Q1002", billTo: [] },
      ]),
    ).filter((row) => row[0] === "TRNS");
    expect(two.map((row) => row.slice(-6, -2))).toEqual([
      ["A Co", "1 Main", "", ""],
      ["", "", "", ""],
    ]);
    expect(() => invoiceIif({ ...base, billTo: ["a", "b", "c", "d", "e"] })).toThrow(/at most 4/);
  });

  it("suggests QuickBooks' own terms names, never writing them unasked", () => {
    expect(suggestedTermsName(0)).toBe("Due on receipt");
    expect(suggestedTermsName(30)).toBe("Net 30");
    expect(rows(invoiceIif(base))[3]?.at(-1)).toBe("");
  });

  it("refuses what is not an invoice we priced", () => {
    expect(() => invoiceIif({ ...base, lines: [] })).toThrow(/needs a line/);
    expect(() =>
      invoiceIif({
        ...base,
        lines: [{ description: "x", quantity: 2, unitPriceCents: 100, totalCents: 201 }],
      }),
    ).toThrow(/quantity times its rate/);
    expect(() => invoiceIif({ ...base, dueDays: 366 })).toThrow(/0 to 365/);
    expect(() => invoiceIif({ ...base, invoiceDay: "2026-02-30" })).toThrow(/calendar day/);
  });

  it("keeps tabs, line breaks and quotes from breaking the rows", () => {
    const r = rows(
      invoiceIif({
        ...base,
        memo: "PO\t9\r\nline two",
        lines: [
          {
            description: 'Shaft 0.500" dia\tground',
            quantity: 1,
            unitPriceCents: 100,
            totalCents: 100,
          },
        ],
      }),
    );
    expect(r).toHaveLength(6);
    expect(r[3]?.[8]).toBe("PO 9 line two");
    expect(r[4]?.[8]).toBe("Shaft 0.500'' dia ground");
  });
});

describe("iifField", () => {
  it("makes a leading formula character inert but leaves numbers alone", () => {
    expect(iifField("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(iifField("-12.50")).toBe("-12.50");
    expect(iifField("@x")).toBe("'@x");
  });
});

describe("toWindows1252", () => {
  it("maps Latin-1 directly, the 0x80-0x9F specials by table, and anything else to ?", () => {
    expect([...toWindows1252("Aé€’—°中")]).toEqual([0x41, 0xe9, 0x80, 0x92, 0x97, 0xb0, 0x3f]);
  });
  it("agrees with the platform's own windows-1252 decoder on every byte 0x80-0xFF", () => {
    const dec = new TextDecoder("windows-1252");
    for (let b = 0x80; b <= 0xff; b++) {
      const ch = dec.decode(new Uint8Array([b]));
      // 0x81, 0x8D, 0x8F, 0x90 and 0x9D are unassigned: the decoder passes them through as C1
      // controls, which no name or memo should carry, so they become "?".
      const want = [0x81, 0x8d, 0x8f, 0x90, 0x9d].includes(b) ? 0x3f : b;
      expect([...toWindows1252(ch)], `byte 0x${b.toString(16)} (${ch})`).toEqual([want]);
    }
  });
});

describe("invoicesIif (several invoices in one file)", () => {
  const second = {
    ...base,
    docNumber: "Q1002-R2",
    customer: "Northwind Fab",
    memo: "Per our quote Q-1002 Rev 2.",
    lines: [{ description: "PLT-9", quantity: 4, unitPriceCents: 2500, totalCents: 10000 }],
  };

  it("writes the headers once and one balanced block per invoice", () => {
    const r = rows(invoicesIif([base, second]));
    expect(r.map((x) => x[0])).toEqual([
      "!TRNS",
      "!SPL",
      "!ENDTRNS",
      "TRNS",
      "SPL",
      "SPL",
      "ENDTRNS",
      "TRNS",
      "SPL",
      "ENDTRNS",
    ]);
    // Each block is the single-invoice file's block, unchanged.
    expect(r.slice(0, 7)).toEqual(rows(invoiceIif(base)));
    expect(r.slice(7)).toEqual(rows(invoiceIif(second)).slice(3));
    // Every TRNS balances against its own SPLs: 617.00 + 153.00, then 100.00.
    expect(r[3]?.[6]).toBe("770.00");
    expect(r[7]?.[5]).toBe("Northwind Fab");
    expect(r[7]?.[6]).toBe("100.00");
    expect(r[8]?.[6]).toBe("-100.00");
    expect(r[8]?.[7]).toBe("Q1002-R2");
  });

  it("refuses an empty file, the same invoice twice, and more than the cap", () => {
    expect(() => invoicesIif([])).toThrow(/needs an invoice/);
    expect(() => invoicesIif([base, { ...base }])).toThrow(/Q1001 is in the file twice/);
    const many = Array.from({ length: QBD_BATCH_MAX_INVOICES + 1 }, (_, i) => ({
      ...base,
      docNumber: `Q${2000 + i}`,
    }));
    expect(() => invoicesIif(many)).toThrow(/at most 100/);
    expect(() => invoicesIif(many.slice(0, QBD_BATCH_MAX_INVOICES))).not.toThrow();
  });

  it("refuses the whole file when one invoice's names are too long", () => {
    expect(() => invoicesIif([base, { ...second, customer: "C".repeat(42) }])).toThrow(
      /at most 41 characters/,
    );
  });
});
