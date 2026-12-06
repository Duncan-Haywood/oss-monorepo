import { describe, expect, it } from "vitest";
import {
  ncrRefKey,
  parseDisposition,
  parseNcrSource,
  parseQuantity,
  planNcrImport,
} from "./ncr-import";
import { type NcrLike, ncrCsv } from "./nonconforming";

const TODAY = "2026-11-29";

describe("cell readers", () => {
  it("reads where the parts were found", () => {
    expect(parseNcrSource("Receiving inspection (supplier material or outside process)")).toBe(
      "receiving",
    );
    expect(parseNcrSource("Incoming")).toBe("receiving");
    expect(parseNcrSource("In-process")).toBe("in_process");
    expect(parseNcrSource("First article")).toBe("in_process");
    expect(parseNcrSource("Final")).toBe("final_inspection");
    expect(parseNcrSource("Customer return (RMA 112)")).toBe("customer_return");
    expect(parseNcrSource("Other")).toBe("other");
    expect(parseNcrSource("Tuesday")).toBeNull();
    expect(parseNcrSource("")).toBeNull();
  });

  it("reads dispositions, and not a bare accept", () => {
    expect(parseDisposition("UAI")).toBe("use_as_is");
    expect(parseDisposition("Use-as-is")).toBe("use_as_is");
    expect(parseDisposition("Rework (to the drawing)")).toBe("rework");
    expect(parseDisposition("RW")).toBe("rework");
    expect(parseDisposition("Repair")).toBe("repair");
    expect(parseDisposition("Scrapped")).toBe("scrap");
    expect(parseDisposition("RTV")).toBe("return_to_supplier");
    expect(parseDisposition("Return to vendor")).toBe("return_to_supplier");
    expect(parseDisposition("Accept")).toBeNull();
    expect(parseDisposition("MRB")).toBeNull();
  });

  it("reads whole-number quantities only", () => {
    expect(parseQuantity("6")).toBe(6);
    expect(parseQuantity("6 pcs")).toBe(6);
    expect(parseQuantity("1,200")).toBe(1200);
    // Red-team 2026-12-03: "0,500" is not five hundred pieces.
    expect(parseQuantity("0,500")).toBeNull();
    expect(parseQuantity("40.0")).toBe(40);
    expect(parseQuantity("2.5")).toBeNull();
    expect(parseQuantity("some")).toBeNull();
  });

  it("matches NCR numbers loosely", () => {
    expect(ncrRefKey("NCR-0042")).toBe(ncrRefKey(" ncr 0042 "));
    expect(ncrRefKey("NCR-0042")).not.toBe(ncrRefKey("NCR-042"));
  });
});

const LOG = [
  "Shop NCR log 2026",
  "",
  "NCR #,Date,Where found,P/N,Rev,Part description,WO,Qty,Defect,Containment,Disposition,Dispositioned by,Disposition date,Re-inspected by,Re-inspection date,CAR #,Status,Date closed",
  "24-031,03/14/2026,Incoming,BRKT-114,C,Bracket,J5512,6,Bore 11.97 on 6 of 40,Tagged red,RTV,QA - Pat,03/15/2026,,,,Closed,03/20/2026",
  "24-032,3/20/2026,In process,SHAFT-9,,Shaft,J5520,2 pcs,OD undersize,Quarantined,Rework,Pat,3/21/2026,Lee,3/22/2026,CA-0001,Closed,3/23/2026",
  "24-033,3/25/2026,Final,SHAFT-9,,Shaft,J5520,1,Burr on edge,,Scrap,,,,,,Closed,3/26/2026",
  ",4/2/2026,Customer return,,,,J5530,3,Wrong thread,Recalled,,,,,,,Open,",
  "24-035,4/3/2026,Final,PLATE-2,,,J5531,,Scratched,,,,,,,,,",
].join("\n");

describe("planNcrImport", () => {
  const plan = planNcrImport(LOG, TODAY);

  it("finds the header below a title and maps the shop's column names", () => {
    expect(plan.columns).toMatchObject({
      ref: "NCR #",
      foundOn: "Date",
      source: "Where found",
      partNumber: "P/N",
      partRev: "Rev",
      jobRef: "WO",
      quantity: "Qty",
      description: "Defect",
      disposition: "Disposition",
      dispositionBy: "Dispositioned by",
      dispositionOn: "Disposition date",
      reinspectedBy: "Re-inspected by",
      reinspectedOn: "Re-inspection date",
      correctiveAction: "CAR #",
      status: "Status",
      closedOn: "Date closed",
    });
    // "Part description" is the part's name, never what is wrong with it.
    expect(plan.columns.description).toBe("Defect");
  });

  it("refuses a return to supplier that names no supplier, keeping the file's words", () => {
    const r = plan.rows.find((x) => x.ref === "24-031");
    expect(r?.fields).toMatchObject({
      foundOn: "2026-03-14",
      source: "receiving",
      partNumber: "BRKT-114",
      partRev: "C",
      jobRef: "J5512",
      disposition: null,
      closedOn: null,
    });
    expect(r?.fields.dispositionNotes).toContain("RTV, by QA - Pat, on 2026-03-15");
    expect(
      plan.issues.some((i) => /24-031: the disposition .*Name the supplier/.test(i.message)),
    ).toBe(true);
  });
});

