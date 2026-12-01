import { describe, expect, it } from "vitest";
import { auditRowsIn, parseAuditClauses, parseAuditMonth, planAuditImport } from "./audit-import";
import { auditProgrammeCsv } from "./internal-audits";
import { ISO9001_CLAUSES } from "./quality";

const TODAY = "2026-11-30";
const nums = (ids: string[]) => ids.map((id) => id.replace(/^iso9001-/, ""));

describe("clause cells", () => {
  it("reads single clauses, sections, ranges and All, in the standard's order", () => {
    expect(nums(parseAuditClauses("9.2, 7.5.1").clauseIds)).toEqual(["7.5.1", "9.2"]);
    expect(nums(parseAuditClauses("ISO 9001 clause 8.5").clauseIds)).toEqual([
      "8.5.1",
      "8.5.2",
      "8.5.3",
      "8.5.4",
      "8.5.5",
      "8.5.6",
    ]);
    expect(nums(parseAuditClauses("Clauses 4.1-4.4").clauseIds)).toEqual([
      "4.1",
      "4.2",
      "4.3",
      "4.4",
    ]);
    expect(nums(parseAuditClauses("5 to 6").clauseIds)).toEqual([
      "5.1",
      "5.2",
      "5.3",
      "6.1",
      "6.2",
      "6.3",
    ]);
    expect(nums(parseAuditClauses("10").clauseIds)).toEqual(["10.1", "10.2", "10.3"]);
    const all = parseAuditClauses("All");
    expect(all.all).toBe(true);
    expect(all.clauseIds).toHaveLength(ISO9001_CLAUSES.length);
    expect(parseAuditClauses("4 - 10").all).toBe(true);
    // The programme export's own separator, and "and".
    expect(nums(parseAuditClauses("8.6; 8.7 and 10.2").clauseIds)).toEqual(["8.6", "8.7", "10.2"]);
  });

  it("notes what is not a clause in the list and keeps the rest", () => {
    const r = parseAuditClauses("7.6, 8.5.1, purchasing, 12");
    expect(nums(r.clauseIds)).toEqual(["8.5.1"]);
    expect(r.unknown).toEqual(["7.6", "purchasing", "12"]);
    expect(parseAuditClauses("8.7-8.1").unknown).toEqual(["8.7-8.1"]);
  });
});

describe("month cells", () => {
  it("reads a month with no day as its last day", () => {
    expect(parseAuditMonth("March 2026")).toBe("2026-03-31");
    expect(parseAuditMonth("Feb-2028")).toBe("2028-02-29");
    expect(parseAuditMonth("Sept 2026")).toBe("2026-09-30");
    expect(parseAuditMonth("2026-04")).toBe("2026-04-30");
    expect(parseAuditMonth("06/2026")).toBe("2026-06-30");
    expect(parseAuditMonth("13/2026")).toBeNull();
    expect(parseAuditMonth("Smarch 2026")).toBeNull();
    expect(parseAuditMonth("2026-03-04")).toBeNull();
  });
});

const SCHEDULE = [
  "2026 internal audit schedule,,,,,,",
  "Audit,Process,Clauses,Planned,Auditor,Status,Date done,Notes",
  "IA-01 Management,Top management,5; 6; 9.3,2026-02-15,Pat Lee,Done,2026-02-20,No findings",
  ",Receiving inspection,8.4,March 2026,Outside consultant,,,",
  ",,7.5,2026-06-10,Pat Lee,Planned,,",
  "Production,CNC cell,8.5.1,2026-09-01,Sam Roe,Cancelled,,Moved to 2027",
  "Calibration,,7.1.5,2026-10-01,Sam Roe,Done,,",
  "Future done,Shipping,8.5.4,2026-12-01,Pat Lee,,2026-12-15,",
  "No auditor,Shipping,8.5.4,2026-12-01,,,,",
  "No date,Shipping,8.5.4,,Pat Lee,,,",
  "No scope,,,2026-12-01,Pat Lee,,,",
  "IA-01 Management,Top management,5,2026-02-15,Pat Lee,,,",
].join("\n");

