import { describe, expect, it } from "vitest";
import {
  currencyMismatch,
  dueDaysFromTerms,
  INVOICE_CSV_HEADER,
  type InvoiceableLine,
  invoiceImportCsv,
  invoiceLineDescription,
  invoiceMemo,
  invoicesImportCsv,
  planQuoteInvoice,
  QBO_IMPORT_MAX_INVOICES,
  QBO_IMPORT_MAX_ROWS,
  qboDocNumber,
  usDate,
  wholeCentStep,
} from "./qbo-invoice";

const br = (quantity: number, unitPriceCents: number) => ({
  quantity,
  unitPriceCents,
  totalCents: quantity * unitPriceCents,
});
const lines: InvoiceableLine[] = [
  { id: "a", partNumber: "BRK-1", revision: "C", description: "Bracket ", breaks: [br(50, 1200)] },
  {
    id: "b",
    partNumber: "SPC-2",
    revision: null,
    description: null,
    breaks: [br(10, 900), br(100, 400)],
  },
];

describe("planQuoteInvoice", () => {
  it("takes the only break, a picked break, and refuses an unpicked multi-break line", () => {
    const missing = planQuoteInvoice(lines, [], null);
    expect(missing).toEqual({
      ok: false,
      error: "Pick the quantity ordered for SPC-2: quoted at more than one quantity",
      missing: ["SPC-2"],
    });
    const plan = planQuoteInvoice(lines, [{ lineId: "b", quantity: 100 }], null);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.lines.map((l) => [l.partNumber, l.quantity, l.totalCents, l.source])).toEqual([
      ["BRK-1", 50, 60_000, "only-break"],
      ["SPC-2", 100, 40_000, "picked"],
    ]);
    expect(plan.totalCents).toBe(100_000);
  });

  it("never prices a quantity that was not quoted", () => {
    const plan = planQuoteInvoice(lines, [{ lineId: "b", quantity: 50 }], null);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.error).toContain("not quoted at a quantity of 50");
  });

  it("follows the online acceptance, leaves off what was not ordered, and lets a pick override", () => {
    const accepted = [{ lineId: "b", quantity: 10 }];
    const plan = planQuoteInvoice(lines, [], accepted);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.lines.map((l) => [l.partNumber, l.quantity, l.source])).toEqual([
      ["SPC-2", 10, "accepted"],
    ]);
    expect(plan.leftOff).toEqual(["BRK-1"]);
    const both = planQuoteInvoice(lines, [{ lineId: "a", quantity: 50 }], accepted);
    expect(both.ok && both.lines.length).toBe(2);
  });

  it("refuses an empty invoice, an unknown or doubled line, an unpriced line and a total that does not add up", () => {
    expect(
      planQuoteInvoice(
        lines,
        [
          { lineId: "a", quantity: 0 },
          { lineId: "b", quantity: 0 },
        ],
        null,
      ).ok,
    ).toBe(false);
    expect(planQuoteInvoice(lines, [{ lineId: "zz", quantity: 1 }], null).ok).toBe(false);
    expect(
      planQuoteInvoice(
        lines,
        [
          { lineId: "a", quantity: 50 },
          { lineId: "a", quantity: 50 },
        ],
        null,
      ).ok,
    ).toBe(false);
    const unpriced: InvoiceableLine[] = [
      { ...(lines[0] as InvoiceableLine), id: "u", breaks: null },
    ];
    expect(planQuoteInvoice(unpriced, [], null)).toMatchObject({
      ok: false,
      error: expect.stringContaining("has no price"),
    });
    const odd: InvoiceableLine[] = [
      {
        ...(lines[0] as InvoiceableLine),
        id: "o",
        breaks: [{ quantity: 3, unitPriceCents: 100, totalCents: 301 }],
      },
    ];
    expect(planQuoteInvoice(odd, [], null).ok).toBe(false);
  });
});

