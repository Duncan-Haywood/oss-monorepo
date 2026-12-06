// The free corrective action log the marketing site serves (apps/cmmc-site/src/corrective-action-log.mjs)
// must import into the corrective-action log without retyping: read with the browser's workbook reader,
// the log sheet chosen the way CaImport.tsx chooses it (most importable rows), each header on its own
// field, the worked-out columns never read as records, every list phrase read to the app's value, and
// the blank rows of the published file (formulas with an empty cached result) read as blank.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/corrective-action-log.mjs";
// @ts-expect-error: the site is plain ESM with no type declarations
import { excelDate } from "../../../cmmc-site/src/poam-template.mjs";
import {
  CA_COLUMN_KINDS,
  caRowsIn,
  parseCaSource,
  parseEffective,
  planCaImport,
} from "../../src/shared/ca-import";
import { gridToCsv } from "../../src/shared/controls/sheet-import";
import {
  CA_SOURCES,
  CA_STAGE_LABEL,
  caStage,
  suggestedVerifyDue,
} from "../../src/shared/internal-audits";
import { readXlsx } from "../../src/shared/xlsx";

const TODAY = "2026-12-06";

async function sheets(bytes: Uint8Array) {
  const read = await readXlsx(bytes);
  const options = read.map((s) => {
    const csv = gridToCsv(s.grid);
    return { name: s.name, csv, rows: caRowsIn(csv, TODAY) };
  });
  let best = 0;
  options.forEach((o, i) => {
    if (o.rows > (options[best]?.rows ?? 0)) best = i;
  });
  return { options, best };
}

describe("the site's free corrective action log", () => {
  it("uses the app's stage labels and its check-due default", () => {
    expect(Object.keys(tpl.STAGE_TEXT)).toEqual(Object.keys(CA_STAGE_LABEL));
    expect(Object.values(tpl.STAGE_TEXT)).toEqual(Object.values(CA_STAGE_LABEL));
    expect(suggestedVerifyDue("2026-01-01")).toBe(
      new Date(Date.UTC(2026, 0, 1) + tpl.VERIFY_AFTER_DAYS * 86_400_000)
        .toISOString()
        .slice(0, 10),
    );
  });

  it("every phrase in its lists reads back to the app's value", () => {
    expect(tpl.SOURCES.map((s: string) => parseCaSource(s))).toEqual([...CA_SOURCES]);
    expect(tpl.EFFECTIVE.map((s: string) => parseEffective(s))).toEqual([true, false]);
  });

  it("puts every header on its own field and finds the stage column without reading it", async () => {
    const { options, best } = await sheets(tpl.buildCaLogWorkbook());
    expect(options.map((o) => o.name)).toEqual(tpl.SHEETS);
    const plan = planCaImport(options.find((o) => o.name === tpl.LOG_SHEET)?.csv ?? "", TODAY);
    const want = Object.fromEntries(
      CA_COLUMN_KINDS.map((k) => [
        k,
        k === "status"
          ? "Stage"
          : (tpl.COLUMNS.find((c: { imported: string | null }) => c.imported === k)?.header ??
            null),
      ]),
    );
    expect(plan.columns).toEqual(want);
    // The blank published file: no rows, and no row-by-row complaints.
    expect(plan.rows).toEqual([]);
    expect(plan.issues.map((i) => i.message)).toEqual([
      "No corrective-action rows were found under the header.",
    ]);
    expect(best).toBe(0);
  });

  it("imports filled rows with their history, at the stage the sheet shows", async () => {
    const bytes = tpl.buildCaLogWorkbook({
      cas: [
        {
          ref: "SCAR-2291",
          raised: excelDate("2026-03-02"),
          source: "Customer complaint",
          clause: "8.5.1",
          nc: "3 of 40 BRKT-114 shipped with bore 0.03 undersize",
          correction: "Lot sorted at the customer, 3 replaced",
          cause: "Offset not re-touched after insert change",
          action: "Setup sheet rev D adds the touch-off step",
          due: excelDate("2026-03-20"),
          done: excelDate("2026-03-15"),
          checked: excelDate("2026-05-01"),
          checkedBy: "Sam",
          effective: "Yes",
          evidence: "Next 6 lots inspected 100%, no bore rejects",
          closed: excelDate("2026-05-02"),
        },
        {
          ref: "CAR-0007",
          raised: excelDate("2026-11-20"),
          source: "Found in inspection or process",
          nc: "Thread gauge found worn",
          due: excelDate("2026-12-20"),
        },
      ],
    });
    const { options, best } = await sheets(bytes);
    expect(options[best]?.name).toBe(tpl.LOG_SHEET);
    const plan = planCaImport(options[best]?.csv ?? "", TODAY);
    expect(plan.issues).toEqual([]);
    expect(plan.rows.map((r) => [r.ref, r.fields.source, r.fields.clauseId])).toEqual([
      ["SCAR-2291", "customer_complaint", "iso9001-8.5.1"],
      ["CAR-0007", "process", null],
    ]);
    expect(plan.rows[0]?.fields).toMatchObject({
      raisedOn: "2026-03-02",
      containment: "Lot sorted at the customer, 3 replaced",
      completedOn: "2026-03-15",
      verifiedOn: "2026-05-01",
      verifiedByName: "Sam",
      effective: true,
      closedOn: "2026-05-02",
    });
    expect(plan.rows.map((r) => r.ownerCell)).toEqual(["", ""]);
    const stageOf = (r: (typeof plan.rows)[number]) =>
      CA_STAGE_LABEL[caStage({ ...r.fields, id: "", ref: r.ref, ownerUserId: null })];
    expect(plan.rows.map(stageOf)).toEqual([
      tpl.STAGE_TEXT.closed,
      tpl.STAGE_TEXT.cause,
    ]);
  });
});
