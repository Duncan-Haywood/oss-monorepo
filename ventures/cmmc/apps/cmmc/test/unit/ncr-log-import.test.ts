// The free NCR log the marketing site serves (apps/cmmc-site/src/ncr-log.mjs) must import into the NCRs
// page without retyping: read with the browser's workbook reader, the NCR log sheet chosen the way
// NcrImport.tsx chooses it (most importable rows), each header on its own field, the worked-out
// columns never read as records, every list phrase read to the app's value, and the blank rows of the
// published file (formulas with an empty cached result) read as blank.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/ncr-log.mjs";
// @ts-expect-error: the site is plain ESM with no type declarations
import { excelDate } from "../../../cmmc-site/src/poam-template.mjs";
import { gridToCsv } from "../../src/shared/controls/sheet-import";
import {
  NCR_COLUMN_KINDS,
  ncrRowsIn,
  parseDisposition,
  parseNcrSource,
  planNcrImport,
} from "../../src/shared/ncr-import";
import {
  DISPOSITION_LABEL,
  DISPOSITIONS,
  NCR_SOURCE_LABEL,
  NCR_SOURCES,
  NCR_STATUS_LABEL,
  REINSPECT,
} from "../../src/shared/nonconforming";
import { readXlsx } from "../../src/shared/xlsx";

const TODAY = "2026-11-29";
const short = (s: string) => s.split(" (")[0];

async function sheets(bytes: Uint8Array) {
  const read = await readXlsx(bytes);
  const options = read.map((s) => {
    const csv = gridToCsv(s.grid);
    return { name: s.name, csv, rows: ncrRowsIn(csv, TODAY) };
  });
  let best = 0;
  options.forEach((o, i) => {
    if (o.rows > (options[best]?.rows ?? 0)) best = i;
  });
  return { options, best };
}

describe("the site's free NCR log", () => {
  it("uses the app's own labels", () => {
    expect(tpl.SOURCES).toEqual(NCR_SOURCES.map((s) => short(NCR_SOURCE_LABEL[s])));
    expect(tpl.DISPOSITIONS).toEqual(DISPOSITIONS.map((d) => short(DISPOSITION_LABEL[d])));
    expect(tpl.REINSPECT).toEqual(REINSPECT.map((d) => short(DISPOSITION_LABEL[d])));
    expect(Object.values(tpl.STATUS_TEXT)).toEqual(Object.values(NCR_STATUS_LABEL));
    expect(Object.keys(tpl.STATUS_TEXT)).toEqual(Object.keys(NCR_STATUS_LABEL));
  });

  it("every phrase in its lists reads back to the app's value", () => {
    NCR_SOURCES.forEach((s, i) => {
      expect(parseNcrSource(tpl.SOURCES[i])).toBe(s);
    });
    DISPOSITIONS.forEach((d, i) => {
      expect(parseDisposition(tpl.DISPOSITIONS[i])).toBe(d);
    });
  });

  it("puts every header on its own field and finds the status column without reading it", async () => {
    const { options, best } = await sheets(tpl.buildNcrLogWorkbook());
    expect(options.map((o) => o.name)).toEqual(tpl.SHEETS);
    expect(options[best]?.name).toBe(tpl.LOG_SHEET);
    const plan = planNcrImport(options[best]?.csv ?? "", TODAY);
    const want = Object.fromEntries(
      NCR_COLUMN_KINDS.map((k) => [
        k,
        k === "status"
          ? "Status"
          : (tpl.COLUMNS.find((c: { imported: string | null }) => c.imported === k)?.header ??
            null),
      ]),
    );
    expect(plan.columns).toEqual(want);
    // The blank published file: no rows, and no row-by-row complaints.
    expect(plan.rows).toEqual([]);
    expect(plan.issues.map((i) => i.message)).toEqual(["No NCR rows were found under the header."]);
  });

  it("imports filled rows with their history", async () => {
    const bytes = tpl.buildNcrLogWorkbook({
      ncrs: [
        {
          ref: "26-014",
          found: excelDate("2026-03-02"),
          source: "Receiving inspection",
          part: "BRKT-114",
          rev: "C",
          job: "J5512",
          supplier: "Acme Anodize",
          qty: 40,
          description: "Anodize 0.0008 over thickness on 40 of 40",
          containment: "Lot held on the red shelf",
          disposition: "Return to supplier",
          dispBy: "Pat",
          dispOn: excelDate("2026-03-03"),
          closed: excelDate("2026-03-10"),
          cost: 1250.5,
        },
        {
          ref: "26-015",
          found: excelDate("2026-03-05"),
          source: "In process",
          part: "SHAFT-9",
          job: "J5520",
          qty: 2,
          description: "OD 0.02 under",
          disposition: "Rework",
          dispBy: "Pat",
          dispOn: excelDate("2026-03-05"),
        },
      ],
    });
    const { options, best } = await sheets(bytes);
    const plan = planNcrImport(options[best]?.csv ?? "", TODAY);
    expect(plan.issues).toEqual([]);
    expect(
      plan.rows.map((r) => [r.ref, r.fields.source, r.fields.disposition, r.fields.closedOn]),
    ).toEqual([
      ["26-014", "receiving", "return_to_supplier", "2026-03-10"],
      ["26-015", "in_process", "rework", null],
    ]);
    expect(plan.rows[0]?.fields).toMatchObject({
      foundOn: "2026-03-02",
      partRev: "C",
      supplier: "Acme Anodize",
      quantity: 40,
      containment: "Lot held on the red shelf",
      costCents: 125050,
    });
    // No cost typed: none recorded, not zero.
    expect(plan.rows[1]?.fields.costCents).toBeNull();
  });
});