describe("what the invoice says", () => {
  it("numbers, describes and notes the quote the way the PDF does", () => {
    expect(qboDocNumber(1001)).toBe("Q1001");
    expect(qboDocNumber(1001, 2)).toBe("Q1001-R2");
    expect(qboDocNumber(123456789012345, 99).length).toBeLessThanOrEqual(21);
    expect(invoiceLineDescription(lines[0] as InvoiceableLine)).toBe("BRK-1 Rev C, Bracket");
    expect(invoiceLineDescription(lines[1] as InvoiceableLine)).toBe("SPC-2");
    expect(invoiceMemo({ quoteNumber: 1001, revNumber: 2, poNumber: " 4500 123 " })).toBe(
      "Your PO 4500 123. Per our quote Q-1001 Rev 2.",
    );
    expect(invoiceMemo({ quoteNumber: 1001, revNumber: 1, poNumber: null })).toBe(
      "Per our quote Q-1001.",
    );
    expect(
      invoiceMemo({
        quoteNumber: 1001,
        revNumber: 2,
        poNumber: "4500123",
        workOrderNumber: "1042",
      }),
    ).toBe("Your PO 4500123. Work order 1042. Per our quote Q-1001 Rev 2.");
    expect(
      invoiceMemo({
        quoteNumber: 1007,
        revNumber: 1,
        poNumber: null,
        workOrderNumber: " WO  24-117 ",
      }),
    ).toBe("Work order WO 24-117. Per our quote Q-1007.");
    expect(
      invoiceMemo({ quoteNumber: 1007, revNumber: 1, poNumber: null, workOrderNumber: null }),
    ).toBe("Per our quote Q-1007.");
  });

  it("sends only into books kept in the shop's currency", () => {
    expect(currencyMismatch("USD", "USD")).toBeNull();
    expect(currencyMismatch("USD", undefined)).toBeNull();
    expect(currencyMismatch("EUR", undefined)).toContain("did not say its home currency");
    expect(currencyMismatch("EUR", "USD")).toContain("keeps its books in USD");
  });
});

