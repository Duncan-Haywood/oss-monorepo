// The free internal audit schedule the marketing site serves (apps/cmmc-site/src/audit-schedule.mjs)
// must import into the Audits tab without retyping: read with the browser's workbook reader, the Audit
// programme sheet chosen the way AuditImport.tsx chooses it (most importable rows), each header on its
// own field, the worked-out Check column never read as a record, the status list read to the app's
// statuses, the blank rows of the published file (formulas with an empty cached result) read as blank,
// and its headers the same as the programme's own CSV export.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/audit-schedule.mjs";
// @ts-expect-error: the site is plain ESM with no type declarations
import { excelDate } from "../../../cmmc-site/src/poam-template.mjs";
import {
  AUDIT_COLUMN_KINDS,
  auditRowsIn,
  parseAuditClauses,
  planAuditImport,
} from "../../src/shared/audit-import";
import { gridToCsv } from "../../src/shared/controls/sheet-import";
import {
  AUDIT_COVERAGE_MONTHS,
  AUDIT_STATUS_LABEL,
  auditProgrammeCsv,
} from "../../src/shared/internal-audits";
import { ISO9001_SECTIONS, qualityClauseById } from "../../src/shared/quality/iso9001";
import { readXlsx } from "../../src/shared/xlsx";

const TODAY = "2026-12-01";

async function sheets(bytes: Uint8Array) {
  const read = await readXlsx(bytes);
  const options = read.map((s) => {
    const csv = gridToCsv(s.grid);
    return { name: s.name, csv, rows: auditRowsIn(csv, TODAY) };
  });
  let best = 0;
  options.forEach((o, i) => {
    if (o.rows > (options[best]?.rows ?? 0)) best = i;
  });
  return { options, best };
}

describe("the site's free internal audit schedule", () => {
  it("uses the app's statuses, sections and coverage window", () => {
    expect(tpl.STATUSES).toEqual(Object.values(AUDIT_STATUS_LABEL));
    expect(tpl.COVERAGE_MONTHS).toBe(AUDIT_COVERAGE_MONTHS);
    expect(Object.fromEntries(tpl.SECTIONS)).toEqual(ISO9001_SECTIONS);
  });

  it("reads each example clauses cell to the sections the sheet's Summary counts", () => {
    for (const [cell, want] of tpl.CLAUSE_EXAMPLES as [string, number[]][]) {
      const sections = [
        ...new Set(
          parseAuditClauses(cell).clauseIds.map((id) => Number(qualityClauseById(id)?.section)),
        ),
      ];
      expect(sections, cell).toEqual(want);
    }
  });

  it("has the export's headers, so the template and the export are one layout", () => {
    const head = auditProgrammeCsv([], (id) => id)
      .trim()
      .split(",");
    expect(
      tpl.COLUMNS.filter((c: { imported: string | null }) => c.imported).map(
        (c: { header: string }) => c.header,
      ),
    ).toEqual(head);
  });

  it("puts every header on its own field and never reads the check column", async () => {
    const { options, best } = await sheets(tpl.buildAuditScheduleWorkbook());
    expect(options.map((o) => o.name)).toEqual(tpl.SHEETS);
    expect(options[best]?.name).toBe(tpl.SCHEDULE_SHEET);
    const plan = planAuditImport(options[best]?.csv ?? "", TODAY);
    const want = Object.fromEntries(
      AUDIT_COLUMN_KINDS.map((k) => [
        k,
        tpl.COLUMNS.find((c: { imported: string | null }) => c.imported === k)?.header ?? null,
      ]),
    );
    expect(plan.columns).toEqual(want);
    expect(plan.rows).toEqual([]);
    expect(plan.issues.map((i) => i.message)).toEqual([
      "No audit rows were found under the header.",
    ]);
  });

  it("imports filled rows as the sheet's check says", async () => {
    const bytes = tpl.buildAuditScheduleWorkbook({
      audits: [
        {
          title: "Shop floor",
          process: "CNC",
          clauses: "8.5.1; 8.6",
          planned: excelDate("2026-05-01"),
          auditor: "Pat Lee",
          status: "Done",
          done: excelDate("2026-05-03"),
          summary: "Two minors",
        },
        {
          title: "Purchasing",
          clauses: "8.4",
          planned: excelDate("2027-01-10"),
          auditor: "Outside, Inc.",
          status: "Cancelled",
        },
        { process: "Management review", clauses: "9.3", planned: "March 2027", auditor: "Sam" },
        // Left out: no auditor (the sheet's check says so too).
        { title: "Training", clauses: "7.2", planned: excelDate("2027-02-01") },
      ],
    });
    const { options, best } = await sheets(bytes);
    expect(options[best]?.name).toBe(tpl.SCHEDULE_SHEET);
    const plan = planAuditImport(options[best]?.csv ?? "", TODAY);
    expect(
      plan.rows.map((r) => [r.title, r.status, r.plannedOn, r.completedOn, r.auditorCell]),
    ).toEqual([
      ["Shop floor", "done", "2026-05-01", "2026-05-03", "Pat Lee"],
      ["Purchasing", "cancelled", "2027-01-10", null, "Outside, Inc."],
      // A month typed as text: its last day.
      ["Management review", "planned", "2027-03-31", null, "Sam"],
    ]);
    expect(plan.rows[0]?.clauseIds).toEqual(["iso9001-8.5.1", "iso9001-8.6"]);
    expect(plan.rows[1]?.clauseIds.every((id) => id.startsWith("iso9001-8.4"))).toBe(true);
    expect(plan.rows[2]?.plannedMonthOnly).toBe(true);
    expect(plan.issues.map((i) => i.message)).toEqual([
      '"Training": no auditor, so the row is left out.',
    ]);
  });
});
