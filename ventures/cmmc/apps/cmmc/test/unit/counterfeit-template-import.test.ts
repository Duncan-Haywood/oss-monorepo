// The free counterfeit parts register the marketing site serves (apps/cmmc-site/src/counterfeit-parts.mjs)
// must import into the Suppliers tab's register without retyping: read with the browser's workbook
// reader, its Suspect items sheet chosen, each header on its own field, the worked-out columns (Report
// by, Check) never read, every list phrase read to the app's value, and the 200 blank rows of the
// published file read as blank, whether or not their formulas carry a cached result.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/counterfeit-parts.mjs";
// @ts-expect-error: the site is plain ESM with no type declarations
import { excelDate } from "../../../cmmc-site/src/poam-template.mjs";
import { gridToCsv } from "../../src/shared/controls/sheet-import";
import {
  parseAuthentic,
  parseHowFound,
  parseSuspectDisposition,
  planSuspectImport,
  SUSPECT_COLUMN_KINDS,
  suspectRowsIn,
} from "../../src/shared/suspect-import";
import {
  AUTHENTIC,
  AUTHENTIC_LABEL,
  HOW_FOUND,
  HOW_FOUND_LABEL,
  SUSPECT_CHECK,
  SUSPECT_DISPOSITION_LABEL,
  SUSPECT_DISPOSITIONS,
  suspectCheck,
} from "../../src/shared/suspect-parts";
import { readXlsx } from "../../src/shared/xlsx";

const TODAY = "2026-12-05";
const DAY = 86_400_000;
const iso = (n: number) => new Date(Date.parse(TODAY) + n * DAY).toISOString().slice(0, 10);

async function suspectSheet(bytes: Uint8Array) {
  const read = await readXlsx(bytes);
  const sheet = read.find((s) => s.name === tpl.SUSPECT_SHEET);
  if (!sheet) throw new Error("no Suspect items sheet");
  return { names: read.map((s) => s.name), csv: gridToCsv(sheet.grid) };
}

describe("the site's free counterfeit parts register", () => {
  it("uses the app's own labels and checks", () => {
    expect(tpl.HOW_FOUND).toEqual(HOW_FOUND.map((h) => HOW_FOUND_LABEL[h]));
    expect(tpl.AUTHENTIC).toEqual(AUTHENTIC.map((a) => AUTHENTIC_LABEL[a]));
    expect(tpl.DISPOSITIONS).toEqual(SUSPECT_DISPOSITIONS.map((d) => SUSPECT_DISPOSITION_LABEL[d]));
    expect(tpl.SUSPECT_CHECK).toEqual(SUSPECT_CHECK);
  });

  it("every phrase in its lists reads back to the app's value", () => {
    HOW_FOUND.forEach((h, i) => {
      expect(parseHowFound(tpl.HOW_FOUND[i])).toBe(h);
    });
    AUTHENTIC.forEach((a, i) => {
      expect(parseAuthentic(tpl.AUTHENTIC[i])).toBe(a);
    });
    SUSPECT_DISPOSITIONS.forEach((d, i) => {
      expect(parseSuspectDisposition(tpl.DISPOSITIONS[i])).toBe(d);
    });
  });

  for (const cached of [true, false]) {
    it(`a blank download imports nothing and says nothing (cached results: ${cached})`, async () => {
      const { csv } = await suspectSheet(tpl.buildCounterfeitWorkbook({ cached }));
      const plan = planSuspectImport(csv, TODAY);
      expect(plan.rows).toEqual([]);
      expect(plan.issues).toEqual([]);
      for (const k of SUSPECT_COLUMN_KINDS.filter((k) => k !== "notes"))
        expect(plan.columns[k], k).not.toBeNull();
    });

    it(`a filled-in register imports every row with the same check (cached results: ${cached})`, async () => {
      const suspects = [
        {
          ref: "CF-001",
          found: excelDate(iso(-10)),
          item: "6061-T6 bar",
          why: "Mill cert heat differs",
          held: "Cage",
          how: "Receiving inspection",
        },
        {
          ref: "CF-002",
          found: excelDate(iso(-70)),
          item: "IC 74HC00",
          why: "GIDEP alert",
          held: "Cage 2",
          electronic: "Yes",
          how: "GIDEP or other alert",
          notified: excelDate(iso(-20)),
        },
        {
          ref: "CF-003",
          found: excelDate(iso(-30)),
          item: "AN960 washers",
          why: "Re-marked bags",
          held: "Cage",
          notified: excelDate(iso(-25)),
          gidep: excelDate(iso(-25)),
          authentic: "No",
          disposition: "Scrapped or destroyed",
          closed: excelDate(iso(-5)),
        },
      ];
      const bytes = tpl.buildCounterfeitWorkbook({ suspects, cached });
      const { names, csv } = await suspectSheet(bytes);
      expect(names).toContain(tpl.SOURCES_SHEET);
      expect(suspectRowsIn(csv, TODAY)).toBe(3);
      const plan = planSuspectImport(csv, TODAY);
      expect(plan.issues).toEqual([]);
      expect(
        plan.rows.map((r) => [r.ref, r.fields.awareOn, suspectCheck(r.fields, TODAY)]),
      ).toEqual([
        ["CF-001", iso(-10), "due"],
        ["CF-002", iso(-70), "gidepLate"],
        ["CF-003", iso(-30), "closed"],
      ]);
      expect(plan.rows[1]?.fields).toMatchObject({ electronic: true, howFound: "alert" });
      expect(plan.rows[2]?.fields).toMatchObject({
        authentic: "no",
        disposition: "destroyed",
        closedOn: iso(-5),
      });
    });
  }
});