describe("invoiceImportCsv (QuickBooks Online's invoice import)", () => {
  it("writes one row per billed line, repeating the invoice's number, customer and dates", () => {
    const plan = planQuoteInvoice(lines, [{ lineId: "b", quantity: 100 }], null);
    if (!plan.ok) throw new Error(plan.error);
    const csv = invoiceImportCsv({
      docNumber: "Q1001-R2",
      customer: "  Example,  Robotics LLC ",
      invoiceDay: "2026-11-28",
      dueDays: 30,
      memo: 'Your PO 4500-"7". Per our quote Q-1001 Rev 2.',
      itemName: "Machined parts",
      lines: plan.lines,
    });
    expect(csv.split("\r\n")).toEqual([
      INVOICE_CSV_HEADER.join(","),
      'Q1001-R2,"Example, Robotics LLC",11/28/2026,12/28/2026,Machined parts,"BRK-1 Rev C, Bracket",50,12.00,600.00,"Your PO 4500-""7"". Per our quote Q-1001 Rev 2."',
      'Q1001-R2,"Example, Robotics LLC",11/28/2026,12/28/2026,Machined parts,SPC-2,100,4.00,400.00,"Your PO 4500-""7"". Per our quote Q-1001 Rev 2."',
      "",
    ]);
  });

  it("crosses month and year ends for the due date, and keeps cents exact", () => {
    const csv = invoiceImportCsv({
      docNumber: "Q7",
      customer: "Acme",
      invoiceDay: "2026-12-15",
      dueDays: 45,
      memo: "Per our quote Q-7.",
      itemName: "Machined parts",
      lines: [{ description: "X", quantity: 3, unitPriceCents: 1_234_507, totalCents: 3_703_521 }],
    });
    expect(csv.split("\r\n")[1]).toBe(
      "Q7,Acme,12/15/2026,01/29/2027,Machined parts,X,3,12345.07,37035.21,Per our quote Q-7.",
    );
  });

  it("carries a price each to the tenth of a cent as a three-decimal rate, and refuses one that does not add up", () => {
    const clip: InvoiceableLine = {
      id: "c",
      partNumber: "CLIP-1",
      revision: null,
      description: null,
      breaks: [{ quantity: 10_000, unitPriceCents: 16, unitPriceMills: 153, totalCents: 153_000 }],
    };
    const plan = planQuoteInvoice([clip], [], null);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.lines[0]).toMatchObject({ unitPriceMills: 153, totalCents: 153_000 });
    const csv = invoiceImportCsv({
      docNumber: "Q8",
      customer: "Acme",
      invoiceDay: "2026-12-01",
      dueDays: 30,
      memo: "Per our quote Q-8.",
      itemName: "Stampings",
      lines: plan.lines,
    });
    expect(csv.split("\r\n")[1]).toBe(
      "Q8,Acme,12/01/2026,12/31/2026,Stampings,CLIP-1,10000,0.153,1530.00,Per our quote Q-8.",
    );
    const off = planQuoteInvoice(
      [
        {
          ...clip,
          breaks: [
            { quantity: 10_000, unitPriceCents: 16, unitPriceMills: 153, totalCents: 160_000 },
          ],
        },
      ],
      [],
      null,
    );
    expect(off.ok).toBe(false);
  });

  it("makes a formula-looking cell inert, and refuses what QuickBooks would not take", () => {
    const base = {
      docNumber: "Q8",
      customer: "=HYPERLINK(1)",
      invoiceDay: "2026-11-28",
      dueDays: 0,
      memo: "m",
      itemName: "Machined parts",
      lines: [{ description: "@x", quantity: 1, unitPriceCents: 5, totalCents: 5 }],
    };
    const row = invoiceImportCsv(base).split("\r\n")[1];
    expect(row).toBe("Q8,'=HYPERLINK(1),11/28/2026,11/28/2026,Machined parts,'@x,1,0.05,0.05,m");
    expect(() => invoiceImportCsv({ ...base, lines: [] })).toThrow(/needs a line/);
    expect(() =>
      invoiceImportCsv({
        ...base,
        lines: [{ description: "x", quantity: 2, unitPriceCents: 5, totalCents: 11 }],
      }),
    ).toThrow(/quantity times its rate/);
    expect(() =>
      invoiceImportCsv({
        ...base,
        lines: [{ description: "x", quantity: 1, unitPriceCents: -5, totalCents: -5 }],
      }),
    ).toThrow(/positive/);
    expect(() => invoiceImportCsv({ ...base, customer: "   " })).toThrow(/customer/);
    expect(() => invoiceImportCsv({ ...base, dueDays: 400 })).toThrow(/0 to 365/);
    expect(() => invoiceImportCsv({ ...base, invoiceDay: "11/28/2026" })).toThrow(/calendar day/);
    expect(() => invoiceImportCsv({ ...base, dueDays: -1 })).toThrow(/0 to 365/);
    expect(() => invoiceImportCsv({ ...base, dueDays: 1.5 })).toThrow(/0 to 365/);
  });

  it("bills a no-charge line at 0.00 (a free first article), not refused", () => {
    const csv = invoiceImportCsv({
      docNumber: "Q9",
      customer: "Acme",
      invoiceDay: "2026-11-28",
      dueDays: 30,
      memo: "m",
      itemName: "Machined parts",
      lines: [{ description: "FAI", quantity: 1, unitPriceCents: 0, totalCents: 0 }],
    });
    expect(csv.split("\r\n")[1]).toBe(
      "Q9,Acme,11/28/2026,12/28/2026,Machined parts,FAI,1,0.00,0.00,m",
    );
  });

  it("refuses a day the calendar does not have (never a 02/30 invoice date)", () => {
    expect(usDate("2026-02-28")).toBe("02/28/2026");
    expect(usDate("2028-02-29")).toBe("02/29/2028");
    for (const bad of [
      "2026-02-29",
      "2026-02-30",
      "2026-04-31",
      "2026-13-01",
      "2026-00-10",
      "2026-01-00",
    ]) {
      expect(() => usDate(bad)).toThrow(/calendar day/);
    }
  });
});