describe("planNcrImport stages", () => {
  it("records a full rework history and the CA cell for the worker to link", () => {
    const plan = planNcrImport(LOG, TODAY);
    const r = plan.rows.find((x) => x.ref === "24-032");
    expect(r?.fields).toMatchObject({
      quantity: 2,
      disposition: "rework",
      dispositionBy: "Pat",
      dispositionOn: "2026-03-21",
      reinspectedOn: "2026-03-22",
      reinspectedBy: "Lee",
      closedOn: "2026-03-23",
      dispositionNotes: "",
    });
    expect(r?.correctiveActionCell).toBe("CA-0001");
  });

  it("brings a disposition with no one who decided it in as awaiting disposition", () => {
    const plan = planNcrImport(LOG, TODAY);
    const r = plan.rows.find((x) => x.ref === "24-033");
    expect(r?.fields.disposition).toBeNull();
    expect(r?.fields.closedOn).toBeNull();
    expect(r?.fields.dispositionNotes).toContain("Disposition in the imported log: Scrap");
    expect(plan.issues.some((i) => i.line === 6 && /awaiting disposition/.test(i.message))).toBe(
      true,
    );
    expect(plan.issues.some((i) => i.line === 6 && /comes in open/.test(i.message))).toBe(true);
  });

  it("numbers nothing itself, leaves out rows missing the finding, and says why", () => {
    const plan = planNcrImport(LOG, TODAY);
    const unnumbered = plan.rows.find((x) => x.line === 7);
    expect(unnumbered?.ref).toBe("");
    expect(unnumbered?.fields.source).toBe("customer_return");
    expect(plan.rows.some((x) => x.ref === "24-035")).toBe(false);
    expect(plan.issues.find((i) => i.line === 8)?.message).toMatch(/no a quantity/);
  });

  it("refuses future dates and dates out of order as the form does", () => {
    const csv = [
      "NCR,Found on,Part number,Quantity,Description,Disposition,Disposition by,Disposition on",
      "A1,2027-01-01,P1,1,Bad,,,",
      "A2,2026-05-02,P1,1,Bad,Scrap,Pat,2026-05-01",
    ].join("\n");
    const plan = planNcrImport(csv, TODAY);
    expect(plan.rows.map((r) => r.ref)).toEqual(["A2"]);
    expect(plan.rows[0]?.fields.disposition).toBeNull();
    expect(plan.issues.find((i) => i.line === 2)?.message).toMatch(/future/);
    expect(plan.issues.find((i) => i.line === 3)?.message).toMatch(/before the found date/);
  });

  it("keeps the first of two rows with the same number", () => {
    const csv = [
      "NCR,Found on,Part number,Quantity,Description",
      "NCR-7,2026-05-02,P1,1,Bad",
      "ncr 7,2026-05-03,P2,1,Worse",
    ].join("\n");
    const plan = planNcrImport(csv, TODAY);
    expect(plan.rows).toHaveLength(1);
    expect(plan.issues.some((i) => /same NCR number as line 2/.test(i.message))).toBe(true);
  });

  it("reads day-first dates when the file shows them", () => {
    const csv = [
      "NCR,Date raised,Part number,Quantity,Description",
      "B1,25/03/2026,P1,1,Bad",
      "B2,04/03/2026,P1,1,Bad",
    ].join("\n");
    const plan = planNcrImport(csv, TODAY);
    expect(plan.dates.order).toBe("dmy");
    expect(plan.rows.map((r) => r.fields.foundOn)).toEqual(["2026-03-25", "2026-03-04"]);
  });

  it("says when there is no header it can use", () => {
    const plan = planNcrImport("a,b\n1,2", TODAY);
    expect(plan.rows).toHaveLength(0);
    expect(plan.issues[0]?.message).toMatch(/No header row/);
  });

  it("reads the log's own CSV export back with every field", () => {
    const n: NcrLike = {
      id: "x",
      ref: "NCR-0003",
      foundOn: "2026-06-01",
      source: "in_process",
      partNumber: "=HYPERLINK()",
      partRev: "B",
      jobRef: "J1",
      customer: "Acme Aero",
      supplier: "",
      quantity: 4,
      description: 'Bore "oval", 0.02 over',
      containment: "Tagged",
      disposition: "repair",
      dispositionBy: "MRB",
      dispositionOn: "2026-06-02",
      customerApproval: "Deviation D-12",
      dispositionNotes: "Sleeve per sketch",
      reinspectedOn: "2026-06-04",
      reinspectedBy: "Lee",
      closedOn: "2026-06-05",
      correctiveActionRef: "",
      costCents: 125050,
    };
    const plan = planNcrImport(ncrCsv([n]), TODAY);
    expect(plan.issues).toEqual([]);
    expect(plan.rows).toHaveLength(1);
    const { id: _id, ref, correctiveActionRef: _ca, ...fields } = n;
    expect(plan.rows[0]?.ref).toBe(ref);
    expect(plan.rows[0]?.fields).toEqual(fields);
  });
});

