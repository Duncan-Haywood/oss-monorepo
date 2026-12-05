import { describe, expect, it } from "vitest";
import { caRefKey, parseCaClause, parseCaSource, parseEffective, planCaImport } from "./ca-import";
import { correctiveActionLogCsv } from "./internal-audits";

const TODAY = "2026-11-30";

describe("cell readers", () => {
  it("reads where the problem came from", () => {
    expect(parseCaSource("Internal audit")).toBe("internal_audit");
    expect(parseCaSource("Customer or registrar audit")).toBe("external_audit");
    expect(parseCaSource("Registrar surveillance")).toBe("external_audit");
    expect(parseCaSource("Customer complaint")).toBe("customer_complaint");
    expect(parseCaSource("RMA 2231")).toBe("customer_return");
    expect(parseCaSource("SCAR to vendor")).toBe("supplier");
    expect(parseCaSource("Internal NCR")).toBe("process");
    expect(parseCaSource("Other")).toBe("other");
    expect(parseCaSource("Tuesday")).toBeNull();
  });

  it("reads clauses in the workspace's list only", () => {
    expect(parseCaClause("10.2")).toBe("iso9001-10.2");
    expect(parseCaClause("ISO 9001 8.7")).toBe("iso9001-8.7");
    expect(parseCaClause("Cl. 7.1.5")).toBe("iso9001-7.1.5");
    expect(parseCaClause("99.9")).toBeNull();
    expect(parseCaClause("n/a")).toBeNull();
  });

  it("reads yes and no, and nothing else", () => {
    expect(parseEffective("Yes")).toBe(true);
    expect(parseEffective("N")).toBe(false);
    expect(parseEffective("Not effective")).toBe(false);
    expect(parseEffective("maybe")).toBeNull();
  });

  it("matches CAR numbers loosely", () => {
    expect(caRefKey("CAR 23-5")).toBe(caRefKey("car-23 5"));
  });
});

const LOG = [
  "CAR #,Date opened,Source,Clause,Problem description,Containment,Root cause,Corrective action,Owner,Due date,Date completed,Effective,Verified by,Date verified,Status",
  // A closed CAR: done, checked effective, no "what was checked" column.
  "CAR-101,2026-03-02,Customer complaint,8.7,Burrs on 40 brackets,Sorted stock,No deburr step on traveler,Added deburr op 30,Pat Lee,2026-03-30,2026-03-20,Yes,Sam,2026-06-20,Closed",
  // Done date with no root cause: comes in at Find the cause.
  "CAR-102,2026-05-01,Internal audit,7.1.5,Caliper overdue,,,,Robin,2026-06-01,2026-05-20,,,,Open",
  // Says closed, no date.
  "CAR-103,2026-06-01,Supplier,,Wrong cert,,,,,,,,,,Closed",
  // No date raised: left out.
  "CAR-104,,Other,,Something,,,,,,,,,,",
  // Same number twice.
  "car 101,2026-07-01,Other,,Duplicate,,,,,,,,,,",
  // A check before the action was done.
  ",2026-08-01,Tuesday,,Scratched faces,,Clamp pads worn,New pads,,,2026-08-10,No,,2026-08-05,",
].join("\n");

