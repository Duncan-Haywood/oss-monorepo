import { describe, expect, it } from "vitest";
import { parseReceiptResult, planReceiptImport, receiptKey } from "./receipts-import";
import { receiptsCsv } from "./supplier-receipts";

const TODAY = "2026-12-01";

describe("result cell", () => {
  it("reads accepted and rejected, and nothing else", () => {
    expect(parseReceiptResult("Accept")).toBe("accepted");
    expect(parseReceiptResult("PASS")).toBe("accepted");
    expect(parseReceiptResult("A")).toBe("accepted");
    expect(parseReceiptResult("Reject")).toBe("rejected");
    expect(parseReceiptResult("RTV")).toBe("rejected");
    expect(parseReceiptResult("Returned to vendor")).toBe("rejected");
    expect(parseReceiptResult("On hold")).toBe("rejected");
    expect(parseReceiptResult("Open")).toBeNull();
    expect(parseReceiptResult("")).toBeNull();
  });
});

describe("planReceiptImport", () => {
  it("reads a typical receiving log, with a title row above the header", () => {
    const csv = [
      "Receiving log 2026,,,,,,,",
      "Date Rec'd,Vendor,PO #,Part Number,Description,Due Date,Qty Rec'd,Qty Rejected,NCR #,Comments",
      "11/03/2026,Acme Metals,PO 1042,6061-T6,1.5 in bar,10/31/2026,40,0,,",
      "11/05/2026,Bright Anodize,PO 1050,7731-02,anodize,11/10/2026,120,6,NCR-0012,6 with runs",
      "11/07/2026,Acme Metals,PO 1061,,4140 plate,,2,-,,no due date",
    ].join("\n");
    const plan = planReceiptImport(csv, TODAY);
    expect(plan.columns).toMatchObject({
      receivedOn: "Date Rec'd",
      supplier: "Vendor",
      poRef: "PO #",
      item: "Part Number",
      description: "Description",
      dueOn: "Due Date",
      quantity: "Qty Rec'd",
      rejectedQty: "Qty Rejected",
      ncrRef: "NCR #",
      notes: "Comments",
    });
    expect(plan.issues).toEqual([]);
    expect(plan.rows).toHaveLength(3);
    expect(plan.rows[0]).toMatchObject({
      line: 3,
      supplierName: "Acme Metals",
      poRef: "PO 1042",
      item: "6061-T6, 1.5 in bar",
      dueOn: "2026-10-31",
      receivedOn: "2026-11-03",
      quantity: 40,
      rejectedQty: 0,
    });
    expect(plan.rows[1]).toMatchObject({
      rejectedQty: 6,
      ncrRef: "NCR-0012",
      notes: "6 with runs",
    });
    expect(plan.rows[2]).toMatchObject({ item: "4140 plate", dueOn: null, rejectedQty: 0 });
  });

  it("works rejected out from accepted, and refuses more accepted than received", () => {
    const csv = [
      "Received,Supplier,Qty,Accepted",
      "2026-11-01,Acme,10,8",
      "2026-11-02,Acme,10,12",
      "2026-11-03,Acme,10,",
    ].join("\n");
    const plan = planReceiptImport(csv, TODAY);
    expect(plan.rows.map((r) => [r.rejectedQty, r.rejectedFrom])).toEqual([
      [2, "accepted"],
      [0, "none"],
    ]);
    expect(plan.issues.some((i) => i.line === 3 && /12 accepted is more/.test(i.message))).toBe(
      true,
    );
    // No promised date column: said once, at the top.
    expect(plan.issues[0]?.line).toBeNull();
    expect(plan.issues[0]?.message).toMatch(/No promised or due date column/);
  });

  it("never reads an on-time or days-late column as a record", () => {
    const csv = ["Date,Supplier,Qty,On Time?,Days late", "2026-11-01,Acme,5,Y,0"].join("\n");
    const plan = planReceiptImport(csv, TODAY);
    expect(plan.rows[0]?.dueOn).toBeNull();
    expect(plan.issues[0]?.message).toMatch(/"On Time\?" column is not read/);
  });

  it("leaves out a rejected result with no count, a future date and missing fields", () => {
    const csv = [
      "Received,Supplier,Promised,Qty,Result",
      "2026-11-01,Acme,2026-10-30,10,Reject",
      "2027-01-01,Acme,,10,Accept",
      ",Acme,,10,",
      "2026-11-01,,,10,",
      "2026-11-01,Acme,,ten,",
      "2026-11-02,Acme,soon,4,Accept",
    ].join("\n");
    const plan = planReceiptImport(csv, TODAY);
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]).toMatchObject({ line: 7, dueOn: null, quantity: 4 });
    const byLine = (n: number) => plan.issues.filter((i) => i.line === n).map((i) => i.message);
    expect(byLine(2).join()).toMatch(/result says rejected but no count/);
    expect(byLine(3).join()).toMatch(/cannot be in the future/);
    expect(byLine(4).join()).toMatch(/no date received/);
    expect(byLine(5).join()).toMatch(/no supplier/);
    expect(byLine(6).join()).toMatch(/"ten" is not a whole number/);
    expect(byLine(7).join()).toMatch(/"soon" in date promised is not a date/);
  });

  it("keeps one of two identical rows, and reads day-first dates when asked", () => {
    const csv = [
      "Received,Supplier,PO,Qty",
      "03/04/2026,Acme,PO 1,5",
      "03/04/2026, acme ,po 1,5",
    ].join("\n");
    const mdy = planReceiptImport(csv, TODAY);
    expect(mdy.rows).toHaveLength(1);
    expect(mdy.rows[0]?.receivedOn).toBe("2026-03-04");
    expect(mdy.issues.some((i) => /same delivery as line 2/.test(i.message))).toBe(true);
    expect(planReceiptImport(csv, TODAY, "dmy").rows[0]?.receivedOn).toBe("2026-04-03");
  });

  it("refuses a file with no recognisable header", () => {
    const plan = planReceiptImport("a,b,c\n1,2,3", TODAY);
    expect(plan.rows).toEqual([]);
    expect(plan.issues[0]?.message).toMatch(/No header row/);
  });

  it("reads the log's own export back in, row for row", () => {
    const rows = [
      {
        id: "a",
        supplierId: "s1",
        supplierName: "Acme Metals",
        poRef: "PO 1042",
        item: "6061-T6 bar",
        dueOn: "2026-10-31",
        receivedOn: "2026-11-03",
        quantity: 40,
        rejectedQty: 2,
        ncrRef: "NCR-0012",
        notes: "=SUM(A1) is not a formula, line\ntwo",
      },
      {
        id: "b",
        supplierId: "s2",
        supplierName: "Bright, Anodize",
        poRef: "",
        item: "",
        dueOn: null,
        receivedOn: "2026-11-20",
        quantity: 7,
        rejectedQty: 0,
        ncrRef: "",
        notes: "",
      },
    ];
    const plan = planReceiptImport(receiptsCsv(rows), TODAY);
    expect(plan.issues).toEqual([]);
    expect(plan.rows.map((r) => receiptKey(r)).sort()).toEqual(
      rows.map((r) => receiptKey(r)).sort(),
    );
    const a = plan.rows.find((r) => r.supplierName === "Acme Metals");
    expect(a).toMatchObject({
      dueOn: "2026-10-31",
      rejectedQty: 2,
      ncrRef: "NCR-0012",
      notes: "=SUM(A1) is not a formula, line\ntwo",
    });
  });
});