describe("planNcrImport edges (red team 2026-11-29)", () => {
  const HEAD = "NCR,Found on,Part number,Quantity,Description";

  it("looks for the header in the top 20 rows only", () => {
    const junk = Array.from({ length: 20 }, (_, i) => `note ${i}`);
    const at20 = planNcrImport(
      [...junk.slice(1), HEAD, "A1,2026-05-01,P1,1,Bad"].join("\n"),
      TODAY,
    );
    expect(at20.rows.map((r) => r.ref)).toEqual(["A1"]);
    const at21 = planNcrImport([...junk, HEAD, "A1,2026-05-01,P1,1,Bad"].join("\n"), TODAY);
    expect(at21.rows).toHaveLength(0);
    expect(at21.issues[0]?.message).toMatch(/No header row/);
  });

  it("reads where-found from the first column without warning it is missing", () => {
    const plan = planNcrImport(
      [
        "Where found,NCR,Found on,Part number,Quantity,Description",
        "Final,A1,2026-05-01,P1,1,Bad",
      ].join("\n"),
      TODAY,
    );
    expect(plan.columns.source).toBe("Where found");
    expect(plan.rows[0]?.fields.source).toBe("final_inspection");
    expect(plan.issues.some((i) => /No column says where/.test(i.message))).toBe(false);
  });

  it("takes a cell of exactly the limit without a note, and clips one over it once", () => {
    const exact = "x".repeat(200);
    const over = "y".repeat(201);
    const csv = [
      `${HEAD},Customer,Disposition,Disposition by,Disposition on,Customer approval`,
      `A1,2026-05-01,P1,1,Bad,${exact},Scrap,Pat,2026-05-02,${over}`,
    ].join("\n");
    const plan = planNcrImport(csv, TODAY);
    expect(plan.rows[0]?.fields.customer).toBe(exact);
    expect(plan.rows[0]?.fields.customerApproval).toBe("y".repeat(200));
    const lineIssues = plan.issues.filter((i) => i.line === 2).map((i) => i.message);
    expect(lineIssues).toEqual([
      "A1: the customer approval is over 200 characters; the first 200 are imported.",
    ]);
  });

  it("keeps who decided an unreadable disposition, and when, in the notes", () => {
    const csv = [
      `${HEAD},Disposition,Disposition by,Disposition on`,
      "A1,2026-05-01,P1,1,Bad,MRB hold,Pat,2026-05-02",
    ].join("\n");
    const plan = planNcrImport(csv, TODAY);
    expect(plan.rows[0]?.fields.disposition).toBeNull();
    expect(plan.rows[0]?.fields.dispositionNotes).toBe(
      "Disposition in the imported log: MRB hold, by Pat, on 2026-05-02.",
    );
  });
});

