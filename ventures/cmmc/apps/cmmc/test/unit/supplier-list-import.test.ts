// The free approved supplier list the marketing site serves (apps/cmmc-site/src/supplier-list.mjs)
// must import into the Suppliers page without retyping: read with the browser's workbook reader, the
// Supplier list sheet chosen by most importable rows, each CMMC header on its own field, the ISO and
// worked-out columns on none, every list phrase read to the app's value, and the blank rows of the
// published file (formulas with an empty cached result) read as blank.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import { excelDate } from "../../../cmmc-site/src/poam-template.mjs";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/supplier-list.mjs";
import { gridToCsv } from "../../src/shared/controls/sheet-import";
import {
  SUPPLIER_DUE_SOON_DAYS,
  SUPPLIER_LEVEL_LABEL,
  SUPPLIER_LEVELS,
  SUPPLIER_STATUS_LABEL,
  SUPPLIER_STATUSES,
  supplierCurrency,
} from "../../src/shared/suppliers";
import {
  parseInfoFlowed,
  parseSupplierLevel,
  parseSupplierStatus,
  parseYesNo,
  planSupplierImport,
  supplierRowsIn,
} from "../../src/shared/suppliers-import";
import { readXlsx } from "../../src/shared/xlsx";

const TODAY = "2026-11-29";

async function sheets(bytes: Uint8Array) {
  const read = await readXlsx(bytes);
  const options = read.map((s) => {
    const csv = gridToCsv(s.grid);
    return { name: s.name, csv, rows: supplierRowsIn(csv, TODAY) };
  });
  let best = 0;
  options.forEach((o, i) => {
    if (o.rows > (options[best]?.rows ?? 0)) best = i;
  });
  return { options, best };
}

describe("the site's free approved supplier list", () => {
  it("uses the app's own constants and labels", () => {
    expect(tpl.DUE_SOON_DAYS).toBe(SUPPLIER_DUE_SOON_DAYS);
    expect(tpl.LEVELS).toEqual(SUPPLIER_LEVELS.map((l) => SUPPLIER_LEVEL_LABEL[l]));
    expect(tpl.STATUSES).toEqual(SUPPLIER_STATUSES.map((s) => SUPPLIER_STATUS_LABEL[s]));
  });

  it("every phrase in its CMMC lists reads back to the app's value", () => {
    expect(tpl.LEVELS.map(parseSupplierLevel)).toEqual([...SUPPLIER_LEVELS]);
    expect(tpl.STATUSES.map(parseSupplierStatus)).toEqual([...SUPPLIER_STATUSES]);
    expect(tpl.INFO.map(parseInfoFlowed)).toEqual(["cui", "fci", "none"]);
    expect(tpl.YES_NO.map(parseYesNo)).toEqual([true, false]);
    // The ISO approval words are never read as a CMMC status.
    for (const a of tpl.APPROVALS) expect(parseSupplierStatus(a)).toBeNull();
  });

  it("imports the filled Supplier list: CMMC columns on their fields, the rest ignored", async () => {
    const suppliers = [
      {
        name: "Acme Heat Treat",
        supplies: "Vacuum heat treat",
        approval: "Approved",
        basis: "Quality certificate",
        approvedOn: excelDate("2025-01-10"),
        cert: "AS9100, Nadcap",
        certExpires: excelDate("2027-06-30"),
        every: 12,
        lastEval: excelDate("2026-01-10"),
        info: "CUI",
        cots: "No",
        level: "CMMC Level 2 (Self)",
        status: "Final Level 2 (Self)",
        statusDate: excelDate("2026-02-01"),
        affirmed: excelDate("2026-02-01"),
        uids: "AB12CD34EF",
        clause: "Yes",
        ref: "PO-2231",
        awarded: excelDate("2026-03-02"),
        checked: excelDate("2026-03-01"),
        notes: "Conditions: certs with every lot",
      },
      {
        name: "Metals Depot",
        supplies: "Bar stock",
        approval: "Approved",
        info: "None",
        cots: "Yes",
      },
      {
        name: "Pending Plating",
        approval: "Pending",
        info: "FCI only",
        level: "CMMC Level 1 (Self)",
      },
    ];
    const { options, best } = await sheets(tpl.buildSupplierListWorkbook({ suppliers }));
    expect(options.map((o) => o.name)).toEqual(tpl.SHEETS);
    expect(options[best]?.name).toBe("Supplier list");
    expect(options.filter((o) => o.name !== "Supplier list").every((o) => o.rows === 0)).toBe(true);
    const plan = planSupplierImport(options[best]?.csv ?? "", TODAY);
    expect(plan.columns).toEqual({
      name: "Supplier",
      supplies: "What they supply",
      infoFlowed: "Information flowed",
      cots: "COTS",
      requiredLevel: "Level flowed down",
      status: "CMMC status",
      statusDate: "CMMC Status Date",
      affirmedOn: "Latest affirmation",
      cmmcUids: "CMMC UIDs",
      clauseFlowedDown: "Clause in the subcontract",
      subcontractRef: "Subcontract or PO",
      checkedOn: "Checked on",
      awardedOn: "Awarded on",
      notes: "Notes",
    });
    // Every header the import did not take is one the template marks as not imported.
    const taken = new Set(Object.values(plan.columns));
    for (const c of tpl.COLUMNS) expect(taken.has(c.header), c.header).toBe(Boolean(c.imported));
    expect(plan.issues).toEqual([]);
    expect(plan.rows).toHaveLength(3);
    expect(plan.rows[0]).toMatchObject({
      line: 2,
      name: "Acme Heat Treat",
      infoFromFile: "cui",
      fields: {
        supplies: "Vacuum heat treat",
        infoFlowed: "cui",
        cots: false,
        requiredLevel: "l2_self",
        status: "final_l2_self",
        statusDate: "2026-02-01",
        affirmedOn: "2026-02-01",
        cmmcUids: "AB12CD34EF",
        clauseFlowedDown: true,
        subcontractRef: "PO-2231",
        checkedOn: "2026-03-01",
        awardedOn: "2026-03-02",
        notes: "Conditions: certs with every lot",
      },
    });
    expect(plan.rows[1]).toMatchObject({
      name: "Metals Depot",
      infoFromFile: "none",
      fields: { cots: true },
    });
    expect(plan.rows[2]).toMatchObject({
      name: "Pending Plating",
      infoFromFile: "fci",
      fields: { requiredLevel: "l1_self" },
    });
    expect(plan.rows[2]?.fields.status).toBeUndefined();
  });

  it("the sheet's Current through rule is supplierCurrency's", () => {
    // Spot values the LibreOffice test (cmmc-site/test/supplier-list.test.mjs) checks against.
    expect(
      supplierCurrency(
        { status: "conditional_l2_self", statusDate: "2026-01-01", affirmedOn: "2026-01-01" },
        TODAY,
      ).through,
    ).toBe("2026-06-30");
    expect(
      supplierCurrency(
        { status: "final_l2_self", statusDate: "2024-02-29", affirmedOn: "2024-02-29" },
        TODAY,
      ).through,
    ).toBe("2025-02-28");
  });

  it("the published blank template reads as blank: no rows, no per-row issues", async () => {
    const { options } = await sheets(tpl.buildSupplierListWorkbook());
    for (const o of options) expect(o.rows, o.name).toBe(0);
    const list = options.find((o) => o.name === "Supplier list");
    const plan = planSupplierImport(list?.csv ?? "", TODAY);
    expect(plan.issues).toEqual([
      { line: null, message: "No supplier rows were found under the header." },
    ]);
  });
});
