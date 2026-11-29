// The free training records template the marketing site serves (apps/cmmc-site/src/training-records.mjs)
// must import into the People page without retyping: its first nineteen headers are this app's own
// People export (personnelCsv), the workbook is read with the browser's reader, the People sheet is
// chosen by most importable rows, each column lands on its own field, the worked-out Next due and
// Check today columns on none, every list phrase reads to the app's value, and the blank rows of the
// published file (formulas with an empty cached result) read as blank.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import { excelDate } from "../../../cmmc-site/src/poam-template.mjs";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/training-records.mjs";
import { gridToCsv } from "../../src/shared/controls/sheet-import";
import {
  DEFAULT_REFRESH_MONTHS,
  DEPARTURE_KINDS,
  DEPARTURE_LABEL,
  PERSONNEL_CONTROL_IDS,
  personnelCsv,
  TRAINING_DUE_SOON_DAYS,
} from "../../src/shared/personnel";
import {
  parseDepartureKind,
  parseYesNo,
  personRowsIn,
  planPersonnelImport,
} from "../../src/shared/personnel-import";
import { readXlsx } from "../../src/shared/xlsx";

const TODAY = "2026-11-29";

async function sheets(bytes: Uint8Array) {
  const read = await readXlsx(bytes);
  const options = read.map((s) => {
    const csv = gridToCsv(s.grid);
    return { name: s.name, csv, rows: personRowsIn(csv, TODAY) };
  });
  let best = 0;
  options.forEach((o, i) => {
    if (o.rows > (options[best]?.rows ?? 0)) best = i;
  });
  return { options, best };
}

describe("the site's free training records template", () => {
  it("uses the app's own constants, labels and requirement list", () => {
    expect(tpl.DEFAULT_REFRESH_MONTHS).toBe(DEFAULT_REFRESH_MONTHS);
    expect(tpl.DUE_SOON_DAYS).toBe(TRAINING_DUE_SOON_DAYS);
    expect(tpl.DEPARTURES).toEqual(DEPARTURE_KINDS.map((k) => DEPARTURE_LABEL[k]));
    expect(tpl.NIST_IDS).toEqual(PERSONNEL_CONTROL_IDS.map((id) => id.split("-")[1]));
  });

  it("its first nineteen headers are the People export's, word for word", () => {
    const exportHeader = personnelCsv([], TODAY, 12).split("\r\n")[0]?.split(",");
    expect(tpl.COLUMNS.slice(0, 19).map((c: { header: string }) => c.header)).toEqual(exportHeader);
  });

  it("every phrase in its lists reads back to the app's value", () => {
    expect(tpl.YES_NO.map(parseYesNo)).toEqual([true, false]);
    expect(tpl.DEPARTURES.map(parseDepartureKind)).toEqual([...DEPARTURE_KINDS]);
  });

  it("imports the filled People sheet: each column on its field, the worked-out ones on none", async () => {
    const people = [
      {
        name: "Dana Ortiz",
        jobTitle: "Office manager",
        email: "dana@example.com",
        cuiAccess: "Yes",
        securityDuties: "Yes",
        dutiesDescription: "Accounts and backups",
        screenedOn: excelDate("2024-01-08"),
        screeningMethod: "Background check",
        accessGrantedOn: excelDate("2024-01-10"),
        awarenessOn: excelDate("2026-02-03"),
        roleBasedOn: excelDate("2026-03-01"),
        insiderThreatOn: excelDate("2026-02-03"),
        notes: "Annual course",
      },
      {
        name: "Lee Park",
        jobTitle: "Machinist",
        cuiAccess: "No",
        securityDuties: "No",
        awarenessOn: excelDate("2026-05-20"),
        insiderThreatOn: excelDate("2026-05-20"),
        leftOn: excelDate("2026-10-31"),
        departureKind: "Transferred to a role without this access",
        accessRemovedOn: excelDate("2026-10-31"),
      },
    ];
    const { options, best } = await sheets(tpl.buildTrainingRecordsWorkbook({ people }));
    expect(options.map((o) => o.name)).toEqual(tpl.SHEETS);
    expect(options[best]?.name).toBe("People");
    expect(options.filter((o) => o.name !== "People").every((o) => o.rows === 0)).toBe(true);
    const plan = planPersonnelImport(options[best]?.csv ?? "", { today: TODAY });
    expect(plan.mode).toBe("roster");
    // Every header the import took is one the template marks as imported, on the field it names.
    for (const c of tpl.COLUMNS as { header: string; imported: string | null }[]) {
      if (c.imported) expect(plan.columns[c.imported as keyof typeof plan.columns]).toBe(c.header);
    }
    const taken = Object.values(plan.columns).filter(Boolean);
    expect(taken).toHaveLength(tpl.COLUMNS.filter((c: { imported: unknown }) => c.imported).length);
    expect(taken).not.toContain("Next due");
    expect(taken).not.toContain("Check today");
    expect(plan.issues).toEqual([]);
    expect(plan.rows).toHaveLength(2);
    expect(plan.rows[0]).toEqual({
      line: 2,
      name: "Dana Ortiz",
      fields: {
        jobTitle: "Office manager",
        email: "dana@example.com",
        cuiAccess: true,
        securityDuties: true,
        dutiesDescription: "Accounts and backups",
        screenedOn: "2024-01-08",
        screeningMethod: "Background check",
        accessGrantedOn: "2024-01-10",
        awarenessOn: "2026-02-03",
        roleBasedOn: "2026-03-01",
        insiderThreatOn: "2026-02-03",
        notes: "Annual course",
      },
    });
    expect(plan.rows[1]).toMatchObject({
      name: "Lee Park",
      fields: {
        cuiAccess: false,
        leftOn: "2026-10-31",
        departureKind: "transfer",
        accessRemovedOn: "2026-10-31",
      },
    });
  });

  it("the published blank template reads as blank: no rows, no per-row issues", async () => {
    const { options } = await sheets(tpl.buildTrainingRecordsWorkbook());
    for (const o of options) expect(o.rows, o.name).toBe(0);
    const sheet = options.find((o) => o.name === "People");
    const plan = planPersonnelImport(sheet?.csv ?? "", { today: TODAY });
    expect(plan.issues).toEqual([
      { line: null, message: "No people were found under the header." },
    ]);
  });
});
