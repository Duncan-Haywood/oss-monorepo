// The free document master list the marketing site serves (apps/cmmc-site/src/document-master-list.mjs)
// must import into the Documents page without retyping: read with the browser's workbook reader, the
// Master list sheet chosen the way DocumentImport.tsx chooses it (most importable rows), each header on
// its own field, the worked-out check never read, every list phrase read to the app's value, and the
// blank rows of the published file (formulas with an empty cached result) read as blank.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/document-master-list.mjs";
// @ts-expect-error: the site is plain ESM with no type declarations
import { excelDate } from "../../../cmmc-site/src/poam-template.mjs";
import { gridToCsv } from "../../src/shared/controls/sheet-import";
import {
  DOC_KIND_LABEL,
  DOC_KINDS,
  DOC_REVIEW_MONTHS,
  DOC_REVIEW_WARNING_DAYS,
  DOC_STATUS_LABEL,
  type DOC_STATUSES,
} from "../../src/shared/document-control";
import {
  DOC_COLUMN_KINDS,
  documentRowsIn,
  parseDocKind,
  parseDocOrigin,
  parseDocStatus,
  parseReviewMonths,
  planDocumentImport,
} from "../../src/shared/documents-import";
import { readXlsx } from "../../src/shared/xlsx";

const TODAY = "2026-11-30";

async function sheets(bytes: Uint8Array) {
  const read = await readXlsx(bytes);
  const options = read.map((s) => {
    const csv = gridToCsv(s.grid);
    return { name: s.name, csv, rows: documentRowsIn(csv, TODAY) };
  });
  let best = 0;
  options.forEach((o, i) => {
    if (o.rows > (options[best]?.rows ?? 0)) best = i;
  });
  return { options, best };
}

describe("the site's free document master list", () => {
  it("uses the app's own labels and intervals", () => {
    expect(tpl.KINDS).toEqual(DOC_KINDS.map((k) => DOC_KIND_LABEL[k]));
    expect(tpl.STATUSES).toEqual(
      ["released", "draft", "obsolete"].map(
        (s) => DOC_STATUS_LABEL[s as (typeof DOC_STATUSES)[number]],
      ),
    );
    expect(tpl.REVIEW_EVERY.filter((m: string) => m !== "None")).toEqual(
      DOC_REVIEW_MONTHS.map(String),
    );
    expect(tpl.WARNING_DAYS).toBe(DOC_REVIEW_WARNING_DAYS);
  });

  it("every phrase in its lists reads back to the app's value", () => {
    DOC_KINDS.forEach((k, i) => {
      expect(parseDocKind(tpl.KINDS[i])).toBe(k);
    });
    expect(tpl.ORIGINS.map((o: string) => parseDocOrigin(o))).toEqual(["internal", "external"]);
    expect(tpl.STATUSES.map((s: string) => parseDocStatus(s))).toEqual([
      "released",
      "draft",
      "obsolete",
    ]);
    expect(tpl.REVIEW_EVERY.map((m: string) => parseReviewMonths(m))).toEqual([12, 24, 36, "none"]);
  });

  it("puts every header on its own field and leaves the check unread", async () => {
    const { options, best } = await sheets(tpl.buildDocumentListWorkbook());
    expect(options.map((o) => o.name)).toEqual(tpl.SHEETS);
    expect(options[best]?.name).toBe(tpl.LIST_SHEET);
    const plan = planDocumentImport(options[best]?.csv ?? "", TODAY);
    const want = Object.fromEntries(
      DOC_COLUMN_KINDS.map((k) => [
        k,
        tpl.COLUMNS.find((c: { imported: string | null }) => c.imported === k)?.header ?? null,
      ]),
    );
    expect(plan.columns).toEqual(want);
    // The blank published file: no rows, and no row-by-row complaints.
    expect(plan.rows).toEqual([]);
    expect(plan.issues.map((i) => i.message)).toEqual([
      "No document rows were found under the header.",
    ]);
  });

  it("imports filled rows: released only with a revision and an approval date", async () => {
    const bytes = tpl.buildDocumentListWorkbook({
      docs: [
        {
          number: "QP-7.5-01",
          title: "Control of documented information",
          kind: "Procedure",
          origin: "Internal",
          rev: "C",
          status: "Released",
          approvedBy: "Pat Lee",
          approvedOn: excelDate("2026-02-10"),
          owner: "Pat Lee",
          location: "Q:/Quality/QP-7.5-01.pdf",
          every: "24",
          lastReviewed: excelDate("2026-06-01"),
        },
        {
          number: "WI-012",
          title: "Deburring work instruction",
          kind: "Work instruction",
          origin: "Internal",
          rev: "A",
          status: "Draft",
        },
        {
          number: "AMS2700",
          title: "Passivation of corrosion resistant steels",
          kind: "Specification",
          origin: "External",
          issuer: "SAE",
          rev: "F",
          approvedOn: excelDate("2025-09-01"),
          every: "None",
        },
        {
          number: "F-830-1",
          title: "Old red tag form",
          kind: "Form or checklist",
          origin: "Internal",
          rev: "B",
          status: "Obsolete",
          approvedOn: excelDate("2023-01-05"),
          withdrawn: excelDate("2026-01-05"),
        },
      ],
    });
    const { options, best } = await sheets(bytes);
    const plan = planDocumentImport(options[best]?.csv ?? "", TODAY);
    expect(plan.issues).toEqual([]);
    expect(
      plan.rows.map((r) => [r.docNumber, r.kind, r.origin, r.revision, r.status, r.reviewMonths]),
    ).toEqual([
      ["QP-7.5-01", "procedure", "internal", "C", "released", 24],
      ["WI-012", "work_instruction", "internal", "A", "draft", null],
      ["AMS2700", "specification", "external", "F", "released", null],
      ["F-830-1", "form", "internal", "B", "obsolete", null],
    ]);
    expect(plan.rows[0]).toMatchObject({
      approvedOn: "2026-02-10",
      lastReviewedOn: "2026-06-01",
      approvedByName: "Pat Lee",
      ownerName: "Pat Lee",
      location: "Q:/Quality/QP-7.5-01.pdf",
    });
    expect(plan.rows[2]?.issuer).toBe("SAE");
    expect(plan.rows[3]?.withdrawnOn).toBe("2026-01-05");
  });
});