describe("dueDaysFromTerms", () => {
  it("reads Net N from the quote terms, else 30", () => {
    expect(dueDaysFromTerms("Payment terms: Net 45. FOB origin.")).toBe(45);
    expect(dueDaysFromTerms("net-15")).toBe(15);
    expect(dueDaysFromTerms("NET10")).toBe(10);
    expect(dueDaysFromTerms("Net 0")).toBe(0);
    expect(dueDaysFromTerms("Net 365")).toBe(365);
    expect(dueDaysFromTerms("Net 366")).toBe(30);
    expect(dueDaysFromTerms(null)).toBe(30);
    expect(dueDaysFromTerms("Net 900")).toBe(30);
    expect(dueDaysFromTerms("Internet 5")).toBe(30);
  });
  it("reads due on receipt, COD and cash in advance as 0 days", () => {
    expect(dueDaysFromTerms("Due on receipt")).toBe(0);
    expect(dueDaysFromTerms("Payment due upon receipt of invoice.")).toBe(0);
    expect(dueDaysFromTerms("COD")).toBe(0);
    expect(dueDaysFromTerms("Terms: C.O.D. FOB origin")).toBe(0);
    expect(dueDaysFromTerms("Cash in advance for first orders")).toBe(0);
    // A Net N wins over a receipt phrase about something else, and a word that merely contains
    // "cod" is not COD.
    expect(dueDaysFromTerms("Net 30; samples due on receipt")).toBe(30);
    expect(dueDaysFromTerms("Barcode labels included")).toBe(30);
    expect(dueDaysFromTerms("Encoder housing")).toBe(30);
  });
  it("formats US dates", () => {
    expect(usDate("2027-01-05")).toBe("01/05/2027");
  });
});

describe("invoicesImportCsv (several invoices in one import file)", () => {
  const one = {
    docNumber: "Q1001",
    customer: "Acme",
    invoiceDay: "2026-11-30",
    dueDays: 30,
    memo: "Per our quote Q-1001.",
    itemName: "Machined parts",
    lines: [{ description: "X", quantity: 2, unitPriceCents: 500, totalCents: 1000 }],
  };
  const two = {
    ...one,
    docNumber: "Q1002",
    customer: "Northwind Fab",
    dueDays: 15,
    memo: "Your PO 88. Per our quote Q-1002.",
    lines: [
      { description: "Y", quantity: 1, unitPriceCents: 4200, totalCents: 4200 },
      { description: "Z", quantity: 10, unitPriceCents: 150, totalCents: 1500 },
    ],
  };

  it("writes the header once, then each invoice's rows with its own number, customer and dates", () => {
    expect(invoicesImportCsv([one, two]).split("\r\n")).toEqual([
      INVOICE_CSV_HEADER.join(","),
      "Q1001,Acme,11/30/2026,12/30/2026,Machined parts,X,2,5.00,10.00,Per our quote Q-1001.",
      "Q1002,Northwind Fab,11/30/2026,12/15/2026,Machined parts,Y,1,42.00,42.00,Your PO 88. Per our quote Q-1002.",
      "Q1002,Northwind Fab,11/30/2026,12/15/2026,Machined parts,Z,10,1.50,15.00,Your PO 88. Per our quote Q-1002.",
      "",
    ]);
    // One invoice is the single-invoice file.
    expect(invoicesImportCsv([one])).toBe(invoiceImportCsv(one));
  });

  it("refuses an empty file, a number twice, and QuickBooks' 100-invoice and 1,000-row limits", () => {
    expect(() => invoicesImportCsv([])).toThrow(/needs an invoice/);
    expect(() => invoicesImportCsv([one, { ...one, customer: "Other" }])).toThrow(
      /Q1001 is in the file twice/,
    );
    const many = Array.from({ length: QBO_IMPORT_MAX_INVOICES + 1 }, (_, i) => ({
      ...one,
      docNumber: `Q${3000 + i}`,
    }));
    expect(() => invoicesImportCsv(many)).toThrow(/at most 100 invoices/);
    expect(() => invoicesImportCsv(many.slice(0, QBO_IMPORT_MAX_INVOICES))).not.toThrow();
    const line = one.lines[0];
    if (!line) throw new Error("no line");
    const wide = Array.from({ length: 11 }, (_, i) => ({
      ...one,
      docNumber: `Q${4000 + i}`,
      lines: Array.from({ length: 91 }, () => line),
    }));
    expect(wide.reduce((n, w) => n + w.lines.length, 0)).toBeGreaterThan(QBO_IMPORT_MAX_ROWS);
    expect(() => invoicesImportCsv(wide)).toThrow(/at most 1000 rows/);
  });
});

