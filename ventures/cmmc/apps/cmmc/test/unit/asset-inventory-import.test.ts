// The free asset inventory the marketing site serves (apps/cmmc-site/src/asset-inventory.mjs) must
// import into the Assets page without retyping: read with the browser's workbook reader, the Asset
// list sheet chosen by most importable rows, each imported header on its own field and the file's own
// 3.4.1 and diagram columns on none, every list phrase read to the app's value, and the blank rows of
// the published file (formulas with an empty cached result) read as blank.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/asset-inventory.mjs";
// @ts-expect-error: the site is plain ESM with no type declarations
import { excelDate } from "../../../cmmc-site/src/poam-template.mjs";
import {
  ASSET_CATEGORIES,
  CATEGORY_INFO,
  categoryProblem,
  SPECIALIZED_LABEL,
  SPECIALIZED_TYPES,
} from "../../src/shared/assets";
import {
  assetRowsIn,
  parseAssetCategory,
  parseSpecializedType,
  planAssetImport,
} from "../../src/shared/assets-import";
import { gridToCsv } from "../../src/shared/controls/sheet-import";
import { readXlsx } from "../../src/shared/xlsx";

async function sheets(bytes: Uint8Array) {
  const read = await readXlsx(bytes);
  const options = read.map((s) => {
    const csv = gridToCsv(s.grid);
    return { name: s.name, csv, rows: assetRowsIn(csv) };
  });
  let best = 0;
  options.forEach((o, i) => {
    if (o.rows > (options[best]?.rows ?? 0)) best = i;
  });
  return { options, best };
}

describe("the site's free asset inventory", () => {
  it("uses the app's own categories, rule text and kinds", () => {
    expect(tpl.CATEGORIES.map((c: { key: string }) => c.key)).toEqual([...ASSET_CATEGORIES]);
    for (const c of tpl.CATEGORIES) {
      const info = CATEGORY_INFO[c.key as keyof typeof CATEGORY_INFO];
      expect(c.label).toBe(info.label);
      expect(c.rule).toBe(info.rule);
      expect(c.summary).toBe(info.summary);
      expect(c.document).toBe(info.document);
      expect(Boolean(c.note)).toBe(info.needsManagementNote);
    }
    expect(tpl.SPECIALIZED).toEqual(SPECIALIZED_TYPES.map((k) => SPECIALIZED_LABEL[k]));
    expect(tpl.CHECK_TEXT.noKind).toBe(categoryProblem("specialized", null));
    expect(tpl.CHECK_TEXT.kindNotSpecialized).toBe(categoryProblem("cui", "ot"));
  });

  it("every phrase in its lists reads back to the app's value", () => {
    expect(tpl.CATEGORY_LABELS.map(parseAssetCategory)).toEqual([...ASSET_CATEGORIES]);
    expect(tpl.SPECIALIZED.map(parseSpecializedType)).toEqual([...SPECIALIZED_TYPES]);
  });

  it("imports the filled Asset list: imported columns on their fields, the rest ignored", async () => {
    const assets = [
      {
        name: "CAM workstation",
        category: "CUI Assets",
        assetType: "Desktop",
        model: "Dell Precision 3660",
        version: "Windows 11 23H2",
        location: "Office",
        provider: "In-house",
        owner: "Pat Lee",
        notes: "Programs parts from CUI models",
        diagram: "Yes",
        reviewedOn: excelDate("2026-11-01"),
      },
      {
        name: "Haas VF-2 controller",
        category: "Specialized Assets",
        specializedType: "Operational Technology (OT)",
        assetType: "CNC controller",
        notes: "Programs by USB from the CAM PC only",
        diagram: "Yes",
      },
      {
        name: "Guest Wi-Fi",
        category: "Out-of-Scope Assets",
        notes: "Separate ISP line, no route to the CUI VLAN",
      },
    ];
    const { options, best } = await sheets(tpl.buildAssetInventoryWorkbook({ assets }));
    expect(options.map((o) => o.name)).toEqual(tpl.SHEETS);
    expect(options[best]?.name).toBe("Asset list");
    expect(options.filter((o) => o.name !== "Asset list").every((o) => o.rows === 0)).toBe(true);
    const plan = planAssetImport(options[best]?.csv ?? "");
    expect(plan.columns).toEqual({
      name: "Asset",
      category: "Category (32 CFR 170.19(c))",
      specializedType: "Specialized asset type",
      assetType: "Type",
      location: "Location",
      provider: "Provided by",
      owner: "Owner",
      notes: "Notes",
      policy: null,
      separation: null,
    });
    // Every header the import did not take is one the template marks as not imported.
    const taken = new Set(Object.values(plan.columns));
    for (const c of tpl.COLUMNS) expect(taken.has(c.header), c.header).toBe(Boolean(c.imported));
    expect(plan.issues).toEqual([]);
    expect(plan.rows).toEqual([
      {
        line: 2,
        name: "CAM workstation",
        category: "cui",
        specializedType: null,
        assetType: "Desktop",
        location: "Office",
        provider: "In-house",
        owner: "Pat Lee",
        notes: "Programs parts from CUI models",
      },
      {
        line: 3,
        name: "Haas VF-2 controller",
        category: "specialized",
        specializedType: "ot",
        assetType: "CNC controller",
        notes: "Programs by USB from the CAM PC only",
      },
      {
        line: 4,
        name: "Guest Wi-Fi",
        category: "out_of_scope",
        specializedType: null,
        notes: "Separate ISP line, no route to the CUI VLAN",
      },
    ]);
  });

  it("the published blank template reads as blank: no rows, no per-row issues", async () => {
    const { options } = await sheets(tpl.buildAssetInventoryWorkbook());
    for (const o of options) expect(o.rows, o.name).toBe(0);
    const list = options.find((o) => o.name === "Asset list");
    const plan = planAssetImport(list?.csv ?? "");
    expect(plan.issues).toEqual([
      { line: null, message: "No asset rows were found under the header." },
    ]);
  });
});