describe("planCaImport", () => {
  const plan = planCaImport(LOG, TODAY);
  const byLine = (line: number) => plan.rows.find((r) => r.line === line);

  it("finds the columns", () => {
    expect(plan.columns.ref).toBe("CAR #");
    expect(plan.columns.raisedOn).toBe("Date opened");
    expect(plan.columns.nonconformity).toBe("Problem description");
    expect(plan.columns.verifiedOn).toBe("Date verified");
    expect(plan.columns.verifiedBy).toBe("Verified by");
    expect(plan.columns.completedOn).toBe("Date completed");
    expect(plan.columns.dueOn).toBe("Due date");
    expect(plan.columns.owner).toBe("Owner");
  });

  it("keeps a closed action closed, saying in words that the check is not described", () => {
    const r = byLine(2);
    expect(r?.ref).toBe("CAR-101");
    expect(r?.fields).toMatchObject({
      source: "customer_complaint",
      clauseId: "iso9001-8.7",
      completedOn: "2026-03-20",
      verifiedOn: "2026-06-20",
      verifiedByName: "Sam",
      effective: true,
      closedOn: "2026-06-20",
    });
    expect(r?.fields.verificationNotes).toMatch(/did not say what was checked/);
    expect(r?.ownerCell).toBe("Pat Lee");
  });

  it("never records an action done without its root cause", () => {
    const r = byLine(3);
    expect(r?.fields.completedOn).toBeNull();
    expect(plan.issues.some((i) => i.line === 3 && /no root cause/.test(i.message))).toBe(true);
  });

  it("does not read a closed status without a date", () => {
    expect(byLine(4)?.fields.closedOn).toBeNull();
    expect(plan.issues.some((i) => i.line === 4 && /status says closed/.test(i.message))).toBe(
      true,
    );
  });

  it("leaves out rows with no date raised and repeated numbers", () => {
    expect(byLine(5)).toBeUndefined();
    expect(byLine(6)).toBeUndefined();
    expect(
      plan.issues.some((i) => i.line === 6 && /same CAR number as line 2/.test(i.message)),
    ).toBe(true);
  });

  it("refuses a check dated before the action, and defaults an unknown source to Other", () => {
    const r = byLine(7);
    expect(r?.fields.completedOn).toBe("2026-08-10");
    expect(r?.fields.verifiedOn).toBeNull();
    expect(r?.fields.effective).toBeNull();
    expect(r?.fields.verifyDueOn).toBe("2026-11-08");
    expect(r?.sourceFrom).toBe("default");
  });

  it("refuses future dates raised", () => {
    const p = planCaImport("Raised on,Nonconformity\n2027-01-01,Later", TODAY);
    expect(p.rows).toHaveLength(0);
    expect(p.issues.some((i) => /future/.test(i.message))).toBe(true);
  });

  it("says what is missing when there is no header", () => {
    const p = planCaImport("a,b\n1,2", TODAY);
    expect(p.issues[0]?.message).toMatch(/No header row/);
  });

  it("reads the log's own export back as the same records", () => {
    const base = {
      id: "x",
      containment: "Held stock",
      clauseId: "iso9001-10.2",
      verifyDueOn: null,
      verifiedOn: null,
      effective: null,
      closedOn: null,
      verificationNotes: "",
      dueOn: "2026-12-15",
      completedOn: null,
      ownerUserId: "u1",
    };
    const csv = correctiveActionLogCsv(
      [
        {
          ...base,
          ref: "CA-0001",
          source: "internal_audit",
          nonconformity: "=SUM(A1) looks like a formula",
          rootCause: "",
          action: "",
          raisedOn: "2026-10-01",
        },
        {
          ...base,
          ref: "CA-0002",
          source: "supplier",
          nonconformity: "Plating thin",
          rootCause: "Bath out of spec",
          action: "Bath checks daily",
          raisedOn: "2026-09-01",
          completedOn: "2026-09-10",
          verifyDueOn: "2026-10-10",
          verifiedOn: "2026-10-12",
          effective: true,
          closedOn: "2026-10-12",
          verificationNotes: "Three lots measured",
        },
      ],
      () => "Pat",
      (id) => id.replace("iso9001-", ""),
    );
    const p = planCaImport(csv, TODAY);
    expect(p.issues).toEqual([]);
    expect(p.rows.map((r) => r.ref)).toEqual(["CA-0001", "CA-0002"]);
    expect(p.rows[0]?.fields.nonconformity).toBe("=SUM(A1) looks like a formula");
    expect(p.rows[0]?.fields).toMatchObject({
      source: "internal_audit",
      clauseId: "iso9001-10.2",
      containment: "Held stock",
      dueOn: "2026-12-15",
    });
    expect(p.rows[1]?.fields).toMatchObject({
      source: "supplier",
      rootCause: "Bath out of spec",
      action: "Bath checks daily",
      completedOn: "2026-09-10",
      verifyDueOn: "2026-10-10",
      verifiedOn: "2026-10-12",
      effective: true,
      closedOn: "2026-10-12",
      verificationNotes: "Three lots measured",
    });
    expect(p.rows[1]?.ownerCell).toBe("Pat");
  });
});