describe("planAuditImport", () => {
  const plan = planAuditImport(SCHEDULE, TODAY);
  const by = Object.fromEntries(plan.rows.map((r) => [r.line, r]));
  const issue = (line: number) =>
    plan.issues
      .filter((i) => i.line === line)
      .map((i) => i.message)
      .join(" | ");

  it("finds the header under a title row and names the columns it read", () => {
    expect(plan.columns).toEqual({
      title: "Audit",
      process: "Process",
      clauses: "Clauses",
      plannedOn: "Planned",
      auditor: "Auditor",
      status: "Status",
      completedOn: "Date done",
      summary: "Notes",
    });
    expect(plan.rows.map((r) => r.line)).toEqual([3, 4, 5, 6, 7, 8]);
  });

  it("brings in a done audit only with its date, never a future one", () => {
    expect(by[3]).toMatchObject({
      title: "IA-01 Management",
      status: "done",
      completedOn: "2026-02-20",
      summary: "No findings",
    });
    expect(nums(by[3]?.clauseIds ?? [])).toContain("9.3");
    expect(by[7]).toMatchObject({ status: "planned", completedOn: null });
    expect(issue(7)).toMatch(/status says done but no date done/);
    expect(by[8]).toMatchObject({ status: "planned", completedOn: null });
    expect(issue(8)).toMatch(/2026-12-15, is in the future/);
    expect(by[6]).toMatchObject({ status: "cancelled", summary: "Moved to 2027" });
  });

  it("titles a row from its process or clauses, and reads a month as its last day", () => {
    expect(by[4]).toMatchObject({
      title: "Receiving inspection",
      titleFrom: "process",
      plannedOn: "2026-03-31",
      plannedMonthOnly: true,
      auditorCell: "Outside consultant",
    });
    expect(by[5]).toMatchObject({ title: "Clauses 7.5.1, 7.5.2, 7.5.3", titleFrom: "clauses" });
  });

  it("leaves out rows with no auditor, date or scope, and a repeated audit, saying why", () => {
    expect(issue(9)).toMatch(/no auditor/);
    expect(issue(10)).toMatch(/no planned date/);
    expect(issue(11)).toMatch(/no clauses or process/);
    expect(issue(12)).toMatch(/same audit and planned date as line 3/);
  });

  it("reads day-first dates when the file shows them", () => {
    const p = planAuditImport(
      "Process,Planned,Auditor\nWelding,25/03/2026,Pat\nPainting,04/05/2026,Pat",
      TODAY,
    );
    expect(p.dates.order).toBe("dmy");
    expect(p.rows.map((r) => r.plannedOn)).toEqual(["2026-03-25", "2026-05-04"]);
  });

  it("asks for an auditor column and refuses a month grid", () => {
    const p = planAuditImport("Process,Planned\nWelding,2026-03-01", TODAY);
    expect(p.issues[0]?.message).toMatch(/No auditor column/);
    expect(p.rows).toEqual([]);
    const grid = planAuditImport("Process,Jan,Feb,Mar\nWelding,X,,", TODAY);
    expect(grid.issues[0]?.message).toMatch(/grid of months/);
  });

  it("reads the programme's own export back as the same audits", () => {
    const csv = auditProgrammeCsv(
      [
        {
          title: "=Shop floor",
          process: "CNC, turning",
          clauseIds: ["iso9001-8.5.1", "iso9001-8.6"],
          plannedOn: "2026-05-01",
          status: "done",
          completedOn: "2026-05-03",
          auditorName: "Pat Lee",
          summary: "Two minors",
        },
        {
          title: "Purchasing",
          process: "",
          clauseIds: ["iso9001-8.4.1"],
          plannedOn: "2026-01-10",
          status: "cancelled",
          completedOn: null,
          auditorName: "Outside, Inc.",
          summary: "",
        },
      ],
      (id) => id.replace(/^iso9001-/, ""),
    );
    expect(csv.split("\r\n")[0]).toBe(
      "Audit,Process,ISO 9001 clauses,Planned,Auditor,Status,Done on,Summary",
    );
    const p = planAuditImport(csv, TODAY);
    expect(p.issues).toEqual([]);
    expect(
      p.rows.map((r) => [
        r.title,
        r.process,
        nums(r.clauseIds),
        r.plannedOn,
        r.auditorCell,
        r.status,
        r.completedOn,
        r.summary,
      ]),
    ).toEqual([
      ["Purchasing", "", ["8.4.1"], "2026-01-10", "Outside, Inc.", "cancelled", null, ""],
      [
        "=Shop floor",
        "CNC, turning",
        ["8.5.1", "8.6"],
        "2026-05-01",
        "Pat Lee",
        "done",
        "2026-05-03",
        "Two minors",
      ],
    ]);
    expect(auditRowsIn(csv, TODAY)).toBe(2);
  });
});