describe("a partial shipment's invoice", () => {
  it("bills the pieces shipped at the ordered break's price, never another break's", () => {
    // 100 ordered at $4.00; 60 ship now. The 10-piece break ($9.00) is not the price on the PO.
    const plan = planQuoteInvoice(
      lines,
      [
        { lineId: "a", quantity: 50 },
        { lineId: "b", quantity: 100, shipped: 60 },
      ],
      null,
    );
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.partial).toBe(true);
    const spc = plan.lines[1];
    expect(spc).toMatchObject({
      quantity: 60,
      unitPriceCents: 400,
      totalCents: 24_000,
      ordered: 100,
      description: "SPC-2 (60 of 100 ordered)",
    });
    expect(plan.lines[0]).not.toHaveProperty("ordered");
    expect(plan.totalCents).toBe(60_000 + 24_000);
    // The rows the files write still add up: amount = quantity × rate.
    const csv = invoiceImportCsv({
      docNumber: qboDocNumber(1001, 1, 2),
      customer: "Example Robotics",
      invoiceDay: "2026-12-03",
      dueDays: 30,
      memo: invoiceMemo({ quoteNumber: 1001, revNumber: 1, poNumber: "PO-1", shipment: 2 }),
      itemName: "Machined parts",
      lines: plan.lines,
    });
    expect(csv).toContain(
      "Q1001-S2,Example Robotics,12/03/2026,01/02/2027,Machined parts,SPC-2 (60 of 100 ordered),60,4.00,240.00,Your PO PO-1. Shipment 2. Per our quote Q-1001.",
    );
  });

  it("is a whole-order invoice when every piece ships", () => {
    const plan = planQuoteInvoice(lines, [{ lineId: "b", quantity: 100, shipped: 100 }], null);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.partial).toBe(false);
    expect(plan.lines[1]).toMatchObject({ quantity: 100, totalCents: 40_000 });
    expect(plan.lines[1]).not.toHaveProperty("ordered");
  });

  it("refuses more than ordered, and none", () => {
    const over = planQuoteInvoice(lines, [{ lineId: "b", quantity: 100, shipped: 101 }], null);
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.error).toContain("101 shipped is more than the 100 ordered");
    const none = planQuoteInvoice(lines, [{ lineId: "b", quantity: 100, shipped: 0 }], null);
    expect(none.ok).toBe(false);
  });

  it("refuses a count whose amount is a fraction of a cent, naming the counts that work", () => {
    // $0.153 each: 7 pieces is $1.071, 10 pieces is $1.53.
    const mills: InvoiceableLine[] = [
      {
        id: "m",
        partNumber: "WSH-9",
        revision: null,
        description: null,
        breaks: [{ quantity: 1000, unitPriceCents: 15, unitPriceMills: 153, totalCents: 15_300 }],
      },
    ];
    const odd = planQuoteInvoice(mills, [{ lineId: "m", quantity: 1000, shipped: 7 }], null);
    expect(odd.ok).toBe(false);
    if (!odd.ok)
      expect(odd.error).toBe(
        "WSH-9: 7 at the quoted price comes to a fraction of a cent; bill a multiple of 10 pieces",
      );
    const ten = planQuoteInvoice(mills, [{ lineId: "m", quantity: 1000, shipped: 400 }], null);
    if (!ten.ok) throw new Error(ten.error);
    expect(ten.lines[0]).toMatchObject({ quantity: 400, unitPriceMills: 153, totalCents: 6120 });
  });

  it("steps by the counts that give whole cents", () => {
    expect([null, 1530, 155, 152, 153].map(wholeCentStep)).toEqual([1, 1, 2, 5, 10]);
    for (const m of [151, 152, 155, 157, 1999]) {
      const step = wholeCentStep(m);
      expect((m * step) % 10).toBe(0);
      for (let n = 1; n < step; n++) expect((m * n) % 10).not.toBe(0);
    }
  });

  it("numbers each shipment's invoice and says so on it", () => {
    expect(qboDocNumber(1001, 1, 1)).toBe("Q1001-S1");
    expect(qboDocNumber(1001, 3, 12)).toBe("Q1001-R3-S12");
    expect(qboDocNumber(123456789012345, 99, 99).length).toBeLessThanOrEqual(21);
    expect(qboDocNumber(123456789012345, 99, 99).endsWith("-S99")).toBe(true);
    expect(invoiceMemo({ quoteNumber: 1001, revNumber: 1, poNumber: null, shipment: 3 })).toBe(
      "Shipment 3. Per our quote Q-1001.",
    );
  });
});
