// The free gauge calibration log the marketing site serves (apps/cmmc-site/src/gauge-log.mjs) must
// import into the Gauges page without retyping: read with the browser's workbook reader, the Gauge
// list sheet chosen the way GaugeImport.tsx chooses it (most importable rows), each header on its own
// field, the worked-out columns ignored, every list phrase read to the app's value, and the blank rows
// of the published file (formulas with an empty cached result) read as blank.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/gauge-log.mjs";
// @ts-expect-error: the site is plain ESM with no type declarations
import { excelDate } from "../../../cmmc-site/src/poam-template.mjs";
import {
  AS_FOUND_LABEL,
  AS_LEFT_LABEL,
  CAL_DUE_SOON_DAYS,
  CAL_INTERVAL_MAX,
  CAL_INTERVAL_MIN,
  GAUGE_KIND_LABEL,
  GAUGE_KINDS,
  GAUGE_OWNER_LABEL,
  GAUGE_STATUS_LABEL,
} from "../../src/shared/calibration";
import { gridToCsv } from "../../src/shared/controls/sheet-import";
import {
  gaugeRowsIn,
  parseCalResult,
  parseGaugeKind,
  parseGaugeOwner,
  parseGaugeStatus,
  planGaugeImport,
} from "../../src/shared/gauges-import";
import { readXlsx } from "../../src/shared/xlsx";

const TODAY = "2026-11-29";

async function sheets(bytes: Uint8Array) {
  const read = await readXlsx(bytes);
  const options = read.map((s) => {
    const csv = gridToCsv(s.grid);
    return { name: s.name, csv, rows: gaugeRowsIn(csv, TODAY) };
  });
  let best = 0;
  options.forEach((o, i) => {
    if (o.rows > (options[best]?.rows ?? 0)) best = i;
  });
  return { options, best };
}

describe("the site's free gauge calibration log", () => {
  it("uses the app's own constants and labels", () => {
    expect(tpl.DUE_SOON_DAYS).toBe(CAL_DUE_SOON_DAYS);
    expect(tpl.INTERVAL_MIN).toBe(CAL_INTERVAL_MIN);
    expect(tpl.INTERVAL_MAX).toBe(CAL_INTERVAL_MAX);
    expect(tpl.KINDS).toEqual(GAUGE_KINDS.map((k) => GAUGE_KIND_LABEL[k]));
    expect(tpl.STATUSES).toEqual(Object.values(GAUGE_STATUS_LABEL));
    expect(tpl.OWNERS).toEqual(Object.values(GAUGE_OWNER_LABEL));
    expect(tpl.RESULTS).toEqual(Object.values(AS_FOUND_LABEL));
    expect(tpl.AS_LEFT).toEqual(Object.values(AS_LEFT_LABEL));
  });

  it("every phrase in its lists reads back to the app's value", () => {
    for (const k of GAUGE_KINDS) expect(parseGaugeKind(GAUGE_KIND_LABEL[k])).toBe(k);
    for (const [k, label] of Object.entries(GAUGE_STATUS_LABEL))
      expect(parseGaugeStatus(label)).toBe(k);
    for (const [k, label] of Object.entries(GAUGE_OWNER_LABEL))
      expect(parseGaugeOwner(label)).toBe(k);
    for (const [k, label] of Object.entries(AS_FOUND_LABEL)) expect(parseCalResult(label)).toBe(k);
  });

  it("imports the filled Gauge list: each column on its field, the worked-out ones ignored", async () => {
    const gauges = [
      {
        tag: "G-014",
        description: "0-6 in digital caliper",
        kind: "Caliper",
        manufacturer: "Mitutoyo",
        serial: "A12345",
        range: "0-150 mm / 0.01 mm",
        location: "QC room",
        owner: "Company",
        assignedTo: "",
        status: "In use",
        interval: 12,
        last: excelDate("2026-03-15"),
        by: "Acme Calibration Lab",
        result: "In tolerance",
        cert: "C-2026-0412",
        trace: "NIST-traceable gauge blocks",
        method: "WI-07",
        notes: "Spare battery in drawer",
      },
      {
        tag: "MIC-03",
        description: "1-2 in micrometer",
        owner: "Employee's own",
        assignedTo: "J. Ortiz",
        interval: 6,
        last: "2026-06-01",
        by: "In house",
      },
      { tag: "PIN-SET-1", description: "Pin gauge set .061-.250", status: "Reference only" },
    ];
    const { options, best } = await sheets(tpl.buildGaugeLogWorkbook({ gauges }));
    expect(options.map((o) => o.name)).toEqual(tpl.SHEETS);
    expect(options[best]?.name).toBe("Gauge list");
    expect(options.filter((o) => o.name !== "Gauge list").every((o) => o.rows === 0)).toBe(true);
    const plan = planGaugeImport(options[best]?.csv ?? "", TODAY);
    expect(plan.columns).toEqual({
      tag: "Gauge ID",
      description: "Description",
      kind: "Gauge type",
      manufacturer: "Manufacturer",
      serial: "Serial number",
      range: "Range",
      location: "Location",
      owner: "Owner",
      assignedTo: "Assigned to",
      status: "Status",
      interval: "Interval (months)",
      lastCalibratedOn: "Last calibrated",
      dueOn: null,
      calibratedBy: "Calibrated by",
      result: "Result (as found)",
      certificateNo: "Certificate no.",
      traceability: "Traceable to",
      method: "Method",
      notes: "Notes",
    });
    expect(plan.issues).toEqual([]);
    expect(plan.rows).toHaveLength(3);
    expect(plan.rows[0]).toMatchObject({
      line: 2,
      tag: "G-014",
      kind: "caliper",
      kindSource: "file",
      owner: "company",
      status: "active",
      intervalMonths: 12,
      intervalSource: "file",
      lastCalibratedOn: "2026-03-15",
      dueOn: null,
      calibratedBy: "Acme Calibration Lab",
      performerFromFile: "external",
      result: "in_tolerance",
      certificateNo: "C-2026-0412",
      traceability: "NIST-traceable gauge blocks",
      method: "WI-07",
      notes: "Spare battery in drawer",
    });
    expect(plan.rows[1]).toMatchObject({
      tag: "MIC-03",
      kind: "micrometer",
      kindSource: "description",
      owner: "employee",
      assignedTo: "J. Ortiz",
      intervalMonths: 6,
      lastCalibratedOn: "2026-06-01",
      performerFromFile: "in_house",
      result: null,
    });
    expect(plan.rows[2]).toMatchObject({
      tag: "PIN-SET-1",
      status: "reference_only",
      intervalMonths: null,
      lastCalibratedOn: null,
    });
  });

  it("the published blank template reads as blank: no rows, no per-row issues", async () => {
    const { options } = await sheets(tpl.buildGaugeLogWorkbook());
    for (const o of options) expect(o.rows, o.name).toBe(0);
    const list = options.find((o) => o.name === "Gauge list");
    const plan = planGaugeImport(list?.csv ?? "", TODAY);
    expect(plan.issues).toEqual([
      { line: null, message: "No gauge rows were found under the header." },
    ]);
  });
});