describe("planNcrImport edges (second red team run, 2026-11-29)", () => {
  const HEAD = "NCR,Found on,Part number,Quantity,Description";

  it("looks for the header in the top 20 rows only", () => {
    const junk = Array.from({ length: 20 }, (_, i) => `note ${i}`);
    const plan = planNcrImport([...junk, HEAD, "A1,2026-05-02,P1,1,Bad"].join("\n"), TODAY);
    expect(plan.rows).toHaveLength(0);
    expect(plan.issues[0]?.message).toMatch(/No header row/);
    const near = planNcrImport(
      [...junk.slice(1), HEAD, "A1,2026-05-02,P1,1,Bad"].join("\n"),
      TODAY,
    );
    expect(near.rows).toHaveLength(1);
  });

  it("does not read a numbered column such as Date 2 as the found date", () => {
    const csv = [
      "NCR,Date 2,Found on,Part number,Quantity,Description",
      "A1,2026-05-09,2026-05-02,P1,1,Bad",
    ].join("\n");
    const plan = planNcrImport(csv, TODAY);
    expect(plan.columns.foundOn).toBe("Found on");
    expect(plan.rows[0]?.fields.foundOn).toBe("2026-05-02");
  });

  it("reads the date order from the rows under the header, not a title above it", () => {
    const csv = [
      "Printed,25/11/2026",
      "NCR,Found on,Part number,Quantity,Description",
      "A1,03/04/2026,P1,1,Bad",
    ].join("\n");
    const plan = planNcrImport(csv, TODAY);
    expect(plan.dates.order).toBe("mdy");
    expect(plan.rows[0]?.fields.foundOn).toBe("2026-03-04");
  });

  it("keeps a re-inspection with no date as text and says so for rework", () => {
    const csv = [
      `${HEAD},Disposition,Disposition by,Disposition on,Re-inspected by,Re-inspection date`,
      "A1,2026-05-02,P1,1,Bad,Rework,Pat,2026-05-03,Lee,",
      "A2,2026-05-02,P1,1,Bad,Scrap,Pat,2026-05-03,Lee,",
    ].join("\n");
    const plan = planNcrImport(csv, TODAY);
    const [a1, a2] = plan.rows;
    expect(a1?.fields).toMatchObject({
      disposition: "rework",
      reinspectedBy: "",
      reinspectedOn: null,
    });
    expect(a1?.fields.dispositionNotes).toContain(
      "Re-inspection in the imported log: no date, by Lee.",
    );
    expect(
      plan.issues.some((i) => i.line === 2 && /re-inspection is not recorded/.test(i.message)),
    ).toBe(true);
    // A scrapped part is not re-inspected: the words are kept, and nothing is asked of the shop.
    expect(a2?.fields).toMatchObject({ disposition: "scrap", reinspectedBy: "" });
    expect(plan.issues.some((i) => i.line === 3)).toBe(false);
  });

  it("imports a later row with a number whose first row was left out", () => {
    const csv = [HEAD, "NCR-7,2026-05-02,P1,,Bad", "NCR-7,2026-05-03,P1,2,Bad"].join("\n");
    const plan = planNcrImport(csv, TODAY);
    expect(plan.rows.map((r) => r.line)).toEqual([3]);
    expect(plan.issues.some((i) => /same NCR number/.test(i.message))).toBe(false);
  });

  it("says once that an over-long customer approval was cut", () => {
    const csv = [
      `${HEAD},Disposition,Disposition by,Disposition on,Customer approval`,
      `A1,2026-05-02,P1,1,Bad,Use as is,Pat,2026-05-03,${"x".repeat(250)}`,
    ].join("\n");
    const plan = planNcrImport(csv, TODAY);
    expect(plan.issues.filter((i) => /customer approval is over/.test(i.message))).toHaveLength(1);
  });

  it("calls a zero quantity what it is, not a fraction", () => {
    const plan = planNcrImport([HEAD, "A1,2026-05-02,P1,0,Bad"].join("\n"), TODAY);
    const msg = plan.issues.find((i) => i.line === 2)?.message;
    expect(msg).not.toMatch(/not a whole number/);
    expect(msg).toMatch(/at least 1/);
  });

  it("reads a disposition or where-found that carries a number", () => {
    expect(parseDisposition("RTV 2231")).toBe("return_to_supplier");
    expect(parseDisposition("Scrap #12")).toBe("scrap");
    expect(parseNcrSource("CNC2")).toBe("in_process");
    expect(parseNcrSource("Mill 3")).toBe("in_process");
  });
});

describe("planNcrImport cost column", () => {
  it("reads a cost column and notes a cell that is not an amount", () => {
    const plan = planNcrImport(
      [
        "NCR,Found on,Part number,Qty,Description,Scrap cost ($)",
        'A1,2026-05-01,P1,2,Bad bore,"$1,200.00"',
        "A2,2026-05-02,P2,1,Bad thread,about 300",
        "A3,2026-05-03,P3,1,Burr,",
        "A4,2026-05-04,P4,1,Scratch,n/a",
      ].join("\n"),
      TODAY,
    );
    expect(plan.columns.cost).toBe("Scrap cost ($)");
    expect(plan.rows.map((r) => r.fields.costCents)).toEqual([120000, null, null, null]);
    expect(plan.issues.filter((i) => i.line !== null)).toEqual([
      expect.objectContaining({
        line: 3,
        message: expect.stringMatching(/A2: "about 300" in cost/),
      }),
    ]);
  });

  it("does not read a cost centre as a cost", () => {
    const plan = planNcrImport(
      "NCR,Found on,Part number,Qty,Description,Cost center\nA1,2026-05-01,P1,2,Bad,4410",
      TODAY,
    );
    expect(plan.columns.cost).toBeNull();
    expect(plan.rows[0]?.fields.costCents).toBeNull();
  });
});
